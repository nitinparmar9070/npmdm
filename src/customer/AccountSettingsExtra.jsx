import React, { useState } from 'react';
import {
  Copy,
  Check,
  Plus,
  Trash2,
  ShieldCheck,
  Server,
  KeyRound,
  HardDrive,
  BadgeCheck,
  Users,
  Search,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { apiRequest } from '../api.js';

const PERM_TREE = [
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

const AGENT_PERM_ROWS = {
  macOS: [
    ['fullDisk', 'Full Disk Access', 'Required for system inventory & file operations across user profiles.'],
    ['notifications', 'Notifications', 'Allow agent banners and IT maintenance messages.'],
    ['accessibility', 'Accessibility', 'Permits remote control and assistive automation hooks.'],
    ['screenRec', 'Screen Recording', 'Required for attended/unattended remote view support.'],
    ['mic', 'Microphone', 'Optional audio diagnostics channel for helpdesk sessions.'],
  ],
  Android: [
    ['location', 'Location & Geofencing', 'Enables location tracking and geofence compliance triggers.'],
    ['usage', 'Usage Access', 'Tracks foreground kiosk app health and data consumption.'],
    ['overlay', 'Display Over Other Apps', 'Supports lock banners and urgent compliance prompts.'],
    ['storage', 'All Files Access', 'Required for remote file push and certificate deployment.'],
  ],
  Windows: [
    ['dualMdm', 'Dual Enrollment Auto-Check', 'Continuously verifies native Windows OMA-DM channel status.'],
    ['remotePrompt', 'Unattended Remote Support', 'Controls prompt vs silent consent for helpdesk sessions.'],
    ['autoUpdate', 'Silent Agent Self-Update', 'Keeps Windows endpoints on latest signed agent build.'],
  ],
};

export function WindowsEmmSettingsView({ tenant, settings, onRefresh, flash }) {
  const slug = tenant?.slug || 'tenant';
  const [entraTenant, setEntraTenant] = useState(settings?.entra_tenant_id || '');
  const [entraApp, setEntraApp] = useState(settings?.entra_app_id || '');
  const [entraSecret, setEntraSecret] = useState(settings?.entra_app_secret || '');
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);

  const endpoints = [
    ['UPN / Discovery Identity', tenant?.primary_admin_email || `admin@${slug}.npsuremdm.io`],
    ['Authentication Policy', 'Federated / On-Premise Hybrid'],
    ['Discovery Service URL', `https://${slug}.npsuremdm.io/mdm/discovery.svc`],
    ['Enrollment Service URL', `https://${slug}.npsuremdm.io/mdm/enrollmentservice.svc`],
    ['Policy Service URL', `https://${slug}.npsuremdm.io/mdm/enrollmentpolicy.svc`],
  ];

  function copy(k, v) {
    navigator.clipboard?.writeText(v).catch(() => {});
    setCopied(k);
    setTimeout(() => setCopied(''), 1400);
  }

  async function validateEntra() {
    setBusy(true);
    try {
      const res = await apiRequest('/api/customer/settings/entra-validate', {
        method: 'POST',
        body: JSON.stringify({ entra_tenant_id: entraTenant, entra_app_id: entraApp, entra_app_secret: entraSecret }),
      }, 'customer');
      flash(res.message || 'Entra ID configuration validated.');
      await onRefresh();
    } catch (err) {
      flash(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="uem-breadcrumb"><strong>Account Settings</strong> › Windows Management › <span style={{ color: 'var(--brand)', fontWeight: 700 }}>EMM &amp; Entra ID</span></div>
      <div className="panel" style={{ display: 'grid', gap: 12 }}>
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <span className="panel-title">Windows MDM / OMA-DM Service Endpoints</span>
        </div>
        {endpoints.map(([label, val]) => (
          <div key={label} style={{ display: 'grid', gridTemplateColumns: '210px 1fr auto', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-muted)' }}>{label}</span>
            <input className="input-ctrl mono" style={{ fontSize: 12 }} value={val} readOnly />
            <button type="button" className="btn-secondary btn-sm" onClick={() => copy(label, val)}>
              {copied === label ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        ))}
      </div>

      <div className="panel" style={{ display: 'grid', gap: 12 }}>
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <span className="panel-title">Microsoft Entra ID (Azure AD) Integration</span>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>Directory (Tenant) ID</label>
          <input className="mono" value={entraTenant} onChange={(e) => setEntraTenant(e.target.value)} placeholder="00000000-0000-4000-8000-000000000000" />
        </div>
        <div className="two-col">
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Application (Client) ID</label>
            <input className="mono" value={entraApp} onChange={(e) => setEntraApp(e.target.value)} placeholder="00000000-0000-4000-8000-000000000001" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Client Secret Value</label>
            <input type="password" value={entraSecret} onChange={(e) => setEntraSecret(e.target.value)} placeholder="Enter Entra client secret" />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn-cobalt" disabled={busy} onClick={validateEntra}>
            {busy ? 'Validating...' : 'Validate & Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SamlSsoSettingsView({ configs = [], onRefresh, flash }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ provider: 'Microsoft Entra ID', display_name: '', entity_id: '', sso_url: '' });

  async function save(e) {
    e.preventDefault();
    await apiRequest('/api/customer/saml-sso', { method: 'POST', body: JSON.stringify(form) }, 'customer');
    setOpen(false);
    setForm({ provider: 'Microsoft Entra ID', display_name: '', entity_id: '', sso_url: '' });
    flash('SAML SSO provider connected.');
    await onRefresh();
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="uem-breadcrumb"><strong>Account Settings</strong> › Enterprise Integrations › <span style={{ color: 'var(--brand)', fontWeight: 700 }}>SAML Single Sign-On</span></div>
      <div className="panel">
        <div className="panel-head">
          <span className="panel-title"><KeyRound size={16} color="var(--brand)" /> Configured Identity Providers</span>
          <button type="button" className="btn-cobalt btn-sm" onClick={() => setOpen(true)}><Plus size={13} /> Add SSO Provider</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Display Name</th><th>Provider</th><th>Entity ID</th><th>Certificate</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
            </thead>
            <tbody>
              {configs.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}>No external SAML SSO providers configured yet.</td></tr>
              ) : configs.map((c) => (
                <tr key={c.id}>
                  <td style={{ fontWeight: 600 }}>{c.display_name}</td>
                  <td>{c.provider}</td>
                  <td className="mono" style={{ fontSize: 11 }}>{c.entity_id}</td>
                  <td><span className="badge badge-slate">{c.cert_status}</span></td>
                  <td><span className={`badge ${c.enabled ? 'badge-green' : 'badge-amber'}`}>{c.enabled ? 'Enabled' : 'Disabled'}</span></td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn-secondary btn-sm" style={{ marginRight: 6 }} onClick={async () => { await apiRequest(`/api/customer/saml-sso/${c.id}/toggle`, { method: 'PATCH' }, 'customer'); await onRefresh(); }}>
                      Toggle
                    </button>
                    <button type="button" className="btn-danger-soft btn-sm" onClick={async () => { await apiRequest(`/api/customer/saml-sso/${c.id}`, { method: 'DELETE' }, 'customer'); await onRefresh(); }}>
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <form className="modal-card" onSubmit={save} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Connect SAML 2.0 Provider</h3>
            <div className="field">
              <label>Identity Provider</label>
              <select value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
                {['Microsoft Entra ID', 'ADFS', 'Okta', 'OneLogin', 'PingOne', 'Google Workspace', 'Generic SAML 2.0'].map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="field"><label>Display Name</label><input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} required placeholder="e.g. Corporate Entra SSO" /></div>
            <div className="field"><label>Entity / Issuer ID</label><input className="mono" value={form.entity_id} onChange={(e) => setForm({ ...form, entity_id: e.target.value })} required placeholder="https://sts.windows.net/..." /></div>
            <div className="field"><label>Single Sign-On URL</label><input className="mono" value={form.sso_url} onChange={(e) => setForm({ ...form, sso_url: e.target.value })} required placeholder="https://login.microsoftonline.com/.../saml2" /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Save Provider</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function RelayMeshView({ settings, relayServers = [], groups = [], patchSettings, onRefresh, flash }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ server_type: 'Primary', protocol: 'SFTP', host: '', port: 22, region: 'India-West', target_group: groups[0]?.name || 'All Endpoints', username: '' });

  async function addServer(e) {
    e.preventDefault();
    await apiRequest('/api/customer/relay-servers', { method: 'POST', body: JSON.stringify(form) }, 'customer');
    setOpen(false);
    setForm({ ...form, host: '', username: '' });
    flash('Relay server added.');
    await onRefresh();
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="uem-breadcrumb"><strong>Account Settings</strong> › Delivery &amp; Governance › <span style={{ color: 'var(--brand)', fontWeight: 700 }}>Relay &amp; Mesh</span></div>
      <div className="panel" style={{ display: 'grid', gap: 12 }}>
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <span className="panel-title">Content Delivery &amp; Governance Controls</span>
        </div>
        {[
          ['mesh_delivery_enabled', 'Enable P2P Mesh LAN Delivery', 'Share large app/OS packages across peer endpoints on the same office subnet to save WAN bandwidth.'],
          ['four_eyes_enabled', 'Enable Four-Eyes Approval Workflow', 'Require secondary admin sign-off before destructive actions (wipe, lock, bulk uninstall).'],
          ['email_critical_alerts', 'Email Alerts for Critical Events', 'Notify account administrators immediately on orphaned MDM or security posture alerts.'],
        ].map(([k, title, desc]) => (
          <label key={k} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: 10, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={Boolean(settings?.[k])} onChange={(e) => patchSettings({ [k]: e.target.checked }, `${title} updated.`)} style={{ marginTop: 3 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{title}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{desc}</div>
            </div>
          </label>
        ))}
      </div>

      <div className="panel">
        <div className="panel-head">
          <span className="panel-title"><Server size={16} color="var(--brand)" /> Relay Server Mapping</span>
          <button type="button" className="btn-cobalt btn-sm" onClick={() => setOpen(true)}><Plus size={13} /> Add Relay Server</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Type</th><th>Protocol</th><th>Host / DNS</th><th>Region</th><th>Target Group</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {relayServers.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 22, color: 'var(--ink-muted)' }}>No branch relay servers configured yet.</td></tr>
              ) : relayServers.map((r) => (
                <tr key={r.id}>
                  <td>{r.server_type}</td>
                  <td><span className="badge badge-blue">{r.protocol}</span></td>
                  <td className="mono">{r.host}:{r.port}</td>
                  <td>{r.region}</td>
                  <td>{r.target_group}</td>
                  <td><span className="badge badge-green">{r.status}</span></td>
                  <td style={{ textAlign: 'right' }}>
                    <button type="button" className="btn-danger-soft btn-sm" onClick={async () => { await apiRequest(`/api/customer/relay-servers/${r.id}`, { method: 'DELETE' }, 'customer'); await onRefresh(); }}>
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <form className="modal-card" onSubmit={addServer} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Add Relay Server</h3>
            <div className="two-col">
              <div className="field"><label>Server Type</label><select value={form.server_type} onChange={(e) => setForm({ ...form, server_type: e.target.value })}><option>Primary</option><option>Backup</option></select></div>
              <div className="field"><label>Protocol</label><select value={form.protocol} onChange={(e) => setForm({ ...form, protocol: e.target.value })}><option>SFTP</option><option>HTTPS</option><option>FTP</option></select></div>
            </div>
            <div className="two-col">
              <div className="field"><label>Host / DNS</label><input value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} required placeholder="relay-mum.company.internal" /></div>
              <div className="field"><label>Port</label><input type="number" value={form.port} onChange={(e) => setForm({ ...form, port: Number(e.target.value) })} /></div>
            </div>
            <div className="two-col">
              <div className="field"><label>Region</label><input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
              <div className="field"><label>Target Group</label><input value={form.target_group} onChange={(e) => setForm({ ...form, target_group: e.target.value })} /></div>
            </div>
            <div className="field"><label>Service Username</label><input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Save Relay</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function AgentPermissionsView({ settings, patchSettings }) {
  const [os, setOs] = useState('macOS');
  const perms = settings?.agent_perms || {};
  const rows = AGENT_PERM_ROWS[os] || [];

  function setVal(key, val) {
    const next = { ...perms, [`${os}:${key}`]: val };
    patchSettings({ agent_perms: next }, `Updated ${os} agent permission policy.`);
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="uem-breadcrumb"><strong>Account Settings</strong> › Device Enrollment › <span style={{ color: 'var(--brand)', fontWeight: 700 }}>Agent Permissions</span></div>
      <div className="panel" style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {Object.keys(AGENT_PERM_ROWS).map((tab) => (
            <button key={tab} type="button" className={os === tab ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'} onClick={() => setOs(tab)}>
              {tab}
            </button>
          ))}
        </div>
        {rows.map(([key, title, desc]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-muted)' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{title}</div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{desc}</div>
            </div>
            <select
              className="input-ctrl"
              style={{ width: 210, height: 32, fontSize: 12 }}
              value={perms[`${os}:${key}`] || 'Not Configured'}
              onChange={(e) => setVal(key, e.target.value)}
            >
              <option>Not Configured</option>
              <option>Grant</option>
              <option>Allow Standard User to Configure</option>
              <option>Deny</option>
            </select>
          </div>
        ))}
        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
          Permission defaults apply to newly enrolled endpoints without disrupting existing fleet approvals.
        </div>
      </div>
    </div>
  );
}

export function RolesAndLicensesPanel({ roles = [], licenseOverview = [], storageSummary = {}, tenant, onRefresh, flash }) {
  const [tab, setTab] = useState('roles'); // 'roles' | 'overview' | 'info' | 'storage' | 'codes'
  const [roleModal, setRoleModal] = useState(null);
  const [permSearch, setPermSearch] = useState('');

  async function saveRole(e) {
    e.preventDefault();
    if (roleModal.id) {
      await apiRequest(`/api/customer/roles/${roleModal.id}`, { method: 'PUT', body: JSON.stringify(roleModal) }, 'customer');
      flash(`Updated role "${roleModal.name}".`);
    } else {
      await apiRequest('/api/customer/roles', { method: 'POST', body: JSON.stringify(roleModal) }, 'customer');
      flash(`Created role "${roleModal.name}".`);
    }
    setRoleModal(null);
    await onRefresh();
  }

  return (
    <div style={{ display: 'grid', gap: 14, marginTop: 18 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {[
          ['roles', 'RBAC Roles & Matrix'],
          ['overview', 'License Overview'],
          ['info', 'License Info'],
          ['storage', 'Storage Details'],
          ['codes', 'Activation Codes'],
        ].map(([id, lbl]) => (
          <button key={id} type="button" className={tab === id ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'} onClick={() => setTab(id)}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'roles' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title"><Users size={15} color="var(--brand)" /> Workspace Roles</span>
            <button type="button" className="btn-cobalt btn-sm" onClick={() => setRoleModal({ name: '', description: '', permissions: ['Fleet Groups & Tags', 'Reports & Scheduled Exports'] })}>
              <Plus size={12} /> Create Role
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Role Name</th><th>Description</th><th>Modules Granted</th><th style={{ textAlign: 'right' }}>Action</th></tr>
              </thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700 }}>
                      {r.name} {r.is_predefined === 1 && <span className="badge badge-blue" style={{ marginLeft: 6, fontSize: 10 }}>Built-in</span>}
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{r.description}</td>
                    <td><span className="badge badge-slate">{(r.permissions || []).length} / {PERM_TREE.length}</span></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn-secondary btn-sm" style={{ marginRight: 6 }} onClick={() => setRoleModal({ ...r })}>Permissions</button>
                      {!r.is_predefined && (
                        <button type="button" className="btn-danger-soft btn-sm" onClick={async () => { await apiRequest(`/api/customer/roles/${r.id}`, { method: 'DELETE' }, 'customer'); await onRefresh(); }}>
                          <Trash2 size={12} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'overview' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title"><BadgeCheck size={15} color="var(--brand)" /> License Quota Overview</span>
            <span className="badge badge-green">{tenant?.plan_tier || 'Standard'}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>License Type</th><th>Seats Used</th><th>Alert Status</th></tr></thead>
              <tbody>
                {licenseOverview.map((l) => (
                  <tr key={l.type}>
                    <td style={{ fontWeight: 600 }}>{l.type}</td>
                    <td className="mono">{l.used} of {l.total}</td>
                    <td><span className={`badge ${l.notify === 'Enabled' ? 'badge-green' : 'badge-slate'}`}>{l.notify}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'info' && (
        <div className="panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
          <div><div className="acct-lbl">Organization</div><strong>{tenant?.name}</strong></div>
          <div><div className="acct-lbl">Account ID</div><strong className="mono">{tenant?.account_id}</strong></div>
          <div><div className="acct-lbl">Workspace Domain</div><strong className="mono">{tenant?.slug}.npsuremdm.io</strong></div>
          <div><div className="acct-lbl">Billing Currency</div><strong>INR (₹)</strong></div>
          <div><div className="acct-lbl">Valid Until</div><strong className="mono">{tenant?.license?.valid_until || '—'}</strong></div>
          <div><div className="acct-lbl">Subscription Status</div><span className="badge badge-green">{tenant?.status}</span></div>
        </div>
      )}

      {tab === 'storage' && (
        <div className="panel" style={{ display: 'grid', gap: 10 }}>
          <div className="panel-title"><HardDrive size={15} color="var(--brand)" /> Tenant Content Storage</div>
          <div style={{ fontSize: 13 }}>
            Using <strong className="mono">{storageSummary.usedMb || 0} MB</strong> of <strong className="mono">{Math.round((storageSummary.quotaMb || 20480) / 1024)} GB</strong> allocated ({storageSummary.appsCount || 0} app packages, {storageSummary.filesCount || 0} shared files).
          </div>
          <div style={{ height: 10, borderRadius: 99, background: 'var(--surface-muted)', overflow: 'hidden', border: '1px solid var(--border)' }}>
            <div style={{ width: `${Math.min(100, Math.max(4, Math.round(((storageSummary.usedMb || 0) / (storageSummary.quotaMb || 20480)) * 100)))}%`, height: '100%', background: 'var(--brand)' }} />
          </div>
        </div>
      )}

      {tab === 'codes' && (
        <div className="panel" style={{ display: 'grid', gap: 8 }}>
          <div className="panel-title">Product Activation Codes</div>
          <div className="mono" style={{ padding: 12, borderRadius: 8, background: 'var(--surface-muted)', border: '1px solid var(--border)' }}>
            {tenant?.enrollment_token || 'NP-ACT-READY'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            Contact your SaaS provider administrator to issue add-on seat vouchers or upgrade device limits.
          </div>
        </div>
      )}

      {roleModal && (
        <div className="modal-backdrop" onClick={() => setRoleModal(null)}>
          <form className="modal-card" style={{ maxWidth: 540 }} onSubmit={saveRole} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{roleModal.id ? `Permissions: ${roleModal.name}` : 'Create Custom Role'}</h3>
            <div className="field"><label>Role Name</label><input value={roleModal.name} onChange={(e) => setRoleModal({ ...roleModal, name: e.target.value })} required disabled={roleModal.is_predefined === 1} /></div>
            <div className="field"><label>Description</label><input value={roleModal.description} onChange={(e) => setRoleModal({ ...roleModal, description: e.target.value })} /></div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <div className="search-wrap" style={{ flex: 1 }}>
                <Search size={12} />
                <input className="search-input" style={{ height: 30, fontSize: 12 }} placeholder="Search permissions..." value={permSearch} onChange={(e) => setPermSearch(e.target.value)} />
              </div>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setRoleModal({ ...roleModal, permissions: [...PERM_TREE] })}>Select All</button>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setRoleModal({ ...roleModal, permissions: [] })}>Clear</button>
            </div>
            <div style={{ display: 'grid', gap: 6, maxHeight: 240, overflowY: 'auto', marginBottom: 14 }}>
              {PERM_TREE.filter((p) => !permSearch.trim() || p.toLowerCase().includes(permSearch.toLowerCase())).map((p) => {
                const checked = (roleModal.permissions || []).includes(p);
                return (
                  <label key={p} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface-muted)', cursor: 'pointer', fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setRoleModal({
                          ...roleModal,
                          permissions: checked ? roleModal.permissions.filter((x) => x !== p) : [...roleModal.permissions, p],
                        })
                      }
                    />
                    {p}
                  </label>
                );
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setRoleModal(null)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Save Role Matrix</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
