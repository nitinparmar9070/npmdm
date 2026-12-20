#!/usr/bin/env bash
# Zero-downtime Blue-Green deployment for npsuremdm (prod / stage)
set -euo pipefail

ENV_NAME="${1:-}"
TARBALL="${2:-}"
RELEASE_TAG="${3:-$(date +%Y%m%d%H%M%S)}"

if [[ "$ENV_NAME" != "prod" && "$ENV_NAME" != "stage" ]]; then
  echo "Usage: blue-green-deploy.sh <prod|stage> <tarball-path> [release-tag]"
  exit 1
fi
if [[ ! -f "$TARBALL" ]]; then
  echo "ERROR: Tarball not found at $TARBALL"
  exit 1
fi

BASE_DIR="/opt/npmdm"
SHARED_DIR="$BASE_DIR/shared/$ENV_NAME"
RELEASES_DIR="$BASE_DIR/releases/$ENV_NAME"
RELEASE_DIR="$RELEASES_DIR/$RELEASE_TAG"
ENV_FILE="$SHARED_DIR/.env"
SLOT_FILE="$SHARED_DIR/active_slot"

if [[ "$ENV_NAME" == "prod" ]]; then
  BLUE_ADMIN=4201; BLUE_CUST=4101
  GREEN_ADMIN=4202; GREEN_CUST=4102
else
  BLUE_ADMIN=5201; BLUE_CUST=5101
  GREEN_ADMIN=5202; GREEN_CUST=5102
fi

mkdir -p "$SHARED_DIR/data/packages" "$RELEASES_DIR"

CURRENT_SLOT="none"
if [[ -f "$SLOT_FILE" ]]; then
  CURRENT_SLOT="$(cat "$SLOT_FILE" | tr -d '[:space:]')"
fi

if [[ "$CURRENT_SLOT" == "blue" ]]; then
  TARGET_SLOT="green"
  TARGET_ADMIN="$GREEN_ADMIN"
  TARGET_CUST="$GREEN_CUST"
  OLD_APP="npmdm-${ENV_NAME}-blue"
else
  TARGET_SLOT="blue"
  TARGET_ADMIN="$BLUE_ADMIN"
  TARGET_CUST="$BLUE_CUST"
  OLD_APP="npmdm-${ENV_NAME}-green"
fi

NEW_APP="npmdm-${ENV_NAME}-${TARGET_SLOT}"
echo "=== [$ENV_NAME] Blue-Green Deploy: current=$CURRENT_SLOT -> target=$TARGET_SLOT (admin:$TARGET_ADMIN cust:$TARGET_CUST) ==="

# 1. Extract release cleanly
rm -rf "$RELEASE_DIR"
mkdir -p "$RELEASE_DIR"
tar -xzf "$TARBALL" -C "$RELEASE_DIR"
rm -f "$TARBALL"

# 2. Link persistent data directory outside release tree
rm -rf "$RELEASE_DIR/data"
ln -sfn "$SHARED_DIR/data" "$RELEASE_DIR/data"

# 3. Install production dependencies
cd "$RELEASE_DIR"
npm ci --omit=dev --no-audit --no-fund

# 4. Start target slot under PM2 with shared env + slot ports
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

export ADMIN_PORT="$TARGET_ADMIN"
export CUSTOMER_PORT="$TARGET_CUST"
export BIND_HOST="127.0.0.1"
export DATA_DIR="$SHARED_DIR/data"

pm2 delete "$NEW_APP" >/dev/null 2>&1 || true
pm2 start "$RELEASE_DIR/server/index.js" --name "$NEW_APP" --cwd "$RELEASE_DIR" --update-env --time

# 5. Strict health-check gate before switching live traffic
OK=0
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${TARGET_ADMIN}/api/health" >/dev/null 2>&1 && \
     curl -fsS "http://127.0.0.1:${TARGET_CUST}/api/health" >/dev/null 2>&1; then
    OK=1
    break
  fi
  sleep 1
done

if [[ "$OK" -ne 1 ]]; then
  echo "ERROR: Health check FAILED for $NEW_APP! Keeping $CURRENT_SLOT live."
  pm2 logs "$NEW_APP" --lines 30 --nostream || true
  pm2 delete "$NEW_APP" >/dev/null 2>&1 || true
  exit 1
fi
echo "Health check PASSED for $NEW_APP."

# 6. Persist this env's active ports so Caddyfile always routes both prod & stage correctly
echo "$TARGET_ADMIN" > "$SHARED_DIR/active_admin_port"
echo "$TARGET_CUST" > "$SHARED_DIR/active_cust_port"
echo "$TARGET_SLOT" > "$SLOT_FILE"
ln -sfn "$RELEASE_DIR" "$SHARED_DIR/current"

PROD_ADMIN="$(cat "$BASE_DIR/shared/prod/active_admin_port" 2>/dev/null || echo 4201)"
PROD_CUST="$(cat "$BASE_DIR/shared/prod/active_cust_port" 2>/dev/null || echo 4101)"
STAGE_ADMIN="$(cat "$BASE_DIR/shared/stage/active_admin_port" 2>/dev/null || echo 5201)"
STAGE_CUST="$(cat "$BASE_DIR/shared/stage/active_cust_port" 2>/dev/null || echo 5101)"

TMP_CF="/tmp/Caddyfile.new"
cat > "$TMP_CF" <<EOF
{
  email admin@kritva.com
  on_demand_tls {
    ask http://127.0.0.1:${PROD_CUST}/api/public/tls-allow
  }
}

npadmin.kritva.com, npadmin.74-225-248-198.sslip.io {
  encode zstd gzip
  reverse_proxy 127.0.0.1:${PROD_ADMIN}
}

stagenpadmin.kritva.com, stagenpadmin.74-225-248-198.sslip.io {
  encode zstd gzip
  reverse_proxy 127.0.0.1:${STAGE_ADMIN}
}

mpa.kritva.com, mpa.74-225-248-198.sslip.io, np.74-225-248-198.sslip.io {
  encode zstd gzip
  reverse_proxy 127.0.0.1:${PROD_CUST}
}

stagempa.kritva.com, stagempa.74-225-248-198.sslip.io, stagenp.74-225-248-198.sslip.io {
  encode zstd gzip
  reverse_proxy 127.0.0.1:${STAGE_CUST}
}

https:// {
  tls {
    on_demand
  }
  encode zstd gzip
  @is_stage header_regexp Host ^stage[a-z0-9-]+\.(74-225-248-198\.sslip\.io|kritva\.com)$
  reverse_proxy @is_stage 127.0.0.1:${STAGE_CUST}
  reverse_proxy 127.0.0.1:${PROD_CUST}
}
EOF

sudo install -m 644 "$TMP_CF" /etc/caddy/Caddyfile
rm -f "$TMP_CF"

sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy

# 7. Stop previous slot & save PM2 list
if [[ "$CURRENT_SLOT" != "none" ]]; then
  echo "Stopping previous slot: $OLD_APP"
  pm2 delete "$OLD_APP" >/dev/null 2>&1 || true
fi
pm2 save >/dev/null 2>&1 || true

# 8. Keep last 4 releases for instant rollback
ls -1dt "$RELEASES_DIR"/* 2>/dev/null | tail -n +5 | xargs -r rm -rf || true

echo "=== [$ENV_NAME] DEPLOY COMPLETE! Active slot is now: $TARGET_SLOT ==="
