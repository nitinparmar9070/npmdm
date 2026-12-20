import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initDb, hashPassword } from './db.js';
import { nowTs, signToken, requireAuth, enrichTenant, serveSpaWithBoot } from './shared.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
initDb();

function generateStrongPassword(len = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const syms = '@#$!%*?';
  const all = upper + lower + digits + syms;
  const bytes = crypto.randomBytes(len);
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    syms[bytes[3] % syms.length],
  ];
  for (let i = 4; i < len; i += 1) chars.push(all[bytes[i] % all.length]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomBytes(1)[0] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function createAdminApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, portal: 'admin', port: 4200, timestamp: nowTs() });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
    if (!user || user.password_hash !== hashPassword(password)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    if (user.scope !== 'admin') {
      return res.status(403).json({ error: 'Customer accounts cannot sign into the SaaS Provider Admin console.' });
    }
    const ts = nowTs();
    db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(ts, user.id);
    const token = signToken({ id: user.id, scope: 'admin' });
    const profile = { id: user.id, email: user.email, name: user.name, role: user.role, scope: 'admin', mfa_enabled: Boolean(user.mfa_enabled), last_login: ts };
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(null, null, user.name, 'ADMIN_SIGN_IN', 'info', `${user.email} signed into SaaS Super Admin Console.`, ts);
    res.json({ token, user: profile });
  });

  app.post('/api/auth/logout', (_req, res) => res.json({ ok: true }));

  app.get('/api/auth/me', requireAuth, (req, res) => {
    if (req.user.scope !== 'admin') return res.status(403).json({ error: 'Admin scope required' });
    res.json({ user: req.user });
  });

  function requireAdmin(req, res, next) {
    if (req.user.scope !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    next();
  }

  app.get('/api/admin/overview', requireAuth, requireAdmin, (req, res) => {
    const reqHost = req.get('host') || '';
    const plans = db.prepare('SELECT * FROM plans').all().map((p) => ({
      ...p,
      price_monthly_inr: Number(p.price_monthly_inr ?? Math.round((p.price_monthly_usd || 0) * 85)),
      modules: JSON.parse(p.modules_json),
    }));
    const tenants = db.prepare('SELECT * FROM tenants ORDER BY created_at DESC').all().map((t) => enrichTenant(t, reqHost));
    const planMap = new Map(plans.map((p) => [p.id, p]));

    const totals = tenants.reduce(
      (acc, t) => {
        acc.tenants += 1;
        if (t.status === 'Active') acc.active += 1;
        if (t.status === 'Trial') acc.trial += 1;
        if (t.status === 'Suspended') acc.suspended += 1;
        acc.deviceLimit += t.license.device_limit;
        acc.deviceUsed += t.license.device_used;
        acc.idpLimit += t.license.idp_limit;
        acc.idpUsed += t.license.idp_used;
        acc.adminLimit += t.license.admin_seat_limit;
        acc.adminUsed += t.license.admin_seat_used;
        const plan = planMap.get(t.plan_id);
        if (t.status === 'Active' && plan) acc.mrrInr += t.license.device_limit * plan.price_monthly_inr;
        return acc;
      },
      { tenants: 0, active: 0, trial: 0, suspended: 0, deviceLimit: 0, deviceUsed: 0, idpLimit: 0, idpUsed: 0, adminLimit: 0, adminUsed: 0, mrrInr: 0 }
    );

    const ledger = db.prepare(`
      SELECT l.*, t.name AS tenant_name, t.slug AS tenant_slug
      FROM license_ledger l JOIN tenants t ON t.id = l.tenant_id
      ORDER BY l.id DESC LIMIT 25
    `).all();

    const audit = db.prepare(`
      SELECT a.*, t.name AS tenant_name
      FROM activity_logs a LEFT JOIN tenants t ON t.id = a.tenant_id
      ORDER BY a.id DESC LIMIT 30
    `).all();

    res.json({ totals, plans, tenants, ledger, audit });
  });

  app.put('/api/admin/plans/:id', requireAuth, requireAdmin, (req, res) => {
    const plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    const { name, tagline, price_monthly_inr, default_devices, default_idp, default_admins, modules } = req.body || {};
    const nextInr = Number(price_monthly_inr ?? plan.price_monthly_inr ?? 0);
    db.prepare(`
      UPDATE plans SET name = ?, tagline = ?, price_monthly_inr = ?, default_devices = ?, default_idp = ?, default_admins = ?, modules_json = ? WHERE id = ?
    `).run(
      name || plan.name,
      tagline || plan.tagline,
      nextInr,
      Number(default_devices ?? plan.default_devices),
      Number(default_idp ?? plan.default_idp),
      Number(default_admins ?? plan.default_admins),
      JSON.stringify(modules || JSON.parse(plan.modules_json)),
      plan.id
    );
    res.json({ ok: true });
  });

  app.post('/api/admin/tenants', requireAuth, requireAdmin, (req, res) => {
    const {
      name,
      slug,
      primary_admin_name = 'Customer IT Admin',
      primary_admin_email,
      primary_admin_password,
      industry = 'Enterprise',
      region = 'India (ap-south-1)',
      plan_id = 'plan-growth',
      status = 'Active',
      device_limit,
      idp_limit,
      admin_seat_limit,
      valid_until = '2027-12-31',
      modules,
    } = req.body || {};

    if (!name?.trim() || !slug?.trim() || !primary_admin_email?.trim()) {
      return res.status(400).json({ error: 'Organization name, subdomain slug, and Customer Admin email are required.' });
    }

    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (db.prepare('SELECT id FROM tenants WHERE slug = ?').get(cleanSlug)) {
      return res.status(409).json({ error: `Subdomain "${cleanSlug}.npsuremdm.io" already exists.` });
    }
    if (db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(primary_admin_email.trim())) {
      return res.status(409).json({ error: `Admin email "${primary_admin_email}" already exists.` });
    }

    const plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(plan_id) || db.prepare('SELECT * FROM plans LIMIT 1').get();
    const id = `t-${cleanSlug}-${crypto.randomBytes(2).toString('hex')}`;
    const ts = nowTs();
    const enrollToken = `NP-ENROLL-${cleanSlug.slice(0, 4).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const accountId = `0926${String(Math.floor(10000 + Math.random() * 89999))}`;

    const dLim = Math.max(1, Number(device_limit ?? plan.default_devices));
    const iLim = Math.max(0, Number(idp_limit ?? plan.default_idp));
    const aLim = Math.max(1, Number(admin_seat_limit ?? plan.default_admins));
    const mods = modules || JSON.parse(plan.modules_json);
    const initialPassword = (primary_admin_password && String(primary_admin_password).trim().length >= 8)
      ? String(primary_admin_password).trim()
      : generateStrongPassword(14);

    db.prepare(`
      INSERT INTO tenants (id, name, slug, primary_admin_name, primary_admin_email, industry, region, plan_id, plan_tier, status, enrollment_token, account_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name.trim(), cleanSlug, primary_admin_name.trim(), primary_admin_email.trim(), industry, region, plan.id, plan.name.split(' ')[0], status, enrollToken, accountId, ts);

    db.prepare(`
      INSERT INTO tenant_licenses (tenant_id, device_limit, idp_limit, idp_used, admin_seat_limit, valid_from, valid_until, modules_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, dLim, iLim, 1, aLim, ts.slice(0, 10), valid_until, JSON.stringify(mods));

    db.prepare('INSERT INTO users (email, name, role, scope, tenant_id, password_hash, mfa_enabled, status, last_login) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(primary_admin_email.trim(), primary_admin_name.trim(), 'Account Admin', 'customer', id, hashPassword(initialPassword), 0, 'Active', null);

    db.prepare('INSERT INTO tenant_settings (tenant_id, patch_management_enabled, enforce_2fa, four_eyes_enabled, auto_approve_enroll, idle_timeout_mins, api_key) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, 1, 0, 0, 1, 480, `npk_live_${cleanSlug.slice(0, 4)}_${crypto.randomBytes(8).toString('hex')}`);

    const insLedger = db.prepare('INSERT INTO license_ledger (tenant_id, license_type, delta_qty, new_limit, assigned_by, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insLedger.run(id, 'Device', dLim, dLim, req.user.name, `${plan.name} initial allocation`, ts);
    insLedger.run(id, 'npIDP', iLim, iLim, req.user.name, `${plan.name} npIDP seat allocation`, ts);

    const rootGrp = `g-${cleanSlug}-root`;
    const insGrp = db.prepare('INSERT INTO groups (id, tenant_id, parent_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    insGrp.run(rootGrp, id, null, 'All Endpoints', `${name.trim()} root group`, 0);
    insGrp.run(`g-${cleanSlug}-win`, id, rootGrp, 'Windows Fleet', 'Managed Windows endpoints', 1);
    insGrp.run(`g-${cleanSlug}-mac`, id, rootGrp, 'macOS Fleet', 'Managed MacBooks', 2);
    insGrp.run(`g-${cleanSlug}-mob`, id, rootGrp, 'Mobile Devices', 'iOS & Android devices', 3);

    const dom = primary_admin_email.includes('@') ? primary_admin_email.split('@')[1].trim().toLowerCase() : `${cleanSlug}.com`;
    db.prepare('INSERT INTO idp_domains (tenant_id, domain, status, users_count, os_login_enabled) VALUES (?, ?, ?, ?, ?)').run(id, dom, 'Verified', 1, 1);

    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, null, req.user.name, 'TENANT_PROVISIONED', 'success', `Provisioned ${cleanSlug}.npsuremdm.io (${dLim} Devices, ${iLim} npIDP).`, ts);

    const enriched = enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(id), req.get('host') || '');
    res.status(201).json({
      tenant: enriched,
      customerAdmin: { email: primary_admin_email.trim(), password: initialPassword },
    });
  });

  app.patch('/api/admin/tenants/:id', requireAuth, requireAdmin, (req, res) => {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const {
      name,
      industry,
      region,
      primary_admin_name,
      primary_admin_email,
    } = req.body || {};

    const nextName = name !== undefined ? String(name).trim() : tenant.name;
    const nextIndustry = industry !== undefined ? String(industry).trim() : tenant.industry;
    const nextRegion = region !== undefined ? String(region).trim() : tenant.region;
    const nextAdminName = primary_admin_name !== undefined ? String(primary_admin_name).trim() : tenant.primary_admin_name;
    const nextAdminEmail = primary_admin_email !== undefined ? String(primary_admin_email).trim() : tenant.primary_admin_email;

    if (!nextName || !nextAdminEmail) {
      return res.status(400).json({ error: 'Organization name and primary admin email are required.' });
    }

    if (nextAdminEmail.toLowerCase() !== tenant.primary_admin_email.toLowerCase()) {
      const clash = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND tenant_id != ?').get(nextAdminEmail, tenant.id);
      if (clash) return res.status(409).json({ error: `Email "${nextAdminEmail}" is already used by another account.` });
      db.prepare("UPDATE users SET email = ?, name = ? WHERE tenant_id = ? AND scope = 'customer' AND LOWER(email) = LOWER(?)")
        .run(nextAdminEmail, nextAdminName, tenant.id, tenant.primary_admin_email);
    } else if (nextAdminName !== tenant.primary_admin_name) {
      db.prepare("UPDATE users SET name = ? WHERE tenant_id = ? AND scope = 'customer' AND LOWER(email) = LOWER(?)")
        .run(nextAdminName, tenant.id, tenant.primary_admin_email);
    }

    db.prepare('UPDATE tenants SET name = ?, industry = ?, region = ?, primary_admin_name = ?, primary_admin_email = ? WHERE id = ?')
      .run(nextName, nextIndustry, nextRegion, nextAdminName, nextAdminEmail, tenant.id);

    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tenant.id, null, req.user.name, 'TENANT_EDITED', 'info', `Updated tenant profile for "${nextName}" (${nextIndustry}, ${nextRegion}).`, nowTs());

    res.json({ tenant: enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenant.id), req.get('host') || '') });
  });

  app.post('/api/admin/tenants/:id/status', requireAuth, requireAdmin, (req, res) => {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const { status, reason = '' } = req.body || {};
    const nextStatus = status === 'Active' || status === 'Trial' || status === 'Suspended'
      ? status
      : (tenant.status === 'Suspended' ? 'Active' : 'Suspended');

    db.prepare('UPDATE tenants SET status = ? WHERE id = ?').run(nextStatus, tenant.id);
    const ts = nowTs();
    const isDeact = nextStatus === 'Suspended';
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(
        tenant.id,
        null,
        req.user.name,
        isDeact ? 'TENANT_DEACTIVATED' : 'TENANT_ACTIVATED',
        isDeact ? 'warning' : 'success',
        `${isDeact ? 'Deactivated (Suspended)' : 'Activated'} tenant "${tenant.name}"${reason ? ` — ${reason}` : ''}.`,
        ts
      );

    res.json({ tenant: enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenant.id), req.get('host') || '') });
  });

  app.post('/api/admin/tenants/:id/renew', requireAuth, requireAdmin, (req, res) => {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const lic = db.prepare('SELECT * FROM tenant_licenses WHERE tenant_id = ?').get(tenant.id);
    const plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(tenant.plan_id);

    const { months = 12, valid_until = '', activate = true, note = '' } = req.body || {};
    const todayStr = new Date().toISOString().slice(0, 10);
    let nextExpiry = '';

    if (valid_until && /^\d{4}-\d{2}-\d{2}$/.test(String(valid_until).trim())) {
      nextExpiry = String(valid_until).trim();
    } else {
      const addM = Math.max(1, Number(months) || 12);
      const baseStr = (lic?.valid_until && lic.valid_until > todayStr) ? lic.valid_until : todayStr;
      const d = new Date(`${baseStr}T00:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + addM);
      nextExpiry = d.toISOString().slice(0, 10);
    }

    const ts = nowTs();
    db.prepare('UPDATE tenant_licenses SET valid_until = ? WHERE tenant_id = ?').run(nextExpiry, tenant.id);
    if (activate && tenant.status !== 'Active') {
      db.prepare("UPDATE tenants SET status = 'Active' WHERE id = ?").run(tenant.id);
    }

    const inrPerMo = (lic?.device_limit || 0) * (plan?.price_monthly_inr || 0);
    const estMonths = Math.max(1, Number(months) || 12);
    const auditNote = note?.trim() || `Renewed through ${nextExpiry}${estMonths ? ` (+${estMonths} mo)` : ''} • Est. ₹${(inrPerMo * estMonths).toLocaleString('en-IN')}`;
    db.prepare('INSERT INTO license_ledger (tenant_id, license_type, delta_qty, new_limit, assigned_by, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tenant.id, 'Renewal', 0, lic?.device_limit || 0, req.user.name, auditNote, ts);
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tenant.id, null, req.user.name, 'TENANT_RENEWED', 'success', `Renewed "${tenant.name}" until ${nextExpiry}. ${auditNote}`, ts);

    res.json({
      ok: true,
      valid_until: nextExpiry,
      tenant: enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenant.id), req.get('host') || ''),
    });
  });

  app.post('/api/admin/tenants/:id/reset-password', requireAuth, requireAdmin, (req, res) => {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const adminUser = db.prepare("SELECT * FROM users WHERE tenant_id = ? AND scope = 'customer' AND LOWER(email) = LOWER(?)").get(tenant.id, tenant.primary_admin_email)
      || db.prepare("SELECT * FROM users WHERE tenant_id = ? AND scope = 'customer' ORDER BY id ASC LIMIT 1").get(tenant.id);
    if (!adminUser) return res.status(404).json({ error: 'No customer admin account found for this tenant.' });

    const requested = req.body?.new_password ? String(req.body.new_password).trim() : '';
    const tempPassword = requested.length >= 8 ? requested : generateStrongPassword(14);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(tempPassword), adminUser.id);
    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tenant.id, null, req.user.name, 'ADMIN_PASSWORD_RESET', 'warning', `Reset primary admin password for ${adminUser.email}.`, nowTs());
    res.json({ ok: true, email: adminUser.email, temp_password: tempPassword });
  });

  app.put('/api/admin/tenants/:id/licenses', requireAuth, requireAdmin, (req, res) => {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const lic = db.prepare('SELECT * FROM tenant_licenses WHERE tenant_id = ?').get(tenant.id);

    const {
      plan_id = tenant.plan_id,
      status = tenant.status,
      device_limit = lic.device_limit,
      idp_limit = lic.idp_limit,
      admin_seat_limit = lic.admin_seat_limit,
      valid_until = lic.valid_until,
      modules = JSON.parse(lic.modules_json),
      note = 'Plan / License quota updated by SaaS Admin',
    } = req.body || {};

    const used = db.prepare('SELECT COUNT(*) AS c FROM devices WHERE tenant_id = ?').get(tenant.id).c;
    if (Number(device_limit) < used) {
      return res.status(400).json({ error: `Device limit (${device_limit}) cannot be below currently enrolled endpoints (${used}).` });
    }

    const plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(plan_id);
    const tier = plan ? plan.name.split(' ')[0] : tenant.plan_tier;
    const ts = nowTs();

    db.prepare('UPDATE tenants SET plan_id = ?, plan_tier = ?, status = ? WHERE id = ?').run(plan_id, tier, status, tenant.id);
    db.prepare('UPDATE tenant_licenses SET device_limit = ?, idp_limit = ?, admin_seat_limit = ?, valid_until = ?, modules_json = ? WHERE tenant_id = ?')
      .run(Number(device_limit), Number(idp_limit), Number(admin_seat_limit), valid_until, JSON.stringify(modules), tenant.id);

    const insLedger = db.prepare('INSERT INTO license_ledger (tenant_id, license_type, delta_qty, new_limit, assigned_by, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    if (Number(device_limit) !== lic.device_limit) insLedger.run(tenant.id, 'Device', Number(device_limit) - lic.device_limit, Number(device_limit), req.user.name, note, ts);
    if (Number(idp_limit) !== lic.idp_limit) insLedger.run(tenant.id, 'npIDP', Number(idp_limit) - lic.idp_limit, Number(idp_limit), req.user.name, note, ts);
    if (Number(admin_seat_limit) !== lic.admin_seat_limit) insLedger.run(tenant.id, 'AdminSeat', Number(admin_seat_limit) - lic.admin_seat_limit, Number(admin_seat_limit), req.user.name, note, ts);

    db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(tenant.id, null, req.user.name, 'LICENSE_UPDATED', 'success', `Updated ${tenant.name}: ${device_limit} Dev, ${idp_limit} npIDP (${tier}/${status}).`, ts);

    res.json({ tenant: enrichTenant(db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenant.id), req.get('host') || '') });
  });

  const distDir = path.join(__dirname, '..', 'dist');
  app.use(express.static(distDir, { index: false }));
  app.get('*', serveSpaWithBoot('admin'));

  return app;
}
