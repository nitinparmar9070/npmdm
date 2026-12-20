#!/usr/bin/env bash
# Instant rollback to previous release in /opt/npmdm/releases/<env>/
set -euo pipefail
ENV_NAME="${1:-}"
if [[ "$ENV_NAME" != "prod" && "$ENV_NAME" != "stage" ]]; then
  echo "Usage: rollback.sh <prod|stage>"
  exit 1
fi
PREV="$(ls -1dt /opt/npmdm/releases/${ENV_NAME}/* | sed -n '2p')"
if [[ -z "$PREV" ]]; then
  echo "No previous release found for $ENV_NAME"
  exit 1
fi
echo "Rolling back $ENV_NAME to $PREV ..."
TMP="/tmp/rollback-${ENV_NAME}.tar.gz"
tar -czf "$TMP" -C "$PREV" dist server package.json package-lock.json deploy
bash /opt/npmdm/bin/blue-green-deploy.sh "$ENV_NAME" "$TMP" "rollback-$(date +%Y%m%d%H%M%S)"
