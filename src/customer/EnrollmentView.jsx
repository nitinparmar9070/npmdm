import React, { useEffect, useState } from 'react';
import {
  QrCode,
  FileText,
  Smartphone,
  Laptop,
  Terminal,
  Apple,
  Globe,
  Server,
  Cpu,
  Download,
  Copy,
  Check,
  Plus,
  Trash2,
  CheckCircle2,
  RefreshCw,
  Search,
  Radar,
  Wifi,
  Play,
  X,
} from 'lucide-react';
import { apiRequest, getToken } from '../api.js';
import { QrCodeCard } from '../components/QrCodeCard.jsx';

const PLATFORM_NAV = [
  { id: 'Android', label: 'Android', icon: Smartphone },
  { id: 'Android VR', label: 'Android VR', icon: Cpu },
  { id: 'Wear OS', label: 'Wear OS', icon: Cpu },
  { id: 'ChromeOS', label: 'Google ChromeOS', icon: Globe },
  { id: 'iOS/iPadOS', label: 'iOS/iPadOS', icon: Apple },
  { id: 'macOS', label: 'macOS', icon: Laptop },
  { id: 'tvOS', label: 'tvOS', icon: Globe },
  { id: 'Linux', label: 'Linux', icon: Terminal },
  { id: 'Windows', label: 'Windows', icon: Laptop },
  { id: 'Windows Server', label: 'Windows Server', icon: Server },
  { id: 'Zero-Touch IP', label: 'Zero-Touch IP Scan', icon: Radar },
];

export function EnrollmentView({ tenant, groups = [], onEnrolled }) {
  const [nav, setNav] = useState('qr'); // 'qr' | platform id
  const [rules, setRules] = useState([]);
  const [selectedRuleId, setSelectedRuleId] = useState(null);
  const [ruleSearch, setRuleSearch] = useState('');
  const [newRuleOpen, setNewRuleOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    name: '',
    platform: 'Windows',
    target_group: groups[0]?.name || 'All Endpoints',
    mode: 'QR / Account ID',
    management_type: 'WINDOWS DUAL ENROLLMENT',
    device_limit: 200,
    expiry_at: '2027-12-31 23:59:00',
  });
  const [fullscreenQr, setFullscreenQr] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [dlBusy, setDlBusy] = useState('');
  const [toast, setToast] = useState(null);
  const [selectedGroupName, setSelectedGroupName] = useState(groups[0]?.name || 'All Endpoints');
  const [cliNameMode, setCliNameMode] = useState('Hostname');
  const [cliDual, setCliDual] = useState(true);
  const [cliEmail, setCliEmail] = useState('');
  const [cliOsLogin, setCliOsLogin] = useState(true);

  // Zero-touch IP discovery state
  const [ipRange, setIpRange] = useState('192.168.1.1-192.168.1.25');
  const [scanning, setScanning] = useState(false);
  const [discovered, setDiscovered] = useState([]);
  const [selectedIps, setSelectedIps] = useState([]);
  const [deployUser, setDeployUser] = useState('Administrator');
  const [deploying, setDeploying] = useState(false);

  const serverUrl = typeof window !== 'undefined' ? window.location.origin : 'https://tenant.npsuremdm.io';
  const slug = tenant?.slug || 'tenant';
  const token = tenant?.enrollment_token || '';
  const accountId = tenant?.account_id || token;

  async function loadRules() {
    try {
      const res = await apiRequest('/api/customer/enrollment-rules', {}, 'customer');
      const list = res.rules || [];
      setRules(list);
      if (!selectedRuleId && list.length) setSelectedRuleId(list[0].id);
    } catch {}
  }

  useEffect(() => {
    loadRules();
    apiRequest('/api/customer/network/discovered', {}, 'customer')
      .then((res) => setDiscovered(res.hosts || []))
      .catch(() => {});
  }, []);

  const activeRule = rules.find((r) => r.id === selectedRuleId) || rules[0] || {
    name: 'Windows-Agent-Dual',
    target_group: selectedGroupName,
    platform: 'Windows',
    enrollment_token: token,
  };

  const qrPayloadJson = JSON.stringify(
    {
      product: 'npsuremdm',
      version: '5.2',
      account_id: accountId,
      enrollment_token: activeRule.enrollment_token || token,
      server_url: serverUrl,
      target_group: activeRule.target_group || selectedGroupName,
      default_user_email: cliEmail.trim().toLowerCase(),
      os_login_enabled: cliOsLogin,
    },
    null,
    2
  );

  function copyVal(key, text) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1500);
  }

  async function downloadPkg(pkg, filename, query = '') {
    setDlBusy(pkg);
    setToast(null);
    try {
      const res = await fetch(`/api/customer/enroll/download/${pkg}${query}`, {
        headers: { Authorization: `Bearer ${getToken('customer')}` },
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setToast({ kind: 'ok', msg: `Downloaded ${filename} (${blob.size.toLocaleString()} bytes).` });
    } catch (err) {
      setToast({ kind: 'err', msg: err.message });
    } finally {
      setDlBusy('');
    }
  }

  async function createRule(e) {
    e.preventDefault();
    await apiRequest('/api/customer/enrollment-rules', { method: 'POST', body: JSON.stringify(ruleForm) }, 'customer');
    setNewRuleOpen(false);
    setRuleForm({ ...ruleForm, name: '' });
    await loadRules();
  }

  async function deleteRule(id) {
    await apiRequest(`/api/customer/enrollment-rules/${id}`, { method: 'DELETE' }, 'customer');
    await loadRules();
  }

  async function setDefaultRule(id) {
    await apiRequest(`/api/customer/enrollment-rules/${id}/default`, { method: 'POST' }, 'customer');
    await loadRules();
  }

  async function handleIpScan(e) {
    e.preventDefault();
    setScanning(true);
    try {
      const res = await apiRequest('/api/customer/network/scan', { method: 'POST', body: JSON.stringify({ range: ipRange }) }, 'customer');
      setDiscovered(res.hosts || []);
      setSelectedIps((res.hosts || []).filter((h) => h.deploy_status === 'Unmanaged').map((h) => h.ip_address));
    } catch (err) {
      setToast({ kind: 'err', msg: err.message });
    } finally {
      setScanning(false);
    }
  }

  async function handleIpDeploy() {
    const targets = discovered.filter((h) => selectedIps.includes(h.ip_address));
    if (!targets.length) return;
    setDeploying(true);
    try {
      const res = await apiRequest('/api/customer/network/deploy', { method: 'POST', body: JSON.stringify({ targets, deployUser }) }, 'customer');
      setDiscovered(res.hosts || []);
      setSelectedIps([]);
      setToast({ kind: 'ok', msg: `Zero-Touch IP Push completed: ${res.enrolled} enrolled, ${res.skipped} skipped.` });
      await onEnrolled();
    } catch (err) {
      setToast({ kind: 'err', msg: err.message });
    } finally {
      setDeploying(false);
    }
  }

  const shownRules = rules.filter((r) => {
    const q = ruleSearch.trim().toLowerCase();
    return !q || r.name.toLowerCase().includes(q) || r.platform.toLowerCase().includes(q) || r.target_group.toLowerCase().includes(q);
  });

  const winQuery = (grp) =>
    `?group=${encodeURIComponent(grp)}&dual=${cliDual ? '1' : '0'}&nameMode=${encodeURIComponent(cliNameMode)}&email=${encodeURIComponent(cliEmail.trim())}&osLogin=${cliOsLogin ? '1' : '0'}`;

  const cliSilentCmd = `npsuremdm-agent-${slug}.exe /silent /account ${accountId} /group "${selectedGroupName}" /dual ${cliDual ? '1' : '0'}${cliEmail.trim() ? ` /email "${cliEmail.trim()}"` : ''} /oslogin ${cliOsLogin ? '1' : '0'}${cliNameMode === 'Serial Number' ? ' /name %SERIAL%' : ''}`;

  return (
    <div className="uem-sub-split">
      {/* Left sidebar matching Screenshot 2 */}
      <aside className="uem-sub-rail">
        <button className={`uem-sub-item ${nav === 'qr' ? 'active' : ''}`} onClick={() => setNav('qr')}>
          <QrCode size={15} /> QR Code Enrollment
        </button>

        <div className="uem-sub-group-hdr">
          <FileText size={13} /> Manual Enrollment
        </div>
        {PLATFORM_NAV.map((p) => {
          const Icon = p.icon;
          return (
            <button key={p.id} className={`uem-sub-item indent ${nav === p.id ? 'active' : ''}`} onClick={() => setNav(p.id)}>
              <Icon size={14} /> {p.label}
            </button>
          );
        })}
      </aside>

      {/* Main Content */}
      <section className="uem-sub-main">
        <div className="uem-breadcrumb">
          <strong>Enrollment</strong> <span>›</span>{' '}
          <span style={{ color: 'var(--brand)', fontWeight: 700 }}>
            {nav === 'qr' ? 'QR Code Enrollment' : nav}
          </span>
        </div>

        {toast && (
          <div className="diag-box" style={{ background: toast.kind === 'err' ? 'var(--danger-soft)' : 'var(--ok-soft)', borderColor: toast.kind === 'err' ? '#FECACA' : '#A7F3D0', color: toast.kind === 'err' ? '#991B1B' : '#065F46', fontWeight: 600 }}>
            {toast.msg}
          </div>
        )}

        {/* VIEW 1: QR CODE ENROLLMENT + ENROLLMENT RULES TABLE */}
        {nav === 'qr' && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="enroll-qr-top">
              <div style={{ paddingRight: 24, borderRight: '1px solid #E2E8F0' }}>
                <QrCodeCard
                  name={activeRule.name}
                  targetGroup={activeRule.target_group}
                  payloadText={qrPayloadJson}
                  onFullscreen={() => setFullscreenQr(true)}
                  onShare={() => {
                    copyVal('qrjson', qrPayloadJson);
                    setToast({ kind: 'ok', msg: 'Enrollment JSON payload copied to clipboard!' });
                  }}
                />
              </div>

              <div style={{ paddingLeft: 24 }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, color: '#0F172A' }}>Enrollment Instructions</div>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: '#334155', lineHeight: 1.8 }}>
                  <li>
                    Download the <strong>npsuremdm Windows Agent v5.2 (.exe)</strong> directly:{' '}
                    <button
                      className="btn-link-teal"
                      disabled={Boolean(dlBusy)}
                      onClick={() => downloadPkg('windows-exe', `npsuremdm-agent-${slug}.exe`, winQuery(activeRule.target_group))}
                    >
                      {dlBusy === 'windows-exe' ? 'Building...' : 'Download .exe here'}
                    </button>
                  </li>
                  <li>
                    Double-click the installer on your laptop to open the <strong>npsuremdm Agent v5.2</strong> setup window (SmartScreen: <em>More info → Run anyway</em>).
                  </li>
                  <li>
                    Enter the employee&apos;s <strong>User Email</strong> (for registration &amp; <strong>OS Login / npIDP</strong> binding) or load{' '}
                    <button className="btn-link-teal" onClick={() => downloadPkg('windows-config', `npsuremdm-enroll-${slug}.json`, winQuery(activeRule.target_group))}>
                      enroll config (.json)
                    </button>
                    , then click <strong>Register &amp; Install Agent</strong>.
                  </li>
                </ol>
                <div className="prop-box" style={{ marginTop: 12, fontSize: 11.5, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                  <span><strong>Account ID:</strong> <span className="mono">{accountId}</span></span>
                  <span><strong>Enroll Token:</strong> <span className="mono">{token}</span></span>
                </div>
              </div>
            </div>

            {/* Rules toolbar & table */}
            <div>
              <div className="uem-toolbar" style={{ border: '1px solid #E2E8F0', borderBottom: 0, borderRadius: '6px 6px 0 0' }}>
                <button className="uem-tb-btn" onClick={() => setNewRuleOpen(true)}><Plus size={13} /> New</button>
                <button className="uem-tb-btn" disabled={!selectedRuleId} onClick={() => deleteRule(selectedRuleId)}><Trash2 size={13} /> Delete</button>
                <button className="uem-tb-btn" disabled={!selectedRuleId} onClick={() => setDefaultRule(selectedRuleId)}><CheckCircle2 size={13} /> Set As Default</button>
                <button className="uem-tb-btn" onClick={loadRules}><RefreshCw size={13} /> Refresh</button>
                <div className="search-wrap" style={{ width: 220, marginLeft: 'auto' }}>
                  <Search size={13} />
                  <input className="search-input" style={{ height: 28, fontSize: 12 }} placeholder="Search rules..." value={ruleSearch} onChange={(e) => setRuleSearch(e.target.value)} />
                </div>
              </div>

              <div className="table-wrap" style={{ borderRadius: '0 0 6px 6px' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Platform</th>
                      <th>Group</th>
                      <th>Mode</th>
                      <th>Mgmt Type</th>
                      <th>Count</th>
                      <th>Expiry</th>
                      <th>Token</th>
                      <th>Limit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownRules.map((r) => (
                      <tr
                        key={r.id}
                        className={selectedRuleId === r.id ? 'home-row-active' : 'clickable-row'}
                        onClick={() => setSelectedRuleId(r.id)}
                      >
                        <td style={{ fontWeight: 600 }}>
                          {r.name} {r.is_default === 1 && <span className="badge badge-green" style={{ fontSize: 10 }}>Default</span>}
                        </td>
                        <td><span className="badge badge-slate">{r.platform}</span></td>
                        <td>{r.target_group}</td>
                        <td>{r.mode}</td>
                        <td className="mono" style={{ fontSize: 10.5 }}>{r.management_type}</td>
                        <td className="mono">{r.devices_enrolled}</td>
                        <td className="mono" style={{ fontSize: 10.5 }}>{String(r.expiry_at || '').slice(0, 10)}</td>
                        <td className="mono" style={{ fontSize: 10.5 }}>{r.enrollment_token}</td>
                        <td className="mono">{r.device_limit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: WINDOWS / WINDOWS SERVER MANUAL ENROLLMENT */}
        {(nav === 'Windows' || nav === 'Windows Server') && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">
                  <Laptop size={16} color="var(--brand)" /> Option A: Interactive Windows Agent v5.2 (.exe Setup &amp; OS Login Binding)
                </span>
                <span className="badge badge-green">Recommended for Laptop Install</span>
              </div>

              <div className="two-col">
                <div style={{ display: 'grid', gap: 10 }}>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-muted)', lineHeight: 1.6 }}>
                    Native Windows Forms desktop app (<span className="mono">npsuremdm-agent-{slug}.exe</span>). Runs enrollment asynchronously over <strong>HTTPS</strong> (no UI freeze), binds each laptop to the user&apos;s <strong>work email</strong>, auto-syncs the user into <strong>npIDP Directory</strong> for OS Login readiness, and maintains auto-heartbeat startup persistence (<span className="mono">HKLM</span> → <span className="mono">HKCU</span>).
                  </p>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: '1 1 240px' }}>
                      <label className="field-lbl" style={{ margin: 0, whiteSpace: 'nowrap' }}>User Email:</label>
                      <input
                        className="input-ctrl"
                        style={{ height: 32, minWidth: 190 }}
                        type="email"
                        placeholder="optional pre-fill e.g. user@company.com"
                        value={cliEmail}
                        onChange={(e) => setCliEmail(e.target.value)}
                      />
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <label className="field-lbl" style={{ margin: 0, whiteSpace: 'nowrap' }}>Target Group:</label>
                      <select className="input-ctrl" style={{ width: 170, height: 32 }} value={selectedGroupName} onChange={(e) => setSelectedGroupName(e.target.value)}>
                        {groups.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}
                      </select>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <label className="field-lbl" style={{ margin: 0, whiteSpace: 'nowrap' }}>Naming:</label>
                      <select className="input-ctrl" style={{ width: 145, height: 32 }} value={cliNameMode} onChange={(e) => setCliNameMode(e.target.value)}>
                        <option>Hostname</option>
                        <option>Serial Number</option>
                        <option>Custom Name</option>
                      </select>
                    </span>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600 }}>
                    <input type="checkbox" checked={cliOsLogin} onChange={(e) => setCliOsLogin(e.target.checked)} />
                    Enable OS Login Binding (npIDP user sign-in ready &amp; directory sync)
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                    <input type="checkbox" checked={cliDual} onChange={(e) => setCliDual(e.target.checked)} />
                    Enable Windows Dual Enrollment (Agent + OS MDM Channel) by default
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button
                      className="btn-cobalt"
                      disabled={Boolean(dlBusy)}
                      onClick={() => downloadPkg('windows-exe', `npsuremdm-agent-${slug}.exe`, winQuery(selectedGroupName))}
                    >
                      <Download size={14} /> {dlBusy === 'windows-exe' ? 'Compiling v5.2 .exe...' : `Download npsuremdm-agent-${slug}.exe`}
                    </button>
                    <button
                      className="btn-secondary"
                      onClick={() => downloadPkg('windows-config', `npsuremdm-enroll-${slug}.json`, winQuery(selectedGroupName))}
                    >
                      <Download size={14} /> Download QR / JSON Config
                    </button>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748B' }}>
                    Unsigned local dev binary — if Windows SmartScreen appears, click <strong>More info → Run anyway</strong>. To remove later, click <strong>Uninstall Agent</strong> inside the app or run <span className="mono">/uninstall</span>.
                  </div>
                </div>

                <div className="prop-box" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Enrollment Credentials</div>
                  <div className="info-kv"><span className="info-k">Account ID</span><span className="mono" style={{ fontWeight: 700 }}>{accountId}</span></div>
                  <div className="info-kv"><span className="info-k">Enrollment Token</span><span className="mono">{token}</span></div>
                  <div className="info-kv"><span className="info-k">Workspace</span><span className="mono">{slug}.npsuremdm.io</span></div>
                  <div className="info-kv"><span className="info-k">Default Group</span><span>{selectedGroupName}</span></div>
                  <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 4 }}>
                    All values above are pre-filled automatically inside the downloaded <span className="mono">.exe</span> so you can simply click <strong>Register &amp; Install</strong>.
                  </div>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">
                  <Terminal size={15} /> Option B: Silent / CLI-Based Bulk Enrollment (GPO / SCCM / Intune)
                </span>
                <button className="btn-secondary btn-sm" onClick={() => copyVal('clicmd', cliSilentCmd)}>
                  {copiedKey === 'clicmd' ? <Check size={12} color="#059669" /> : <Copy size={12} />} Copy Command
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 8 }}>
                Generated dynamically from your Group, Naming Strategy, and Dual Enrollment options above. Run in elevated CMD/PowerShell:
              </div>
              <div className="terminal-box">{cliSilentCmd}</div>
              <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                <button className="btn-secondary btn-sm" onClick={() => downloadPkg('windows-gpo', `npsuremdm-gpo-deploy-${slug}.bat`)}>
                  <Download size={13} /> Download GPO Wrapper (.bat)
                </button>
                <button className="btn-secondary btn-sm" onClick={() => downloadPkg('windows-probe', `npsuremdm-probe-${slug}.exe`)}>
                  <Download size={13} /> Download LAN Probe (.exe)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: ZERO-TOUCH IP NETWORK SCAN */}
        {nav === 'Zero-Touch IP' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="panel">
              <div className="panel-head">
                <span className="panel-title"><Radar size={15} color="var(--brand)" /> Zero-Touch IP Range Discovery &amp; Batch Push</span>
                <span className="badge badge-blue">445/SMB • 5985/WinRM • 22/SSH</span>
              </div>
              <form onSubmit={handleIpScan} style={{ display: 'flex', gap: 8 }}>
                <input className="input-ctrl mono" value={ipRange} onChange={(e) => setIpRange(e.target.value)} placeholder="192.168.1.1-192.168.1.32 or /24" required />
                <button className="btn-cobalt" type="submit" disabled={scanning}>
                  <Wifi size={14} /> {scanning ? 'Scanning...' : 'Scan IP Network'}
                </button>
              </form>
            </div>

            <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="panel-head" style={{ padding: '12px 16px', margin: 0 }}>
                <span className="panel-title">Discovered Hosts ({discovered.length})</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="input-ctrl" style={{ width: 150, height: 28, fontSize: 12 }} value={deployUser} onChange={(e) => setDeployUser(e.target.value)} />
                  <button className="btn-cobalt btn-sm" disabled={!selectedIps.length || deploying} onClick={handleIpDeploy}>
                    <Play size={12} /> {deploying ? 'Pushing...' : `Install (${selectedIps.length})`}
                  </button>
                </div>
              </div>
              <table>
                <thead><tr><th style={{ width: 32 }} /><th>IP Address</th><th>Hostname</th><th>OS</th><th>Ports</th><th>Status</th></tr></thead>
                <tbody>
                  {discovered.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>Enter an office subnet above and click <strong>Scan IP Network</strong>.</td></tr>
                  ) : (
                    discovered.map((h) => (
                      <tr key={h.id}>
                        <td><input type="checkbox" disabled={h.deploy_status === 'Enrolled'} checked={selectedIps.includes(h.ip_address)} onChange={(e) => setSelectedIps((p) => e.target.checked ? [...p, h.ip_address] : p.filter((x) => x !== h.ip_address))} /></td>
                        <td className="mono">{h.ip_address}</td>
                        <td style={{ fontWeight: 600 }}>{h.hostname}</td>
                        <td><span className="badge badge-slate">{h.os_guess}</span></td>
                        <td className="mono">{h.open_ports}</td>
                        <td><span className={`badge ${h.deploy_status === 'Enrolled' ? 'badge-green' : 'badge-amber'}`}>{h.deploy_status}</span></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 4: OTHER OS MANUAL ENROLLMENT */}
        {nav !== 'qr' && nav !== 'Windows' && nav !== 'Windows Server' && nav !== 'Zero-Touch IP' && (
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">{nav} Enrollment Package</span>
              <span className="badge badge-slate">{tenant?.slug}.npsuremdm.io</span>
            </div>
            {nav === 'Linux' && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn-cobalt" onClick={() => downloadPkg('linux-deb', `npsuremdm-agent-${slug}.deb`)}><Download size={14} /> Download Linux .deb</button>
                <button className="btn-secondary" onClick={() => downloadPkg('linux-sh', `npsuremdm-linux-${slug}.sh`)}><Download size={14} /> Download Shell (.sh)</button>
              </div>
            )}
            {nav === 'macOS' && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn-cobalt" onClick={() => downloadPkg('macos-mobileconfig', `npsuremdm-${slug}.mobileconfig`)}><Download size={14} /> Download .mobileconfig</button>
                <button className="btn-secondary" onClick={() => downloadPkg('macos-sh', `npsuremdm-macos-${slug}.sh`)}><Download size={14} /> Download macOS .sh</button>
              </div>
            )}
            {nav.startsWith('Android') && (
              <button className="btn-cobalt" onClick={() => downloadPkg('android', `npsuremdm-android-${slug}.json`)}><Download size={14} /> Download Android Enterprise JSON</button>
            )}
            {['Wear OS', 'ChromeOS', 'iOS/iPadOS', 'tvOS'].includes(nav) && (
              <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
                Use enrollment token <span className="mono" style={{ fontWeight: 700 }}>{token}</span> (Account ID <span className="mono" style={{ fontWeight: 700 }}>{accountId}</span>) or download the configuration profile:
                <div style={{ marginTop: 10 }}>
                  <button className="btn-cobalt" onClick={() => downloadPkg('macos-mobileconfig', `npsuremdm-${slug}.mobileconfig`)}><Download size={14} /> Download Configuration Profile (.mobileconfig)</button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* New Enrollment Rule Modal */}
      {newRuleOpen && (
        <div className="modal-backdrop" onClick={() => setNewRuleOpen(false)}>
          <form className="modal-card" onSubmit={createRule} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Create Enrollment Profile</h3>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setNewRuleOpen(false)}><X size={16} /></button>
            </div>
            <div className="field"><label>Rule Name</label><input value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} placeholder="e.g. Mumbai-Laptops-Win11" required /></div>
            <div className="two-col">
              <div className="field"><label>Platform</label><select value={ruleForm.platform} onChange={(e) => setRuleForm({ ...ruleForm, platform: e.target.value })}><option>Windows</option><option>macOS</option><option>Android</option><option>iOS/iPadOS</option><option>Linux</option></select></div>
              <div className="field"><label>Target Group</label><select value={ruleForm.target_group} onChange={(e) => setRuleForm({ ...ruleForm, target_group: e.target.value })}>{groups.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}</select></div>
            </div>
            <div className="two-col">
              <div className="field"><label>Management Type</label><input value={ruleForm.management_type} onChange={(e) => setRuleForm({ ...ruleForm, management_type: e.target.value })} /></div>
              <div className="field"><label>Device Limit</label><input type="number" value={ruleForm.device_limit} onChange={(e) => setRuleForm({ ...ruleForm, device_limit: Number(e.target.value) })} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button type="button" className="btn-secondary" onClick={() => setNewRuleOpen(false)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Create Rule</button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen QR Modal */}
      {fullscreenQr && (
        <div className="modal-backdrop" onClick={() => setFullscreenQr(false)}>
          <div className="modal-card" style={{ textAlign: 'center', width: 420 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{activeRule.name}</h3>
            <QrCodeCard name={activeRule.name} targetGroup={activeRule.target_group} payloadText={qrPayloadJson} onFullscreen={() => setFullscreenQr(false)} onShare={() => copyVal('qrjson', qrPayloadJson)} />
          </div>
        </div>
      )}
    </div>
  );
}
