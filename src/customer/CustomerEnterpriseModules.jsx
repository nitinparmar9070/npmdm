import React, { useState } from 'react';
import {
  Package,
  FolderOpen,
  Plus,
  ShieldAlert,
  Globe,
  KeyRound,
  CheckCircle2,
  Power,
  FileBarChart2,
  Download,
  Users,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api.js';
import { REPORT_TEMPLATES } from '../data/catalog.js';

export function CustomerAppsFilesView({ appsData, onRefresh }) {
  const [catOpen, setCatOpen] = useState(false);
  const [appForm, setAppForm] = useState(null); // null | { category, name, platform, package_type, version, size_mb, source_url }
  const [fileName, setFileName] = useState('');

  if (!appsData) return <div className="card">Loading App Store &amp; File Store...</div>;

  async function saveNewApp(e) {
    e.preventDefault();
    await apiRequest('/api/customer/apps', { method: 'POST', body: JSON.stringify(appForm) }, 'customer');
    setAppForm(null);
    await onRefresh();
  }

  async function deleteApp(id) {
    await apiRequest(`/api/customer/apps/${id}`, { method: 'DELETE' }, 'customer');
    await onRefresh();
  }

  async function addFile(e) {
    e.preventDefault();
    await apiRequest('/api/customer/files', { method: 'POST', body: JSON.stringify({ file_name: fileName }) }, 'customer');
    setFileName('');
    await onRefresh();
  }

  const APP_CATEGORIES = [
    { category: 'LOB', title: 'LOB Applications', desc: 'Upload or link custom Line-of-Business installers (.exe/.msi/.pkg/.apk).', pkg: 'MSI' },
    { category: 'Third-Party', title: 'Curated Third-Party Apps', desc: 'Enterprise browsers, VPN clients, PDF & collaboration suites.', pkg: 'EXE' },
    { category: 'Web App', title: 'Web Applications', desc: 'Publish internal web portals as managed home-screen shortcuts.', pkg: 'URL' },
    { category: 'MSI-EMM', title: 'MSI Apps for EMM', desc: 'Silent OMA-DM / CSP deployment for Windows Dual-Enrolled laptops.', pkg: 'MSI' },
  ];

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">App Store &amp; File Store</h1>
          <div className="page-sub">Enterprise MSI/EXE/PKG/DMG/APK distribution and managed content repository.</div>
        </div>
        <button className="btn-cobalt" onClick={() => setCatOpen(true)}><Plus size={14} /> Add New App</button>
      </div>

      <div className="two-col">
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
            <Package size={16} color="var(--brand)" /> Enterprise App Catalog ({appsData.apps.length})
          </div>
          <div className="table-wrap" style={{ boxShadow: 'none' }}>
            <table>
              <thead><tr><th>Application</th><th>Category</th><th>OS</th><th>Pkg</th><th>Ver</th><th /></tr></thead>
              <tbody>
                {appsData.apps.map((a) => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 600 }}>{a.name}</td>
                    <td><span className="badge badge-blue">{a.category || 'LOB'}</span></td>
                    <td><span className="badge badge-slate">{a.platform}</span></td>
                    <td className="mono">{a.package_type}</td>
                    <td className="mono">{a.version}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn-danger-soft btn-sm" onClick={() => deleteApp(a.id)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
            <FolderOpen size={16} color="var(--brand)" /> File Store ({appsData.files.length})
          </div>
          <form onSubmit={addFile} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input className="search-input" style={{ paddingLeft: 12 }} value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="Register file (e.g. CorpCert.cer)" required />
            <button className="btn-primary" type="submit"><Plus size={14} /> Upload</button>
          </form>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {appsData.files.map((f) => (
              <div key={f.id} className="prop-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.file_name}</div>
                  <div className="mono" style={{ color: 'var(--ink-muted)' }}>/{f.folder} • {f.size_label}</div>
                </div>
                <span className="badge badge-green">Ready</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {catOpen && (
        <div className="modal-backdrop" onClick={() => setCatOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Add New Application</h3>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setCatOpen(false)}>Close</button>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {APP_CATEGORIES.map((c) => (
                <div key={c.category} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, borderRadius: 9, border: '1px solid var(--border)', background: 'var(--surface-muted)' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{c.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{c.desc}</div>
                  </div>
                  <button
                    className="btn-cobalt btn-sm"
                    onClick={() => {
                      setCatOpen(false);
                      setAppForm({ category: c.category, name: '', platform: 'Windows', package_type: c.pkg, version: '1.0.0', size_mb: 25, source_url: '' });
                    }}
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {appForm && (
        <div className="modal-backdrop" onClick={() => setAppForm(null)}>
          <form className="modal-card" onSubmit={saveNewApp} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Register {appForm.category} Package</h3>
            <div className="field"><label>Application Name</label><input value={appForm.name} onChange={(e) => setAppForm({ ...appForm, name: e.target.value })} required placeholder="e.g. 7-Zip Enterprise" /></div>
            <div className="two-col">
              <div className="field"><label>Platform</label><select value={appForm.platform} onChange={(e) => setAppForm({ ...appForm, platform: e.target.value })}><option>Windows</option><option>macOS</option><option>Android</option><option>iOS</option><option>Linux</option></select></div>
              <div className="field"><label>Package Type</label><select value={appForm.package_type} onChange={(e) => setAppForm({ ...appForm, package_type: e.target.value })}><option>MSI</option><option>EXE</option><option>PKG</option><option>DMG</option><option>APK</option><option>URL</option></select></div>
            </div>
            <div className="two-col">
              <div className="field"><label>Version</label><input value={appForm.version} onChange={(e) => setAppForm({ ...appForm, version: e.target.value })} /></div>
              <div className="field"><label>Size (MB)</label><input type="number" value={appForm.size_mb} onChange={(e) => setAppForm({ ...appForm, size_mb: Number(e.target.value) })} /></div>
            </div>
            <div className="field"><label>Package URL (Optional)</label><input value={appForm.source_url} onChange={(e) => setAppForm({ ...appForm, source_url: e.target.value })} placeholder="https://..." /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setAppForm(null)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Save to Catalog</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function CustomerSecurityView({ secData, onRefresh }) {
  if (!secData) return <div className="card">Loading Security &amp; OS Updates...</div>;
  const { tenant, settings, cves } = secData;
  const mods = tenant.license.modules || [];

  async function togglePatch() {
    await apiRequest('/api/customer/settings', {
      method: 'PATCH',
      body: JSON.stringify({ patch_management_enabled: !settings.patch_management_enabled }),
    }, 'customer');
    await onRefresh();
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">OS Updates, CVEs &amp; Security</h1>
          <div className="page-sub">Vulnerability tracking, patch rings, DLP, JIT Admin, LAPS &amp; BIOS posture based on your plan.</div>
        </div>
        <button className="btn-secondary" onClick={togglePatch}>
          Patch Management: <strong>{settings.patch_management_enabled ? 'Enabled' : 'Disabled'}</strong>
        </button>
      </div>

      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label"><span>CVE &amp; Patch Guard</span></div>
          <div className="kpi-val" style={{ fontSize: 20 }}>{mods.includes('Patch-CVE') ? 'Active' : 'Upgrade Plan'}</div>
          <div className="kpi-meta">{cves.length} tracked CVEs across OS builds</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>USB &amp; DLP Filtering</span></div>
          <div className="kpi-val" style={{ fontSize: 20 }}>{mods.includes('USB-DLP') ? 'Entitled' : 'Locked'}</div>
          <div className="kpi-meta">{mods.includes('USB-DLP') ? 'USB Read-Only & DLP active' : 'Requires Enterprise Plan'}</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>JIT Admin &amp; LAPS</span></div>
          <div className="kpi-val" style={{ fontSize: 20 }}>{mods.includes('JIT-LAPS') ? 'Entitled' : 'Locked'}</div>
          <div className="kpi-meta">Temporary privilege &amp; local password rotation</div>
        </div>
        <div className="card">
          <div className="kpi-label"><span>Four-Eyes Approval</span></div>
          <div className="kpi-val" style={{ fontSize: 20 }}>{settings.four_eyes_enabled ? 'Enforced' : 'Optional'}</div>
          <div className="kpi-meta">Peer sign-off for destructive actions</div>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>CVE Code</th><th>Platform &amp; Build</th><th>Severity</th><th>CVSS</th><th>Affected Devices</th><th>Summary</th></tr></thead>
          <tbody>
            {cves.map((c) => (
              <tr key={c.id}>
                <td className="mono" style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ShieldAlert size={14} color={c.severity === 'Critical' ? '#e11d48' : '#d97706'} /> {c.cve_code}
                </td>
                <td>{c.platform} • <span className="mono">{c.affected_build}</span></td>
                <td><span className={`badge ${c.severity === 'Critical' ? 'badge-rose' : c.severity === 'High' ? 'badge-amber' : 'badge-blue'}`}>{c.severity}</span></td>
                <td className="mono">{c.cvss}</td>
                <td><span className="badge badge-slate">{c.affected_count} host(s)</span></td>
                <td style={{ fontSize: 12.5 }}>{c.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CustomerIdpView({ idpData, onRefresh }) {
  const [dom, setDom] = useState('');
  const [seats, setSeats] = useState(10);
  const [appName, setAppName] = useState('');
  const [proto, setProto] = useState('SAML 2.0');
  const [err, setErr] = useState('');

  if (!idpData) return <div className="card">Loading npIDP...</div>;
  const { tenant, domains, apps } = idpData;
  const pct = tenant.license.idp_limit ? Math.min(100, Math.round((tenant.license.idp_used / tenant.license.idp_limit) * 100)) : 0;

  async function addDomain(e) {
    e.preventDefault();
    setErr('');
    try {
      await apiRequest('/api/customer/idp/domains', { method: 'POST', body: JSON.stringify({ domain: dom, users_count: seats }) }, 'customer');
      setDom('');
      await onRefresh();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function addApp(e) {
    e.preventDefault();
    await apiRequest('/api/customer/idp/apps', { method: 'POST', body: JSON.stringify({ name: appName, protocol: proto, users_assigned: 15 }) }, 'customer');
    setAppName('');
    await onRefresh();
  }

  async function toggleApp(id) {
    await apiRequest(`/api/customer/idp/apps/${id}`, { method: 'PATCH' }, 'customer');
    await onRefresh();
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">npIDP — Identity, Domains &amp; SSO</h1>
          <div className="page-sub">Allocated npIDP Seats: <strong>{tenant.license.idp_used} / {tenant.license.idp_limit}</strong></div>
        </div>
        <div className="card" style={{ padding: '10px 16px', minWidth: 240 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700 }}>
            <span>npIDP License Quota</span><span>{pct}%</span>
          </div>
          <div className="meter" style={{ marginTop: 6 }}><div className="meter-fill" style={{ width: `${pct}%`, background: '#6D28D9' }} /></div>
        </div>
      </div>

      {err && <div className="diag-box critical" style={{ fontSize: 12.5, color: '#be123c' }}>{err}</div>}

      <div className="two-col">
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
            <Globe size={16} color="#0284C7" /> Verified Domains
          </div>
          <form onSubmit={addDomain} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input className="search-input" style={{ paddingLeft: 12 }} value={dom} onChange={(e) => setDom(e.target.value)} placeholder="corp.domain.com" required />
            <input type="number" min="1" value={seats} onChange={(e) => setSeats(Number(e.target.value))} style={{ width: 82, padding: '8px', borderRadius: 9, border: '1px solid var(--border-strong)' }} />
            <button className="btn-primary" type="submit"><Plus size={14} /> Add</button>
          </form>
          <div className="table-wrap" style={{ boxShadow: 'none' }}>
            <table>
              <thead><tr><th>Domain</th><th>Status</th><th>Users</th><th>OS Login</th></tr></thead>
              <tbody>
                {domains.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 700 }}>{d.domain}</td>
                    <td><span className="badge badge-green"><CheckCircle2 size={11} /> {d.status}</span></td>
                    <td className="mono">{d.users_count}</td>
                    <td><span className="badge badge-blue">Enabled</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
            <KeyRound size={16} color="#6D28D9" /> SAML / OIDC SSO Applications
          </div>
          <form onSubmit={addApp} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input className="search-input" style={{ paddingLeft: 12 }} value={appName} onChange={(e) => setAppName(e.target.value)} placeholder="Add SSO App..." required />
            <select value={proto} onChange={(e) => setProto(e.target.value)} style={{ padding: '8px', borderRadius: 9, border: '1px solid var(--border-strong)' }}>
              <option>SAML 2.0</option><option>OIDC</option>
            </select>
            <button className="btn-primary" type="submit"><Plus size={14} /> Add</button>
          </form>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {apps.map((a) => (
              <div key={a.id} className="prop-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{a.name}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{a.protocol} • {a.users_assigned} users</div>
                </div>
                <button className="btn-secondary" onClick={() => toggleApp(a.id)}>
                  <Power size={12} color={a.status === 'Enabled' ? '#059669' : '#64748b'} /> {a.status}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CustomerReportsView() {
  const [selected, setSelected] = useState(REPORT_TEMPLATES[0]);
  const [rows, setRows] = useState(null);

  async function runReport(tpl) {
    setSelected(tpl);
    const res = await apiRequest(`/api/customer/reports/${tpl.key}`, {}, 'customer');
    setRows(res.rows || []);
  }

  function downloadCsv() {
    if (!rows || !rows.length) return;
    const cols = Object.keys(rows[0]);
    const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selected.key}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Enterprise Reports</h1>
          <div className="page-sub">On-demand inventory, MDM enrollment, compliance, LAPS, encryption, and audit exports.</div>
        </div>
        {rows && rows.length > 0 && (
          <button className="btn-primary" onClick={downloadCsv}><Download size={14} /> Export CSV</button>
        )}
      </div>

      <div className="three-col">
        {REPORT_TEMPLATES.map((tpl) => (
          <div key={tpl.key} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <span className="badge badge-slate">{tpl.category}</span>
              <h3 style={{ margin: '10px 0 5px', fontSize: 15.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileBarChart2 size={15} color="#0284C7" /> {tpl.title}
              </h3>
              <p style={{ fontSize: 12, color: 'var(--ink-2)', margin: '0 0 12px' }}>{tpl.desc}</p>
            </div>
            <button className="btn-secondary" onClick={() => runReport(tpl)}>Generate Report</button>
          </div>
        ))}
      </div>

      {rows && (
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>
            Preview: {selected.title} ({rows.length} rows)
          </div>
          {rows.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>No records in this report.</div>
          ) : (
            <div className="table-wrap" style={{ boxShadow: 'none' }}>
              <table>
                <thead>
                  <tr>{Object.keys(rows[0]).map((c) => <th key={c}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.slice(0, 15).map((r, idx) => (
                    <tr key={idx}>
                      {Object.keys(rows[0]).map((c) => <td key={c} className="mono">{String(r[c] ?? '')}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CustomerSettingsView({ settingsData, onRefresh }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Endpoint Operator');
  const [err, setErr] = useState('');

  // Change password state
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwMsg, setPwMsg] = useState(null);
  const [pwBusy, setPwBusy] = useState(false);

  if (!settingsData) return <div className="card">Loading Settings...</div>;
  const { tenant, settings, users } = settingsData;

  function genPw() {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnpqrstuvwxyz';
    const digits = '23456789';
    const syms = '@#$!%*?';
    const all = upper + lower + digits + syms;
    const buf = new Uint32Array(14);
    window.crypto.getRandomValues(buf);
    const chars = [upper[buf[0] % upper.length], lower[buf[1] % lower.length], digits[buf[2] % digits.length], syms[buf[3] % syms.length]];
    for (let i = 4; i < 14; i += 1) chars.push(all[buf[i] % all.length]);
    const generated = chars.join('');
    setNewPw(generated);
    setConfirmPw(generated);
    setShowPw(true);
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwMsg(null);
    if (newPw.length < 8) {
      setPwMsg({ kind: 'err', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (newPw !== confirmPw) {
      setPwMsg({ kind: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      const res = await apiRequest(
        '/api/customer/change-password',
        { method: 'POST', body: JSON.stringify({ current_password: curPw, new_password: newPw }) },
        'customer'
      );
      setPwMsg({ kind: 'ok', text: res.message || 'Password updated successfully.' });
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
    } catch (e2) {
      setPwMsg({ kind: 'err', text: e2.message });
    } finally {
      setPwBusy(false);
    }
  }

  async function addAdmin(e) {
    e.preventDefault();
    setErr('');
    try {
      await apiRequest('/api/customer/users', { method: 'POST', body: JSON.stringify({ name, email, role }) }, 'customer');
      setName(''); setEmail('');
      await onRefresh();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function toggleSetting(key, val) {
    await apiRequest('/api/customer/settings', { method: 'PATCH', body: JSON.stringify({ [key]: val }) }, 'customer');
    await onRefresh();
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Tenant Settings, RBAC &amp; License</h1>
          <div className="page-sub">Manage local sub-admins ({users.length}/{tenant.license.admin_seat_limit} seats), 2FA, API keys &amp; entitlements.</div>
        </div>
      </div>

      {err && <div className="diag-box critical" style={{ fontSize: 12.5, color: '#be123c' }}>{err}</div>}

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head">
          <span className="panel-title">
            <KeyRound size={15} color="var(--primary)" /> Change Your Workspace Password
          </span>
          <button type="button" className="btn-secondary btn-sm" onClick={genPw}>
            <RefreshCw size={12} /> Generate Strong Password
          </button>
        </div>

        {pwMsg && (
          <div
            className="diag-box"
            style={{
              background: pwMsg.kind === 'err' ? 'var(--danger-soft)' : 'var(--ok-soft)',
              borderColor: pwMsg.kind === 'err' ? '#FECACA' : '#A7F3D0',
              color: pwMsg.kind === 'err' ? '#991B1B' : '#065F46',
              fontWeight: 600,
            }}
          >
            {pwMsg.text}
          </div>
        )}

        <form onSubmit={handleChangePassword} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr)) auto', gap: 10, alignItems: 'end' }}>
          <div>
            <label className="field-lbl">Current Password</label>
            <input
              className="input-ctrl"
              type={showPw ? 'text' : 'password'}
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              placeholder="Enter current password"
              required
            />
          </div>
          <div>
            <label className="field-lbl">New Password (min 8 chars)</label>
            <input
              className="input-ctrl mono"
              type={showPw ? 'text' : 'password'}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="Enter new password"
              required
              minLength={8}
            />
          </div>
          <div>
            <label className="field-lbl">Confirm New Password</label>
            <input
              className="input-ctrl mono"
              type={showPw ? 'text' : 'password'}
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              placeholder="Re-enter new password"
              required
              minLength={8}
            />
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn-secondary" title={showPw ? 'Hide passwords' : 'Show passwords'} onClick={() => setShowPw((v) => !v)}>
              {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button type="submit" className="btn-primary" disabled={pwBusy}>
              {pwBusy ? 'Saving...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>

      <div className="two-col">
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
            <Users size={16} color="#0284C7" /> Admin Users &amp; RBAC ({users.length}/{tenant.license.admin_seat_limit})
          </div>
          <form onSubmit={addAdmin} style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <input className="search-input" style={{ paddingLeft: 12, minWidth: 130 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" required />
            <input className="search-input" style={{ paddingLeft: 12, minWidth: 160 }} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required />
            <select value={role} onChange={(e) => setRole(e.target.value)} style={{ padding: '8px', borderRadius: 9, border: '1px solid var(--border-strong)' }}>
              <option>Account Admin</option><option>Endpoint Operator</option><option>Read-Only Viewer</option>
            </select>
            <button className="btn-primary" type="submit"><Plus size={14} /> Add</button>
          </form>

          <div className="table-wrap" style={{ boxShadow: 'none' }}>
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>2FA</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{u.name}</td>
                    <td className="mono">{u.email}</td>
                    <td><span className="badge badge-blue">{u.role}</span></td>
                    <td><span className={`badge ${u.mfa_enabled ? 'badge-green' : 'badge-amber'}`}>{u.mfa_enabled ? 'Enabled' : 'Disabled'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
            <Lock size={16} color="#059669" /> Security &amp; Assigned Subscription
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="prop-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div><div style={{ fontWeight: 700 }}>Enforce 2FA for Tenant Admins</div><div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>Requires OTP on console login</div></div>
              <button className="btn-secondary" onClick={() => toggleSetting('enforce_2fa', !settings.enforce_2fa)}>{settings.enforce_2fa ? 'On' : 'Off'}</button>
            </div>
            <div className="prop-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div><div style={{ fontWeight: 700 }}>Four-Eyes Approval Framework</div><div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>Require checker approval for wipe/delete</div></div>
              <button className="btn-secondary" onClick={() => toggleSetting('four_eyes_enabled', !settings.four_eyes_enabled)}>{settings.four_eyes_enabled ? 'On' : 'Off'}</button>
            </div>
            <div className="prop-box">
              <div className="prop-label">Tenant REST API Key</div>
              <div className="prop-val mono">{settings.api_key}</div>
            </div>
            <div className="prop-box">
              <div className="prop-label">Assigned Plan &amp; Modules ({tenant.plan_tier} • Valid until {tenant.license.valid_until})</div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                {tenant.license.modules.map((m) => <span key={m} className="badge badge-indigo">{m}</span>)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
