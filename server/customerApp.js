import express from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initDb, hashPassword } from './db.js';
import { nowTs, signToken, requireAuth, enrichTenant, serveSpaWithBoot, buildTenantPublicUrl, getBaseDomain, getCustomerHostPrefix } from './shared.js';
import { buildWindowsAgentExe, buildWindowsProbeExe, buildLinuxDebBuffer, getServerLanIp } from './packager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
initDb();

export function resolveSlugFromReq(req) {
  const host = String(req.headers.host || '').split(':')[0].toLowerCase().trim();
  const baseDomain = getBaseDomain();
  const stagePrefix = getCustomerHostPrefix();
  const adminHosts = new Set([
    String(process.env.ADMIN_HOST || '').toLowerCase().trim(),
    `npadmin.${baseDomain}`,
    `stagenpadmin.${baseDomain}`,
    `admin.${baseDomain}`,
    'npadmin.74-225-248-198.sslip.io',
    'stagenpadmin.74-225-248-198.sslip.io',
  ].filter(Boolean));
  const finderHosts = new Set([
    'localhost',
    '127.0.0.1',
    baseDomain,
    `portal.${baseDomain}`,
    `stageportal.${baseDomain}`,
    'np.74-225-248-198.sslip.io',
    'stagenp.74-225-248-198.sslip.io',
  ]);
  if (adminHosts.has(host) || finderHosts.has(host)) return '';

  const suffixes = [`.${baseDomain}`, '.74-225-248-198.sslip.io', '.localhost', '.npsuremdm.io'];
  for (const sfx of suffixes) {
    if (host.endsWith(sfx)) {
      let sub = host.slice(0, -sfx.length);
      if (sub.includes('.')) sub = sub.split('.')[0];
      if (stagePrefix && sub.startsWith(stagePrefix) && sub.length > stagePrefix.length) {
        sub = sub.slice(stagePrefix.length);
      } else if (!stagePrefix && sub.startsWith('stage') && sub !== 'stage') {
        // prod host accidentally hit with stage prefix won't match
      }
      if (sub && sub !== 'www' && sub !== 'admin' && sub !== 'npadmin') return sub;
    }
  }
  const qSlug = String(req.query.slug || req.headers['x-tenant-slug'] || '').toLowerCase().trim();
  return qSlug || '';
}

function tcpProbe(ip, port, timeoutMs = 240) {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.on('connect', () => finish(true));
    sock.on('timeout', () => finish(false));
    sock.on('error', () => finish(false));
    sock.connect(port, ip);
  });
}

function parseIpRange(input) {
  const s = String(input || '').trim();
  const toInt = (ip) => ip.split('.').reduce((acc, o) => (acc << 8) + Number(o), 0) >>> 0;
  const toIp = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const isIpv4 = (ip) => /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split('.').every((x) => Number(x) >= 0 && Number(x) <= 255);

  if (s.includes('-')) {
    const [a, b] = s.split('-').map((x) => x.trim());
    if (isIpv4(a) && isIpv4(b)) {
      const start = toInt(a);
      const end = Math.min(start + 63, toInt(b));
      const ips = [];
      for (let i = start; i <= end; i += 1) ips.push(toIp(i));
      return ips;
    }
  }
  if (s.includes('/')) {
    const [base, maskStr] = s.split('/');
    const mask = Number(maskStr);
    if (isIpv4(base) && mask >= 24 && mask <= 32) {
      const baseInt = toInt(base);
      const hostBits = 32 - mask;
      const netInt = (baseInt & (~((1 << hostBits) - 1) >>> 0)) >>> 0;
      const total = Math.min(64, Math.max(1, (1 << hostBits) - 2));
      const ips = [];
      const startOffset = mask === 32 ? 0 : 1;
      for (let i = 0; i < total; i += 1) ips.push(toIp(netInt + startOffset + i));
      return ips;
    }
  }
  if (isIpv4(s)) return [s];
  return [];
}

function resolvePublicServerUrl(req) {
  const host = String(req.get('host') || '').trim();
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const hostNoPort = host.split(':')[0].toLowerCase();
  const baseDomain = getBaseDomain();
  const isCloudHost = hostNoPort.endsWith('.sslip.io') || hostNoPort.endsWith(`.${baseDomain}`) || hostNoPort === baseDomain;
  const proto = (process.env.PORTAL_SCHEME === 'https' && isCloudHost) || forwardedProto === 'https' || isCloudHost
    ? 'https'
    : (req.protocol || 'http');
  return `${proto}://${host}`;
}

function friendlyNameFromEmail(email, fallback) {
  const clean = String(email || '').trim();
  if (!clean.includes('@')) return fallback;
  const local = clean.split('@')[0].replace(/[._-]+/g, ' ').trim();
  if (!local) return fallback;
  return local.split(/\s+/).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
}

function syncEnrolledUserToIdp({ tenantId, email, displayName, osLoginFlag, ts }) {
  if (!email || !email.includes('@')) return false;
  const domain = email.split('@')[1].toLowerCase();
  const existingDom = db.prepare('SELECT id FROM idp_domains WHERE tenant_id = ? AND LOWER(domain) = LOWER(?)').get(tenantId, domain);
  if (!existingDom) {
    db.prepare('INSERT INTO idp_domains (tenant_id, domain, status, users_count, os_login_enabled) VALUES (?, ?, ?, ?, ?)')
      .run(tenantId, domain, 'Pending Verification', 0, osLoginFlag ? 1 : 0);
  } else if (osLoginFlag) {
    db.prepare('UPDATE idp_domains SET os_login_enabled = 1 WHERE id = ?').run(existingDom.id);
  }

  const existingUser = db.prepare('SELECT * FROM idp_users WHERE tenant_id = ? AND LOWER(username) = LOWER(?)').get(tenantId, email);
  if (existingUser) {
    const nextStatus = osLoginFlag && (existingUser.onboarding_status === 'Invite Sent' || existingUser.onboarding_status === 'Device Enrolled')
      ? 'OS Login Bound'
      : existingUser.onboarding_status;
    db.prepare("UPDATE idp_users SET onboarding_status = ?, account_status = 'Enabled' WHERE id = ?")
      .run(nextStatus, existingUser.id);
    return true;
  }

  const lic = db.prepare('SELECT idp_limit FROM tenant_licenses WHERE tenant_id = ?').get(tenantId);
  const usedLicensed = db.prepare('SELECT COUNT(*) AS c FROM idp_users WHERE tenant_id = ? AND licensed = 1').get(tenantId).c;
  const canLicense = lic ? usedLicensed < lic.idp_limit : true;
  const parts = String(displayName || friendlyNameFromEmail(email, 'Endpoint User')).trim().split(/\s+/);
  const firstName = parts[0] || 'User';
  const lastName = parts.slice(1).join(' ') || '';

  db.prepare('INSERT INTO idp_users (id, tenant_id, domain, username, first_name, last_name, user_code, phone, onboarding_status, passkey_status, account_status, mfa_enabled, licensed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(`iu-${crypto.randomBytes(3).toString('hex')}`, tenantId, domain, email.toLowerCase(), firstName, lastName, '-', '-', osLoginFlag ? 'OS Login Bound' : 'Device Enrolled', 'Not Registered', 'Enabled', 0, canLicense ? 1 : 0, ts);
  db.prepare('UPDATE idp_domains SET users_count = users_count + 1 WHERE tenant_id = ? AND LOWER(domain) = LOWER(?)').run(tenantId, domain);
  if (canLicense) {
    db.prepare('UPDATE tenant_licenses SET idp_used = (SELECT COUNT(*) FROM idp_users WHERE tenant_id = ? AND licensed = 1) WHERE tenant_id = ?').run(tenantId, tenantId);
  }
  return true;
}

export function createCustomerApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, portal: 'customer', port: 4100, timestamp: nowTs() });
  });

  // Caddy on-demand TLS authorization gate: ONLY issues certs for real tenants or configured hosts
  app.get('/api/public/tls-allow', (req, res) => {
    const domain = String(req.query.domain || '').toLowerCase().trim();
    if (!domain) return res.status(400).send('missing domain');
    const baseDomain = getBaseDomain();
    const allowedSuffixes = [`.${baseDomain}`, '.74-225-248-198.sslip.io'];
    const suffix = allowedSuffixes.find((s) => domain.endsWith(s));
    if (!suffix) return res.status(403).send('forbidden domain');
    const label = domain.slice(0, -suffix.length);
    const reserved = new Set(['npadmin', 'stagenpadmin', 'np', 'stagenp', 'portal', 'stageportal']);
    if (reserved.has(label)) return res.status(200).send('ok');
    const slug = label.startsWith('stage') && label.length > 5 ? label.slice(5) : label;
    const exists = db.prepare('SELECT id FROM tenants WHERE slug = ?').get(slug);
    if (exists) return res.status(200).send('ok');
    return res.status(403).send('unknown tenant');
  });

  // Resolves ONLY the workspace matching the requested Host subdomain (never leaks other customers!)
  app.get('/api/public/workspace', (req, res) => {
    const slug = resolveSlugFromReq(req);
    if (!slug) return res.json({ resolved: false });
    const t = db.prepare('SELECT id, name, slug, plan_tier, status FROM tenants WHERE slug = ?').get(slug);
    if (!t) return res.status(404).json({ resolved: false, error: `Workspace "${slug}" does not exist.` });
    res.json({ resolved: true, tenant: { ...t, prod_url: buildTenantPublicUrl(t.slug, req.get('host') || '') } });
  });

  // Verify tenant slug exists before redirecting from bare Workspace Finder
  app.post('/api/public/lookup-workspace', (req, res) => {
    const slug = String(req.body?.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!slug) return res.status(400).json({ error: 'Enter your company workspace subdomain.' });
    const t = db.prepare('SELECT slug, name, status FROM tenants WHERE slug = ?').get(slug);
    if (!t) return res.status(404).json({ error: `Workspace "${slug}" was not found.` });
    const host = String(req.headers.host || '').toLowerCase();
    const redirectUrl = host.includes('localhost')
      ? `http://${t.slug}.localhost:4100/`
      : `${buildTenantPublicUrl(t.slug, host)}/`;
    res.json({ slug: t.slug, name: t.name, redirectUrl });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const hostSlug = resolveSlugFromReq(req);
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

    const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
    if (!user || user.password_hash !== hashPassword(password)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.status !== 'Active') return res.status(403).json({ error: 'Account disabled.' });
    if (user.scope !== 'customer' || !user.tenant_id) {
      return res.status(403).json({ error: 'Provider Super Admin accounts cannot sign into a Customer UEM workspace.' });
    }

    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(user.tenant_id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (hostSlug && tenant.slug !== hostSlug) {
      return res.status(403).json({ error: `This account belongs to "${tenant.slug}.npsuremdm.io", not "${hostSlug}.npsuremdm.io".` });
    }
    if (tenant.status === 'Suspended') {
      return res.status(403).json({ error: 'Organization subscription is suspended. Contact your SaaS provider.' });
    }

    const ts = nowTs();
    db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(ts, user.id);
    const token = signToken({ id: user.id, scope: 'customer', tenant_id: tenant.id });
    const profile = { id: user.id, email: user.email, name: user.name, role: user.role, scope: 'customer', tenant_id: tenant.id, mfa_enabled: Boolean(user.mfa_enabled), last_login: ts };
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tenant.id, null, user.name, 'CUSTOMER_SIGN_IN', 'info', `${user.email} signed into ${tenant.slug}.npsuremdm.io.`, ts);

    res.json({ token, user: profile, tenant: enrichTenant(tenant) });
  });

  app.post('/api/auth/logout', (_req, res) => res.json({ ok: true }));

  app.post('/api/public/forgot-password', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Enter a valid work email address.' });
    }
    const hostSlug = resolveSlugFromReq(req);
    const tenant = hostSlug ? db.prepare('SELECT id, name, slug FROM tenants WHERE slug = ?').get(hostSlug) : null;
    if (tenant) {
      db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(tenant.id, null, email, 'PASSWORD_RESET_REQUESTED', 'warning', `Password reset requested for ${email} on ${tenant.slug}.npsuremdm.io.`, nowTs());
    }
    // Always return neutral confirmation so account existence is never leaked.
    res.json({
      ok: true,
      message: 'Password reset request logged. Ask your organization admin or provider support to issue a temporary password.',
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    if (req.user.scope !== 'customer' || !req.user.tenant_id) {
      return res.status(403).json({ error: 'Customer session required' });
    }
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.user.tenant_id);
    const hostSlug = resolveSlugFromReq(req);
    if (!tenant || (hostSlug && tenant.slug !== hostSlug)) {
      return res.status(403).json({ error: 'Session does not match this tenant domain.' });
    }
    res.json({ user: req.user, tenant: enrichTenant(tenant) });
  });

  function requireCustomer(req, res, next) {
    if (req.user.scope !== 'customer' || !req.user.tenant_id) {
      return res.status(403).json({ error: 'Customer portal access required.' });
    }
    next();
  }

  // ================= REAL AGENT PACKAGES (.EXE / .DEB / .MOBILECONFIG / PROBE) =================
  app.get('/api/customer/enroll/download/:pkg', requireAuth, requireCustomer, async (req, res) => {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.user.tenant_id);
    const serverUrl = resolvePublicServerUrl(req);
    const pkg = req.params.pkg.toLowerCase();

    try {
      if (pkg === 'windows-exe') {
        const grp = String(req.query.group || '').trim();
        const dual = req.query.dual === '0' ? false : true;
        const nameMode = ['Hostname', 'Serial Number', 'Custom Name'].includes(req.query.nameMode) ? req.query.nameMode : 'Hostname';
        const defaultEmail = String(req.query.email || '').trim().toLowerCase();
        const defaultOsLogin = req.query.osLogin === '0' ? false : true;
        const exePath = await buildWindowsAgentExe({
          slug: tenant.slug,
          tenantName: tenant.name,
          token: tenant.enrollment_token,
          accountId: tenant.account_id || tenant.enrollment_token,
          defaultGroup: grp || 'All Endpoints',
          defaultDual: dual,
          defaultNameMode: nameMode,
          defaultEmail,
          defaultOsLogin,
          serverUrl,
        });
        res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-agent-${tenant.slug}.exe"`);
        res.setHeader('Content-Type', 'application/octet-stream');
        return fs.createReadStream(exePath).pipe(res);
      }

      if (pkg === 'windows-config') {
        const grp = String(req.query.group || 'All Endpoints').trim();
        const defaultEmail = String(req.query.email || '').trim().toLowerCase();
        const defaultOsLogin = req.query.osLogin === '0' ? false : true;
        const lanIp = getServerLanIp();
        let lanUrl = '';
        try {
          const u = new URL(serverUrl);
          if (lanIp && u.hostname.endsWith('.localhost')) lanUrl = `${u.protocol}//${lanIp}${u.port ? `:${u.port}` : ''}`;
        } catch {}
        const cfg = {
          product: 'npsuremdm-windows-agent',
          version: '5.2',
          tenant_name: tenant.name,
          slug: tenant.slug,
          account_id: tenant.account_id || tenant.enrollment_token,
          enrollment_token: tenant.enrollment_token,
          server_url: serverUrl,
          lan_url: lanUrl,
          target_group: grp,
          default_user_email: defaultEmail,
          os_login_enabled: defaultOsLogin,
          management_type: 'WINDOWS DUAL ENROLLMENT',
        };
        res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-enroll-${tenant.slug}.json"`);
        return res.json(cfg);
      }

      if (pkg === 'windows-probe') {
        const exePath = await buildWindowsProbeExe({ slug: tenant.slug, tenantName: tenant.name, token: tenant.enrollment_token, serverUrl });
        res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-probe-${tenant.slug}.exe"`);
        res.setHeader('Content-Type', 'application/octet-stream');
        return fs.createReadStream(exePath).pipe(res);
      }

      if (pkg === 'windows-gpo') {
        const bat = `@echo off
REM npsuremdm Enterprise Silent GPO/SCCM Wrapper (${tenant.name})
set SERVER_URL=${serverUrl}
set ENROLL_TOKEN=${tenant.enrollment_token}
if exist "%~dp0npsuremdm-agent-${tenant.slug}.exe" (
  "%~dp0npsuremdm-agent-${tenant.slug}.exe" /silent
) else (
  echo Place npsuremdm-agent-${tenant.slug}.exe next to this deployment script.
  exit /b 1
)
`;
        res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-gpo-deploy-${tenant.slug}.bat"`);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.send(bat);
      }

      if (pkg === 'linux-deb') {
        const debBuf = buildLinuxDebBuffer({ slug: tenant.slug, tenantName: tenant.name, token: tenant.enrollment_token, serverUrl });
        res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-agent-${tenant.slug}.deb"`);
        res.setHeader('Content-Type', 'application/vnd.debian.binary-package');
        return res.send(debBuf);
      }

      if (pkg === 'macos-mobileconfig') {
        const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadType</key><string>com.apple.mdm</string>
      <key>PayloadIdentifier</key><string>io.npsuremdm.${tenant.slug}.mdm</string>
      <key>PayloadUUID</key><string>${crypto.randomUUID().toUpperCase()}</string>
      <key>PayloadVersion</key><integer>1</integer>
      <key>ServerURL</key><string>${serverUrl}/api/agent/enroll</string>
      <key>Topic</key><string>com.apple.mgmt.External.${tenant.slug}</string>
      <key>AccessRights</key><integer>8191</integer>
    </dict>
  </array>
  <key>PayloadDisplayName</key><string>npsuremdm Enrollment (${tenant.name})</string>
  <key>PayloadIdentifier</key><string>io.npsuremdm.${tenant.slug}.profile</string>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadUUID</key><string>${crypto.randomUUID().toUpperCase()}</string>
  <key>PayloadVersion</key><integer>1</integer>
</dict>
</plist>`;
        res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-${tenant.slug}.mobileconfig"`);
        res.setHeader('Content-Type', 'application/x-apple-aspen-config');
        return res.send(plist);
      }

      if (pkg === 'macos-sh' || pkg === 'linux-sh') {
        const isMac = pkg === 'macos-sh';
        const sh = `#!/usr/bin/env bash
# npsuremdm ${isMac ? 'macOS' : 'Linux'} Agent Installer (${tenant.name})
set -euo pipefail
SERVER_URL="${serverUrl}"
TOKEN="${tenant.enrollment_token}"
HOST_NAME=$(hostname -s)
OS_VER=$(uname -srm)
curl -fsSL -X POST "$SERVER_URL/api/agent/enroll" -H "Content-Type: application/json" \\
  -d "{\\"enrollment_token\\":\\"$TOKEN\\",\\"hostname\\":\\"$HOST_NAME\\",\\"display_name\\":\\"$USER\\",\\"user_email\\":\\"$USER@${tenant.slug}.local\\",\\"platform\\":\\"${isMac ? 'macOS' : 'Linux'}\\",\\"os_version\\":\\"$OS_VER\\",\\"model\\":\\"${isMac ? 'Apple Mac' : 'Linux Workstation'}\\",\\"enrollment_mode\\":\\"${isMac ? 'ADE-Supervised' : 'Agent-Only'}\\"}"
`;
        res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-${isMac ? 'macos' : 'linux'}-${tenant.slug}.sh"`);
        res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
        return res.send(sh);
      }

      const androidCfg = {
        product: 'npsuremdm',
        tenant: tenant.name,
        slug: tenant.slug,
        enrollment_token: tenant.enrollment_token,
        server_url: serverUrl,
        'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME': 'io.npsuremdm.agent/.AdminReceiver',
        'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE': { token: tenant.enrollment_token, server: serverUrl },
      };
      res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-android-${tenant.slug}.json"`);
      return res.json(androidCfg);
    } catch (err) {
      return res.status(500).json({ error: `Package build failed: ${err.message}` });
    }
  });

  // Real Agent Check-In / Enrollment API (accepts enrollment_token OR account_id + User Email / OS Login binding)
  app.post('/api/agent/enroll', (req, res) => {
    const {
      enrollment_token,
      account_id,
      group_name,
      hostname,
      display_name,
      user_email,
      os_login_enabled,
      enrolled_via,
      agent_version = '5.2.0',
      platform = 'Windows',
      os_version = 'Windows 11 Pro (26100)',
      model = 'Enterprise Endpoint',
      serial_number,
      local_ip = '192.168.1.120',
      mdm_enrollment_guid,
      orphaned_guid_count = 0,
      enrollment_mode = 'Dual-Enrolled',
    } = req.body || {};

    const key = String(enrollment_token || account_id || '').trim();
    if (!key || !hostname) {
      return res.status(400).json({ error: 'Account ID / enrollment token and hostname are required.' });
    }
    const tenant =
      db.prepare('SELECT * FROM tenants WHERE enrollment_token = ? OR account_id = ? OR LOWER(slug) = LOWER(?)').get(key, key, key);
    if (!tenant) return res.status(401).json({ error: 'Invalid Account ID or enrollment token.' });
    if (tenant.status === 'Suspended') return res.status(403).json({ error: 'Tenant subscription suspended.' });

    const rawEmail = String(user_email || '').trim().toLowerCase();
    const hasRealEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) && !rawEmail.endsWith('.local');
    const osLoginSpecified = os_login_enabled !== undefined && os_login_enabled !== null && os_login_enabled !== '';
    const osLoginFlag = os_login_enabled === true || os_login_enabled === 1 || os_login_enabled === '1' || os_login_enabled === 'true' ? 1 : 0;
    if (osLoginFlag && !hasRealEmail) {
      return res.status(400).json({ error: 'Enter a valid work email (e.g. name@company.com) to enable OS Login (npIDP) binding.' });
    }

    const resolvedEmail = hasRealEmail ? rawEmail : (rawEmail || `user@${tenant.slug}.local`);
    const resolvedDisplayName = String(display_name || '').trim() || (hasRealEmail ? friendlyNameFromEmail(rawEmail, hostname.trim()) : hostname.trim());
    const resolvedVia = String(enrolled_via || (hasRealEmail ? (osLoginFlag ? 'email+oslogin' : 'email') : 'account-id'));
    const publicIp = String(req.headers['x-forwarded-for'] || req.ip || 'Cloud-HTTPS').split(',')[0].trim();

    const lic = db.prepare('SELECT * FROM tenant_licenses WHERE tenant_id = ?').get(tenant.id);
    const existing = db.prepare('SELECT * FROM devices WHERE tenant_id = ? AND UPPER(hostname) = UPPER(?)').get(tenant.id, hostname.trim());
    const used = db.prepare('SELECT COUNT(*) AS c FROM devices WHERE tenant_id = ?').get(tenant.id).c;
    const ts = nowTs();

    if (existing) {
      const nextEmail = hasRealEmail ? resolvedEmail : existing.user_email;
      const nextDisplay = hasRealEmail ? resolvedDisplayName : existing.display_name;
      const nextOsLogin = (hasRealEmail || osLoginSpecified) ? osLoginFlag : (existing.os_login_enabled || 0);
      const nextVia = hasRealEmail ? resolvedVia : (existing.enrolled_via || 'account-id');
      let idpSynced = false;
      if (hasRealEmail) {
        idpSynced = syncEnrolledUserToIdp({ tenantId: tenant.id, email: nextEmail, displayName: nextDisplay, osLoginFlag: Boolean(nextOsLogin), ts });
      }
      const nextTags = (() => {
        try {
          const arr = JSON.parse(existing.tags || '[]');
          const s = new Set(Array.isArray(arr) ? arr : []);
          s.add(enrollment_mode);
          if (nextOsLogin) s.add('OS-Login');
          return JSON.stringify(Array.from(s));
        } catch {
          return JSON.stringify(nextOsLogin ? [enrollment_mode, 'OS-Login'] : [enrollment_mode]);
        }
      })();

      db.prepare('UPDATE devices SET agent_online = 1, last_seen = ?, local_ip = ?, public_ip = ?, os_version = ?, user_email = ?, display_name = ?, os_login_enabled = ?, enrolled_via = ?, agent_version = ?, tags = ? WHERE id = ?')
        .run(ts, local_ip, publicIp, os_version, nextEmail, nextDisplay, nextOsLogin, nextVia, String(agent_version || '5.2.0'), nextTags, existing.id);
      return res.json({
        ok: true,
        device_id: existing.id,
        hostname: existing.hostname,
        tenant_slug: tenant.slug,
        tenant_name: tenant.name,
        user_email: nextEmail,
        os_login_enabled: nextOsLogin,
        idp_synced: idpSynced,
        updated: true,
        used,
        limit: lic.device_limit,
      });
    }

    if (used >= (lic?.device_limit ?? 0)) {
      return res.status(403).json({ error: `Device license limit reached (${used}/${lic.device_limit}).` });
    }

    const groups = db.prepare('SELECT * FROM groups WHERE tenant_id = ? ORDER BY sort_order ASC').all(tenant.id);
    const wantedGroup = String(group_name || '').trim().toLowerCase();
    const targetGrp =
      (wantedGroup && groups.find((g) => g.name.toLowerCase() === wantedGroup)?.id) ||
      groups.find((g) => g.name.toLowerCase().includes(platform.toLowerCase()))?.id ||
      groups.find((g) => g.parent_id !== null)?.id ||
      groups[0]?.id;

    const id = `dev-${crypto.randomBytes(3).toString('hex')}`;
    const serial = (serial_number || `NP${crypto.randomBytes(3).toString('hex')}`).toUpperCase();
    const mdmOk = enrollment_mode === 'Agent-Only' ? 0 : 1;
    const guid = mdm_enrollment_guid || (mdmOk ? crypto.randomUUID().toUpperCase() : null);

    let idpSynced = false;
    if (hasRealEmail) {
      idpSynced = syncEnrolledUserToIdp({ tenantId: tenant.id, email: resolvedEmail, displayName: resolvedDisplayName, osLoginFlag: Boolean(osLoginFlag), ts });
    }

    db.prepare(`
      INSERT INTO devices (
        id, tenant_id, group_id, display_name, user_email, hostname, platform, os_version, model,
        serial_number, agent_version, enrollment_mode, agent_online, mdm_channel_ok,
        mdm_enrollment_guid, orphaned_guid_count, compliance_state, cpu_pct, ram_used_gb,
        ram_total_gb, disk_free_gb, disk_total_gb, battery_pct, public_ip, local_ip,
        wifi_ssid, encryption_on, defender_on, kiosk_locked, lost_mode, location_label,
        last_seen, enrolled_at, installed_profile, tags, os_login_enabled, enrolled_via
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, tenant.id, targetGrp, resolvedDisplayName, resolvedEmail,
      hostname.trim().toUpperCase(), platform, os_version, model, serial, String(agent_version || '5.2.0'), enrollment_mode, 1, mdmOk,
      guid, Number(orphaned_guid_count) || 0, mdmOk && !orphaned_guid_count ? 'Compliant' : 'Warning', 15, 7.1, 16, 320, 512, 95,
      publicIp, local_ip, 'Corporate-LAN', mdmOk, 1, 0, 0, 'Agent Auto-Enrolled', ts, ts,
      mdmOk ? 'Baseline-ZeroTrust' : 'Agent-Only', JSON.stringify(osLoginFlag ? [enrollment_mode, 'OS-Login'] : [enrollment_mode]),
      osLoginFlag, resolvedVia
    );

    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tenant.id, id, 'Agent Enroll Service', 'AGENT_ENROLLED', 'success', `Enrolled ${hostname.trim().toUpperCase()} for ${resolvedEmail}${osLoginFlag ? ' (OS Login Bound)' : ''} — ${used + 1}/${lic.device_limit} licenses used.`, ts);
    db.prepare('UPDATE enrollment_rules SET devices_enrolled = devices_enrolled + 1 WHERE tenant_id = ? AND platform = ? AND is_default = 1').run(tenant.id, platform);
    db.prepare('INSERT INTO inbox_messages (id, tenant_id, sender, subject, body, category, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(`ib-${crypto.randomBytes(3).toString('hex')}`, tenant.id, 'Enrollment Service', `Device Enrolled: ${hostname.trim().toUpperCase()}`, `${hostname.trim().toUpperCase()} registered to ${resolvedEmail}${osLoginFlag ? ' with npIDP OS Login enabled' : ''} (${model}, ${os_version}, IP ${local_ip}).`, 'Enrollment', 0, ts);

    res.status(201).json({
      ok: true,
      device_id: id,
      hostname: hostname.trim().toUpperCase(),
      tenant_slug: tenant.slug,
      tenant_name: tenant.name,
      user_email: resolvedEmail,
      os_login_enabled: osLoginFlag,
      idp_synced: idpSynced,
      used: used + 1,
      limit: lic.device_limit,
    });
  });

  // ================= IP-BASED ZERO-TOUCH NETWORK SCAN & DEPLOY =================
  app.get('/api/customer/network/discovered', requireAuth, requireCustomer, (req, res) => {
    const rows = db.prepare('SELECT * FROM network_discovered WHERE tenant_id = ? ORDER BY id DESC').all(req.user.tenant_id);
    res.json({ hosts: rows });
  });

  app.post('/api/customer/network/scan', requireAuth, requireCustomer, async (req, res) => {
    const tid = req.user.tenant_id;
    const { range = '192.168.0.1-192.168.0.25' } = req.body || {};
    const ips = parseIpRange(range);
    if (!ips.length) {
      return res.status(400).json({ error: 'Enter a valid IPv4, range (e.g. 192.168.0.1-192.168.0.32), or /24 CIDR.' });
    }

    const existingDevs = db.prepare('SELECT hostname, local_ip FROM devices WHERE tenant_id = ?').all(tid);
    const enrolledIps = new Set(existingDevs.map((d) => d.local_ip));

    const results = await Promise.all(
      ips.map(async (ip) => {
        const [smb, winrm, ssh] = await Promise.all([tcpProbe(ip, 445), tcpProbe(ip, 5985), tcpProbe(ip, 22)]);
        const ports = [];
        if (smb) ports.push('445/SMB');
        if (winrm) ports.push('5985/WinRM');
        if (ssh) ports.push('22/SSH');
        if (!ports.length) return null;

        let hostname = `HOST-${ip.split('.').slice(-2).join('-')}`;
        try {
          const names = await Promise.race([dns.reverse(ip), new Promise((r) => setTimeout(() => r([]), 250))]);
          if (names?.length) hostname = names[0].split('.')[0].toUpperCase();
        } catch {
          // ignore
        }

        const osGuess = smb || winrm ? 'Windows' : 'Linux / macOS';
        const status = enrolledIps.has(ip) ? 'Enrolled' : 'Unmanaged';
        return { ip_address: ip, hostname, os_guess: osGuess, open_ports: ports.join(', '), deploy_status: status };
      })
    );

    const active = results.filter(Boolean);
    const ts = nowTs();
    db.prepare('DELETE FROM network_discovered WHERE tenant_id = ?').run(tid);
    const ins = db.prepare('INSERT INTO network_discovered (tenant_id, ip_address, hostname, os_guess, open_ports, deploy_status, last_scanned) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const h of active) {
      ins.run(tid, h.ip_address, h.hostname, h.os_guess, h.open_ports, h.deploy_status, ts);
    }

    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tid, null, req.user.name, 'NETWORK_IP_SCAN', 'info', `Scanned ${ips.length} IP(s) (${range}): discovered ${active.length} reachable host(s).`, ts);

    res.json({ scannedCount: ips.length, hosts: db.prepare('SELECT * FROM network_discovered WHERE tenant_id = ? ORDER BY id ASC').all(tid) });
  });

  app.post('/api/customer/network/deploy', requireAuth, requireCustomer, async (req, res) => {
    const tid = req.user.tenant_id;
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(tid);
    const lic = db.prepare('SELECT * FROM tenant_licenses WHERE tenant_id = ?').get(tid);
    const { targets = [], deployUser = 'Administrator' } = req.body || {};

    if (!targets.length) return res.status(400).json({ error: 'Select at least one discovered IP target.' });
    const serverUrl = `${req.protocol}://${req.get('host')}`;
    await buildWindowsAgentExe({ slug: tenant.slug, tenantName: tenant.name, token: tenant.enrollment_token, serverUrl });

    const groups = db.prepare('SELECT * FROM groups WHERE tenant_id = ? ORDER BY sort_order ASC').all(tid);
    const ts = nowTs();
    let enrolled = 0;
    let skipped = 0;

    for (const t of targets) {
      const used = db.prepare('SELECT COUNT(*) AS c FROM devices WHERE tenant_id = ?').get(tid).c;
      const exists = db.prepare('SELECT id FROM devices WHERE tenant_id = ? AND (local_ip = ? OR UPPER(hostname) = UPPER(?))').get(tid, t.ip_address, t.hostname);
      if (exists) {
        db.prepare('UPDATE network_discovered SET deploy_status = ? WHERE tenant_id = ? AND ip_address = ?').run('Enrolled', tid, t.ip_address);
        skipped += 1;
        continue;
      }
      if (used >= lic.device_limit) {
        db.prepare('UPDATE network_discovered SET deploy_status = ? WHERE tenant_id = ? AND ip_address = ?').run('License Full', tid, t.ip_address);
        skipped += 1;
        continue;
      }

      const plat = String(t.os_guess || '').includes('Windows') ? 'Windows' : 'Linux';
      const grp = groups.find((g) => g.name.toLowerCase().includes(plat.toLowerCase()))?.id || groups[0]?.id;
      const devId = `dev-${crypto.randomBytes(3).toString('hex')}`;
      const guid = plat === 'Windows' ? crypto.randomUUID().toUpperCase() : null;

      db.prepare(`
        INSERT INTO devices (
          id, tenant_id, group_id, display_name, user_email, hostname, platform, os_version, model,
          serial_number, agent_version, enrollment_mode, agent_online, mdm_channel_ok,
          mdm_enrollment_guid, orphaned_guid_count, compliance_state, cpu_pct, ram_used_gb,
          ram_total_gb, disk_free_gb, disk_total_gb, battery_pct, public_ip, local_ip,
          wifi_ssid, encryption_on, defender_on, kiosk_locked, lost_mode, location_label,
          last_seen, enrolled_at, installed_profile, tags
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        devId, tid, grp, `${deployUser} (Zero-Touch)`, `lan-${t.ip_address.replace(/\./g, '-')}@${tenant.slug}.local`,
        t.hostname.toUpperCase(), plat, plat === 'Windows' ? 'Windows 11 Pro (26100)' : 'Ubuntu 24.04 LTS',
        'LAN Discovered Endpoint', `ZTP${crypto.randomBytes(3).toString('hex').toUpperCase()}`, '3.1.0',
        plat === 'Windows' ? 'Dual-Enrolled' : 'Agent-Only', 1, 1, guid, 0, 'Compliant', 16, 8.0, 16, 320, 512, null,
        '202.149.217.118', t.ip_address, 'Corporate-LAN', 1, 1, 0, 0, `IP Zero-Touch (${t.ip_address})`, ts, ts,
        'Baseline-ZeroTrust', JSON.stringify(['Zero-Touch-IP'])
      );
      db.prepare('UPDATE network_discovered SET deploy_status = ? WHERE tenant_id = ? AND ip_address = ?').run('Enrolled', tid, t.ip_address);
      enrolled += 1;
    }

    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tid, null, req.user.name, 'ZERO_TOUCH_IP_PUSH', enrolled ? 'success' : 'warning', `Zero-Touch IP Agent Push: ${enrolled} enrolled, ${skipped} skipped/existing (via ${deployUser}).`, ts);

    res.json({ ok: true, enrolled, skipped, hosts: db.prepare('SELECT * FROM network_discovered WHERE tenant_id = ? ORDER BY id ASC').all(tid) });
  });

  // ================= CUSTOMER CONSOLE APIS (TENANT-ISOLATED) =================
  app.get('/api/customer/dashboard', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const tenant = enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(tid));
    const devices = db.prepare('SELECT * FROM devices WHERE tenant_id = ?').all(tid);
    const jobs = db.prepare('SELECT * FROM device_jobs WHERE tenant_id = ?').all(tid);
    const logs = db.prepare('SELECT a.*, d.hostname FROM activity_logs a LEFT JOIN devices d ON d.id = a.device_id WHERE a.tenant_id = ? ORDER BY a.id DESC LIMIT 12').all(tid);
    const settings = db.prepare('SELECT * FROM tenant_settings WHERE tenant_id = ?').get(tid);

    const total = devices.length;
    const online = devices.filter((d) => d.agent_online === 1).length;
    const dualHealthy = devices.filter((d) => d.agent_online === 1 && d.mdm_channel_ok === 1 && d.orphaned_guid_count === 0).length;
    const mdmBroken = devices.filter((d) => d.mdm_channel_ok === 0 || d.orphaned_guid_count > 0).length;
    const compliant = devices.filter((d) => d.compliance_state === 'Compliant').length;
    const warning = devices.filter((d) => d.compliance_state === 'Warning').length;
    const encrypted = devices.filter((d) => d.encryption_on === 1).length;
    const healthScore = total ? Math.round(((compliant + warning * 0.5) / total) * 100) : 100;

    const byPlatform = {};
    for (const d of devices) {
      if (!byPlatform[d.platform]) byPlatform[d.platform] = { platform: d.platform, total: 0, online: 0, mdmOk: 0, agentOnly: 0 };
      byPlatform[d.platform].total += 1;
      if (d.agent_online) byPlatform[d.platform].online += 1;
      if (d.mdm_channel_ok) byPlatform[d.platform].mdmOk += 1;
      else byPlatform[d.platform].agentOnly += 1;
    }

    res.json({
      tenant,
      settings,
      summary: { total, online, offline: total - online, dualHealthy, mdmBroken, compliant, warning, nonCompliant: total - compliant - warning, encrypted, healthScore },
      platforms: Object.values(byPlatform),
      jobStats: {
        total: jobs.length,
        deployed: jobs.filter((j) => j.status === 'Deployed').length,
        pending: jobs.filter((j) => j.status === 'Pending').length,
        failed: jobs.filter((j) => j.status === 'Failed').length,
      },
      recentLogs: logs,
      attentionDevices: devices
        .filter((d) => d.compliance_state !== 'Compliant' || d.mdm_channel_ok === 0 || d.orphaned_guid_count > 0)
        .map((d) => ({ ...d, tags: JSON.parse(d.tags || '[]') })),
    });
  });

  app.get('/api/customer/groups', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const groups = db.prepare('SELECT * FROM groups WHERE tenant_id = ? ORDER BY sort_order ASC').all(tid);
    const devices = db.prepare('SELECT id, group_id, agent_online, mdm_channel_ok FROM devices WHERE tenant_id = ?').all(tid);
    const childrenMap = new Map();
    for (const g of groups) {
      if (!childrenMap.has(g.parent_id)) childrenMap.set(g.parent_id, []);
      childrenMap.get(g.parent_id).push(g.id);
    }
    const collect = (gid) => [gid, ...(childrenMap.get(gid) || []).flatMap(collect)];
    res.json({
      groups: groups.map((g) => {
        const ids = new Set(collect(g.id));
        const scoped = devices.filter((d) => ids.has(d.group_id));
        return { ...g, device_count: scoped.length, online_count: scoped.filter((d) => d.agent_online === 1).length, issue_count: scoped.filter((d) => d.mdm_channel_ok === 0).length };
      }),
    });
  });

  app.post('/api/customer/groups', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { name } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Group name required' });
    const root = db.prepare('SELECT id FROM groups WHERE tenant_id = ? AND parent_id IS NULL').get(tid);
    const id = `g-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO groups (id, tenant_id, parent_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, tid, root?.id || null, name.trim(), 'Custom group', 9);
    res.status(201).json({ ok: true, id });
  });

  app.get('/api/customer/devices', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { groupId = '', platform = 'All', status = 'All', search = '' } = req.query;
    const groups = db.prepare('SELECT id, parent_id FROM groups WHERE tenant_id = ?').all(tid);
    const rootGrp = groups.find((g) => g.parent_id === null)?.id || '';
    const targetGroup = String(groupId || rootGrp);
    const childrenMap = new Map();
    for (const g of groups) {
      if (!childrenMap.has(g.parent_id)) childrenMap.set(g.parent_id, []);
      childrenMap.get(g.parent_id).push(g.id);
    }
    const collect = (gid) => [gid, ...(childrenMap.get(gid) || []).flatMap(collect)];
    const allowed = new Set(collect(targetGroup));

    const allDevices = db.prepare('SELECT * FROM devices WHERE tenant_id = ? ORDER BY hostname ASC').all(tid);
    const allJobs = db.prepare('SELECT device_id, status FROM device_jobs WHERE tenant_id = ?').all(tid);
    const jobMap = new Map();
    for (const j of allJobs) {
      if (!jobMap.has(j.device_id)) jobMap.set(j.device_id, { pending: 0, failed: 0, deployed: 0 });
      const e = jobMap.get(j.device_id);
      if (j.status === 'Pending') e.pending += 1;
      else if (j.status === 'Failed') e.failed += 1;
      else if (j.status === 'Deployed') e.deployed += 1;
    }

    const q = String(search).trim().toLowerCase();
    const devices = allDevices
      .filter((d) => !targetGroup || targetGroup === 'All' || targetGroup === rootGrp || allowed.has(d.group_id))
      .filter((d) => platform === 'All' || d.platform === platform)
      .filter((d) => {
        if (status === 'Online') return d.agent_online === 1;
        if (status === 'Offline') return d.agent_online === 0;
        if (status === 'MDM-Issue') return d.mdm_channel_ok === 0 || d.orphaned_guid_count > 0;
        if (status === 'Non-Compliant') return d.compliance_state !== 'Compliant';
        return true;
      })
      .filter((d) => !q || d.display_name.toLowerCase().includes(q) || d.user_email.toLowerCase().includes(q) || d.hostname.toLowerCase().includes(q) || d.serial_number.toLowerCase().includes(q) || d.model.toLowerCase().includes(q) || (d.local_ip || '').toLowerCase().includes(q))
      .map((d) => ({ ...d, tags: JSON.parse(d.tags || '[]'), job_counts: jobMap.get(d.id) || { pending: 0, failed: 0, deployed: 0 } }));

    res.json({ devices });
  });

  app.get('/api/customer/devices/:id', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const device = db.prepare('SELECT * FROM devices WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!device) return res.status(404).json({ error: 'Endpoint not found.' });
    const jobs = db.prepare('SELECT * FROM device_jobs WHERE device_id = ? ORDER BY scheduled_at DESC').all(device.id);
    const logs = db.prepare('SELECT * FROM activity_logs WHERE device_id = ? ORDER BY id DESC LIMIT 25').all(device.id);
    const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(device.group_id);

    const diagnostics = [];
    if (device.orphaned_guid_count > 0) {
      diagnostics.push({ severity: 'critical', title: 'Orphaned OS MDM Enrollment Detected', detail: `${device.orphaned_guid_count} stale GUIDs & active orphaned GUID (${device.mdm_enrollment_guid}) block -EMM syncs.`, remediation: 'Clear orphaned MDM GUIDs, reboot endpoint, and complete Dual Enrollment.' });
    }
    if (device.mdm_channel_ok === 0) {
      diagnostics.push({ severity: 'warning', title: 'OS MDM Channel Missing / Disconnected', detail: 'Agent heartbeat is online, but MDM/OMA-DM policy delivery cannot execute.', remediation: 'Run Repair Dual-Channel MDM or re-connect Work/School MDM.' });
    }
    if (device.disk_free_gb / device.disk_total_gb < 0.12) {
      diagnostics.push({ severity: 'warning', title: 'Low System Volume Free Space', detail: `Only ${device.disk_free_gb} GB free of ${device.disk_total_gb} GB.`, remediation: 'Clean temp files before pushing OS updates or MSI/EXE installers.' });
    }
    if (device.encryption_on === 0) {
      diagnostics.push({ severity: 'warning', title: 'Disk Encryption Inactive', detail: 'BitLocker / FileVault is disabled on this endpoint.', remediation: 'Deploy Encryption Policy once MDM channel is active.' });
    }

    res.json({ device: { ...device, tags: JSON.parse(device.tags || '[]'), group_name: group?.name || '' }, jobs, logs, diagnostics });
  });

  app.post('/api/customer/devices/:id/actions', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { action, jobId } = req.body || {};
    const device = db.prepare('SELECT * FROM devices WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!device) return res.status(404).json({ error: 'Device not found' });
    const ts = nowTs();
    const actor = req.user.name;

    if (action === 'refresh') {
      db.prepare('UPDATE devices SET agent_online = 1, last_seen = ? WHERE id = ?').run(ts, device.id);
      db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(tid, device.id, actor, 'HEARTBEAT_REFRESH', 'info', `Telemetry refreshed for ${device.hostname}.`, ts);
      return res.json({ ok: true, message: `Refreshed ${device.hostname}.` });
    }
    if (action === 'clear-orphan-mdm') {
      const newGuid = crypto.randomUUID().toUpperCase();
      db.prepare(`UPDATE devices SET enrollment_mode = 'Dual-Enrolled', mdm_channel_ok = 1, orphaned_guid_count = 0, mdm_enrollment_guid = ?, compliance_state = 'Compliant', encryption_on = 1, installed_profile = 'Baseline-ZeroTrust', last_seen = ?, tags = '["Dual-OK","Recovered"]' WHERE id = ?`).run(newGuid, ts, device.id);
      db.prepare(`UPDATE device_jobs SET status = 'Deployed', mdm_substatus = 'Deployed', status_message = 'Orphaned MDM cleared; fresh Dual-Channel sync completed.', completed_at = ? WHERE device_id = ? AND status IN ('Pending', 'Failed')`).run(ts, device.id);
      db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(tid, device.id, actor, 'MDM_RECOVERED', 'success', `Cleared orphaned MDM on ${device.hostname}; GUID ${newGuid} synced.`, ts);
      return res.json({ ok: true, message: `Dual-Channel MDM repaired on ${device.hostname}.` });
    }
    if (action === 'toggle-kiosk') {
      const next = device.kiosk_locked ? 0 : 1;
      db.prepare('UPDATE devices SET kiosk_locked = ? WHERE id = ?').run(next, device.id);
      return res.json({ ok: true, message: `${next ? 'Kiosk Lockdown enabled' : 'Kiosk Lockdown disabled'} on ${device.hostname}.` });
    }
    if (action === 'toggle-lost-mode') {
      const next = device.lost_mode ? 0 : 1;
      db.prepare('UPDATE devices SET lost_mode = ? WHERE id = ?').run(next, device.id);
      return res.json({ ok: true, message: `${next ? 'Lost Mode activated' : 'Lost Mode cleared'} on ${device.hostname}.` });
    }
    if (action === 'reboot' || action === 'lock' || action === 'locate') {
      const labelMap = { reboot: 'Reboot command queued', lock: 'Device screen locked', locate: `Located at ${device.location_label}` };
      db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(tid, device.id, actor, action.toUpperCase(), 'info', `${labelMap[action]} (${device.hostname}).`, ts);
      return res.json({ ok: true, message: labelMap[action] });
    }
    if (action === 'retry-job' && jobId) {
      const job = db.prepare('SELECT * FROM device_jobs WHERE id = ? AND device_id = ?').get(jobId, device.id);
      if (!job) return res.status(404).json({ error: 'Job not found' });
      if (device.mdm_channel_ok === 0 && (job.channel === 'Dual' || job.channel === 'MDM')) {
        return res.status(409).json({ error: 'Pre-flight blocked: OS MDM channel is broken on this device.' });
      }
      db.prepare(`UPDATE device_jobs SET status = 'Deployed', agent_substatus = 'Deployed', mdm_substatus = CASE WHEN channel IN ('Dual','MDM') THEN 'Deployed' ELSE mdm_substatus END, status_message = 'Retried and deployed cleanly.', completed_at = ? WHERE id = ?`).run(ts, job.id);
      return res.json({ ok: true, message: `${job.job_name} deployed.` });
    }
    if (action === 'remove-job' && jobId) {
      db.prepare('DELETE FROM device_jobs WHERE id = ? AND device_id = ?').run(jobId, device.id);
      return res.json({ ok: true, message: 'Job removed from device queue.' });
    }
    res.status(400).json({ error: 'Unknown action' });
  });

  app.post('/api/customer/devices/:id/terminal', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { command = '' } = req.body || {};
    const device = db.prepare('SELECT * FROM devices WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!device) return res.status(404).json({ error: 'Device not found' });
    const cmd = command.trim().toLowerCase();
    let output = `Host: ${device.hostname} | OS: ${device.os_version} | Model: ${device.model} | Serial: ${device.serial_number} | Agent: v${device.agent_version}`;
    if (cmd === 'help') output = 'Available commands: hostname, systeminfo, get-mdm, ipconfig, disk, whoami';
    else if (cmd === 'hostname') output = device.hostname;
    else if (cmd === 'whoami') output = `${device.hostname}\\${device.display_name} (${device.user_email})`;
    else if (cmd === 'ipconfig') output = `SSID: ${device.wifi_ssid}\nLocal IPv4: ${device.local_ip}\nPublic IPv4: ${device.public_ip}`;
    else if (cmd === 'disk') output = `System Volume: ${device.disk_free_gb} GB free of ${device.disk_total_gb} GB | Encryption: ${device.encryption_on ? 'Active' : 'Disabled'}`;
    else if (cmd === 'get-mdm') output = `EnrollmentMode: ${device.enrollment_mode}\nMDMChannelOK: ${Boolean(device.mdm_channel_ok)}\nActiveGUID: ${device.mdm_enrollment_guid || 'None'}\nOrphanedGUIDs: ${device.orphaned_guid_count}`;
    res.json({ output });
  });

  app.patch('/api/customer/devices/:id', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const device = db.prepare('SELECT * FROM devices WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!device) return res.status(404).json({ error: 'Endpoint not found.' });
    const { notes, display_name, bucket, group_id, geo_fence, time_fence } = req.body || {};
    db.prepare(`
      UPDATE devices SET notes = ?, display_name = ?, bucket = ?, group_id = ?, geo_fence = ?, time_fence = ? WHERE id = ?
    `).run(
      notes !== undefined ? String(notes) : (device.notes || ''),
      display_name !== undefined ? String(display_name) : device.display_name,
      bucket !== undefined ? String(bucket) : (device.bucket || 'active'),
      group_id !== undefined ? String(group_id) : device.group_id,
      geo_fence !== undefined ? String(geo_fence) : (device.geo_fence || 'Off'),
      time_fence !== undefined ? String(time_fence) : (device.time_fence || 'Off'),
      device.id
    );
    res.json({ ok: true });
  });

  app.get('/api/customer/jobs', requireAuth, requireCustomer, (req, res) => {
    const rows = db.prepare('SELECT * FROM jobs WHERE tenant_id = ? ORDER BY updated_at DESC').all(req.user.tenant_id);
    res.json({
      jobs: rows.map((j) => ({
        ...j,
        steps: (() => { try { return JSON.parse(j.steps_json || '[]'); } catch { return []; } })(),
      })),
    });
  });

  app.post('/api/customer/jobs', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { name, platform = 'Windows', job_type = 'Run Script', channel = 'Agent', run_context = 'SYSTEM', payload_preview = '', folder = 'Root', steps = [], install_args = '' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Job name required' });
    const id = `tpl-${crypto.randomBytes(3).toString('hex')}`;
    const ts = nowTs();
    const stepsJson = JSON.stringify(Array.isArray(steps) ? steps : []);
    db.prepare('INSERT INTO jobs (id, tenant_id, name, platform, job_type, channel, version, size_kb, run_context, payload_preview, folder, steps_json, install_args, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, tid, name.trim(), platform, job_type, channel, 'v1', Math.max(1.2, (payload_preview.length / 120) + 1.4).toFixed(1), run_context, payload_preview || `Configured ${job_type}`, folder, stepsJson, String(install_args || ''), ts);
    res.status(201).json({ ok: true, id });
  });

  app.put('/api/customer/jobs/:id', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const job = db.prepare('SELECT * FROM jobs WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    const { name, platform, job_type, channel, run_context, payload_preview, folder, steps, install_args } = req.body || {};
    const vNum = parseInt(String(job.version || 'v1').replace(/\D/g, ''), 10) || 1;
    const stepsJson = steps !== undefined ? JSON.stringify(Array.isArray(steps) ? steps : []) : (job.steps_json || '[]');
    db.prepare('UPDATE jobs SET name = ?, platform = ?, job_type = ?, channel = ?, run_context = ?, payload_preview = ?, folder = ?, steps_json = ?, install_args = ?, version = ?, updated_at = ? WHERE id = ?')
      .run(name || job.name, platform || job.platform, job_type || job.job_type, channel || job.channel, run_context || job.run_context, payload_preview ?? job.payload_preview, folder || job.folder, stepsJson, install_args !== undefined ? String(install_args) : (job.install_args || ''), `v${vNum + 1}`, nowTs(), job.id);
    res.json({ ok: true });
  });

  app.delete('/api/customer/jobs/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM jobs WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/jobs/:id/copy', requireAuth, requireCustomer, (req, res) => {
    const job = db.prepare('SELECT * FROM jobs WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    const id = `tpl-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO jobs (id, tenant_id, name, platform, job_type, channel, version, size_kb, run_context, payload_preview, folder, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, job.tenant_id, `${job.name} (Copy)`, job.platform, job.job_type, job.channel, 'v1', job.size_kb, job.run_context, job.payload_preview, job.folder, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/customer/jobs/:id/star', requireAuth, requireCustomer, (req, res) => {
    const job = db.prepare('SELECT * FROM jobs WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    db.prepare('UPDATE jobs SET starred = ? WHERE id = ?').run(job.starred ? 0 : 1, job.id);
    res.json({ ok: true });
  });

  app.post('/api/customer/jobs/:id/deploy', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const job = db.prepare('SELECT * FROM jobs WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    const targets = db.prepare('SELECT * FROM devices WHERE tenant_id = ? AND platform = ?').all(tid, job.platform);
    const ts = nowTs();
    const ins = db.prepare('INSERT INTO device_jobs (id, tenant_id, device_id, job_name, category, channel, size_kb, version, status, agent_substatus, mdm_substatus, status_message, scheduled_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    let deployed = 0; let pending = 0;
    for (const d of targets) {
      const needsMdm = job.channel === 'MDM' || job.channel === 'Dual';
      const ok = d.agent_online === 1 && (!needsMdm || d.mdm_channel_ok === 1);
      if (ok) deployed += 1; else pending += 1;
      ins.run(`dj-${crypto.randomBytes(3).toString('hex')}`, tid, d.id, job.name, job.job_type, job.channel, job.size_kb, job.version,
        ok ? 'Deployed' : 'Pending', d.agent_online ? 'Deployed' : 'Pending', needsMdm ? (d.mdm_channel_ok ? 'Deployed' : 'Blocked') : null,
        ok ? 'Deployed cleanly.' : 'Held: device offline or OS MDM channel not ready.', ts, ok ? ts : null);
    }
    res.json({ ok: true, total: targets.length, deployed, pending });
  });

  app.get('/api/customer/profiles', requireAuth, requireCustomer, (req, res) => {
    res.json({
      profiles: db.prepare('SELECT * FROM profiles WHERE tenant_id = ? ORDER BY updated_at DESC').all(req.user.tenant_id).map((p) => ({
        ...p,
        payloads: JSON.parse(p.payloads_json || '[]'),
        payload_config: JSON.parse(p.payload_config_json || '{}'),
      })),
    });
  });

  app.post('/api/customer/profiles', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { name, platform = 'Windows', payloads = [], payload_config = {}, folder = '\\' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Profile name required' });
    const id = `prof-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO profiles (id, tenant_id, name, platform, mode, version, size_kb, payloads_json, payload_config_json, folder, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, tid, name.trim(), platform, 'Dual-Channel', 'v1', Math.max(4.2, payloads.length * 4.5), JSON.stringify(payloads), JSON.stringify(payload_config), folder, req.user.email, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.put('/api/customer/profiles/:id', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const prof = db.prepare('SELECT * FROM profiles WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!prof) return res.status(404).json({ error: 'Profile not found' });
    const { name, platform, payloads, payload_config, folder } = req.body || {};
    const vNum = parseInt(String(prof.version || 'v1').replace(/\D/g, ''), 10) || 1;
    const nextPayloads = payloads ?? JSON.parse(prof.payloads_json || '[]');
    const nextCfg = payload_config ?? JSON.parse(prof.payload_config_json || '{}');
    db.prepare('UPDATE profiles SET name = ?, platform = ?, version = ?, size_kb = ?, payloads_json = ?, payload_config_json = ?, folder = ?, updated_by = ?, updated_at = ? WHERE id = ?')
      .run(name || prof.name, platform || prof.platform, `v${vNum + 1}`, Math.max(4.2, nextPayloads.length * 4.5), JSON.stringify(nextPayloads), JSON.stringify(nextCfg), folder || prof.folder || '\\', req.user.email, nowTs(), prof.id);
    res.json({ ok: true });
  });

  app.delete('/api/customer/profiles/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM profiles WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/profiles/:id/copy', requireAuth, requireCustomer, (req, res) => {
    const prof = db.prepare('SELECT * FROM profiles WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!prof) return res.status(404).json({ error: 'Profile not found' });
    const id = `prof-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO profiles (id, tenant_id, name, platform, mode, version, size_kb, payloads_json, payload_config_json, folder, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, prof.tenant_id, `${prof.name} (Copy)`, prof.platform, prof.mode, 'v1', prof.size_kb, prof.payloads_json, prof.payload_config_json || '{}', prof.folder || '\\', req.user.email, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/customer/profiles/:id/default', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const prof = db.prepare('SELECT * FROM profiles WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!prof) return res.status(404).json({ error: 'Profile not found' });
    db.prepare('UPDATE profiles SET is_default = 0 WHERE tenant_id = ? AND platform = ?').run(tid, prof.platform);
    db.prepare('UPDATE profiles SET is_default = 1 WHERE id = ?').run(prof.id);
    res.json({ ok: true });
  });

  // ================= ENROLLMENT RULES =================
  app.get('/api/customer/enrollment-rules', requireAuth, requireCustomer, (req, res) => {
    res.json({ rules: db.prepare('SELECT * FROM enrollment_rules WHERE tenant_id = ? ORDER BY is_default DESC, updated_at DESC').all(req.user.tenant_id) });
  });

  app.post('/api/customer/enrollment-rules', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const tenant = db.prepare('SELECT enrollment_token FROM tenants WHERE id = ?').get(tid);
    const { name, platform = 'Windows', target_group = 'All Endpoints', mode = 'QR / Account ID', management_type = 'WINDOWS DUAL ENROLLMENT', device_limit = 200, expiry_at = '2027-12-31 23:59:00' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Rule name required' });
    const id = `er-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO enrollment_rules (id, tenant_id, name, platform, target_group, mode, management_type, devices_enrolled, expiry_at, enrollment_token, device_limit, is_default, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, tid, name.trim(), platform, target_group, mode, management_type, 0, expiry_at, tenant.enrollment_token, Number(device_limit) || 200, 0, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.delete('/api/customer/enrollment-rules/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM enrollment_rules WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/enrollment-rules/:id/default', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    db.prepare('UPDATE enrollment_rules SET is_default = 0 WHERE tenant_id = ?').run(tid);
    db.prepare('UPDATE enrollment_rules SET is_default = 1 WHERE id = ? AND tenant_id = ?').run(req.params.id, tid);
    res.json({ ok: true });
  });

  // ================= CUSTOM DASHBOARDS =================
  app.get('/api/customer/dashboards', requireAuth, requireCustomer, (req, res) => {
    res.json({ dashboards: db.prepare('SELECT * FROM custom_dashboards WHERE tenant_id = ? ORDER BY is_default DESC, created_at DESC').all(req.user.tenant_id) });
  });

  app.post('/api/customer/dashboards', requireAuth, requireCustomer, (req, res) => {
    const { name, access_scope = 'My Account' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Dashboard name required' });
    const id = `cd-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO custom_dashboards (id, tenant_id, name, owner, access_scope, is_default, starred, widgets_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, name.trim(), req.user.email, access_scope, 0, 0, JSON.stringify(['fleet-summary', 'os-mix']), nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.delete('/api/customer/dashboards/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM custom_dashboards WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/dashboards/:id/default', requireAuth, requireCustomer, (req, res) => {
    db.prepare('UPDATE custom_dashboards SET is_default = 0 WHERE tenant_id = ?').run(req.user.tenant_id);
    db.prepare('UPDATE custom_dashboards SET is_default = 1 WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/dashboards/:id/star', requireAuth, requireCustomer, (req, res) => {
    const row = db.prepare('SELECT starred FROM custom_dashboards WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    db.prepare('UPDATE custom_dashboards SET starred = ? WHERE id = ?').run(row.starred ? 0 : 1, req.params.id);
    res.json({ ok: true });
  });

  // ================= INBOX MESSAGES =================
  app.get('/api/customer/inbox', requireAuth, requireCustomer, (req, res) => {
    const rows = db.prepare('SELECT * FROM inbox_messages WHERE tenant_id = ? ORDER BY created_at DESC').all(req.user.tenant_id);
    res.json({ messages: rows, unreadCount: rows.filter((m) => !m.is_read).length });
  });

  app.patch('/api/customer/inbox/read', requireAuth, requireCustomer, (req, res) => {
    const { ids = [], is_read = 1 } = req.body || {};
    const stmt = db.prepare('UPDATE inbox_messages SET is_read = ? WHERE id = ? AND tenant_id = ?');
    for (const id of ids) stmt.run(is_read ? 1 : 0, id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/inbox/:id/reply', requireAuth, requireCustomer, (req, res) => {
    const { reply_text = '' } = req.body || {};
    if (!reply_text.trim()) return res.status(400).json({ error: 'Reply cannot be empty.' });
    db.prepare('UPDATE inbox_messages SET reply_text = ?, replied_at = ?, is_read = 1 WHERE id = ? AND tenant_id = ?')
      .run(reply_text.trim(), nowTs(), req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/profiles/:id/deploy', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const prof = db.prepare('SELECT * FROM profiles WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!prof) return res.status(404).json({ error: 'Profile not found' });
    const platKey = prof.platform.startsWith('iOS') ? 'iOS' : prof.platform;
    const targets = db.prepare('SELECT * FROM devices WHERE tenant_id = ? AND platform = ?').all(tid, platKey);
    const ts = nowTs();
    const ins = db.prepare('INSERT INTO device_jobs (id, tenant_id, device_id, job_name, category, channel, size_kb, version, status, agent_substatus, mdm_substatus, status_message, scheduled_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    let deployed = 0; let pending = 0;
    for (const d of targets) {
      const ok = d.agent_online === 1 && d.mdm_channel_ok === 1;
      if (ok) { deployed += 1; db.prepare('UPDATE devices SET installed_profile = ? WHERE id = ?').run(`${prof.name} ${prof.version}`, d.id); }
      else pending += 1;
      ins.run(`dj-${crypto.randomBytes(3).toString('hex')}`, tid, d.id, prof.name, 'Profile', 'Dual', prof.size_kb, prof.version, ok ? 'Deployed' : 'Pending', d.agent_online ? 'Deployed' : 'Pending', d.mdm_channel_ok ? 'Deployed' : 'Blocked', ok ? 'Both Agent & OS MDM applied.' : 'OS MDM sub-job pending.', ts, ok ? ts : null);
    }
    res.json({ ok: true, total: targets.length, deployed, pending });
  });

  app.get('/api/customer/apps', requireAuth, requireCustomer, (req, res) => {
    res.json({
      apps: db.prepare('SELECT * FROM app_catalog WHERE tenant_id = ? ORDER BY name ASC').all(req.user.tenant_id),
      files: db.prepare('SELECT * FROM file_store WHERE tenant_id = ? ORDER BY uploaded_at DESC').all(req.user.tenant_id),
    });
  });

  app.post('/api/customer/apps', requireAuth, requireCustomer, (req, res) => {
    const { name, platform = 'Windows', package_type = 'MSI', version = '1.0.0', size_mb = 25, category = 'LOB', source_url = '', description = '' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'App name required' });
    const id = `app-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO app_catalog (id, tenant_id, name, platform, package_type, version, size_mb, install_count, category, source_url, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, name.trim(), platform, package_type, version, Number(size_mb) || 0, 0, category, String(source_url || ''), String(description || ''));
    res.status(201).json({ ok: true, id });
  });

  app.delete('/api/customer/apps/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM app_catalog WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/files', requireAuth, requireCustomer, (req, res) => {
    const { folder = 'Shared', file_name, size_label = '128 KB' } = req.body || {};
    if (!file_name?.trim()) return res.status(400).json({ error: 'File name required' });
    const id = `fs-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO file_store (id, tenant_id, folder, file_name, size_label, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, folder, file_name.trim(), size_label, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.get('/api/customer/security', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const tenant = enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(tid));
    const settings = db.prepare('SELECT * FROM tenant_settings WHERE tenant_id = ?').get(tid);
    const cves = db.prepare('SELECT * FROM cves').all();
    const devices = db.prepare('SELECT hostname, platform, os_version FROM devices WHERE tenant_id = ?').all(tid);
    res.json({
      tenant,
      settings,
      cves: cves.map((c) => {
        const affected = devices.filter((d) => d.os_version.includes(c.affected_build));
        return { ...c, affected_count: affected.length, affected_hosts: affected.map((d) => d.hostname) };
      }),
    });
  });

  app.get('/api/customer/idp', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const tenant = enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(tid));
    res.json({
      tenant,
      domains: db.prepare('SELECT * FROM idp_domains WHERE tenant_id = ? ORDER BY id ASC').all(tid),
      apps: db.prepare('SELECT * FROM idp_apps WHERE tenant_id = ? ORDER BY id ASC').all(tid),
      users: db.prepare('SELECT * FROM idp_users WHERE tenant_id = ? ORDER BY created_at DESC').all(tid),
      attributes: db.prepare('SELECT * FROM idp_attributes WHERE tenant_id = ? ORDER BY id ASC').all(tid),
      authPolicies: db.prepare('SELECT * FROM idp_auth_policies WHERE tenant_id = ? ORDER BY is_default DESC, created_at DESC').all(tid),
      providers: db.prepare('SELECT * FROM idp_providers WHERE tenant_id = ? ORDER BY created_at DESC').all(tid),
      m365Apps: db.prepare('SELECT * FROM m365_apps WHERE tenant_id = ? ORDER BY created_at DESC').all(tid).map((a) => ({
        ...a,
        domains: JSON.parse(a.domains_json || '[]'),
        attr_mapping: JSON.parse(a.attr_mapping_json || '[]'),
      })),
      auditLogs: db.prepare("SELECT * FROM activity_logs WHERE tenant_id = ? ORDER BY id DESC LIMIT 40").all(tid),
    });
  });

  app.post('/api/customer/idp/domains', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { domain, users_count = 0 } = req.body || {};
    if (!domain?.trim()) return res.status(400).json({ error: 'Domain required' });
    const clean = domain.trim().toLowerCase();
    db.prepare('INSERT INTO idp_domains (tenant_id, domain, status, users_count, os_login_enabled) VALUES (?, ?, ?, ?, ?)').run(tid, clean, 'Pending Verification', Number(users_count) || 0, 1);
    res.status(201).json({ ok: true });
  });

  app.post('/api/customer/idp/domains/:id/verify', requireAuth, requireCustomer, (req, res) => {
    db.prepare('UPDATE idp_domains SET status = ? WHERE id = ? AND tenant_id = ?').run('Verified', req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.delete('/api/customer/idp/domains/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM idp_domains WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  // Directory Users CRUD + bulk actions
  app.post('/api/customer/idp/users', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { domain, username, first_name, last_name, user_code = '-', phone = '-' } = req.body || {};
    if (!username?.trim() || !first_name?.trim()) return res.status(400).json({ error: 'Username and First Name are required.' });
    const dom = domain || (username.includes('@') ? username.split('@')[1].toLowerCase() : 'local');
    const id = `iu-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO idp_users (id, tenant_id, domain, username, first_name, last_name, user_code, phone, onboarding_status, passkey_status, account_status, mfa_enabled, licensed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, tid, dom, username.trim().toLowerCase(), first_name.trim(), (last_name || '').trim(), user_code || '-', phone || '-', 'Invite Sent', 'Not Registered', 'Enabled', 0, 1, nowTs());
    db.prepare('UPDATE idp_domains SET users_count = users_count + 1 WHERE tenant_id = ? AND domain = ?').run(tid, dom);
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/customer/idp/users/action', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { ids = [], action, value = '' } = req.body || {};
    if (!ids.length) return res.status(400).json({ error: 'Select at least one user.' });
    for (const id of ids) {
      if (action === 'enable-mfa') db.prepare('UPDATE idp_users SET mfa_enabled = 1 WHERE id = ? AND tenant_id = ?').run(id, tid);
      else if (action === 'disable') db.prepare("UPDATE idp_users SET account_status = 'Disabled' WHERE id = ? AND tenant_id = ?").run(id, tid);
      else if (action === 'enable') db.prepare("UPDATE idp_users SET account_status = 'Enabled' WHERE id = ? AND tenant_id = ?").run(id, tid);
      else if (action === 'reset-pw') db.prepare("UPDATE idp_users SET onboarding_status = 'Password Reset Sent' WHERE id = ? AND tenant_id = ?").run(id, tid);
      else if (action === 'force-pw') db.prepare("UPDATE idp_users SET onboarding_status = 'Password Set' WHERE id = ? AND tenant_id = ?").run(id, tid);
      else if (action === 'set-sdm-pin') db.prepare('UPDATE idp_users SET sdm_pin = ? WHERE id = ? AND tenant_id = ?').run(String(value || '1234'), id, tid);
      else if (action === 'delete-passkey') db.prepare("UPDATE idp_users SET passkey_status = 'Not Registered' WHERE id = ? AND tenant_id = ?").run(id, tid);
      else if (action === 'assign-license') db.prepare('UPDATE idp_users SET licensed = 1 WHERE id = ? AND tenant_id = ?').run(id, tid);
      else if (action === 'revoke-license') db.prepare('UPDATE idp_users SET licensed = 0 WHERE id = ? AND tenant_id = ?').run(id, tid);
      else if (action === 'delete') db.prepare('DELETE FROM idp_users WHERE id = ? AND tenant_id = ?').run(id, tid);
    }
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tid, null, req.user.name, `IDP_USER_${String(action).toUpperCase()}`, 'info', `Applied "${action}" to ${ids.length} directory user(s).`, nowTs());
    res.json({ ok: true, count: ids.length });
  });

  app.post('/api/customer/idp/attributes', requireAuth, requireCustomer, (req, res) => {
    const { attr_name, data_type = 'String', required = 0, description = '' } = req.body || {};
    if (!attr_name?.trim()) return res.status(400).json({ error: 'Attribute name required' });
    db.prepare('INSERT INTO idp_attributes (tenant_id, attr_name, data_type, required, description) VALUES (?, ?, ?, ?, ?)')
      .run(req.user.tenant_id, attr_name.trim(), data_type, required ? 1 : 0, description);
    res.status(201).json({ ok: true });
  });

  app.post('/api/customer/idp/auth-policies', requireAuth, requireCustomer, (req, res) => {
    const { name, mfa_required = 0, auth_methods = 'Password', device_trust = 'Any Device' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Policy name required' });
    const id = `pol-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO idp_auth_policies (id, tenant_id, name, mfa_required, auth_methods, device_trust, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, name.trim(), mfa_required ? 1 : 0, auth_methods, device_trust, 0, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/customer/idp/providers', requireAuth, requireCustomer, (req, res) => {
    const { name, provider_type = 'SAML 2.0', issuer_url } = req.body || {};
    if (!name?.trim() || !issuer_url?.trim()) return res.status(400).json({ error: 'Name and Issuer URL required' });
    const id = `ext-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO idp_providers (id, tenant_id, name, provider_type, issuer_url, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, name.trim(), provider_type, issuer_url.trim(), 'Enabled', nowTs());
    res.status(201).json({ ok: true, id });
  });

  // ================= TENANT-ISOLATED M365 / ENTRA ID & FEDERATION APPS =================
  app.get('/api/customer/m365-apps', requireAuth, requireCustomer, (req, res) => {
    const rows = db.prepare('SELECT * FROM m365_apps WHERE tenant_id = ? ORDER BY created_at DESC').all(req.user.tenant_id);
    res.json({
      apps: rows.map((a) => ({
        ...a,
        domains: JSON.parse(a.domains_json || '[]'),
        attr_mapping: JSON.parse(a.attr_mapping_json || '[]'),
      })),
    });
  });

  app.post('/api/customer/m365-apps', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const {
      name, description = '', app_type = 'Microsoft Entra ID/M365', protocol = 'SAML',
      entra_tenant_id = '', client_id = '', auth_policy_id = '', domains = [],
      auto_sync = 1, sync_freq_mins = 30, send_invite = 1, federated = 1, attr_mapping = [],
    } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Application Name is required.' });
    const id = `m365-${crypto.randomBytes(3).toString('hex')}`;
    const ts = nowTs();
    db.prepare(`
      INSERT INTO m365_apps (id, tenant_id, name, description, app_type, protocol, entra_tenant_id, client_id, auth_policy_id, domains_json, auto_sync, sync_freq_mins, send_invite, federated, attr_mapping_json, status, permission_status, last_synced_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, tid, name.trim(), description.trim(), app_type, protocol, entra_tenant_id.trim(), client_id.trim(), auth_policy_id,
      JSON.stringify(domains), auto_sync ? 1 : 0, Math.max(30, Number(sync_freq_mins) || 30), send_invite ? 1 : 0, federated ? 1 : 0,
      JSON.stringify(attr_mapping), 'Enabled', 'Permission Granted', ts, ts
    );
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tid, null, req.user.name, 'M365_APP_CREATED', 'success', `Created tenant SSO app "${name.trim()}" (${app_type} / ${protocol}).`, ts);
    res.status(201).json({ ok: true, id });
  });

  app.put('/api/customer/m365-apps/:id', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const row = db.prepare('SELECT * FROM m365_apps WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!row) return res.status(404).json({ error: 'Application not found.' });
    const b = req.body || {};
    db.prepare(`
      UPDATE m365_apps SET name = ?, description = ?, entra_tenant_id = ?, client_id = ?, auth_policy_id = ?, domains_json = ?, auto_sync = ?, sync_freq_mins = ?, send_invite = ?, federated = ?, attr_mapping_json = ? WHERE id = ? AND tenant_id = ?
    `).run(
      b.name ?? row.name,
      b.description ?? row.description,
      b.entra_tenant_id ?? row.entra_tenant_id,
      b.client_id ?? row.client_id,
      b.auth_policy_id ?? row.auth_policy_id,
      JSON.stringify(b.domains ?? JSON.parse(row.domains_json || '[]')),
      b.auto_sync !== undefined ? (b.auto_sync ? 1 : 0) : row.auto_sync,
      Math.max(30, Number(b.sync_freq_mins ?? row.sync_freq_mins) || 30),
      b.send_invite !== undefined ? (b.send_invite ? 1 : 0) : row.send_invite,
      b.federated !== undefined ? (b.federated ? 1 : 0) : row.federated,
      JSON.stringify(b.attr_mapping ?? JSON.parse(row.attr_mapping_json || '[]')),
      row.id,
      tid
    );
    res.json({ ok: true });
  });

  app.patch('/api/customer/m365-apps/:id/toggle', requireAuth, requireCustomer, (req, res) => {
    const row = db.prepare('SELECT * FROM m365_apps WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const next = row.status === 'Enabled' ? 'Disabled' : 'Enabled';
    db.prepare('UPDATE m365_apps SET status = ? WHERE id = ?').run(next, row.id);
    res.json({ ok: true, status: next });
  });

  app.post('/api/customer/m365-apps/:id/sync', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const row = db.prepare('SELECT * FROM m365_apps WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const ts = nowTs();
    db.prepare('UPDATE m365_apps SET last_synced_at = ? WHERE id = ?').run(ts, row.id);
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tid, null, req.user.name, 'M365_SYNC', 'success', `Ran directory sync for "${row.name}" (domains: ${JSON.parse(row.domains_json || '[]').join(', ') || 'none'}).`, ts);
    res.json({ ok: true, last_synced_at: ts });
  });

  app.delete('/api/customer/m365-apps/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM m365_apps WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.get('/api/customer/m365-apps/:id/metadata', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const tenant = db.prepare('SELECT slug, name FROM tenants WHERE id = ?').get(tid);
    const appRow = db.prepare('SELECT * FROM m365_apps WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!appRow) return res.status(404).json({ error: 'Application not found' });
    const issuer = `https://${tenant.slug}.npsuremdm.io/idp/${appRow.id}`;
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${issuer}">
  <md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>
    <md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${issuer}/sso"/>
    <md:SingleLogoutService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${issuer}/slo"/>
  </md:IDPSSODescriptor>
</md:EntityDescriptor>`;
    res.setHeader('Content-Disposition', `attachment; filename="npsuremdm-saml-${tenant.slug}-${appRow.id}.xml"`);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  // ================= GROUP ASSIGNMENT RULES =================
  app.get('/api/customer/group-rules', requireAuth, requireCustomer, (req, res) => {
    res.json({ rules: db.prepare('SELECT * FROM group_assignment_rules WHERE tenant_id = ? ORDER BY created_at DESC').all(req.user.tenant_id) });
  });

  app.post('/api/customer/group-rules', requireAuth, requireCustomer, (req, res) => {
    const { rule_name, source_group, include_subgroups = 1, destination_group } = req.body || {};
    if (!rule_name?.trim() || !source_group || !destination_group) return res.status(400).json({ error: 'Rule name, source, and destination groups are required.' });
    const id = `gr-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO group_assignment_rules (id, tenant_id, rule_name, source_group, include_subgroups, destination_group, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, rule_name.trim(), source_group, include_subgroups ? 1 : 0, destination_group, 1, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.patch('/api/customer/group-rules/:id/toggle', requireAuth, requireCustomer, (req, res) => {
    const r = db.prepare('SELECT enabled FROM group_assignment_rules WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!r) return res.status(404).json({ error: 'Rule not found' });
    db.prepare('UPDATE group_assignment_rules SET enabled = ? WHERE id = ?').run(r.enabled ? 0 : 1, req.params.id);
    res.json({ ok: true });
  });

  app.delete('/api/customer/group-rules/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM group_assignment_rules WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/idp/apps', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const { name, protocol = 'SAML 2.0', users_assigned = 10 } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'App name required' });
    db.prepare('INSERT INTO idp_apps (tenant_id, name, protocol, status, users_assigned) VALUES (?, ?, ?, ?, ?)').run(tid, name.trim(), protocol, 'Enabled', Number(users_assigned));
    res.status(201).json({ ok: true });
  });

  app.patch('/api/customer/idp/apps/:appId', requireAuth, requireCustomer, (req, res) => {
    const row = db.prepare('SELECT * FROM idp_apps WHERE id = ? AND tenant_id = ?').get(req.params.appId, req.user.tenant_id);
    if (!row) return res.status(404).json({ error: 'App not found' });
    const next = row.status === 'Enabled' ? 'Disabled' : 'Enabled';
    db.prepare('UPDATE idp_apps SET status = ? WHERE id = ?').run(next, row.id);
    res.json({ ok: true, status: next });
  });

  app.get('/api/customer/reports/:key', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    if (req.params.key === 'jobs-deployed') {
      return res.json({ rows: db.prepare('SELECT d.hostname, j.job_name, j.category, j.channel, j.status, j.scheduled_at FROM device_jobs j JOIN devices d ON d.id = j.device_id WHERE j.tenant_id = ?').all(tid) });
    }
    if (req.params.key === 'system-log') {
      return res.json({ rows: db.prepare('SELECT event_type, severity, actor, message, created_at FROM activity_logs WHERE tenant_id = ? ORDER BY id DESC LIMIT 50').all(tid) });
    }
    return res.json({ rows: db.prepare('SELECT hostname, display_name, user_email, platform, os_version, model, serial_number, enrollment_mode, mdm_channel_ok, encryption_on, compliance_state, last_seen FROM devices WHERE tenant_id = ?').all(tid) });
  });

  app.get('/api/customer/settings', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const tenant = enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(tid));
    const settings = db.prepare('SELECT * FROM tenant_settings WHERE tenant_id = ?').get(tid);
    const devCount = db.prepare('SELECT COUNT(*) AS c FROM devices WHERE tenant_id = ?').get(tid).c;
    const idpUsed = db.prepare('SELECT COUNT(*) AS c FROM idp_users WHERE tenant_id = ? AND licensed = 1').get(tid).c;
    const lic = db.prepare('SELECT * FROM tenant_licenses WHERE tenant_id = ?').get(tid);
    const appsCount = db.prepare('SELECT COUNT(*) AS c FROM app_catalog WHERE tenant_id = ?').get(tid).c;
    const filesCount = db.prepare('SELECT COUNT(*) AS c FROM file_store WHERE tenant_id = ?').get(tid).c;
    const appMb = db.prepare('SELECT COALESCE(SUM(size_mb), 0) AS s FROM app_catalog WHERE tenant_id = ?').get(tid).s || 0;
    const roles = db.prepare('SELECT * FROM custom_roles WHERE tenant_id = ? ORDER BY is_predefined DESC, created_at ASC').all(tid).map((r) => ({
      ...r,
      permissions: (() => { try { return JSON.parse(r.permissions_json || '[]'); } catch { return []; } })(),
    }));
    res.json({
      tenant,
      settings: {
        ...settings,
        agent_perms: (() => { try { return JSON.parse(settings?.agent_perms_json || '{}'); } catch { return {}; } })(),
        domain_sec: (() => { try { return JSON.parse(settings?.domain_sec_json || '{}'); } catch { return {}; } })(),
      },
      users: db.prepare("SELECT id, email, name, role, mfa_enabled, status, last_login FROM users WHERE tenant_id = ? AND scope = 'customer'").all(tid),
      roles,
      relayServers: db.prepare('SELECT * FROM relay_servers WHERE tenant_id = ? ORDER BY created_at DESC').all(tid),
      samlConfigs: db.prepare('SELECT * FROM saml_sso_configs WHERE tenant_id = ? ORDER BY created_at DESC').all(tid),
      sdmMappings: db.prepare('SELECT * FROM sdm_profile_mappings WHERE tenant_id = ? ORDER BY created_at DESC').all(tid),
      licenseOverview: [
        { type: 'Device License', used: devCount, total: lic?.device_limit || 50, notify: 'Enabled' },
        { type: 'IoT / Things License', used: 0, total: Math.round((lic?.device_limit || 50) / 5), notify: 'Enabled' },
        { type: 'VR / Edge License', used: 0, total: 0, notify: 'Disabled' },
        { type: 'npAccess Tunnel License', used: Math.min(devCount, 2), total: Math.round((lic?.device_limit || 50) / 2), notify: 'Enabled' },
        { type: 'npIDP Identity License', used: idpUsed, total: lic?.idp_limit || 50, notify: 'Enabled' },
      ],
      storageSummary: {
        appsCount,
        filesCount,
        usedMb: Math.round(appMb + filesCount * 1.8),
        quotaMb: 20480,
      },
    });
  });

  app.patch('/api/customer/settings', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const cur = db.prepare('SELECT * FROM tenant_settings WHERE tenant_id = ?').get(tid);
    const b = req.body || {};
    db.prepare(`
      UPDATE tenant_settings SET
        patch_management_enabled = ?, enforce_2fa = ?, four_eyes_enabled = ?, auto_approve_enroll = ?, idle_timeout_mins = ?,
        eula_enabled = ?, eula_text = ?, group_rules_enabled = ?, use_logo = ?, logo_data_url = ?, message_footer = ?,
        theme_mode = ?, theme_accent = ?, sdm_enabled_android = ?, sdm_enabled_ios = ?, sdm_enabled_windows = ?, enroll_require_approval = ?,
        entra_tenant_id = ?, entra_app_id = ?, entra_app_secret = ?, mesh_delivery_enabled = ?, email_critical_alerts = ?,
        idp_security_email = ?, idp_welcome_msg = ?, idp_cba_enabled = ?, agent_perms_json = ?, domain_sec_json = ?, language = ?
      WHERE tenant_id = ?
    `).run(
      b.patch_management_enabled !== undefined ? Number(Boolean(b.patch_management_enabled)) : cur.patch_management_enabled,
      b.enforce_2fa !== undefined ? Number(Boolean(b.enforce_2fa)) : cur.enforce_2fa,
      b.four_eyes_enabled !== undefined ? Number(Boolean(b.four_eyes_enabled)) : cur.four_eyes_enabled,
      b.auto_approve_enroll !== undefined ? Number(Boolean(b.auto_approve_enroll)) : cur.auto_approve_enroll,
      Number(b.idle_timeout_mins ?? cur.idle_timeout_mins),
      b.eula_enabled !== undefined ? Number(Boolean(b.eula_enabled)) : (cur.eula_enabled ?? 0),
      b.eula_text !== undefined ? String(b.eula_text) : (cur.eula_text ?? ''),
      b.group_rules_enabled !== undefined ? Number(Boolean(b.group_rules_enabled)) : (cur.group_rules_enabled ?? 0),
      b.use_logo !== undefined ? Number(Boolean(b.use_logo)) : (cur.use_logo ?? 0),
      b.logo_data_url !== undefined ? String(b.logo_data_url) : (cur.logo_data_url ?? ''),
      b.message_footer !== undefined ? String(b.message_footer) : (cur.message_footer ?? ''),
      b.theme_mode !== undefined ? String(b.theme_mode) : (cur.theme_mode ?? 'light'),
      b.theme_accent !== undefined ? String(b.theme_accent) : (cur.theme_accent ?? 'indigo'),
      b.sdm_enabled_android !== undefined ? Number(Boolean(b.sdm_enabled_android)) : (cur.sdm_enabled_android ?? 0),
      b.sdm_enabled_ios !== undefined ? Number(Boolean(b.sdm_enabled_ios)) : (cur.sdm_enabled_ios ?? 0),
      b.sdm_enabled_windows !== undefined ? Number(Boolean(b.sdm_enabled_windows)) : (cur.sdm_enabled_windows ?? 1),
      b.enroll_require_approval !== undefined ? Number(Boolean(b.enroll_require_approval)) : (cur.enroll_require_approval ?? 0),
      b.entra_tenant_id !== undefined ? String(b.entra_tenant_id) : (cur.entra_tenant_id ?? ''),
      b.entra_app_id !== undefined ? String(b.entra_app_id) : (cur.entra_app_id ?? ''),
      b.entra_app_secret !== undefined ? String(b.entra_app_secret) : (cur.entra_app_secret ?? ''),
      b.mesh_delivery_enabled !== undefined ? Number(Boolean(b.mesh_delivery_enabled)) : (cur.mesh_delivery_enabled ?? 0),
      b.email_critical_alerts !== undefined ? Number(Boolean(b.email_critical_alerts)) : (cur.email_critical_alerts ?? 1),
      b.idp_security_email !== undefined ? String(b.idp_security_email) : (cur.idp_security_email ?? ''),
      b.idp_welcome_msg !== undefined ? String(b.idp_welcome_msg) : (cur.idp_welcome_msg ?? ''),
      b.idp_cba_enabled !== undefined ? Number(Boolean(b.idp_cba_enabled)) : (cur.idp_cba_enabled ?? 0),
      b.agent_perms !== undefined ? JSON.stringify(b.agent_perms) : (cur.agent_perms_json ?? '{}'),
      b.domain_sec !== undefined ? JSON.stringify(b.domain_sec) : (cur.domain_sec_json ?? '{}'),
      b.language !== undefined ? String(b.language) : (cur.language ?? 'en'),
      tid
    );
    res.json({ ok: true });
  });

  app.post('/api/customer/settings/entra-validate', requireAuth, requireCustomer, (req, res) => {
    const { entra_tenant_id = '', entra_app_id = '', entra_app_secret = '' } = req.body || {};
    const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!guidRe.test(String(entra_tenant_id).trim())) {
      return res.status(400).json({ error: 'Tenant ID must be a valid UUID (e.g. 00000000-0000-4000-8000-000000000000).' });
    }
    if (!guidRe.test(String(entra_app_id).trim())) {
      return res.status(400).json({ error: 'Application (Client) ID must be a valid UUID.' });
    }
    db.prepare('UPDATE tenant_settings SET entra_tenant_id = ?, entra_app_id = ?, entra_app_secret = ? WHERE tenant_id = ?')
      .run(String(entra_tenant_id).trim(), String(entra_app_id).trim(), String(entra_app_secret).trim(), req.user.tenant_id);
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(req.user.tenant_id, null, req.user.name, 'ENTRA_ID_VALIDATED', 'success', `Validated Entra ID format & saved Tenant ID ${String(entra_tenant_id).trim().slice(0, 8)}...`, nowTs());
    res.json({ ok: true, message: 'Entra ID identifiers verified in format and saved (local demo mode — live Graph token check runs in cloud).' });
  });

  // ================= SHARED DEVICE MODE PROFILE MAPPINGS =================
  app.get('/api/customer/sdm-mappings', requireAuth, requireCustomer, (req, res) => {
    res.json({ mappings: db.prepare('SELECT * FROM sdm_profile_mappings WHERE tenant_id = ? ORDER BY created_at DESC').all(req.user.tenant_id) });
  });

  app.post('/api/customer/sdm-mappings', requireAuth, requireCustomer, (req, res) => {
    const { os = 'Windows', mapping_name, property = 'Department', condition = 'Contains', value, profile_name } = req.body || {};
    if (!mapping_name?.trim() || !value?.trim() || !profile_name?.trim()) return res.status(400).json({ error: 'Mapping name, match value, and target profile are required.' });
    const id = `sdm-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO sdm_profile_mappings (id, tenant_id, os, mapping_name, property, condition, value, profile_name, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, os, mapping_name.trim(), property, condition, value.trim(), profile_name.trim(), 1, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.delete('/api/customer/sdm-mappings/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM sdm_profile_mappings WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  // ================= RELAY SERVERS =================
  app.get('/api/customer/relay-servers', requireAuth, requireCustomer, (req, res) => {
    res.json({ servers: db.prepare('SELECT * FROM relay_servers WHERE tenant_id = ? ORDER BY created_at DESC').all(req.user.tenant_id) });
  });

  app.post('/api/customer/relay-servers', requireAuth, requireCustomer, (req, res) => {
    const { server_type = 'Primary', protocol = 'SFTP', host, port = 22, region = 'India-West', target_group = 'All Endpoints', username = '' } = req.body || {};
    if (!host?.trim()) return res.status(400).json({ error: 'Relay host / DNS name is required.' });
    const id = `rly-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO relay_servers (id, tenant_id, server_type, protocol, host, port, region, target_group, username, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, server_type, protocol, host.trim(), Number(port) || 22, region, target_group, username, 'Active', nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.delete('/api/customer/relay-servers/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM relay_servers WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  // ================= SAML SINGLE SIGN-ON CONFIGS =================
  app.get('/api/customer/saml-sso', requireAuth, requireCustomer, (req, res) => {
    res.json({ configs: db.prepare('SELECT * FROM saml_sso_configs WHERE tenant_id = ? ORDER BY created_at DESC').all(req.user.tenant_id) });
  });

  app.post('/api/customer/saml-sso', requireAuth, requireCustomer, (req, res) => {
    const { provider = 'Microsoft Entra ID', display_name, entity_id, sso_url } = req.body || {};
    if (!display_name?.trim() || !entity_id?.trim() || !sso_url?.trim()) return res.status(400).json({ error: 'Display name, Entity ID, and SSO URL are required.' });
    const id = `sso-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO saml_sso_configs (id, tenant_id, provider, display_name, entity_id, sso_url, cert_status, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, provider, display_name.trim(), entity_id.trim(), sso_url.trim(), 'Generated (SHA-256)', 1, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.patch('/api/customer/saml-sso/:id/toggle', requireAuth, requireCustomer, (req, res) => {
    const r = db.prepare('SELECT enabled FROM saml_sso_configs WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!r) return res.status(404).json({ error: 'Not found' });
    db.prepare('UPDATE saml_sso_configs SET enabled = ? WHERE id = ?').run(r.enabled ? 0 : 1, req.params.id);
    res.json({ ok: true });
  });

  app.delete('/api/customer/saml-sso/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM saml_sso_configs WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  // ================= GRANULAR RBAC ROLES =================
  app.get('/api/customer/roles', requireAuth, requireCustomer, (req, res) => {
    res.json({
      roles: db.prepare('SELECT * FROM custom_roles WHERE tenant_id = ? ORDER BY is_predefined DESC, created_at ASC').all(req.user.tenant_id).map((r) => ({
        ...r,
        permissions: (() => { try { return JSON.parse(r.permissions_json || '[]'); } catch { return []; } })(),
      })),
    });
  });

  app.post('/api/customer/roles', requireAuth, requireCustomer, (req, res) => {
    const { name, description = '', permissions = [] } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Role name is required.' });
    const id = `role-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare('INSERT INTO custom_roles (id, tenant_id, name, description, permissions_json, is_predefined, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, name.trim(), description.trim(), JSON.stringify(permissions), 0, nowTs());
    res.status(201).json({ ok: true, id });
  });

  app.put('/api/customer/roles/:id', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const row = db.prepare('SELECT * FROM custom_roles WHERE id = ? AND tenant_id = ?').get(req.params.id, tid);
    if (!row) return res.status(404).json({ error: 'Role not found.' });
    const { name, description, permissions } = req.body || {};
    db.prepare('UPDATE custom_roles SET name = ?, description = ?, permissions_json = ? WHERE id = ? AND tenant_id = ?')
      .run(name?.trim() || row.name, description ?? row.description, JSON.stringify(Array.isArray(permissions) ? permissions : JSON.parse(row.permissions_json || '[]')), row.id, tid);
    res.json({ ok: true });
  });

  app.delete('/api/customer/roles/:id', requireAuth, requireCustomer, (req, res) => {
    db.prepare('DELETE FROM custom_roles WHERE id = ? AND tenant_id = ? AND is_predefined = 0').run(req.params.id, req.user.tenant_id);
    res.json({ ok: true });
  });

  app.post('/api/customer/users', requireAuth, requireCustomer, (req, res) => {
    const tid = req.user.tenant_id;
    const lic = db.prepare('SELECT admin_seat_limit FROM tenant_licenses WHERE tenant_id = ?').get(tid);
    const used = db.prepare("SELECT COUNT(*) AS c FROM users WHERE tenant_id = ? AND scope = 'customer'").get(tid).c;
    if (used >= lic.admin_seat_limit) return res.status(403).json({ error: `Admin seat limit reached (${used}/${lic.admin_seat_limit}).` });
    const { name, email, role = 'Endpoint Operator', password = 'User@2026' } = req.body || {};
    if (!name?.trim() || !email?.trim()) return res.status(400).json({ error: 'Name and email required' });
    if (db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim())) return res.status(409).json({ error: 'Email already exists' });
    db.prepare('INSERT INTO users (email, name, role, scope, tenant_id, password_hash, mfa_enabled, status, last_login) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(email.trim(), name.trim(), role, 'customer', tid, hashPassword(password), 0, 'Active', null);
    res.status(201).json({ ok: true });
  });

  app.post('/api/customer/change-password', requireAuth, requireCustomer, (req, res) => {
    const { current_password = '', new_password = '' } = req.body || {};
    if (!current_password || !new_password) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }
    if (String(new_password).length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }
    if (current_password === new_password) {
      return res.status(400).json({ error: 'New password must be different from your current password.' });
    }
    const row = db.prepare('SELECT id, email, name, password_hash, tenant_id FROM users WHERE id = ?').get(req.user.id);
    if (!row || row.password_hash !== hashPassword(current_password)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(new_password), row.id);
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(row.tenant_id, null, row.name, 'PASSWORD_CHANGED', 'success', `${row.email} changed their workspace password.`, nowTs());
    res.json({ ok: true, message: 'Password updated successfully.' });
  });

  const distDir = path.join(__dirname, '..', 'dist');
  app.use(express.static(distDir, { index: false }));
  app.get('*', serveSpaWithBoot('customer', resolveSlugFromReq));

  return app;
}
