---
name: caliper-ec2-deploy
description: Deploys Caliper CV Screening to the production EC2 host — push to GitHub and GitLab, rsync source to the server, memory-safe sequential Docker builds, DB migration, container recreation, and end-to-end verification (CSS MIME type, health). Use when the user asks to deploy, push to production, update EC2, release changes, or reports the hosted site is broken or stale.
---

# Caliper EC2 Deploy

Production deploy runbook for this repo. Every rule here exists because violating it has already broken a deploy or taken down the box. Do not skip steps and do not "optimize" the build into parallel mode.

## Environment facts (verified, do not rediscover)

| Fact | Value |
|------|-------|
| EC2 host | `ubuntu@43.205.206.143` (instance `i-0995460ae6be07c19`, hostname `ip-172-31-40-199`) |
| SSH key | `okr-ai-app.pem` — check `~/.ssh/okr-ai-app.pem` first, then `~/Downloads/okr-ai-app.pem` |
| Deploy dir on host | `/home/ubuntu/caliper-cv-screening` — **NOT a git repo** (populated by file copy; `git pull` will fail) |
| RAM | **908 MB, swap 1.5 GB** at `/swapfile` (persisted in `/etc/fstab`) — verify swap is active before any build |
| Disk | ~6.7 GB root, runs ~90% full. **Every deploy regrows the Docker build cache by ~500-900 MB**, so the box drifts back to ~90% after each release. Clear headroom *before* building (target ≥1 GB free) — do not rely on the preflight gate to catch it. `docker builder prune -f` is the main lever |
| Compose file | `docker-compose.prod.yml` (containers bind `127.0.0.1:8080` frontend, `127.0.0.1:3001` backend) |
| Public domain | `https://caliper.nextventures.io` (host nginx + TLS in front of containers) |
| Git remotes | `origin` = GitHub, `gitlab` = `gitlab.nextventures.io` (corporate, self-signed cert chain) |
| VPN | **Only SSH (port 22) requires the corporate VPN.** GitLab does *not* — it sits behind Cloudflare on the same IPs as the public site, so **a successful `git push gitlab` is NOT evidence the VPN is up.** To test the VPN, probe port 22 directly (`nc -z 43.205.206.143 22`). If the public site answers but port 22 fails to connect, the VPN is down and the box is fine |
| AWS CLI | Not available locally — SSH is the only lever; if the box wedges you cannot reboot via API |

## Hard rules

1. **NEVER run `docker compose build` (parallel) on the EC2 host.** The box has 908 MB RAM. Parallel `tsc` + `vite` builds OOM-wedge the host — SSH stops accepting connections and the live containers get killed. Build **one service at a time**: backend first, then frontend.
2. **NEVER overwrite `.env` or `backend/.env` on the host.** They contain production secrets that exist only there. The rsync excludes below protect them — keep those excludes.
3. **Verify swap is active before building** (`swapon --show`). If missing, recreate it (see RECOVERY.md).
4. **Do not persist `http.sslVerify=false`** in git config. GitLab pushes need it as a one-off flag only.
5. **Do not reintroduce `default_type application/javascript`** into the shared static-assets `location` block in `docker/nginx.conf`. That was the original broken-CSS bug (commit `0ad1013`): CSS was served as `application/javascript` and browsers ignored it. The `.mjs` block must stay separate.
6. **Deploy only committed work.** Commit (and push) before rsyncing so the server matches a known git state.

## Deploy workflow

The fastest path is the script, run from the repo root:

```bash
bash .cursor/skills/caliper-ec2-deploy/scripts/deploy.sh
```

It performs all phases below with preflight checks and aborts on any failure. Run it with the Shell tool using a generous timeout (`block_until_ms` ≥ 300000) — builds take ~30s each when the npm-install layer is cached, but several minutes cold.

If running steps manually, follow this order:

### 1. Push to both remotes

```bash
git push origin main                                  # GitHub — works normally
git -c http.sslVerify=false push gitlab main          # GitLab — corporate self-signed cert
```

If GitLab fails with `SSL certificate problem: self signed certificate in certificate chain`, that is the expected corporate SSL-inspection cert; the `-c` flag above is the documented workaround (see DEPLOYMENT.md). The permanent fix is installing the corporate root CA.

### 2. Rsync source to host (dry-run first)

Always `-n` (dry-run) first and confirm no `.env` files appear in the transfer list:

```bash
rsync -azn --itemize-changes \
  --exclude='.git/' --exclude='node_modules/' --exclude='dist/' \
  --exclude='.env' --exclude='.cursor/' --exclude='.DS_Store' \
  --exclude='Guideline.pdf' --exclude='*.tsbuildinfo' --exclude='.tmp-*' \
  -e "ssh -i $KEY -o BatchMode=yes" \
  ./ ubuntu@43.205.206.143:/home/ubuntu/caliper-cv-screening/
```

Then re-run without `-n`.

### 3. Build sequentially on host

```bash
ssh -i $KEY ubuntu@43.205.206.143 '
  cd ~/caliper-cv-screening
  swapon --show | grep -q swapfile || { echo "NO SWAP — abort"; exit 1; }
  docker image prune -f
  docker compose -f docker-compose.prod.yml build backend
  docker compose -f docker-compose.prod.yml build frontend
'
```

### 4. Migrate, then recreate containers

Migrations are idempotent (`IF NOT EXISTS` everywhere) — NOTICE spam about "already exists, skipping" is normal and means success:

```bash
ssh -i $KEY ubuntu@43.205.206.143 '
  cd ~/caliper-cv-screening
  docker compose -f docker-compose.prod.yml run --rm --no-deps backend node migrate.js
  docker compose -f docker-compose.prod.yml up -d
  sleep 8
  docker compose -f docker-compose.prod.yml ps
'
```

Both containers must report `(healthy)`.

### 5. Verify — non-negotiable

A deploy is not done until all of these pass:

```bash
# Container level (on host): CSS must be text/css — this was the broken-styles bug
curl -sI "http://127.0.0.1:8080$(curl -s http://127.0.0.1:8080/ | grep -oE '/assets/[^"]+\.css' | head -1)" \
  | grep -i content-type        # expect: Content-Type: text/css
curl -s http://127.0.0.1:3001/health   # expect: {"status":"ok"}

# Public level (from anywhere):
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" https://caliper.nextventures.io/   # 200 text/html
# CSS asset referenced by live index.html → 200 + text/css
# JS asset → 200 + application/javascript
curl -s https://caliper.nextventures.io/health         # {"status":"ok"}
```

Also confirm the live `index.html` references the **new** asset hashes (compare against the local `vite build` output) — a 200 on stale assets means the rebuild didn't take.

## When something goes wrong

If the host stops responding to SSH mid-build, a build OOM'd the box. **Stop spawning SSH connections** — each retry adds load. Read [RECOVERY.md](RECOVERY.md) and follow it exactly.

For all other failures (cert errors, migration failures, disk full, unhealthy containers), RECOVERY.md has a symptom → action table.
