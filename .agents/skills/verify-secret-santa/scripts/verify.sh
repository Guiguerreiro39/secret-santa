#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../../.." && pwd)"

RUN_DIR="${REPO_ROOT}/.verification/run"
PID_DIR="${RUN_DIR}/pids"
LOG_DIR="${RUN_DIR}/logs"
STATE_FILE="${RUN_DIR}/state.env"
EVIDENCE_ROOT="${REPO_ROOT}/.verification/evidence"

WEB_PORT="${WEB_PORT:-3000}"
API_PORT="${API_PORT:-9999}"
WORKER_METRICS_PORT="${WORKER_METRICS_PORT:-9091}"
MAILPIT_SMTP_PORT="${MAILPIT_SMTP_PORT:-1025}"
MAILPIT_HTTP_PORT="${MAILPIT_HTTP_PORT:-8025}"

POSTGRES_USER="${POSTGRES_USER:-santa}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-santa}"
POSTGRES_DB="${POSTGRES_DB:-secret_santa}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
REDIS_PORT="${REDIS_PORT:-6379}"

DATABASE_URL="${DATABASE_URL:-postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:${POSTGRES_PORT}/${POSTGRES_DB}}"
REDIS_URL="${REDIS_URL:-redis://localhost:${REDIS_PORT}}"
APP_SECRET="${APP_SECRET:-verify-secret-santa-local-production-key-32chars}"
APP_PUBLIC_URL="http://localhost:${WEB_PORT}"

OWNED_RUN=0
ALL_CLEANUP_INFRA_FLAG=""

usage() {
  cat <<'EOF'
Usage: verify.sh <command> [options]

Commands:
  launch [--skip-build]          Start Postgres/Redis/Mailpit, migrate DB, boot built API + Worker + Web SSR
  doctor                         Read-only health, readiness, OpenAPI, SSR, and Mailpit verification
  drive                          Run doctor, HTTP probes, bounded model check, and Playwright E2E with evidence capture
  cleanup [--keep-infra|--stop-infra]  Stop launched PIDs and remove scratch run dir (preserves .verification/evidence/)
  all [--skip-build] [--keep-infra|--stop-infra]  Run launch -> doctor -> drive -> cleanup (with safe EXIT trap)
EOF
}

log() {
  printf '[verify-secret-santa] %s\n' "$*"
}

fail() {
  printf '[verify-secret-santa] ERROR: %s\n' "$*" >&2
  exit 1
}

is_port_listening() {
  local port="$1"
  node -e '
    const net = require("node:net");
    const port = Number(process.argv[1]);
    const checkHost = (host) =>
      new Promise((resolve) => {
        const socket = net.connect({ host, port });
        socket.setTimeout(1000);
        const finish = (open) => {
          socket.destroy();
          resolve(open);
        };
        socket.once("connect", () => finish(true));
        socket.once("timeout", () => finish(false));
        socket.once("error", () => finish(false));
      });
    Promise.all([checkHost("127.0.0.1"), checkHost("::1")]).then((results) => {
      process.exit(results.some(Boolean) ? 0 : 1);
    });
  ' "$port" >/dev/null 2>&1
}

pid_is_alive() {
  local pid="$1"
  kill -0 "$pid" 2>/dev/null
}

wait_for_http_200() {
  local name="$1"
  local url="$2"
  local timeout_s="${3:-45}"
  local watch_pid="${4:-}"
  local elapsed=0

  while (( elapsed < timeout_s )); do
    if [[ -n "$watch_pid" ]] && ! pid_is_alive "$watch_pid"; then
      fail "${name} process (PID ${watch_pid}) exited before becoming ready. Check logs in ${LOG_DIR}."
    fi
    if curl -fsS --max-time 2 "$url" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done

  fail "Timed out after ${timeout_s}s waiting for ${name} at ${url}"
}

stop_pid_file() {
  local name="$1"
  local pid_file="${PID_DIR}/${name}.pid"
  if [[ ! -f "$pid_file" ]]; then
    return 0
  fi

  local pid
  pid="$(cat "$pid_file")"
  if [[ -n "$pid" ]] && pid_is_alive "$pid"; then
    log "Stopping ${name} (PID ${pid})..."
    kill -TERM "$pid" 2>/dev/null || true
    local waited=0
    while pid_is_alive "$pid" && (( waited < 20 )); do
      sleep 0.25
      waited=$((waited + 1))
    done
    if pid_is_alive "$pid"; then
      log "Force-stopping ${name} (PID ${pid})..."
      kill -KILL "$pid" 2>/dev/null || true
    fi
  fi
  rm -f "$pid_file"
}

load_state_if_present() {
  if [[ -f "$STATE_FILE" ]]; then
    # shellcheck disable=SC1090
    source "$STATE_FILE"
  fi
}

cleanup_owned_run() {
  if (( OWNED_RUN == 0 )); then
    return 0
  fi
  OWNED_RUN=0
  if [[ -n "$ALL_CLEANUP_INFRA_FLAG" ]]; then
    cmd_cleanup "$ALL_CLEANUP_INFRA_FLAG"
  else
    cmd_cleanup
  fi
}

cmd_launch() {
  local skip_build=0
  while (( $# > 0 )); do
    case "$1" in
      --skip-build) skip_build=1 ;;
      *) fail "Unknown launch option: $1" ;;
    esac
    shift
  done

  cd "$REPO_ROOT"

  if [[ -f "$STATE_FILE" ]]; then
    fail "A verification run state already exists at ${STATE_FILE}. Run 'verify.sh cleanup' first."
  fi

  for port_pair in "API:${API_PORT}" "Worker metrics:${WORKER_METRICS_PORT}" "Web:${WEB_PORT}"; do
    local label="${port_pair%%:*}"
    local port="${port_pair##*:}"
    if is_port_listening "$port"; then
      fail "${label} port ${port} is already in use. Refusing to double-drive an existing process. Stop it or override ports via env vars."
    fi
  done

  if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
    fail "Docker daemon is not running. Start Docker Desktop/Engine to run PostgreSQL 17, Redis, and Mailpit."
  fi

  local infra_started_by_us=0
  local running_infra
  running_infra="$(docker compose ps --status running --services 2>/dev/null || true)"
  if ! grep -qx 'postgres' <<<"$running_infra" || ! grep -qx 'redis' <<<"$running_infra" || ! grep -qx 'mailpit' <<<"$running_infra"; then
    infra_started_by_us=1
    log "Starting Docker Compose infra (postgres, redis, mailpit)..."
    docker compose up -d --wait postgres redis mailpit
  else
    log "Reusing healthy Docker Compose infra (postgres, redis, mailpit)."
  fi

  if (( skip_build == 0 )); then
    log "Building @secret-santa/api and @secret-santa/web..."
    pnpm build
  else
    [[ -f "${REPO_ROOT}/apps/api/dist/src/index.js" ]] || fail "Missing apps/api/dist/src/index.js (remove --skip-build)"
    [[ -f "${REPO_ROOT}/apps/api/dist/src/worker.js" ]] || fail "Missing apps/api/dist/src/worker.js (remove --skip-build)"
    [[ -f "${REPO_ROOT}/apps/web/dist/server/index.js" ]] || fail "Missing apps/web/dist/server/index.js (remove --skip-build)"
  fi

  local api_env=(
    "NODE_ENV=production"
    "DATABASE_URL=${DATABASE_URL}"
    "REDIS_URL=${REDIS_URL}"
    "APP_SECRET=${APP_SECRET}"
    "APP_PUBLIC_URL=${APP_PUBLIC_URL}"
    "EMAIL_PROVIDER=smtp"
    "SMTP_HOST=localhost"
    "SMTP_PORT=${MAILPIT_SMTP_PORT}"
    "SMTP_SECURE=false"
    "SMTP_FROM=Secret Santa <santa@northpole.local>"
  )

  mkdir -p "$PID_DIR" "$LOG_DIR"
  cat >"$STATE_FILE" <<EOF
WEB_PORT=${WEB_PORT}
API_PORT=${API_PORT}
WORKER_METRICS_PORT=${WORKER_METRICS_PORT}
MAILPIT_SMTP_PORT=${MAILPIT_SMTP_PORT}
MAILPIT_HTTP_PORT=${MAILPIT_HTTP_PORT}
INFRA_STARTED_BY_US=${infra_started_by_us}
EOF
  OWNED_RUN=1

  # If launch fails midway during direct invocation, tear down what we just started.
  local launch_succeeded=0
  trap 'if (( launch_succeeded == 0 )); then cleanup_owned_run; fi' ERR

  log "Applying PostgreSQL migrations..."
  env "${api_env[@]}" pnpm db:migrate

  log "Starting built API server on port ${API_PORT}..."
  (
    cd "${REPO_ROOT}/apps/api"
    exec env "${api_env[@]}" PORT="$API_PORT" WORKER_EMBEDDED="false" node ./dist/src/index.js
  ) >"${LOG_DIR}/api.log" 2>&1 &
  local api_pid=$!
  echo "$api_pid" >"${PID_DIR}/api.pid"

  log "Starting built BullMQ worker (metrics port ${WORKER_METRICS_PORT})..."
  (
    cd "${REPO_ROOT}/apps/api"
    exec env "${api_env[@]}" WORKER_METRICS_PORT="$WORKER_METRICS_PORT" node ./dist/src/worker.js
  ) >"${LOG_DIR}/worker.log" 2>&1 &
  local worker_pid=$!
  echo "$worker_pid" >"${PID_DIR}/worker.pid"

  log "Starting built Web SSR server on port ${WEB_PORT}..."
  (
    cd "${REPO_ROOT}/apps/web"
    exec env \
      NODE_ENV="production" \
      HOST="127.0.0.1" \
      PORT="$WEB_PORT" \
      API_INTERNAL_URL="http://127.0.0.1:${API_PORT}" \
      SSR_RENDER_BUDGET_MS="500" \
      node ./dist/server/index.js
  ) >"${LOG_DIR}/web.log" 2>&1 &
  local web_pid=$!
  echo "$web_pid" >"${PID_DIR}/web.pid"

  wait_for_http_200 "API /health" "http://127.0.0.1:${API_PORT}/health" 30 "$api_pid"
  wait_for_http_200 "API /ready" "http://127.0.0.1:${API_PORT}/ready" 30 "$api_pid"
  wait_for_http_200 "Worker /health" "http://127.0.0.1:${WORKER_METRICS_PORT}/health" 30 "$worker_pid"
  wait_for_http_200 "Web /health" "http://127.0.0.1:${WEB_PORT}/health" 30 "$web_pid"
  wait_for_http_200 "Mailpit API" "http://127.0.0.1:${MAILPIT_HTTP_PORT}/api/v1/messages" 30

  launch_succeeded=1
  trap - ERR
  log "All services ready: web=http://localhost:${WEB_PORT} api=http://localhost:${API_PORT} worker=http://localhost:${WORKER_METRICS_PORT} mailpit=http://localhost:${MAILPIT_HTTP_PORT}"
}

cmd_doctor() {
  load_state_if_present

  [[ -f "$STATE_FILE" ]] || fail "No active verification run found (${STATE_FILE} missing). Run 'verify.sh launch' first."

  for svc in api worker web; do
    local pf="${PID_DIR}/${svc}.pid"
    [[ -f "$pf" ]] || fail "Missing PID file for ${svc}: ${pf}"
    local pid
    pid="$(cat "$pf")"
    pid_is_alive "$pid" || fail "Process ${svc} (PID ${pid}) is not running. Check ${LOG_DIR}/${svc}.log."
  done

  local api_health api_ready worker_health web_health openapi_check ssr_html mailpit_check
  api_health="$(curl -fsS --max-time 5 "http://127.0.0.1:${API_PORT}/health")"
  api_ready="$(curl -fsS --max-time 5 "http://127.0.0.1:${API_PORT}/ready")"
  worker_health="$(curl -fsS --max-time 5 "http://127.0.0.1:${WORKER_METRICS_PORT}/health")"
  web_health="$(curl -fsS --max-time 5 "http://127.0.0.1:${WEB_PORT}/health")"
  mailpit_check="$(curl -fsS --max-time 5 "http://127.0.0.1:${MAILPIT_HTTP_PORT}/api/v1/messages?limit=1")"

  openapi_check="$(curl -fsS --max-time 5 "http://127.0.0.1:${API_PORT}/doc" | node -e '
    let raw = "";
    process.stdin.on("data", (chunk) => { raw += chunk; });
    process.stdin.on("end", () => {
      const doc = JSON.parse(raw);
      if (!doc.openapi || !doc.paths || !doc.paths["/api/v1/lists"]) {
        process.exit(1);
      }
      console.log(`openapi=${doc.openapi} paths=${Object.keys(doc.paths).length}`);
    });
  ')"

  ssr_html="$(curl -fsS --max-time 5 "http://localhost:${WEB_PORT}/")"
  grep -q "Family Secret Santa Workshop" <<<"$ssr_html" || fail "SSR landing page missing expected title/content"

  cat <<EOF
[verify-secret-santa] Doctor OK
  api_pid=$(cat "${PID_DIR}/api.pid") api_health=${api_health}
  api_ready=${api_ready}
  api_doc=${openapi_check}
  worker_pid=$(cat "${PID_DIR}/worker.pid") worker_health=${worker_health}
  web_pid=$(cat "${PID_DIR}/web.pid") web_health=${web_health} ssr_root=OK
  mailpit_ok=$(node -e 'const d = JSON.parse(process.argv[1]); console.log(`total_messages=${d.total ?? 0}`);' "$mailpit_check")
EOF
}

cmd_drive() {
  load_state_if_present
  cd "$REPO_ROOT"

  local run_id
  run_id="$(date -u +%Y%m%dT%H%M%SZ)"
  local evidence_dir="${EVIDENCE_ROOT}/${run_id}"
  mkdir -p "${evidence_dir}/screenshots"

  if [[ -f "$STATE_FILE" ]]; then
    printf 'LAST_EVIDENCE_DIR=%s\n' "$evidence_dir" >>"$STATE_FILE"
  fi

  log "Running doctor pre-flight..."
  cmd_doctor 2>&1 | tee "${evidence_dir}/probes.txt"

  log "Running bounded state-machine model check..."
  node --experimental-strip-types docs/models/secret-santa.tla.ts 2>&1 | tee "${evidence_dir}/model-check.txt"

  log "Running Playwright E2E suite against http://localhost:${WEB_PORT} and Mailpit http://localhost:${MAILPIT_HTTP_PORT}..."
  E2E_BASE_URL="http://localhost:${WEB_PORT}" \
  E2E_MAILPIT_URL="http://localhost:${MAILPIT_HTTP_PORT}" \
  E2E_EVIDENCE_DIR="${evidence_dir}/screenshots" \
  pnpm test:e2e 2>&1 | tee "${evidence_dir}/playwright.log"

  log "Verification drive passed! Evidence preserved at: ${evidence_dir}"
}

cmd_cleanup() {
  local infra_mode="auto"
  while (( $# > 0 )); do
    case "$1" in
      --keep-infra) infra_mode="keep" ;;
      --stop-infra) infra_mode="stop" ;;
      *) fail "Unknown cleanup option: $1" ;;
    esac
    shift
  done

  load_state_if_present

  stop_pid_file "web"
  stop_pid_file "worker"
  stop_pid_file "api"

  if [[ -d "$LOG_DIR" ]]; then
    local target_logs_dir="${LAST_EVIDENCE_DIR:-${EVIDENCE_ROOT}/last-run}/logs"
    mkdir -p "$target_logs_dir"
    cp -f "${LOG_DIR}/"*.log "$target_logs_dir/" 2>/dev/null || true
  fi

  rm -rf "$RUN_DIR"

  local should_stop_infra=0
  if [[ "$infra_mode" == "stop" ]]; then
    should_stop_infra=1
  elif [[ "$infra_mode" == "auto" && "${INFRA_STARTED_BY_US:-0}" == "1" ]]; then
    should_stop_infra=1
  fi

  if (( should_stop_infra == 1 )); then
    log "Stopping Docker Compose infra started for verification..."
    (cd "$REPO_ROOT" && docker compose stop postgres redis mailpit >/dev/null 2>&1 || true)
  fi

  log "Cleanup complete. Evidence directory untouched: ${EVIDENCE_ROOT}"
}

cmd_all() {
  local skip_build=0
  ALL_CLEANUP_INFRA_FLAG=""
  while (( $# > 0 )); do
    case "$1" in
      --skip-build) skip_build=1 ;;
      --keep-infra|--stop-infra) ALL_CLEANUP_INFRA_FLAG="$1" ;;
      *) fail "Unknown option: $1" ;;
    esac
    shift
  done

  trap cleanup_owned_run EXIT
  if (( skip_build == 1 )); then
    cmd_launch --skip-build
  else
    cmd_launch
  fi
  cmd_drive
}

main() {
  local command="${1:-}"
  if [[ -z "$command" ]]; then
    usage
    exit 1
  fi
  shift

  case "$command" in
    launch) cmd_launch "$@" ;;
    doctor) cmd_doctor "$@" ;;
    drive) cmd_drive "$@" ;;
    cleanup) cmd_cleanup "$@" ;;
    all) cmd_all "$@" ;;
    -h|--help|help) usage ;;
    *) fail "Unknown command: $command" ;;
  esac
}

main "$@"
