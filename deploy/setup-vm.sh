#!/usr/bin/env bash
# One-time bootstrap script for Ubuntu 24.04 Azure VM (npmdm prod + stage blue-green)
set -euo pipefail

echo "=== 1. System packages ==="
sudo apt-get update -y
sudo apt-get install -y curl gnupg ca-certificates debian-keyring debian-archive-keyring apt-transport-https jq

echo "=== 2. Install Node.js 24 LTS (required for node:sqlite) ==="
if ! node -v 2>/dev/null | grep -q '^v24\.'; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node -v
npm -v

echo "=== 3. Install PM2 globally ==="
if ! command -v pm2 >/dev/null 2>&1; then
  sudo npm install -g pm2
fi
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u "$USER" --hp "$HOME" >/dev/null 2>&1 || true

echo "=== 4. Install Caddy 2 (auto HTTPS reverse proxy) ==="
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg --yes
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y caddy
fi

echo "=== 5. Install Mono C# compiler (for live Windows Agent .exe build on Linux) ==="
if ! command -v mcs >/dev/null 2>&1; then
  sudo apt-get install -y mono-devel || echo "WARN: mono-devel unavailable; Windows .exe build will need prebuilt binary."
fi

echo "=== 6. Create /opt/npmdm directory layout ==="
sudo mkdir -p /opt/npmdm/bin /opt/npmdm/releases/prod /opt/npmdm/releases/stage /opt/npmdm/shared/prod/data/packages /opt/npmdm/shared/stage/data/packages
sudo chown -R "$USER:$USER" /opt/npmdm

echo "=== 7. Configure Caddy sites include ==="
sudo mkdir -p /etc/caddy/sites
sudo tee /etc/caddy/Caddyfile >/dev/null <<'EOF'
{
  email admin@kritva.com
}

import /etc/caddy/sites/*.caddy
EOF

echo "=== 8. Seed initial placeholder Caddy site files (if empty) ==="
if [[ ! -f /etc/caddy/sites/prod.caddy ]]; then
  sudo tee /etc/caddy/sites/prod.caddy >/dev/null <<'EOF'
npadmin.kritva.com, npadmin.74-225-248-198.sslip.io {
  respond "npmdm Prod initializing..." 503
}
mpa.kritva.com, mpa.74-225-248-198.sslip.io, np.74-225-248-198.sslip.io {
  respond "npmdm Prod initializing..." 503
}
EOF
fi

if [[ ! -f /etc/caddy/sites/stage.caddy ]]; then
  sudo tee /etc/caddy/sites/stage.caddy >/dev/null <<'EOF'
stagenpadmin.kritva.com, stagenpadmin.74-225-248-198.sslip.io {
  respond "npmdm Stage initializing..." 503
}
stagempa.kritva.com, stagempa.74-225-248-198.sslip.io, stagenp.74-225-248-198.sslip.io {
  respond "npmdm Stage initializing..." 503
}
EOF
fi

sudo systemctl enable caddy
sudo systemctl restart caddy || true

echo "=== 9. Create clean .env files (SKIP_DEMO_SEED=true — zero demo data!) ==="
if [[ ! -f /opt/npmdm/shared/prod/.env ]]; then
  PROD_SECRET="$(openssl rand -hex 32)"
  cat > /opt/npmdm/shared/prod/.env <<EOF
NODE_ENV=production
APP_ENV=prod
SKIP_DEMO_SEED=true
SUPER_ADMIN_EMAIL=admin@npsuremdm.io
SUPER_ADMIN_PASSWORD=NpAdmin@2026
NP_TOKEN_SECRET=${PROD_SECRET}
ADMIN_HOST=npadmin.kritva.com
BASE_DOMAIN=kritva.com
CUSTOMER_HOST_PREFIX=
PORTAL_SCHEME=https
EOF
  chmod 600 /opt/npmdm/shared/prod/.env
fi

if [[ ! -f /opt/npmdm/shared/stage/.env ]]; then
  STAGE_SECRET="$(openssl rand -hex 32)"
  cat > /opt/npmdm/shared/stage/.env <<EOF
NODE_ENV=production
APP_ENV=stage
SKIP_DEMO_SEED=true
SUPER_ADMIN_EMAIL=admin@npsuremdm.io
SUPER_ADMIN_PASSWORD=NpAdmin@2026
NP_TOKEN_SECRET=${STAGE_SECRET}
ADMIN_HOST=stagenpadmin.kritva.com
BASE_DOMAIN=kritva.com
CUSTOMER_HOST_PREFIX=stage
PORTAL_SCHEME=https
EOF
  chmod 600 /opt/npmdm/shared/stage/.env
fi

echo "=== BOOTSTRAP COMPLETE ==="
