#!/usr/bin/env bash
# Deploy Caliper CV Screening to production EC2.
# Run from the repo root: bash .cursor/skills/caliper-ec2-deploy/scripts/deploy.sh [--skip-push] [--skip-migrate]
#
# Phases: preflight -> push (GitHub + GitLab) -> rsync -> sequential build -> migrate -> up -> verify
# Aborts on the first failure. Safe to re-run from scratch.

set -euo pipefail

# ---------- config ----------
HOST="ubuntu@43.205.206.143"
REMOTE_DIR="/home/ubuntu/caliper-cv-screening"
DOMAIN="https://caliper.nextventures.io"
COMPOSE="docker compose -f docker-compose.prod.yml"
MIN_FREE_DISK_MB=900

SKIP_PUSH=false
SKIP_MIGRATE=false
for arg in "$@"; do
  case "$arg" in
    --skip-push)    SKIP_PUSH=true ;;
    --skip-migrate) SKIP_MIGRATE=true ;;
    *) echo "unknown flag: $arg" >&2; exit 2 ;;
  esac
done

log()  { printf '\n\033[1;34m### %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31mFAIL: %s\033[0m\n' "$*" >&2; exit 1; }

# ---------- locate SSH key ----------
KEY=""
for candidate in "$HOME/.ssh/okr-ai-app.pem" "$HOME/Downloads/okr-ai-app.pem"; do
  [ -f "$candidate" ] && KEY="$candidate" && break
done
[ -n "$KEY" ] || fail "SSH key okr-ai-app.pem not found in ~/.ssh or ~/Downloads"
SSH=(ssh -i "$KEY" -o BatchMode=yes -o ConnectTimeout=15)

# ---------- phase 1: preflight ----------
log "Preflight: local tree"
[ -f docker-compose.prod.yml ] || fail "run from the repo root (docker-compose.prod.yml not found)"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  fail "uncommitted tracked changes — commit before deploying (server must match a git state)"
fi

log "Preflight: host reachability, swap, disk"
"${SSH[@]}" "$HOST" "
  set -e
  swapon --show | grep -q swapfile || { echo 'NO_SWAP'; exit 11; }
  free_mb=\$(df -m / | awk 'NR==2 {print \$4}')
  echo \"disk_free_mb=\$free_mb\"
  [ \"\$free_mb\" -ge $MIN_FREE_DISK_MB ] || { echo 'LOW_DISK'; exit 12; }
" || {
  code=$?
  [ "$code" -eq 11 ] && fail "swap missing on host — recreate it first (see RECOVERY.md), do NOT build without swap"
  [ "$code" -eq 12 ] && fail "less than ${MIN_FREE_DISK_MB}MB free on host — reclaim disk before building (see RECOVERY.md).
  Start with: docker builder prune -f --keep-storage 300MB
  If that frees too little, drop the guard: docker builder prune -f
  (a --keep-storage guard only releases cache ABOVE the retained size — with a 500MB guard only
   154MB of 636MB reclaimable was freed despite 0 active cache entries; dropping it freed the other 411MB)
  Still short? docker image prune -f; sudo apt-get clean"
  fail "cannot reach host over SSH (VPN? wedged box? see RECOVERY.md)"
}

# ---------- phase 2: push to both remotes ----------
if [ "$SKIP_PUSH" = false ]; then
  log "Push to GitHub (origin)"
  git push origin main
  log "Push to GitLab (corporate cert workaround, not persisted)"
  git -c http.sslVerify=false push gitlab main
else
  log "Skipping push (--skip-push)"
fi

# ---------- phase 3: rsync ----------
RSYNC_EXCLUDES=(
  --exclude='.git/' --exclude='node_modules/' --exclude='dist/'
  --exclude='.env' --exclude='.cursor/' --exclude='.DS_Store'
  --exclude='Guideline.pdf' --exclude='*.tsbuildinfo' --exclude='.tmp-*'
  --exclude='test-results/'
)

log "Rsync dry-run (guard: no env files may transfer)"
DRY=$(rsync -azn --itemize-changes "${RSYNC_EXCLUDES[@]}" \
  -e "ssh -i $KEY -o BatchMode=yes -o ConnectTimeout=15" \
  ./ "$HOST:$REMOTE_DIR/")
echo "$DRY"
if echo "$DRY" | grep -qE '(^|/)\.env$|backend/\.env$'; then
  fail "rsync would transfer an .env file — excludes are broken, ABORT"
fi

log "Rsync (real)"
rsync -az --itemize-changes "${RSYNC_EXCLUDES[@]}" \
  -e "ssh -i $KEY -o BatchMode=yes -o ConnectTimeout=15" \
  ./ "$HOST:$REMOTE_DIR/"

# ---------- phase 4: sequential build (NEVER parallel — 908MB RAM) ----------
log "Build backend (alone)"
"${SSH[@]}" "$HOST" "cd $REMOTE_DIR && docker image prune -f && $COMPOSE build backend"

log "Build frontend (alone)"
"${SSH[@]}" "$HOST" "cd $REMOTE_DIR && $COMPOSE build frontend"

# ---------- phase 5: migrate ----------
if [ "$SKIP_MIGRATE" = false ]; then
  log "Migrate (idempotent — 'already exists, skipping' NOTICEs are normal)"
  "${SSH[@]}" "$HOST" "cd $REMOTE_DIR && $COMPOSE run --rm --no-deps backend node migrate.js"
else
  log "Skipping migrate (--skip-migrate)"
fi

# ---------- phase 6: recreate containers ----------
log "Recreate containers"
"${SSH[@]}" "$HOST" "cd $REMOTE_DIR && $COMPOSE up -d && sleep 8 && $COMPOSE ps"

log "Health gate: both containers must be healthy"
"${SSH[@]}" "$HOST" "cd $REMOTE_DIR && $COMPOSE ps | grep -c '(healthy)'" | grep -q '^2$' \
  || fail "containers not healthy — check: docker logs caliper-cv-screening-backend-1 --tail 50"

# ---------- phase 7: verify ----------
log "Verify: container-level CSS MIME type + backend health"
"${SSH[@]}" "$HOST" '
  set -e
  CSS=$(curl -s http://127.0.0.1:8080/ | grep -oE "/assets/[^\"]+\.css" | head -1)
  [ -n "$CSS" ] || { echo "no CSS ref in index.html"; exit 1; }
  TYPE=$(curl -sI "http://127.0.0.1:8080$CSS" | grep -i "^content-type" | tr -d "\r")
  echo "container css: $CSS -> $TYPE"
  echo "$TYPE" | grep -qi "text/css" || { echo "WRONG CSS MIME TYPE"; exit 1; }
  curl -s http://127.0.0.1:3001/health | grep -q "\"status\":\"ok\"" || { echo "backend unhealthy"; exit 1; }
' || fail "container-level verification failed (see output above)"

log "Verify: public domain"
ROOT_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$DOMAIN/")
[ "$ROOT_CODE" = "200" ] || fail "public root returned $ROOT_CODE"
PUB_CSS=$(curl -s --max-time 20 "$DOMAIN/" | grep -oE '/assets/[^"]+\.css' | head -1)
[ -n "$PUB_CSS" ] || fail "no CSS reference in public index.html"
PUB_TYPE=$(curl -sI --max-time 20 "$DOMAIN$PUB_CSS" | grep -i '^content-type' | tr -d '\r')
echo "public css: $PUB_CSS -> $PUB_TYPE"
echo "$PUB_TYPE" | grep -qi 'text/css' || fail "public CSS has wrong Content-Type: $PUB_TYPE"
curl -s --max-time 20 "$DOMAIN/health" | grep -q '"status":"ok"' || fail "public /health failed"

log "Verify: served assets are fresh (match the new build)"
CONTAINER_CSS=$("${SSH[@]}" "$HOST" 'curl -s http://127.0.0.1:8080/ | grep -oE "/assets/[^\"]+\.css" | head -1')
[ "$CONTAINER_CSS" = "$PUB_CSS" ] || fail "public serves $PUB_CSS but container serves $CONTAINER_CSS — stale cache/proxy in between"

printf '\n\033[1;32mDEPLOY OK\033[0m  %s  (commit %s)\n' "$DOMAIN" "$(git rev-parse --short HEAD)"

# ---------- phase 8: post-deploy cache prune (best-effort housekeeping) ----------
# A single deploy regrows the build cache by ~500-900MB, so without this the box drifts
# back toward full and the next run trips the preflight gate. This deliberately runs AFTER
# the DEPLOY OK line: the deploy is already verified, so a prune failure must never delay,
# suppress, or downgrade the success signal. The `|| echo` guard keeps a non-zero exit from
# aborting the script under `set -e`.
log "Post-deploy: cap build cache growth (keeps 300MB so the next build stays warm)"
"${SSH[@]}" "$HOST" "
  docker builder prune -f --keep-storage 300MB 2>&1 | tail -1
  df -h /
" || echo "post-deploy prune failed — deploy is still OK; reclaim disk manually before the next run"
