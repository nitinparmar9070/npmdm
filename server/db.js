import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'npsuremdm_v3.sqlite');
export const db = new DatabaseSync(dbPath);

export function hashPassword(pw) {
  return crypto.createHash('sha256').update(`npsuremdm_v3::${pw}`).digest('hex');
}

export function initDb() {
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'customer',
      tenant_id TEXT,
      password_hash TEXT NOT NULL,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      last_login TEXT
    );

    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      price_monthly_usd INTEGER NOT NULL,
      default_devices INTEGER NOT NULL,
      default_idp INTEGER NOT NULL,
      default_admins INTEGER NOT NULL,
      modules_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      primary_admin_name TEXT NOT NULL,
      primary_admin_email TEXT NOT NULL,
      industry TEXT NOT NULL DEFAULT 'Enterprise',
      region TEXT NOT NULL DEFAULT 'India (ap-south-1)',
      plan_id TEXT NOT NULL,
      plan_tier TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      enrollment_token TEXT NOT NULL,
      branding_accent TEXT NOT NULL DEFAULT '#0284C7',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_licenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT UNIQUE NOT NULL,
      device_limit INTEGER NOT NULL DEFAULT 50,
      idp_limit INTEGER NOT NULL DEFAULT 50,
      idp_used INTEGER NOT NULL DEFAULT 0,
      admin_seat_limit INTEGER NOT NULL DEFAULT 5,
      valid_from TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      modules_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS license_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      license_type TEXT NOT NULL,
      delta_qty INTEGER NOT NULL,
      new_limit INTEGER NOT NULL,
      assigned_by TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      parent_id TEXT,
      name TEXT NOT NULL,
      description TEXT,
      sort_order INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      user_email TEXT NOT NULL,
      hostname TEXT NOT NULL,
      platform TEXT NOT NULL,
      os_version TEXT NOT NULL,
      model TEXT NOT NULL,
      serial_number TEXT NOT NULL,
      agent_version TEXT NOT NULL,
      enrollment_mode TEXT NOT NULL,
      agent_online INTEGER NOT NULL DEFAULT 1,
      mdm_channel_ok INTEGER NOT NULL DEFAULT 1,
      mdm_enrollment_guid TEXT,
      orphaned_guid_count INTEGER NOT NULL DEFAULT 0,
      compliance_state TEXT NOT NULL DEFAULT 'Compliant',
      cpu_pct INTEGER NOT NULL DEFAULT 18,
      ram_used_gb REAL NOT NULL DEFAULT 6.4,
      ram_total_gb REAL NOT NULL DEFAULT 16.0,
      disk_free_gb REAL NOT NULL DEFAULT 180.0,
      disk_total_gb REAL NOT NULL DEFAULT 512.0,
      battery_pct INTEGER DEFAULT 92,
      public_ip TEXT,
      local_ip TEXT,
      wifi_ssid TEXT,
      encryption_on INTEGER NOT NULL DEFAULT 1,
      defender_on INTEGER NOT NULL DEFAULT 1,
      kiosk_locked INTEGER NOT NULL DEFAULT 0,
      lost_mode INTEGER NOT NULL DEFAULT 0,
      location_label TEXT DEFAULT 'Mumbai HQ (19.0760, 72.8777)',
      last_seen TEXT NOT NULL,
      enrolled_at TEXT NOT NULL,
      installed_profile TEXT,
      tags TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      platform TEXT NOT NULL,
      job_type TEXT NOT NULL,
      channel TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT 'v1',
      size_kb REAL NOT NULL DEFAULT 4.2,
      run_context TEXT NOT NULL DEFAULT 'SYSTEM',
      payload_preview TEXT NOT NULL,
      folder TEXT NOT NULL DEFAULT 'Root',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS device_jobs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      device_id TEXT NOT NULL,
      job_name TEXT NOT NULL,
      category TEXT NOT NULL,
      channel TEXT NOT NULL,
      size_kb REAL NOT NULL DEFAULT 4.2,
      version TEXT NOT NULL DEFAULT 'v1',
      status TEXT NOT NULL,
      agent_substatus TEXT,
      mdm_substatus TEXT,
      status_message TEXT,
      scheduled_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      platform TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'Dual-Channel',
      version TEXT NOT NULL DEFAULT 'v1',
      size_kb REAL NOT NULL DEFAULT 12.4,
      payloads_json TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_catalog (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      platform TEXT NOT NULL,
      package_type TEXT NOT NULL,
      version TEXT NOT NULL,
      size_mb REAL NOT NULL,
      install_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS file_store (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      folder TEXT NOT NULL,
      file_name TEXT NOT NULL,
      size_label TEXT NOT NULL,
      uploaded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idp_domains (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      domain TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Verified',
      users_count INTEGER NOT NULL DEFAULT 0,
      os_login_enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS idp_apps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      protocol TEXT NOT NULL DEFAULT 'SAML 2.0',
      status TEXT NOT NULL DEFAULT 'Enabled',
      users_assigned INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS cves (
      id TEXT PRIMARY KEY,
      cve_code TEXT NOT NULL,
      platform TEXT NOT NULL,
      affected_build TEXT NOT NULL,
      severity TEXT NOT NULL,
      cvss REAL NOT NULL,
      summary TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_settings (
      tenant_id TEXT PRIMARY KEY,
      patch_management_enabled INTEGER NOT NULL DEFAULT 1,
      enforce_2fa INTEGER NOT NULL DEFAULT 0,
      four_eyes_enabled INTEGER NOT NULL DEFAULT 0,
      auto_approve_enroll INTEGER NOT NULL DEFAULT 1,
      idle_timeout_mins INTEGER NOT NULL DEFAULT 480,
      api_key TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT,
      device_id TEXT,
      actor TEXT NOT NULL,
      event_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS network_discovered (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      hostname TEXT NOT NULL,
      os_guess TEXT NOT NULL,
      open_ports TEXT NOT NULL,
      deploy_status TEXT NOT NULL DEFAULT 'Unmanaged',
      last_scanned TEXT NOT NULL
    );
  `);

  const tenantCols = db.prepare('PRAGMA table_info(tenants)').all().map((c) => c.name);
  if (!tenantCols.includes('account_id')) {
    db.exec('ALTER TABLE tenants ADD COLUMN account_id TEXT');
  }
  const missingAcct = db.prepare("SELECT id, slug FROM tenants WHERE account_id IS NULL OR account_id = ''").all();
  missingAcct.forEach((t, idx) => {
    const code = t.slug === 'metalpower' ? '092600101' : t.slug === 'kritva' ? '092600202' : t.slug === 'apexbio' ? '092600303' : `09260${String(400 + idx).padStart(4, '0')}`;
    db.prepare('UPDATE tenants SET account_id = ? WHERE id = ?').run(code, t.id);
  });

  const devCols = db.prepare('PRAGMA table_info(devices)').all().map((c) => c.name);
  if (!devCols.includes('notes')) db.exec("ALTER TABLE devices ADD COLUMN notes TEXT DEFAULT ''");
  if (!devCols.includes('bucket')) db.exec("ALTER TABLE devices ADD COLUMN bucket TEXT DEFAULT 'active'");
  if (!devCols.includes('geo_fence')) db.exec("ALTER TABLE devices ADD COLUMN geo_fence TEXT DEFAULT 'Off'");
  if (!devCols.includes('time_fence')) db.exec("ALTER TABLE devices ADD COLUMN time_fence TEXT DEFAULT 'Off'");
  if (!devCols.includes('os_login_enabled')) db.exec('ALTER TABLE devices ADD COLUMN os_login_enabled INTEGER NOT NULL DEFAULT 0');
  if (!devCols.includes('enrolled_via')) db.exec("ALTER TABLE devices ADD COLUMN enrolled_via TEXT DEFAULT 'account-id'");

  const jobCols = db.prepare('PRAGMA table_info(jobs)').all().map((c) => c.name);
  if (!jobCols.includes('starred')) db.exec('ALTER TABLE jobs ADD COLUMN starred INTEGER NOT NULL DEFAULT 0');
  if (!jobCols.includes('upload_status')) db.exec("ALTER TABLE jobs ADD COLUMN upload_status TEXT DEFAULT 'Uploaded'");
  if (!jobCols.includes('eol_status')) db.exec("ALTER TABLE jobs ADD COLUMN eol_status TEXT DEFAULT 'N/A'");

  const profCols = db.prepare('PRAGMA table_info(profiles)').all().map((c) => c.name);
  if (!profCols.includes('folder')) db.exec("ALTER TABLE profiles ADD COLUMN folder TEXT DEFAULT '\\'");
  if (!profCols.includes('is_default')) db.exec('ALTER TABLE profiles ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0');
  if (!profCols.includes('payload_config_json')) db.exec("ALTER TABLE profiles ADD COLUMN payload_config_json TEXT DEFAULT '{}'");

  db.exec(`
    CREATE TABLE IF NOT EXISTS enrollment_rules (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      platform TEXT NOT NULL,
      target_group TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'QR / Account ID',
      management_type TEXT NOT NULL DEFAULT 'WINDOWS DUAL ENROLLMENT',
      devices_enrolled INTEGER NOT NULL DEFAULT 0,
      expiry_at TEXT DEFAULT '2027-12-31 23:59:00',
      enrollment_token TEXT NOT NULL,
      device_limit INTEGER NOT NULL DEFAULT 200,
      is_default INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_dashboards (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      owner TEXT NOT NULL,
      access_scope TEXT NOT NULL DEFAULT 'My Account',
      is_default INTEGER NOT NULL DEFAULT 0,
      starred INTEGER NOT NULL DEFAULT 0,
      widgets_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inbox_messages (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      sender TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'System',
      is_read INTEGER NOT NULL DEFAULT 0,
      reply_text TEXT,
      replied_at TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Ensure every existing tenant has default enrollment rules, dashboard, and welcome inbox message
  const allTenants = db.prepare('SELECT id, name, slug, primary_admin_email, enrollment_token FROM tenants').all();
  for (const t of allTenants) {
    const erCount = db.prepare('SELECT COUNT(*) AS c FROM enrollment_rules WHERE tenant_id = ?').get(t.id).c;
    if (erCount === 0) {
      const insEr = db.prepare('INSERT INTO enrollment_rules (id, tenant_id, name, platform, target_group, mode, management_type, devices_enrolled, expiry_at, enrollment_token, device_limit, is_default, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const rootGrp = db.prepare('SELECT name FROM groups WHERE tenant_id = ? AND parent_id IS NULL').get(t.id)?.name || 'All Endpoints';
      insEr.run(`er-${t.slug}-win`, t.id, 'Windows-Agent-Dual', 'Windows', rootGrp, 'QR / Account ID', 'WINDOWS DUAL ENROLLMENT', 0, '2027-12-31 23:59:00', t.enrollment_token, 200, 1, '2026-12-19 10:00:00');
      insEr.run(`er-${t.slug}-ios`, t.id, 'iOS MDM Profile', 'iOS/iPadOS', `${rootGrp}/Mobile`, 'Manual / ADE', 'IOS DEVICE ENROLLMENT', 0, '2027-12-31 23:59:00', t.enrollment_token, 100, 0, '2026-12-15 11:30:00');
      insEr.run(`er-${t.slug}-and`, t.id, 'Android Enterprise', 'Android', `${rootGrp}/Mobile`, 'Work Profile', 'ANDROID ENTERPRISE', 0, '2027-12-31 23:59:00', t.enrollment_token, 250, 0, '2026-12-12 09:15:00');
    }
    const cdCount = db.prepare('SELECT COUNT(*) AS c FROM custom_dashboards WHERE tenant_id = ?').get(t.id).c;
    if (cdCount === 0) {
      db.prepare('INSERT INTO custom_dashboards (id, tenant_id, name, owner, access_scope, is_default, starred, widgets_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(`cd-${t.slug}-1`, t.id, 'My Dashboard', t.primary_admin_email, 'My Account', 1, 1, JSON.stringify(['fleet-summary', 'attention', 'os-mix', 'activity']), '2026-12-01 11:30:00');
    }
    const ibCount = db.prepare('SELECT COUNT(*) AS c FROM inbox_messages WHERE tenant_id = ?').get(t.id).c;
    if (ibCount === 0) {
      db.prepare('INSERT INTO inbox_messages (id, tenant_id, sender, subject, body, category, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(`ib-${t.slug}-1`, t.id, 'npsuremdm System', `Welcome to ${t.name} Endpoint Console`, `Your isolated workspace (${t.slug}.npsuremdm.io) is active. Download the Windows Agent v5.0 GUI installer from Enrollment to onboard laptops using your Account ID or QR enrollment config.`, 'System', 0, '2026-12-19 09:00:00');
    }
  }

  const setCols = db.prepare('PRAGMA table_info(tenant_settings)').all().map((c) => c.name);
  if (!setCols.includes('eula_enabled')) db.exec('ALTER TABLE tenant_settings ADD COLUMN eula_enabled INTEGER NOT NULL DEFAULT 0');
  if (!setCols.includes('eula_text')) db.exec("ALTER TABLE tenant_settings ADD COLUMN eula_text TEXT DEFAULT ''");
  if (!setCols.includes('group_rules_enabled')) db.exec('ALTER TABLE tenant_settings ADD COLUMN group_rules_enabled INTEGER NOT NULL DEFAULT 0');
  if (!setCols.includes('use_logo')) db.exec('ALTER TABLE tenant_settings ADD COLUMN use_logo INTEGER NOT NULL DEFAULT 0');
  if (!setCols.includes('logo_data_url')) db.exec("ALTER TABLE tenant_settings ADD COLUMN logo_data_url TEXT DEFAULT ''");
  if (!setCols.includes('message_footer')) db.exec("ALTER TABLE tenant_settings ADD COLUMN message_footer TEXT DEFAULT 'Managed by npsuremdm'");
  if (!setCols.includes('theme_mode')) db.exec("ALTER TABLE tenant_settings ADD COLUMN theme_mode TEXT DEFAULT 'light'");
  if (!setCols.includes('theme_accent')) db.exec("ALTER TABLE tenant_settings ADD COLUMN theme_accent TEXT DEFAULT 'teal'");
  if (!setCols.includes('sdm_enabled_android')) db.exec('ALTER TABLE tenant_settings ADD COLUMN sdm_enabled_android INTEGER NOT NULL DEFAULT 0');
  if (!setCols.includes('sdm_enabled_ios')) db.exec('ALTER TABLE tenant_settings ADD COLUMN sdm_enabled_ios INTEGER NOT NULL DEFAULT 0');
  if (!setCols.includes('sdm_enabled_windows')) db.exec('ALTER TABLE tenant_settings ADD COLUMN sdm_enabled_windows INTEGER NOT NULL DEFAULT 1');
  if (!setCols.includes('enroll_require_approval')) db.exec('ALTER TABLE tenant_settings ADD COLUMN enroll_require_approval INTEGER NOT NULL DEFAULT 0');

  db.exec(`
    CREATE TABLE IF NOT EXISTS group_assignment_rules (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      rule_name TEXT NOT NULL,
      source_group TEXT NOT NULL,
      include_subgroups INTEGER NOT NULL DEFAULT 1,
      destination_group TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idp_users (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      domain TEXT NOT NULL,
      username TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      user_code TEXT DEFAULT '-',
      phone TEXT DEFAULT '-',
      onboarding_status TEXT NOT NULL DEFAULT 'Invite Sent',
      passkey_status TEXT NOT NULL DEFAULT 'Not Registered',
      account_status TEXT NOT NULL DEFAULT 'Enabled',
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      licensed INTEGER NOT NULL DEFAULT 1,
      sdm_pin TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idp_attributes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      attr_name TEXT NOT NULL,
      data_type TEXT NOT NULL DEFAULT 'String',
      required INTEGER NOT NULL DEFAULT 0,
      description TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS idp_auth_policies (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      mfa_required INTEGER NOT NULL DEFAULT 0,
      auth_methods TEXT NOT NULL DEFAULT 'Password',
      device_trust TEXT NOT NULL DEFAULT 'Any Device',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idp_providers (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      provider_type TEXT NOT NULL,
      issuer_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Enabled',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS m365_apps (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      app_type TEXT NOT NULL DEFAULT 'Microsoft Entra ID/M365',
      protocol TEXT NOT NULL DEFAULT 'SAML',
      entra_tenant_id TEXT DEFAULT '',
      client_id TEXT DEFAULT '',
      auth_policy_id TEXT DEFAULT '',
      domains_json TEXT NOT NULL DEFAULT '[]',
      auto_sync INTEGER NOT NULL DEFAULT 1,
      sync_freq_mins INTEGER NOT NULL DEFAULT 30,
      send_invite INTEGER NOT NULL DEFAULT 1,
      federated INTEGER NOT NULL DEFAULT 1,
      attr_mapping_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Enabled',
      permission_status TEXT NOT NULL DEFAULT 'Permission Granted',
      last_synced_at TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const allTenantsForIdp = db.prepare('SELECT id, name, slug, primary_admin_email, primary_admin_name FROM tenants').all();
  for (const t of allTenantsForIdp) {
    const doms = db.prepare('SELECT domain FROM idp_domains WHERE tenant_id = ?').all(t.id).map((r) => r.domain);
    const primaryDom = doms[0] || (t.primary_admin_email.includes('@') ? t.primary_admin_email.split('@')[1] : `${t.slug}.com`);

    if (db.prepare('SELECT COUNT(*) AS c FROM idp_attributes WHERE tenant_id = ?').get(t.id).c === 0) {
      const insAttr = db.prepare('INSERT INTO idp_attributes (tenant_id, attr_name, data_type, required, description) VALUES (?, ?, ?, ?, ?)');
      insAttr.run(t.id, 'username', 'String', 1, 'Primary login identifier');
      insAttr.run(t.id, 'email', 'Email', 1, 'Corporate mailbox address');
      insAttr.run(t.id, 'first_name', 'String', 1, 'Given name');
      insAttr.run(t.id, 'last_name', 'String', 1, 'Surname / family name');
      insAttr.run(t.id, 'department', 'String', 0, 'Organizational unit');
    }

    if (db.prepare('SELECT COUNT(*) AS c FROM idp_auth_policies WHERE tenant_id = ?').get(t.id).c === 0) {
      const insPol = db.prepare('INSERT INTO idp_auth_policies (id, tenant_id, name, mfa_required, auth_methods, device_trust, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      insPol.run(`pol-${t.slug}-def`, t.id, 'Default Policy', 0, 'Password', 'Any Device', 1, '2026-12-01 10:00:00');
      insPol.run(`pol-${t.slug}-zt`, t.id, 'Zero-Trust MFA Policy', 1, 'Password + TOTP / Passkey', 'Compliant Managed Device', 0, '2026-12-10 11:15:00');
    }

    if (db.prepare('SELECT COUNT(*) AS c FROM idp_users WHERE tenant_id = ?').get(t.id).c === 0) {
      const insU = db.prepare('INSERT INTO idp_users (id, tenant_id, domain, username, first_name, last_name, user_code, phone, onboarding_status, passkey_status, account_status, mfa_enabled, licensed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const [fn = 'Admin', ...lnParts] = (t.primary_admin_name || 'IT Admin').split(' ');
      insU.run(`iu-${t.slug}-1`, t.id, primaryDom, t.primary_admin_email, fn, lnParts.join(' ') || 'Admin', '-', '-', 'Password Set', 'Not Registered', 'Enabled', 1, 1, '2026-12-01 09:00:00');
      insU.run(`iu-${t.slug}-2`, t.id, primaryDom, `support@${primaryDom}`, 'IT', 'Helpdesk', '-', '-', 'Invite Sent', 'Not Registered', 'Enabled', 0, 1, '2026-12-05 14:20:00');
      insU.run(`iu-${t.slug}-3`, t.id, primaryDom, `ops@${primaryDom}`, 'Operations', 'Lead', '-', '-', 'Password Set', 'Registered', 'Enabled', 1, 1, '2026-12-08 16:45:00');
    }

    if (db.prepare('SELECT COUNT(*) AS c FROM m365_apps WHERE tenant_id = ?').get(t.id).c === 0) {
      const defaultMapping = [
        { attr: 'username', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name' },
        { attr: 'email', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress' },
        { attr: 'first_name', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname' },
        { attr: 'last_name', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname' },
      ];
      db.prepare(`
        INSERT INTO m365_apps (id, tenant_id, name, description, app_type, protocol, entra_tenant_id, client_id, auth_policy_id, domains_json, auto_sync, sync_freq_mins, send_invite, federated, attr_mapping_json, status, permission_status, last_synced_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `m365-${t.slug}-1`,
        t.id,
        `${t.slug.toUpperCase()} M365 Entra`,
        `Dedicated Microsoft 365 / Entra ID federation for ${t.name}`,
        'Microsoft Entra ID/M365',
        'SAML',
        `00000000-0000-4000-8000-${crypto.createHash('md5').update(t.slug).digest('hex').slice(0, 12)}`,
        crypto.createHash('sha1').update(`client-${t.slug}`).digest('hex').slice(0, 12),
        `pol-${t.slug}-def`,
        JSON.stringify(doms.length ? doms.slice(0, 2) : [primaryDom]),
        1,
        30,
        1,
        1,
        JSON.stringify(defaultMapping),
        'Enabled',
        'Permission Granted',
        '2026-12-19 11:30:00',
        '2026-12-11 10:36:25'
      );
    }

    if (db.prepare('SELECT COUNT(*) AS c FROM group_assignment_rules WHERE tenant_id = ?').get(t.id).c === 0) {
      const rootGrp = db.prepare('SELECT name FROM groups WHERE tenant_id = ? AND parent_id IS NULL').get(t.id)?.name || 'All Endpoints';
      const subGrp = db.prepare('SELECT name FROM groups WHERE tenant_id = ? AND parent_id IS NOT NULL LIMIT 1').get(t.id)?.name || 'Windows Fleet';
      db.prepare('INSERT INTO group_assignment_rules (id, tenant_id, rule_name, source_group, include_subgroups, destination_group, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(`gr-${t.slug}-1`, t.id, 'Auto-Route New Laptops', rootGrp, 1, subGrp, 1, '2026-12-15 10:00:00');
    }
  }

  // ===== v7 Additive Migrations (Video + Windows Agent v5.1 enhancements) =====
  const setColsV7 = db.prepare('PRAGMA table_info(tenant_settings)').all().map((c) => c.name);
  if (!setColsV7.includes('entra_tenant_id')) db.exec("ALTER TABLE tenant_settings ADD COLUMN entra_tenant_id TEXT DEFAULT ''");
  if (!setColsV7.includes('entra_app_id')) db.exec("ALTER TABLE tenant_settings ADD COLUMN entra_app_id TEXT DEFAULT ''");
  if (!setColsV7.includes('entra_app_secret')) db.exec("ALTER TABLE tenant_settings ADD COLUMN entra_app_secret TEXT DEFAULT ''");
  if (!setColsV7.includes('mesh_delivery_enabled')) db.exec('ALTER TABLE tenant_settings ADD COLUMN mesh_delivery_enabled INTEGER NOT NULL DEFAULT 0');
  if (!setColsV7.includes('email_critical_alerts')) db.exec('ALTER TABLE tenant_settings ADD COLUMN email_critical_alerts INTEGER NOT NULL DEFAULT 1');
  if (!setColsV7.includes('idp_security_email')) db.exec("ALTER TABLE tenant_settings ADD COLUMN idp_security_email TEXT DEFAULT ''");
  if (!setColsV7.includes('idp_welcome_msg')) db.exec("ALTER TABLE tenant_settings ADD COLUMN idp_welcome_msg TEXT DEFAULT 'Sign in with your organization identity'");
  if (!setColsV7.includes('idp_cba_enabled')) db.exec('ALTER TABLE tenant_settings ADD COLUMN idp_cba_enabled INTEGER NOT NULL DEFAULT 0');
  if (!setColsV7.includes('agent_perms_json')) db.exec("ALTER TABLE tenant_settings ADD COLUMN agent_perms_json TEXT DEFAULT '{}'");
  if (!setColsV7.includes('domain_sec_json')) db.exec("ALTER TABLE tenant_settings ADD COLUMN domain_sec_json TEXT DEFAULT '{}'");
  if (!setColsV7.includes('language')) db.exec("ALTER TABLE tenant_settings ADD COLUMN language TEXT DEFAULT 'en'");

  const jobColsV7 = db.prepare('PRAGMA table_info(jobs)').all().map((c) => c.name);
  if (!jobColsV7.includes('steps_json')) db.exec("ALTER TABLE jobs ADD COLUMN steps_json TEXT DEFAULT '[]'");
  if (!jobColsV7.includes('install_args')) db.exec("ALTER TABLE jobs ADD COLUMN install_args TEXT DEFAULT ''");

  const appColsV7 = db.prepare('PRAGMA table_info(app_catalog)').all().map((c) => c.name);
  if (!appColsV7.includes('category')) db.exec("ALTER TABLE app_catalog ADD COLUMN category TEXT DEFAULT 'LOB'");
  if (!appColsV7.includes('source_url')) db.exec("ALTER TABLE app_catalog ADD COLUMN source_url TEXT DEFAULT ''");
  if (!appColsV7.includes('description')) db.exec("ALTER TABLE app_catalog ADD COLUMN description TEXT DEFAULT ''");

  db.exec(`
    CREATE TABLE IF NOT EXISTS sdm_profile_mappings (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      os TEXT NOT NULL DEFAULT 'Windows',
      mapping_name TEXT NOT NULL,
      property TEXT NOT NULL DEFAULT 'Department',
      condition TEXT NOT NULL DEFAULT 'Contains',
      value TEXT NOT NULL,
      profile_name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS relay_servers (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      server_type TEXT NOT NULL DEFAULT 'Primary',
      protocol TEXT NOT NULL DEFAULT 'SFTP',
      host TEXT NOT NULL,
      port INTEGER NOT NULL DEFAULT 22,
      region TEXT NOT NULL DEFAULT 'India-West',
      target_group TEXT NOT NULL DEFAULT 'All Endpoints',
      username TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saml_sso_configs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      display_name TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      sso_url TEXT NOT NULL,
      cert_status TEXT NOT NULL DEFAULT 'Pending Upload',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_roles (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      permissions_json TEXT NOT NULL DEFAULT '[]',
      is_predefined INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  const allPermCategories = [
    'Fleet Groups & Tags',
    'Device Actions & Remote',
    'Automation Jobs & Scripts',
    'Policy Blueprints (Profiles)',
    'App & Package Catalog',
    'File Store & Relay',
    'Reports & Scheduled Exports',
    'Account & Security Settings',
    'Users, Roles & Licensing',
    'Inbox & Alerts',
  ];
  for (const t of allTenantsForIdp) {
    if (db.prepare('SELECT COUNT(*) AS c FROM custom_roles WHERE tenant_id = ?').get(t.id).c === 0) {
      const insRole = db.prepare('INSERT INTO custom_roles (id, tenant_id, name, description, permissions_json, is_predefined, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
      insRole.run(`role-${t.slug}-super`, t.id, 'Super User', 'Full administrative control across all modules and tenant settings.', JSON.stringify(allPermCategories), 1, '2026-12-01 09:00:00');
      insRole.run(`role-${t.slug}-admin`, t.id, 'UEM Admin', 'Broad device, profile, job, and app management privileges.', JSON.stringify(allPermCategories.slice(0, 8)), 1, '2026-12-01 09:00:00');
      insRole.run(`role-${t.slug}-ro`, t.id, 'Read Only Auditor', 'Visibility into fleet posture, reports, and compliance logs.', JSON.stringify(['Fleet Groups & Tags', 'Reports & Scheduled Exports', 'Inbox & Alerts']), 1, '2026-12-01 09:00:00');
      insRole.run(`role-${t.slug}-sup`, t.id, 'Support Engineer', 'Remote actions, diagnostics, script pushes, and device inbox.', JSON.stringify(['Fleet Groups & Tags', 'Device Actions & Remote', 'Automation Jobs & Scripts', 'Inbox & Alerts']), 1, '2026-12-01 09:00:00');
    }
    const tsRow = db.prepare('SELECT idp_security_email FROM tenant_settings WHERE tenant_id = ?').get(t.id);
    if (tsRow && !tsRow.idp_security_email) {
      db.prepare('UPDATE tenant_settings SET idp_security_email = ? WHERE tenant_id = ?').run(t.primary_admin_email, t.id);
    }
  }

  const planCols = db.prepare('PRAGMA table_info(plans)').all().map((c) => c.name);
  if (!planCols.includes('price_monthly_inr')) {
    db.exec('ALTER TABLE plans ADD COLUMN price_monthly_inr INTEGER');
    db.prepare('UPDATE plans SET price_monthly_inr = ? WHERE id = ?').run(349, 'plan-starter');
    db.prepare('UPDATE plans SET price_monthly_inr = ? WHERE id = ?').run(699, 'plan-growth');
    db.prepare('UPDATE plans SET price_monthly_inr = ? WHERE id = ?').run(1199, 'plan-enterprise');
    db.exec('UPDATE plans SET price_monthly_inr = price_monthly_usd * 85 WHERE price_monthly_inr IS NULL');
  }

  const planCount = db.prepare('SELECT COUNT(*) AS c FROM plans').get().c;
  if (planCount === 0) {
    const insPlan = db.prepare('INSERT INTO plans (id, name, tagline, price_monthly_usd, price_monthly_inr, default_devices, default_idp, default_admins, modules_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insPlan.run('plan-starter', 'Starter UEM', 'Core MDM, Agent & App Delivery', 4, 349, 25, 30, 5, JSON.stringify(['Dual-MDM', 'App-Store', 'File-Store', 'Remote-Actions']));
    insPlan.run('plan-growth', 'Growth UEM + npIDP', 'Full MDM, Automation, Patch & Identity SSO', 8, 699, 100, 125, 10, JSON.stringify(['Dual-MDM', 'npIDP-SSO', 'Patch-CVE', 'App-Store', 'File-Store', 'Remote-Actions', 'Reports']));
    insPlan.run('plan-enterprise', 'Enterprise Zero-Trust', 'Full Platform + DLP, JIT Admin, LAPS, BIOS & 4-Eyes', 14, 1199, 250, 300, 25, JSON.stringify(['Dual-MDM', 'npIDP-SSO', 'Patch-CVE', 'USB-DLP', 'JIT-LAPS', 'Kiosk-Geofence', 'App-Store', 'File-Store', 'Remote-Actions', 'Reports', 'Four-Eyes']));
  }

  // Always ensure at least one SaaS Super Admin exists (clean prod/stage mode safe!)
  const skipDemo = String(process.env.SKIP_DEMO_SEED || '').toLowerCase() === 'true';
  const adminEmail = (process.env.SUPER_ADMIN_EMAIL || 'admin@npsuremdm.io').trim();
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD || 'NpAdmin@2026';
  const adminCount = db.prepare("SELECT COUNT(*) AS c FROM users WHERE scope = 'admin'").get().c;
  if (adminCount === 0) {
    db.prepare('INSERT INTO users (email, name, role, scope, tenant_id, password_hash, mfa_enabled, status, last_login) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(adminEmail, 'Nitin Parmar', 'SaaS Super Admin', 'admin', null, hashPassword(adminPassword), 0, 'Active', null);
  }

  // Always seed CVE reference catalog (not customer demo data)
  const cveCount = db.prepare('SELECT COUNT(*) AS c FROM cves').get().c;
  if (cveCount === 0) {
    const insCveRef = db.prepare('INSERT INTO cves (id, cve_code, platform, affected_build, severity, cvss, summary) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insCveRef.run('cve-1', 'CVE-2026-44102', 'Windows', 'Windows 11 Pro (26300)', 'High', 8.1, 'Windows Kerberos elevation of privilege addressed in Dec 2026 cumulative update');
    insCveRef.run('cve-2', 'CVE-2026-41988', 'Windows', 'Windows 11 Pro (26100)', 'Critical', 9.2, 'Win32k local privilege escalation — requires Patch Ring A');
    insCveRef.run('cve-3', 'CVE-2026-38910', 'macOS', 'macOS 26.6', 'Medium', 6.4, 'WebKit memory handling patch recommended via ADE Software Update');
    insCveRef.run('cve-4', 'CVE-2026-31004', 'Android', 'Android 14', 'Medium', 5.9, 'Media framework security bulletin Dec 2026');
  }

  const tenantCount = db.prepare('SELECT COUNT(*) AS c FROM tenants').get().c;
  if (!skipDemo && tenantCount === 0) {
    const insUser = db.prepare('INSERT INTO users (email, name, role, scope, tenant_id, password_hash, mfa_enabled, status, last_login) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    // Customer Tenant Admins (separate /c/:slug portal)
    insUser.run('ithelpdesk@metalpower.net', 'Metal Power IT', 'Account Admin', 'customer', 't-metal', hashPassword('Metal@2026'), 0, 'Active', '2026-12-18 15:30:00');
    insUser.run('ops@metalpower.net', 'Rupesh Pujare', 'Endpoint Operator', 'customer', 't-metal', hashPassword('Metal@2026'), 0, 'Active', '2026-12-17 18:10:00');
    insUser.run('it@kritva.com', 'Rohan Verma', 'Account Admin', 'customer', 't-kritva', hashPassword('Kritva@2026'), 1, 'Active', '2026-12-18 11:20:00');
    insUser.run('admin@apexbio.in', 'Dr. Meera Shah', 'Account Admin', 'customer', 't-apex', hashPassword('Apex@2026'), 1, 'Active', '2026-12-17 14:05:00');

    const insTenant = db.prepare('INSERT INTO tenants (id, name, slug, primary_admin_name, primary_admin_email, industry, region, plan_id, plan_tier, status, enrollment_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insTenant.run('t-metal', 'Metal Power Analytical Pvt Ltd', 'metalpower', 'Metal Power IT', 'ithelpdesk@metalpower.net', 'Analytical Instruments', 'India (ap-south-1)', 'plan-enterprise', 'Enterprise', 'Active', 'NP-ENROLL-MPA-9021', '2026-09-10 10:00:00');
    insTenant.run('t-kritva', 'Kritva Digital Systems', 'kritva', 'Rohan Verma', 'it@kritva.com', 'Software & Engineering', 'India (ap-south-1)', 'plan-growth', 'Growth', 'Active', 'NP-ENROLL-KRT-4418', '2026-10-01 11:30:00');
    insTenant.run('t-apex', 'Apex BioPharma Labs', 'apexbio', 'Dr. Meera Shah', 'admin@apexbio.in', 'Life Sciences', 'India (ap-south-1)', 'plan-starter', 'Starter', 'Trial', 'NP-ENROLL-APX-7730', '2026-12-01 09:15:00');

    const insLic = db.prepare('INSERT INTO tenant_licenses (tenant_id, device_limit, idp_limit, idp_used, admin_seat_limit, valid_from, valid_until, modules_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    insLic.run('t-metal', 150, 200, 189, 25, '2026-09-10', '2027-09-10', JSON.stringify(['Dual-MDM', 'npIDP-SSO', 'Patch-CVE', 'USB-DLP', 'JIT-LAPS', 'Kiosk-Geofence', 'App-Store', 'File-Store', 'Remote-Actions', 'Reports', 'Four-Eyes']));
    insLic.run('t-kritva', 75, 100, 82, 10, '2026-10-01', '2027-10-01', JSON.stringify(['Dual-MDM', 'npIDP-SSO', 'Patch-CVE', 'App-Store', 'File-Store', 'Remote-Actions', 'Reports']));
    insLic.run('t-apex', 25, 30, 18, 5, '2026-12-01', '2027-01-15', JSON.stringify(['Dual-MDM', 'App-Store', 'File-Store', 'Remote-Actions']));

    const insSet = db.prepare('INSERT INTO tenant_settings (tenant_id, patch_management_enabled, enforce_2fa, four_eyes_enabled, auto_approve_enroll, idle_timeout_mins, api_key) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insSet.run('t-metal', 1, 0, 0, 1, 480, 'npk_live_mpa_98fa12c08e44b199');
    insSet.run('t-kritva', 1, 1, 0, 1, 240, 'npk_live_krt_33cd90a17f22e811');
    insSet.run('t-apex', 0, 1, 0, 1, 120, 'npk_trial_apx_55ab01d91c112200');

    const insLedger = db.prepare('INSERT INTO license_ledger (tenant_id, license_type, delta_qty, new_limit, assigned_by, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insLedger.run('t-metal', 'Device', 150, 150, 'Nitin Parmar', 'Enterprise Annual Base Pack', '2026-09-10 10:05:00');
    insLedger.run('t-metal', 'npIDP', 150, 150, 'Nitin Parmar', 'Base npIDP Identity Pack', '2026-09-10 10:05:00');
    insLedger.run('t-metal', 'npIDP', 50, 200, 'Nitin Parmar', 'Add-on +50 npIDP seats (#INV-109005)', '2026-12-04 12:00:00');
    insLedger.run('t-kritva', 'Device', 75, 75, 'Nitin Parmar', 'Growth Plan Allocation', '2026-10-01 11:35:00');
    insLedger.run('t-apex', 'Device', 25, 25, 'Nitin Parmar', '45-Day Trial Evaluation', '2026-12-01 09:20:00');

    const insGrp = db.prepare('INSERT INTO groups (id, tenant_id, parent_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    insGrp.run('g-metal-root', 't-metal', null, 'All Endpoints', 'Metal Power global managed devices', 0);
    insGrp.run('g-metal-win', 't-metal', 'g-metal-root', 'Corporate Windows', 'Windows 11 Pro & Desktop fleet', 1);
    insGrp.run('g-metal-mac', 't-metal', 'g-metal-root', 'Apple MacBook Fleet', 'ADE supervised macOS laptops', 2);
    insGrp.run('g-metal-mob', 't-metal', 'g-metal-root', 'Mobile (iOS & Android)', 'BYOD & Work Profile devices', 3);
    insGrp.run('g-kritva-root', 't-kritva', null, 'All Endpoints', 'Kritva engineering & ops endpoints', 0);
    insGrp.run('g-kritva-win', 't-kritva', 'g-kritva-root', 'Windows Workstations', 'Dev & QA workstations', 1);
    insGrp.run('g-kritva-mac', 't-kritva', 'g-kritva-root', 'macOS Studio', 'Product & Design Macs', 2);
    insGrp.run('g-apex-root', 't-apex', null, 'All Endpoints', 'Apex BioPharma devices', 0);
    insGrp.run('g-apex-lab', 't-apex', 'g-apex-root', 'Lab Terminals', 'Cleanroom & QC endpoints', 1);

    const insDev = db.prepare(`
      INSERT INTO devices (
        id, tenant_id, group_id, display_name, user_email, hostname, platform, os_version, model,
        serial_number, agent_version, enrollment_mode, agent_online, mdm_channel_ok,
        mdm_enrollment_guid, orphaned_guid_count, compliance_state, cpu_pct, ram_used_gb,
        ram_total_gb, disk_free_gb, disk_total_gb, battery_pct, public_ip, local_ip,
        wifi_ssid, encryption_on, defender_on, kiosk_locked, lost_mode, location_label,
        last_seen, enrolled_at, installed_profile, tags
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedDevs = [
      ['dev-m1', 't-metal', 'g-metal-win', 'Ojaswini Khane', 'ojaswini.khane@metalpower.net', 'MPAMUMLAP192', 'Windows', 'Windows 11 Pro (26300)', 'Lenovo ThinkPad E14 Gen 4', 'PG03K19A', '3.0.1', 'Dual-Enrolled', 1, 1, '8C12F9A0-44B1-4E91-9A21-77D1009911AA', 0, 'Compliant', 18, 7.2, 16, 290.4, 512, 92, '202.149.217.118', '192.168.0.104', 'MPA-House', 1, 1, 0, 0, 'Mumbai HQ • Floor 3', '2026-12-18 16:15:10', '2026-10-01 10:12:00', 'Windows-OS-Login-Policy v22', '["Dual-OK","BitLocker"]'],
      ['dev-m2', 't-metal', 'g-metal-win', 'Rupesh Pujare', 'rupesh.pujare@metalpower.net', 'MPAMUMLAP206', 'Windows', 'Windows 11 Pro (26300)', 'Lenovo ThinkPad E14 Gen 4', 'PG03TSF4', '3.0.1', 'Agent-Only', 1, 0, '16D3CF41-2F5F-4DAE-9E7A-D3C43C1B7B54', 3, 'Non-Compliant', 31, 5.4, 16, 418.1, 474, 81, '202.149.217.118', '192.168.0.238', 'MPA-House', 0, 1, 0, 0, 'Mumbai HQ • Floor 2', '2026-12-18 16:18:02', '2026-12-04 15:36:38', 'None (MDM Broken)', '["Orphaned-MDM","WNS-4603"]'],
      ['dev-m3', 't-metal', 'g-metal-win', 'Namrata Garule', 'namrata.garule@metalpower.net', 'MPAMUMLAP083', 'Windows', 'Windows 11 Pro (26300)', 'Dell OptiPlex 7010', '9K2M4X3', '3.0.1', 'Dual-Enrolled', 1, 1, '4B90E112-88C2-41F0-8122-AB10928374CC', 0, 'Compliant', 14, 7.1, 16, 210.4, 512, null, '202.149.217.118', '192.168.1.45', 'Ethernet-LAN', 1, 1, 0, 0, 'Mumbai HQ • Finance', '2026-12-18 16:11:44', '2026-09-18 09:40:15', 'Default pro policy v8', '["Desktop","Dual-OK"]'],
      ['dev-m4', 't-metal', 'g-metal-win', 'HR Operations', 'hroperations@metalpower.net', 'MPAMUMLAP154', 'Windows', 'Windows 11 Pro (26100)', 'Lenovo ThinkPad T14', 'PF38K91A', '3.0.1', 'Agent-Only', 1, 0, null, 0, 'Warning', 22, 6.9, 16, 180.5, 512, 74, '202.149.217.118', '192.168.0.155', 'MPA-House', 0, 1, 0, 0, 'Mumbai HQ • HR', '2026-12-18 16:14:10', '2026-10-01 14:36:51', 'None (Agent-Only)', '["Needs-Dual-Enroll"]'],
      ['dev-m5', 't-metal', 'g-metal-win', 'Claim Verifier', 'claimverifier@metalpower.net', 'MPAMUMLAP215', 'Windows', 'Windows 11 Pro (26300)', 'Lenovo ThinkPad E14 Gen 4', 'PG03X12Q', '3.0.1', 'Dual-Enrolled', 0, 1, '9A412C33-20D1-4D88-8877-FF0011223344', 0, 'Warning', 0, 8.0, 16, 36.2, 512, 39, '103.82.19.44', '192.168.8.19', 'Remote-VPN', 1, 1, 0, 0, 'Field Remote (VPN)', '2026-12-17 19:42:10', '2026-11-30 10:11:00', 'Default pro policy v8', '["Low-Disk"]'],
      ['dev-m6', 't-metal', 'g-metal-mac', 'Shubham R.', 'shubham.r@metalpower.net', 'MPA-MAC-004', 'macOS', 'macOS 26.6', 'MacBook Air M3', 'C02YM123MD6R', '3.0.1', 'ADE-Supervised', 1, 1, 'ADE-99102-MAC004', 0, 'Compliant', 11, 11.2, 24, 340.8, 512, 95, '202.149.217.118', '192.168.0.180', 'MPA-House', 1, 1, 0, 0, 'Mumbai HQ • Design', '2026-12-18 16:17:10', '2026-10-19 10:30:00', 'GTB Certificate Profile', '["Apple-ADE","FileVault"]'],
      ['dev-m7', 't-metal', 'g-metal-mac', 'Ananya Deshmukh', 'ananya.d@metalpower.net', 'MPA-MAC-011', 'macOS', 'macOS 26.6', 'MacBook Neo', 'C02ZK881P3XY', '3.0.1', 'ADE-Supervised', 1, 1, 'ADE-99102-MAC011', 0, 'Compliant', 19, 14.4, 32, 610.0, 1024, 83, '202.149.217.118', '192.168.0.192', 'MPA-House', 1, 1, 0, 0, 'Mumbai HQ • Leadership', '2026-12-18 16:12:45', '2026-11-02 15:10:00', 'GTB Certificate Profile', '["Apple-ADE"]'],
      ['dev-m8', 't-metal', 'g-metal-mob', 'Executive iPhone', 'exec.ios@metalpower.net', 'MPA-IOS-001', 'iOS', 'iOS 26.6.1', 'iPhone 15 128GB Black', 'G6TP9912K01A', '3.0.1', 'MDM-Only', 1, 1, 'IOS-APNS-001928', 0, 'Compliant', 8, 3.2, 6, 84.0, 128, 89, '202.149.217.118', '192.168.0.212', 'MPA-House', 1, 1, 0, 0, 'Mumbai • Roaming', '2026-12-18 16:13:00', '2026-10-09 14:00:00', 'IOS BYOD profile v2', '["APNS-OK"]'],
      ['dev-m9', 't-metal', 'g-metal-mob', 'Field Sales 01', 'field01@metalpower.net', 'MPA-AND-001', 'Android', 'Android 14', 'Samsung SM-E566B', 'RZ8W4091XKP', '3.0.1', 'Android-Work', 1, 1, 'AE-WORK-882190', 0, 'Compliant', 12, 3.8, 8, 92.4, 128, 67, '152.58.12.90', '10.42.0.14', '5G-Cellular', 1, 1, 0, 0, 'Pune Field Zone', '2026-12-18 16:16:18', '2026-09-25 13:12:00', 'Work Profile BYOD v3', '["PlayEMM"]'],
      ['dev-m10', 't-metal', 'g-metal-mob', 'Factory Kiosk', 'kiosk02@metalpower.net', 'MPA-KIOSK-02', 'Android', 'Android 14', 'OnePlus CPH2467', 'OP99128374A', '3.0.1', 'Android-Work', 1, 1, 'AE-KIOSK-771204', 0, 'Compliant', 9, 2.9, 8, 104.0, 128, 98, '202.149.217.118', '192.168.0.244', 'MPA-Shopfloor', 1, 1, 1, 0, 'Plant Gate 2 (Geofence OK)', '2026-12-18 16:18:50', '2026-09-12 09:00:00', 'Work Profile BYOD v3', '["Kiosk-Locked","Geofence"]'],

      ['dev-k1', 't-kritva', 'g-kritva-win', 'Nitin Parmar', 'nitin@kritva.com', 'KTPL-LPT-010', 'Windows', 'Windows 11 Pro (26100)', 'Dell Latitude 7440', 'KT90112A', '3.0.1', 'Dual-Enrolled', 1, 1, 'AA11BB22-3344-4555-8666-778899001122', 0, 'Compliant', 24, 14.2, 32, 340.0, 512, 91, '49.205.88.14', '192.168.0.60', 'Kritva-HQ', 1, 1, 0, 0, 'Mumbai • Kritva HQ', '2026-12-18 16:19:00', '2026-10-05 10:00:00', 'Kritva-Dev-Baseline v3', '["Dual-OK"]'],
      ['dev-k2', 't-kritva', 'g-kritva-win', 'DevOps Runner', 'devops@kritva.com', 'KTPL-WS-004', 'Windows', 'Windows 11 Pro (26100)', 'HP ZBook Studio G10', 'KT88201B', '3.0.1', 'Dual-Enrolled', 1, 1, 'BB22CC33-4455-4666-9777-889900112233', 0, 'Compliant', 46, 26.8, 64, 590.0, 1024, 100, '49.205.88.14', '192.168.0.72', 'Kritva-HQ', 1, 1, 0, 0, 'Server Rack B', '2026-12-18 16:14:40', '2026-10-08 11:20:00', 'Kritva-Dev-Baseline v3', '["CI-Node"]'],
      ['dev-k3', 't-kritva', 'g-kritva-mac', 'Aarti Shah', 'aarti@kritva.com', 'KTPL-MAC-002', 'macOS', 'macOS Sequoia 15.2', 'MacBook Pro 14" M3', 'C02KT991M3P', '3.0.1', 'ADE-Supervised', 1, 1, 'ADE-KT-002', 0, 'Compliant', 13, 12.0, 24, 410.0, 512, 87, '49.205.88.14', '192.168.0.84', 'Kritva-HQ', 1, 1, 0, 0, 'Studio Floor', '2026-12-18 16:10:12', '2026-10-12 09:45:00', 'Kritva-macOS-Sec v2', '["Apple-ADE"]'],
      ['dev-a1', 't-apex', 'g-apex-lab', 'Lab Instrument PC 1', 'lab01@apexbio.in', 'APEX-LAB-01', 'Windows', 'Windows 11 Pro (26100)', 'Dell OptiPlex 5090', 'APX0019L', '3.0.1', 'Dual-Enrolled', 1, 1, 'DD44EE55-6677-4888-9999-001122334455', 0, 'Compliant', 16, 8.2, 16, 380.0, 512, null, '182.74.112.9', '192.168.20.11', 'Apex-Lab-VLAN', 1, 1, 1, 0, 'Cleanroom Wing A', '2026-12-18 16:11:10', '2026-12-02 10:00:00', 'Apex-USB-Lockdown v1', '["USB-Blocked"]'],
      ['dev-a2', 't-apex', 'g-apex-lab', 'Dr. Meera Shah', 'admin@apexbio.in', 'APEX-LAP-02', 'Windows', 'Windows 11 Pro (26100)', 'HP EliteBook 840 G10', 'APX0028H', '3.0.1', 'Dual-Enrolled', 1, 1, 'EE55FF66-7788-4999-AAAA-112233445566', 0, 'Compliant', 20, 9.1, 32, 412.0, 512, 95, '182.74.112.9', '192.168.20.22', 'Apex-Corp', 1, 1, 0, 0, 'Admin Block', '2026-12-18 16:12:55', '2026-12-02 11:15:00', 'Apex-USB-Lockdown v1', '["Dual-OK"]']
    ];
    for (const d of seedDevs) insDev.run(...d);

    const insTplJob = db.prepare('INSERT INTO jobs (id, tenant_id, name, platform, job_type, channel, version, size_kb, run_context, payload_preview, folder, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insTplJob.run('tpl-m1', 't-metal', 'WINDOW-NAS-MAP-DRIVE', 'Windows', 'Run Script', 'Agent', 'v54', 26.5, 'Active User', 'net use Z: \\\\BLACKbox-Metal\\Department Data /persistent:yes', 'Root', '2026-12-17 14:10:00');
    insTplJob.run('tpl-m2', 't-metal', 'Windows-npIDP-NAS-Drive-Mapping', 'Windows', 'Composite Job', 'Dual', 'v11', 1.7, 'SYSTEM', 'Step 1: Windows-OS-Login-Policy -> Step 2: Delay 60s -> Step 3: WINDOW-NAS-MAP-DRIVE -> Step 4: WIN-RESTART', 'Root', '2026-12-17 14:00:00');
    insTplJob.run('tpl-m3', 't-metal', 'WIN-USB-ReadOnly-Mode', 'Windows', 'Run Script', 'Agent', 'v1', 1.8, 'SYSTEM', 'Set-ItemProperty HKLM:\\SYSTEM\\CurrentControlSet\\Control\\StorageDevicePolicies -Name WriteProtect -Value 1', 'Root', '2026-12-15 11:20:00');
    insTplJob.run('tpl-m4', 't-metal', 'WIN-CLEAN-USER-PROFILE', 'Windows', 'Run Script', 'Agent', 'v9', 11.6, 'SYSTEM', 'Cleans inactive employee C:\\Users profiles while preserving Admin & Managed SSO accounts', 'Root', '2026-12-08 17:25:00');
    insTplJob.run('tpl-m5', 't-metal', 'DLP Agent for Windows_16.6.1', 'Windows', 'Install Application', 'Agent', 'v2', 188200, 'SYSTEM', 'msiexec /i GTB_DLP_16.6.1.msi /qn /norestart', 'Root', '2026-10-29 15:00:00');
    insTplJob.run('tpl-m6', 't-metal', 'GTB - Post Install - Agent Configuration', 'macOS', 'Run Script', 'Agent', 'v3', 3.4, 'root', '/usr/local/gtb/configure --server=dlp.metalpower.net', 'Root', '2026-11-19 12:15:00');
    insTplJob.run('tpl-m7', 't-metal', 'Deploy Google Chrome', 'Windows', 'Deploy Google Chrome', 'Agent', 'v1', 94000, 'SYSTEM', 'Managed enterprise Chrome stable channel auto-update', 'Auto Created Jobs', '2026-11-01 10:00:00');
    insTplJob.run('tpl-m8', 't-metal', 'BitLocker Silent Recovery Escrow', 'Windows', 'BitLocker Management', 'MDM', 'v1', 2.2, 'MDM', 'Enforce XTS-AES-256 + backup recovery key to portal', 'Root', '2026-12-01 09:00:00');
    insTplJob.run('tpl-k1', 't-kritva', 'Kritva-Dev-Tooling-Setup', 'Windows', 'Composite Job', 'Agent', 'v2', 8.4, 'SYSTEM', 'Install Git, Node 24 LTS, VS Code & Docker Desktop', 'Root', '2026-11-12 10:00:00');
    insTplJob.run('tpl-a1', 't-apex', 'Apex-USB-Disable-Job', 'Windows', 'Run Script', 'Agent', 'v1', 1.4, 'SYSTEM', 'Disable USBSTOR driver on lab stations', 'Root', '2026-12-02 10:00:00');

    const insJob = db.prepare('INSERT INTO device_jobs (id, tenant_id, device_id, job_name, category, channel, size_kb, version, status, agent_substatus, mdm_substatus, status_message, scheduled_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insJob.run('dj-1', 't-metal', 'dev-m2', 'Windows-OS-Login-Policy', 'Profile', 'Dual', 85.9, 'v22', 'Pending', 'Deployed', 'Pending', 'Agent payload applied; OS MDM sub-job stuck behind orphaned GUID 16D3CF41-...', '2026-12-18 12:22:58', null);
    insJob.run('dj-2', 't-metal', 'dev-m2', 'WINDOW-NAS-MAP-DRIVE', 'Script', 'Agent', 26.5, 'v54', 'Deployed', 'Deployed', null, 'NAS drives mapped cleanly in active session.', '2026-12-18 11:10:00', '2026-12-18 11:10:14');
    insJob.run('dj-3', 't-metal', 'dev-m1', 'Windows-OS-Login-Policy', 'Profile', 'Dual', 85.9, 'v22', 'Deployed', 'Deployed', 'Deployed', 'Both Agent & OS MDM channels verified.', '2026-12-18 09:30:00', '2026-12-18 09:31:05');
    insJob.run('dj-4', 't-metal', 'dev-m4', 'Windows-USB-Enabled-Users', 'Profile', 'Dual', 85.9, 'v12', 'Pending', 'Deployed', 'Blocked', 'Pre-flight check: Endpoint is Agent-Only without Windows Dual Enrollment.', '2026-12-18 10:15:00', null);
    insJob.run('dj-5', 't-kritva', 'dev-k1', 'Kritva-Dev-Baseline', 'Profile', 'Dual', 24.0, 'v3', 'Deployed', 'Deployed', 'Deployed', 'Verified cleanly on KTPL-LPT-010.', '2026-12-18 09:00:00', '2026-12-18 09:00:40');
    insJob.run('dj-6', 't-apex', 'dev-a1', 'Apex-USB-Lockdown', 'Profile', 'Dual', 14.2, 'v1', 'Deployed', 'Deployed', 'Deployed', 'USB storage disabled cleanly.', '2026-12-16 15:00:00', '2026-12-16 15:00:32');

    const insProf = db.prepare('INSERT INTO profiles (id, tenant_id, name, platform, mode, version, size_kb, payloads_json, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insProf.run('prof-m1', 't-metal', 'Windows-OS-Login-Policy', 'Windows', 'Dual-Channel', 'v22', 85.9, JSON.stringify([{ name: 'Branding Configuration', channel: 'Agent' }, { name: 'npIDP (OS Login)', channel: 'Agent' }, { name: 'Wi-Fi Configuration (MPA-House)', channel: 'MDM' }, { name: 'Restriction Policy', channel: 'MDM' }, { name: 'USB Media Control', channel: 'MDM' }]), 'ithelpdesk@metalpower.net', '2026-12-17 12:30:00');
    insProf.run('prof-m2', 't-metal', 'Windows-USB-Enabled-Users', 'Windows', 'Dual-Channel', 'v12', 85.9, JSON.stringify([{ name: 'Branding Configuration', channel: 'Agent' }, { name: 'USB Media Control (Allow Whitelist)', channel: 'MDM' }, { name: 'Defender Profile', channel: 'MDM' }]), 'ithelpdesk@metalpower.net', '2026-12-17 11:00:00');
    insProf.run('prof-m3', 't-metal', 'Default pro policy', 'Windows', 'Dual-Channel', 'v8', 4.2, JSON.stringify([{ name: 'Application Policy', channel: 'MDM' }, { name: 'npIDP (OS Login)', channel: 'Agent' }]), 'ithelpdesk@metalpower.net', '2026-11-30 14:20:00');
    insProf.run('prof-m4', 't-metal', 'Work Profile BYOD', 'Android', 'Google Play EMM', 'v3', 32.7, JSON.stringify([{ name: 'Password Policy', channel: 'MDM' }, { name: 'System Settings', channel: 'MDM' }, { name: 'Wi-Fi Configuration', channel: 'MDM' }]), 'ithelpdesk@metalpower.net', '2026-12-08 16:00:00');
    insProf.run('prof-m5', 't-metal', 'IOS BYOD profile', 'iOS/iPadOS', 'Traditional DE', 'v2', 9.2, JSON.stringify([{ name: 'Device Restrictions', channel: 'MDM' }, { name: 'Passcode Settings', channel: 'MDM' }, { name: 'Wi-Fi Configuration', channel: 'MDM' }]), 'ithelpdesk@metalpower.net', '2026-12-08 15:40:00');
    insProf.run('prof-m6', 't-metal', 'GTB Certificate Profile', 'macOS', 'Traditional ADE', 'v1', 4.5, JSON.stringify([{ name: 'Certificate Management', channel: 'MDM' }, { name: 'FileVault Policy', channel: 'MDM' }, { name: 'Privacy Preferences', channel: 'MDM' }]), 'ithelpdesk@metalpower.net', '2026-11-17 17:10:00');
    insProf.run('prof-k1', 't-kritva', 'Kritva-Dev-Baseline', 'Windows', 'Dual-Channel', 'v3', 24.0, JSON.stringify([{ name: 'BitLocker Policy', channel: 'MDM' }, { name: 'Firewall Profile', channel: 'MDM' }, { name: 'npIDP (OS Login)', channel: 'Agent' }]), 'it@kritva.com', '2026-11-10 10:00:00');
    insProf.run('prof-a1', 't-apex', 'Apex-USB-Lockdown', 'Windows', 'Dual-Channel', 'v1', 14.2, JSON.stringify([{ name: 'USB Media Control', channel: 'MDM' }, { name: 'Restriction Policy', channel: 'MDM' }]), 'admin@apexbio.in', '2026-12-02 11:00:00');

    const insApp = db.prepare('INSERT INTO app_catalog (id, tenant_id, name, platform, package_type, version, size_mb, install_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    insApp.run('app-m1', 't-metal', 'Google Chrome Enterprise', 'Windows', 'MSI', '131.0.6778', 94.2, 82);
    insApp.run('app-m2', 't-metal', 'GTB DLP Endpoint Agent', 'Windows', 'MSI', '16.6.1', 184.0, 79);
    insApp.run('app-m3', 't-metal', 'Microsoft 365 Apps', 'macOS', 'PKG', '16.91', 1420.0, 30);
    insApp.run('app-m4', 't-metal', 'Seqrite Endpoint Security', 'macOS', 'PKG', '8.2.0', 210.5, 28);
    insApp.run('app-m5', 't-metal', 'TeamViewer QuickSupport', 'macOS', 'DMG', '15.58', 68.4, 30);
    insApp.run('app-m6', 't-metal', 'Zoom Workplace', 'macOS', 'PKG', '6.2.6', 145.0, 29);
    insApp.run('app-k1', 't-kritva', 'Visual Studio Code', 'Windows', 'EXE', '1.96.0', 98.4, 24);
    insApp.run('app-a1', 't-apex', 'LabVantage Connector', 'Windows', 'MSI', '4.2.1', 42.0, 2);

    const insFile = db.prepare('INSERT INTO file_store (id, tenant_id, folder, file_name, size_label, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)');
    insFile.run('fs-1', 't-metal', 'Shared', 'MetalPower_Policy_Wallpaper_v4.png', '1.4 MB', '2026-12-01 11:00:00');
    insFile.run('fs-2', 't-metal', 'Shared', 'MetalPower_Policy_Screensaver.scr', '420 KB', '2026-12-01 11:02:00');
    insFile.run('fs-3', 't-metal', 'Shared', 'Auto-Map-NAS.ps1', '26.5 KB', '2026-12-17 13:45:00');
    insFile.run('fs-4', 't-kritva', 'Shared', 'Kritva-RootCA.cer', '4 KB', '2026-10-05 09:00:00');

    const insDom = db.prepare('INSERT INTO idp_domains (tenant_id, domain, status, users_count, os_login_enabled) VALUES (?, ?, ?, ?, ?)');
    insDom.run('t-metal', 'metalpower.net', 'Verified', 160, 1);
    insDom.run('t-metal', 'mpplstandards.com', 'Verified', 17, 1);
    insDom.run('t-metal', 'metalpower.sg', 'Verified', 12, 1);
    insDom.run('t-kritva', 'kritva.com', 'Verified', 82, 1);
    insDom.run('t-apex', 'apexbio.in', 'Verified', 18, 1);

    const insIdpApp = db.prepare('INSERT INTO idp_apps (tenant_id, name, protocol, status, users_assigned) VALUES (?, ?, ?, ?, ?)');
    insIdpApp.run('t-metal', 'Microsoft 365 Entra', 'SAML 2.0', 'Enabled', 160);
    insIdpApp.run('t-metal', 'HubSpot Live', 'SAML 2.0', 'Enabled', 42);
    insIdpApp.run('t-metal', 'Synology Vault SSO', 'SAML 2.0', 'Disabled', 5);
    insIdpApp.run('t-kritva', 'Google Workspace', 'SAML 2.0', 'Enabled', 82);
    insIdpApp.run('t-kritva', 'Jira & Confluence', 'OIDC', 'Enabled', 64);
    insIdpApp.run('t-apex', 'Zoho People', 'SAML 2.0', 'Enabled', 18);

    const insLog = db.prepare('INSERT INTO activity_logs (tenant_id, device_id, actor, event_type, severity, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insLog.run('t-metal', 'dev-m2', 'Telemetry Watchdog', 'MDM_ORPHAN_DETECTED', 'error', 'MPAMUMLAP206 has 3 orphaned MDM GUIDs & active stale GUID 16D3CF41-... blocking -EMM jobs.', '2026-12-18 16:05:00');
    insLog.run('t-metal', 'dev-m4', 'Pre-Flight Guard', 'CHANNEL_MISMATCH', 'warning', 'MPAMUMLAP154 is Agent-Only; Windows Dual Enrollment needed for MDM CSP profiles.', '2026-12-18 10:15:02');
    insLog.run('t-metal', null, 'Nitin Parmar', 'LICENSE_ALLOCATED', 'success', 'Assigned +50 npIDP licenses to Metal Power Analytical Pvt Ltd (Total: 200).', '2026-12-04 12:00:00');
    insLog.run('t-kritva', 'dev-k1', 'Rohan Verma', 'PROFILE_DEPLOYED', 'success', 'Kritva-Dev-Baseline v3 deployed cleanly to KTPL-LPT-010.', '2026-12-18 09:00:40');
    insLog.run('t-apex', null, 'Nitin Parmar', 'TENANT_CREATED', 'info', 'Provisioned trial tenant Apex BioPharma Labs (25 Device / 30 npIDP licenses).', '2026-12-01 09:20:00');
  }
}
