import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOKEN_SECRET = process.env.NP_TOKEN_SECRET || 'npsuremdm-enterprise-dev-secret-2026';

export function nowTs() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function signToken(payloadObj) {
  const data = Buffer.from(JSON.stringify({ ...payloadObj, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function getAuthUser(req) {
  const hdr = req.headers.authorization || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : '';
  const claims = verifyToken(token);
  if (!claims?.id) return null;
  const user = db.prepare('SELECT id, email, name, role, scope, tenant_id, mfa_enabled, status, last_login FROM users WHERE id = ?').get(claims.id);
  if (!user || user.status !== 'Active') return null;
  return {
    ...user,
    mfa_enabled: Boolean(user.mfa_enabled),
  };
}

export function requireAuth(req, res, next) {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  req.user = user;
  next();
}

export function getBaseDomain() {
  return String(process.env.BASE_DOMAIN || 'kritva.com').toLowerCase().trim();
}

export function getCustomerHostPrefix() {
  return String(process.env.CUSTOMER_HOST_PREFIX || '').toLowerCase().trim();
}

export function getPortalScheme() {
  return String(process.env.PORTAL_SCHEME || 'http').toLowerCase().trim();
}

export function buildTenantPublicUrl(slug, reqHost = '') {
  const h = String(reqHost || '').split(':')[0].toLowerCase().trim();
  if (h.endsWith('.74-225-248-198.sslip.io')) {
    const prefix = h.startsWith('stage') ? 'stage' : '';
    return `https://${prefix}${slug}.74-225-248-198.sslip.io`;
  }
  const base = getBaseDomain();
  const prefix = getCustomerHostPrefix();
  const scheme = getPortalScheme();
  const port = process.env.CUSTOMER_PUBLIC_PORT ? `:${process.env.CUSTOMER_PUBLIC_PORT}` : '';
  return `${scheme}://${prefix}${slug}.${base}${port}`;
}

export function enrichTenant(t, reqHost = '') {
  const lic = db.prepare('SELECT * FROM tenant_licenses WHERE tenant_id = ?').get(t.id) || {};
  const devStats = db.prepare(`
    SELECT
      COUNT(*) AS device_used,
      SUM(CASE WHEN agent_online = 1 THEN 1 ELSE 0 END) AS online_count,
      SUM(CASE WHEN mdm_channel_ok = 0 OR orphaned_guid_count > 0 THEN 1 ELSE 0 END) AS mdm_issue_count
    FROM devices WHERE tenant_id = ?
  `).get(t.id);
  const adminUsed = db.prepare("SELECT COUNT(*) AS c FROM users WHERE tenant_id = ? AND scope = 'customer'").get(t.id).c;
  const resolvedUrl = buildTenantPublicUrl(t.slug, reqHost);

  return {
    ...t,
    local_url: resolvedUrl,
    prod_url: resolvedUrl,
    license: {
      device_limit: lic.device_limit ?? 0,
      device_used: devStats.device_used || 0,
      online_count: devStats.online_count || 0,
      mdm_issue_count: devStats.mdm_issue_count || 0,
      idp_limit: lic.idp_limit ?? 0,
      idp_used: lic.idp_used ?? 0,
      admin_seat_limit: lic.admin_seat_limit ?? 5,
      admin_seat_used: adminUsed || 1,
      valid_from: lic.valid_from || '',
      valid_until: lic.valid_until || '',
      modules: JSON.parse(lic.modules_json || '[]'),
    },
  };
}

export function serveSpaWithBoot(portalMode, slugResolver) {
  const distDir = path.join(__dirname, '..', 'dist');
  const indexPath = path.join(distDir, 'index.html');
  return (req, res) => {
    if (!fs.existsSync(indexPath)) {
      return res.status(503).send('Frontend build not found. Run npm run build.');
    }
    const html = fs.readFileSync(indexPath, 'utf8');
    const resolvedSlug = slugResolver ? slugResolver(req) : '';
    const bootScript = `<script>window.__NP_PORTAL__=${JSON.stringify(portalMode)};window.__NP_HOST_SLUG__=${JSON.stringify(resolvedSlug)};</script>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html.replace('</head>', `${bootScript}</head>`));
  };
}
