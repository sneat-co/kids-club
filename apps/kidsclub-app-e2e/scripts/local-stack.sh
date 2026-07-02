#!/usr/bin/env bash
#
# Real-stack local harness for the Kids Club Playwright journey e2e
# (apps/kidsclub-app-e2e/src/journey.spec.ts). Boots:
#
#   - Firebase Auth (127.0.0.1:9099) + Firestore (127.0.0.1:8080) emulators,
#     project `demo-local-sneat-app` — the exact project/ports @sneat/app's
#     emulatorEnvironmentConfig auto-selects on localhost (see
#     node_modules/@sneat/app .../environments/environment.base.js).
#   - sneat-go on :4300, wired with the kidsclub extension.
#
# CRITICAL: the kidsclub extension (`/v0/api4kidsclub/*`) is only registered
# in sneat-go's sneatmain.Main on branch `feat/kidsclub-extension`
# (sneat-co/sneat-go#714, unmerged) — NOT on whatever branch is currently
# checked out at ../sneat-go (which may carry unrelated uncommitted work of
# its own). This script never touches that checkout directly: it creates (or
# reuses) a git WORKTREE at tmp/sneat-go-e2e checked out to
# feat/kidsclub-extension, and builds/runs sneat-go from there.
#
# Usage:
#   apps/kidsclub-app-e2e/scripts/local-stack.sh
#     Boots the stack, runs `pnpm exec nx e2e kidsclub-app-e2e`, tears the
#     stack down (emulators + sneat-go; the git worktree too, unless
#     KEEP_WORKTREE=1), and exits with the e2e run's exit code.
#
#   BOOT_ONLY=1 apps/kidsclub-app-e2e/scripts/local-stack.sh
#     Boots the stack and blocks (Ctrl-C to tear down) instead of running the
#     e2e — useful for `nx e2e kidsclub-app-e2e --ui` / manual iteration in
#     another terminal against the same running stack.
#
# Env overrides:
#   SNEAT_GO_DIR     sneat-go checkout to branch the worktree from
#                    (default: ../sneat-go, i.e. a sibling of this repo)
#   KEEP_WORKTREE=1  skip `git worktree remove` on exit (faster repeat runs —
#                    rerun the script and it reuses the existing worktree)
#   BOOT_ONLY=1      see above
#
# Prereqs: `firebase` CLI on PATH, Go toolchain, and — because
# github.com/sneat-co/kids-club is a PRIVATE module that the kidsclub
# extension's go.mod depends on — a git credential helper that can fetch it
# over HTTPS (e.g. `gh auth setup-git`, once, with a token that has `repo`
# scope on sneat-co/kids-club).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT_PATH="$SCRIPT_DIR/$(basename "${BASH_SOURCE[0]}")"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

PROJECT_ID="demo-local-sneat-app"
AUTH_PORT="${AUTH_PORT:-9099}"
FIRESTORE_PORT="${FIRESTORE_PORT:-8080}"
API_PORT="${API_PORT:-4300}"
SNEAT_GO_SRC="${SNEAT_GO_DIR:-$REPO_ROOT/../sneat-go}"
WORKTREE_DIR="$REPO_ROOT/tmp/sneat-go-e2e"
BRANCH="feat/kidsclub-extension"
BIN_PATH="$REPO_ROOT/tmp/sneat-go-e2e-bin"

log() { echo "[local-stack] $*" >&2; }

# --- inner mode: runs INSIDE `firebase emulators:exec`, i.e. the emulators
# are already up. Starts sneat-go, waits for it, then runs (or, if
# BOOT_ONLY, just holds open) the e2e. ---
if [[ "${1:-}" == "--inner" ]]; then
  log "starting sneat-go on :$API_PORT ..."
  GOOGLE_CLOUD_PROJECT="$PROJECT_ID" \
    FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:$AUTH_PORT" \
    FIRESTORE_EMULATOR_HOST="127.0.0.1:$FIRESTORE_PORT" \
    PORT="$API_PORT" \
    "$BIN_PATH" &
  sneat_go_pid=$!

  cleanup_inner() {
    kill "$sneat_go_pid" 2>/dev/null || true
    wait "$sneat_go_pid" 2>/dev/null || true
  }
  trap cleanup_inner EXIT INT TERM

  log "waiting for sneat-go health-check ..."
  healthy=""
  for _ in $(seq 1 60); do
    if curl -fsS "http://localhost:$API_PORT/health-check" >/dev/null 2>&1; then
      healthy=1
      break
    fi
    sleep 1
  done
  if [[ -z "$healthy" ]]; then
    log "sneat-go did not become healthy within 60s"
    exit 1
  fi
  log "sneat-go is up."

  if [[ "${BOOT_ONLY:-}" == "1" ]]; then
    log "BOOT_ONLY=1 — stack is up (auth:$AUTH_PORT, firestore:$FIRESTORE_PORT, sneat-go:$API_PORT)."
    log "Run e.g. 'pnpm exec nx e2e kidsclub-app-e2e' in another terminal. Ctrl-C here to tear down."
    wait "$sneat_go_pid"
    exit 0
  fi

  cd "$REPO_ROOT"
  set +e
  pnpm exec nx e2e kidsclub-app-e2e
  e2e_status=$?
  set -e
  exit "$e2e_status"
fi

# --- outer mode: prepare the sneat-go worktree + binary, then hand off to
# `firebase emulators:exec`, which owns the emulators' lifecycle (starts them,
# runs the wrapped command, tears them down after — including on failure). ---

if [[ ! -e "$SNEAT_GO_SRC/.git" ]]; then
  log "sneat-go checkout not found at $SNEAT_GO_SRC (set SNEAT_GO_DIR=...)."
  exit 1
fi

if [[ ! -d "$WORKTREE_DIR" ]]; then
  log "creating sneat-go worktree at $WORKTREE_DIR ($BRANCH) ..."
  git -C "$SNEAT_GO_SRC" worktree add "$WORKTREE_DIR" "$BRANCH"
else
  log "reusing existing worktree at $WORKTREE_DIR"
fi

# TEMP local replace, e2e-only, never committed: sneat-go's go.mod (on
# feat/kidsclub-extension) pins github.com/sneat-co/kids-club/backend to a
# published commit that predates a real bug fix in this repo (dalgo's
# Record.Data() panics on a bare NewRecordWithData() record passed straight
# to tx.Set() — dalgoClubStore/dalgoRegistrationStore.Create() now call
# .SetError(nil) first; see backend/kidsclub/{club_store_dalgo,
# registration_store_dalgo}.go). Point the worktree at this checkout instead
# of the stale pin so the e2e exercises the real, fixed code. Remove this
# once the sneat-go pin is bumped past the fix (`go get -u
# github.com/sneat-co/kids-club/backend` there once a new commit is
# published).
(cd "$WORKTREE_DIR" && go mod edit -replace "github.com/sneat-co/kids-club/backend=$REPO_ROOT/backend")

log "building sneat-go (GOPRIVATE=github.com/sneat-co/kids-club for the private kidsclub backend module) ..."
(cd "$WORKTREE_DIR" && GOPRIVATE=github.com/sneat-co/kids-club go build -o "$BIN_PATH" .)

log "starting emulators (auth:$AUTH_PORT, firestore:$FIRESTORE_PORT, project=$PROJECT_ID) and handing off ..."
cd "$REPO_ROOT"
set +e
firebase emulators:exec \
  --project "$PROJECT_ID" \
  --only auth,firestore \
  "'$SCRIPT_PATH' --inner"
status=$?
set -e

if [[ "${KEEP_WORKTREE:-}" != "1" ]]; then
  log "removing sneat-go worktree ..."
  git -C "$SNEAT_GO_SRC" worktree remove "$WORKTREE_DIR" --force || true
fi

exit "$status"
