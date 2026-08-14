# Recovery Runbook — Caliper EC2

Procedures for when a deploy goes wrong. Ordered by severity.

## Wedged box: SSH times out or hangs mid-build

**First, rule out the VPN — do not start this procedure by reflex.** Check *which layer* the SSH failure happens at:

- Failure at the **TCP connect** layer (`nc -z 43.205.206.143 22` times out, no banner) while the public site serves normally → the VPN is down. The box is healthy. Connect the VPN; none of the steps below apply.
- Failure **after** TCP connects (`Connection timed out during banner exchange`, or connection refused) → sshd cannot fork a session. That is the real wedged-box signature; continue below.

A successful `git push gitlab` does **not** prove the VPN is up — GitLab is Cloudflare-fronted and reachable without it.

**Cause:** a Docker build exhausted the 908 MB RAM. Node GC-thrashes just under the OOM threshold, so the kernel may not kill it quickly, and sshd can't fork new sessions. This happened with a parallel `docker compose build`.

**There is no AWS CLI access locally** — you cannot reboot the instance via API. SSH is the only lever, so the playbook is patience plus minimal connections:

1. **Stop immediately.** Do not retry SSH in a loop — every handshake adds load to a starved box.
2. Wait **3–5 minutes**. One of two things frees memory: the kernel OOM-killer fires, or Node hits its heap limit and exits.
3. Probe **once** with a single lightweight command:
   ```bash
   ssh -i $KEY -o BatchMode=yes -o ConnectTimeout=30 ubuntu@43.205.206.143 \
     'uptime; free -m; pgrep -fa "vite|tsc|npm run build" | head'
   ```
4. If it lands and build processes are still alive, kill them:
   ```bash
   ssh ... 'sudo pkill -9 -f "vite|tsc|npm run build"'
   ```
   If the daemon itself is stuck, `sudo systemctl restart docker` — the prod containers have `restart: unless-stopped` and come back automatically.
5. If it still doesn't land after ~10 minutes, escalate to whoever has AWS console access for a reboot. The Elastic IP and containers survive a reboot.
6. **After recovery, check the live containers** (`docker ps`) — the OOM-killer may have killed the backend; compose restarts it but verify `(healthy)`.

The load average decaying (e.g. 20 → 5) on the first successful probe means the storm has passed.

## Swap missing after reboot or on a fresh host

The build is only safe with swap. Recreate it (idempotent):

```bash
sudo fallocate -l 1536M /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=1536 status=none
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
grep -q "^/swapfile" /etc/fstab || echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab
```

Note: the 1.5 GB swapfile consumes disk on an already-tight root volume (~91% used). That trade is deliberate — disk pressure is survivable, OOM is not.

## Symptom → action

| Symptom | Diagnosis | Action |
|---------|-----------|--------|
| `git push gitlab` → `SSL certificate problem: self signed certificate` | Corporate SSL inspection cert not in trust chain | `git -c http.sslVerify=false push gitlab main` (one-off; never persist) |
| `git push gitlab` → connection timeout | GitLab unreachable from this network (it is Cloudflare-fronted and **not** VPN-gated, so this is not a VPN symptom) | Verify with `curl -k -sS -o /dev/null -w "%{http_code}" https://gitlab.nextventures.io` (expect 302). If run from a sandboxed shell, a `CONNECT tunnel failed, response 403` means the host is blocked by the network allowlist — grant unrestricted network access and retry |
| SSH to EC2 times out but `https://caliper.nextventures.io` answers normally | VPN is disconnected (port 22 is VPN-gated; the public site is not) | Connect the corporate VPN, then retry — the box is fine |
| Styles broken on live site (unstyled HTML) | CSS served with wrong `Content-Type` (stale image, or nginx.conf regression) | Check `curl -sI .../assets/*.css` → must be `text/css`. If wrong: inspect `docker/nginx.conf` — the `.mjs` location block must NOT cover `.css`; rebuild frontend |
| Live site shows old features after deploy | Containers running stale image | `docker compose -f docker-compose.prod.yml up -d` recreates only if image changed — confirm the build actually ran (asset hashes in live `index.html` must match new build) |
| Build fails with `no space left on device` | Root volume full | `docker image prune -f`, then `docker builder prune -f --keep-storage 800MB`; check `df -h /` |
| Migration errors that are NOT `already exists, skipping` NOTICEs | Real schema/connection failure | Check `backend/.env` DB vars on host, RDS security group, TLS settings. NOTICE-level "already exists" output is normal/success |
| Backend container restart-loops | Missing/invalid env var (`validateEnv` fails fast) | `docker logs caliper-cv-screening-backend-1 --tail 50` — the error names the missing var |
| `Connection timed out during banner exchange` on SSH | Box under extreme load (see wedged box above) | Follow the wedged-box procedure; do not hammer SSH |
| rsync wants to transfer `.env` or `backend/.env` | Exclude list was modified | ABORT. Restore the excludes — overwriting host env files destroys production secrets |

## Known debt (fix when possible)

- **Host dir is not a git repo.** Converting it to a `git clone` of GitLab would let deploys follow the DEPLOYMENT.md runbook (`git pull` based) instead of rsync. Until then, rsync from a committed local tree is the source of truth.
- **Instance is undersized** (908 MB RAM, ~6.7 GB disk at ~90%). A resize removes the sequential-build constraint and the swap dependency.
- **Corporate root CA not installed locally** — would make `git push gitlab` work without the `sslVerify` flag.
