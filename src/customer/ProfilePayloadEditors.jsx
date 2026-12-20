import React, { useState } from 'react';
import { Check, CheckCircle2, Plus, Trash2, Download, ShieldCheck, Wifi, Lock, KeyRound } from 'lucide-react';

const RESTRICTION_ITEMS = [
  { key: 'telemetry', group: 'Telemetry & Privacy', label: 'Allow Diagnostic Telemetry' },
  { key: 'store', group: 'Apps & Store', label: 'Allow Microsoft Store Access' },
  { key: 'usb', group: 'Hardware & Media', label: 'Allow Removable USB Storage' },
  { key: 'bluetooth', group: 'Hardware & Media', label: 'Allow Bluetooth Discovery' },
  { key: 'wifi_config', group: 'Connectivity', label: 'Allow Users to Modify Wi-Fi' },
  { key: 'camera', group: 'Hardware & Media', label: 'Allow Built-in Camera' },
  { key: 'microphone', group: 'Hardware & Media', label: 'Allow Built-in Microphone' },
  { key: 'windows_update', group: 'System Controls', label: 'Allow Manual Windows Update Pause' },
  { key: 'cortana', group: 'Telemetry & Privacy', label: 'Allow Voice Assistant / Copilot' },
];

export function ProfilePayloadEditor({ payloadName, config = {}, onUpdate, onRemove }) {
  const [wifiDraft, setWifiDraft] = useState({ ssid: '', type: 'Personal', security: 'WPA3-SAE', hidden: false, autoJoin: true });
  const [folderDraft, setFolderDraft] = useState('');
  const [osTab, setOsTab] = useState('os-login');

  const patch = (partial) => onUpdate({ ...config, ...partial });

  // 1. PASSWORD POLICY
  if (payloadName === 'Password Policy' || payloadName === 'Passcode Settings') {
    return (
      <div className="panel" style={{ width: '100%', maxWidth: 640, margin: 0 }}>
        <div className="panel-head">
          <span className="panel-title"><Lock size={16} color="var(--brand)" /> {payloadName}</span>
          <button className="btn-danger-soft btn-sm" onClick={onRemove}>Remove</button>
        </div>
        <div className="two-col">
          <div className="field">
            <label>Minimum Complexity Quality</label>
            <select value={config.quality || 'Alphanumeric'} onChange={(e) => patch({ quality: e.target.value })}>
              <option>Simple</option>
              <option>Numeric</option>
              <option>Alphanumeric</option>
              <option>Alphanumeric + Symbol</option>
            </select>
          </div>
          <div className="field">
            <label>Minimum Password Length</label>
            <input type="number" min={4} max={24} value={config.minLength ?? 10} onChange={(e) => patch({ minLength: Number(e.target.value) })} />
          </div>
          <div className="field">
            <label>Password Expiration (Days)</label>
            <input type="number" min={0} max={365} value={config.expiryDays ?? 90} onChange={(e) => patch({ expiryDays: Number(e.target.value) })} />
          </div>
          <div className="field">
            <label>Password History Count</label>
            <input type="number" min={0} max={24} value={config.history ?? 5} onChange={(e) => patch({ history: Number(e.target.value) })} />
          </div>
          <div className="field">
            <label>Max Inactivity Before Lock (Mins)</label>
            <input type="number" min={1} max={120} value={config.lockMins ?? 10} onChange={(e) => patch({ lockMins: Number(e.target.value) })} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 6 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
            <input type="checkbox" checked={Boolean(config.autoEncrypt ?? true)} onChange={(e) => patch({ autoEncrypt: e.target.checked })} />
            Enforce Disk Auto-Encryption
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
            <input type="checkbox" checked={Boolean(config.fips)} onChange={(e) => patch({ fips: e.target.checked })} />
            Require FIPS-140 Compliant Policy
          </label>
        </div>
      </div>
    );
  }

  // 2. RESTRICTION POLICY (Grouped segmented matrix!)
  if (payloadName === 'Restriction Policy' || payloadName === 'Device Restrictions') {
    const states = config.restrictions || {};
    function setState(k, val) {
      patch({ restrictions: { ...states, [k]: val } });
    }
    function exportJson() {
      const blob = new Blob([JSON.stringify(states, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'npsuremdm-restrictions.json';
      a.click();
      URL.revokeObjectURL(url);
    }
    return (
      <div className="panel" style={{ width: '100%', maxWidth: 680, margin: 0 }}>
        <div className="panel-head">
          <span className="panel-title"><ShieldCheck size={16} color="var(--brand)" /> {payloadName}</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn-secondary btn-sm" onClick={exportJson}><Download size={12} /> Export</button>
            <button type="button" className="btn-danger-soft btn-sm" onClick={onRemove}>Remove</button>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          {RESTRICTION_ITEMS.map((item) => {
            const cur = states[item.key] || 'Not Configured';
            return (
              <div key={item.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-muted)' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 12.5 }}>{item.label}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>{item.group}</div>
                </div>
                <div style={{ display: 'inline-flex', gap: 4 }}>
                  {['Not Configured', 'Allow', 'Restrict'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={cur === opt ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'}
                      style={{ fontSize: 11, padding: '4px 9px' }}
                      onClick={() => setState(item.key, opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. APP LOCKER
  if (payloadName === 'App Locker') {
    const folders = config.allowedFolders || ['C:\\Program Files', 'C:\\Windows\\System32'];
    function addFolder() {
      if (!folderDraft.trim()) return;
      if (!folders.includes(folderDraft.trim())) patch({ allowedFolders: [...folders, folderDraft.trim()] });
      setFolderDraft('');
    }
    return (
      <div className="panel" style={{ width: '100%', maxWidth: 660, margin: 0, display: 'grid', gap: 12 }}>
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <span className="panel-title"><ShieldCheck size={16} color="var(--brand)" /> App Locker Rules</span>
          <button type="button" className="btn-danger-soft btn-sm" onClick={onRemove}>Remove</button>
        </div>
        <div className="two-col">
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Unlisted Signed Store Apps</label>
            <select value={config.storeAction || 'Deny'} onChange={(e) => patch({ storeAction: e.target.value })}>
              <option>Deny</option>
              <option>Allow</option>
              <option>Audit Only</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Unlisted .EXE / .MSI Executables</label>
            <select value={config.exeAction || 'Deny'} onChange={(e) => patch({ exeAction: e.target.value })}>
              <option>Deny</option>
              <option>Allow</option>
              <option>Audit Only</option>
            </select>
          </div>
        </div>
        <div>
          <label className="field-lbl">Trusted Execution Folders</label>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <input className="input-ctrl mono" placeholder="e.g. C:\Program Files (x86)\CorpApps" value={folderDraft} onChange={(e) => setFolderDraft(e.target.value)} />
            <button type="button" className="btn-cobalt btn-sm" onClick={addFolder}><Plus size={13} /> Add</button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {folders.map((f) => (
              <span key={f} className="badge badge-slate mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px' }}>
                {f}
                <button type="button" style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--ink-muted)', padding: 0 }} onClick={() => patch({ allowedFolders: folders.filter((x) => x !== f) })}>
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 4. WI-FI CONFIGURATION
  if (payloadName.startsWith('Wi-Fi')) {
    const nets = config.networks || [];
    function addWifi() {
      if (!wifiDraft.ssid.trim()) return;
      patch({ networks: [...nets, { ...wifiDraft, ssid: wifiDraft.ssid.trim() }] });
      setWifiDraft({ ssid: '', type: 'Personal', security: 'WPA3-SAE', hidden: false, autoJoin: true });
    }
    return (
      <div className="panel" style={{ width: '100%', maxWidth: 660, margin: 0, display: 'grid', gap: 12 }}>
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <span className="panel-title"><Wifi size={16} color="var(--brand)" /> Wi-Fi Networks ({nets.length})</span>
          <button type="button" className="btn-danger-soft btn-sm" onClick={onRemove}>Remove</button>
        </div>
        <div className="three-col">
          <div className="field" style={{ marginBottom: 0 }}>
            <label>SSID Name</label>
            <input value={wifiDraft.ssid} onChange={(e) => setWifiDraft({ ...wifiDraft, ssid: e.target.value })} placeholder="Corp-Secure-WiFi" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Network Type</label>
            <select value={wifiDraft.type} onChange={(e) => setWifiDraft({ ...wifiDraft, type: e.target.value })}>
              <option>Personal</option>
              <option>Enterprise (802.1X)</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Security</label>
            <select value={wifiDraft.security} onChange={(e) => setWifiDraft({ ...wifiDraft, security: e.target.value })}>
              <option>WPA3-SAE</option>
              <option>WPA2-PSK</option>
              <option>Open</option>
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input type="checkbox" checked={wifiDraft.hidden} onChange={(e) => setWifiDraft({ ...wifiDraft, hidden: e.target.checked })} /> Hidden Network
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input type="checkbox" checked={wifiDraft.autoJoin} onChange={(e) => setWifiDraft({ ...wifiDraft, autoJoin: e.target.checked })} /> Auto Join
          </label>
          <button type="button" className="btn-cobalt btn-sm" style={{ marginLeft: 'auto' }} onClick={addWifi}>
            <Plus size={12} /> Add Network
          </button>
        </div>
        {nets.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>SSID</th><th>Type</th><th>Security</th><th>Options</th><th /></tr>
              </thead>
              <tbody>
                {nets.map((n, i) => (
                  <tr key={`${n.ssid}-${i}`}>
                    <td style={{ fontWeight: 600 }}>{n.ssid}</td>
                    <td>{n.type}</td>
                    <td><span className="badge badge-blue">{n.security}</span></td>
                    <td style={{ fontSize: 11.5 }}>{[n.hidden && 'Hidden', n.autoJoin && 'Auto-Join'].filter(Boolean).join(', ') || 'Standard'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" className="btn-danger-soft btn-sm" onClick={() => patch({ networks: nets.filter((_, idx) => idx !== i) })}><Trash2 size={12} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // 5. npIDP (OS Login)
  if (payloadName.includes('npIDP')) {
    return (
      <div className="panel" style={{ width: '100%', maxWidth: 660, margin: 0, display: 'grid', gap: 12 }}>
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <span className="panel-title"><KeyRound size={16} color="var(--brand)" /> npIDP (OS Login &amp; SSO)</span>
          <button type="button" className="btn-danger-soft btn-sm" onClick={onRemove}>Remove</button>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className={osTab === 'os-login' ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'} onClick={() => setOsTab('os-login')}>OS Login Screen</button>
          <button type="button" className={osTab === 'app-sso' ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'} onClick={() => setOsTab('app-sso')}>Application SSO</button>
        </div>
        {osTab === 'os-login' ? (
          <>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                <input type="checkbox" checked={Boolean(config.enableOsLogin ?? true)} onChange={(e) => patch({ enableOsLogin: e.target.checked })} /> Enable OS Sign-In with npIDP
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                <input type="checkbox" checked={Boolean(config.enableLogo ?? true)} onChange={(e) => patch({ enableLogo: e.target.checked })} /> Show Tenant Logo
              </label>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Sign-In Screen Banner Message</label>
              <input value={config.loginMessage || 'Sign in with your corporate npIDP credentials.'} onChange={(e) => patch({ loginMessage: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {[
                ['allowRestart', 'Show Restart Button on Login'],
                ['allowSleep', 'Show Sleep Button on Login'],
                ['allowWifi', 'Allow Wi-Fi Selection Before Login'],
                ['customHostname', 'Apply Dynamic Hostname Template'],
              ].map(([k, lbl]) => (
                <label key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, padding: 8, borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface-muted)' }}>
                  <input type="checkbox" checked={Boolean(config[k] ?? k !== 'customHostname')} onChange={(e) => patch({ [k]: e.target.checked })} /> {lbl}
                </label>
              ))}
            </div>
          </>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
              <input type="checkbox" checked={Boolean(config.conditionalAccess)} onChange={(e) => patch({ conditionalAccess: e.target.checked })} />
              Enforce Conditional Access (Require compliant managed device for SSO)
            </label>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Default Identity Provider Domain</label>
              <input value={config.ssoDomain || ''} onChange={(e) => patch({ ssoDomain: e.target.value })} placeholder="company.com" />
            </div>
          </div>
        )}
      </div>
    );
  }

  // FALLBACK GENERIC EDITOR
  return (
    <div className="panel" style={{ width: '100%', maxWidth: 560, margin: 0 }}>
      <div className="panel-head">
        <span className="panel-title">
          <CheckCircle2 size={16} color="var(--brand)" /> {payloadName}
        </span>
        <button type="button" className="btn-danger-soft btn-sm" onClick={onRemove}>Remove</button>
      </div>
      <div className="field">
        <label>Enforcement Mode</label>
        <select value={config.policyValue || 'Enforced'} onChange={(e) => patch({ policyValue: e.target.value })}>
          <option value="Enforced">Enforced (Mandatory)</option>
          <option value="Read-Only">Read-Only / Restrict</option>
          <option value="Audit">Audit Only</option>
        </select>
      </div>
      <div className="field">
        <label>Threshold / Parameter Value</label>
        <input type="number" value={config.minLength ?? 10} onChange={(e) => patch({ minLength: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>Notes / Custom OMA-URI</label>
        <input value={config.customNote || ''} onChange={(e) => patch({ customNote: e.target.value })} placeholder="Optional policy parameters..." />
      </div>
      <div style={{ fontSize: 12, color: 'var(--brand)', display: 'flex', alignItems: 'center', gap: 6 }}>
        <Check size={13} /> Configured — click <strong>Save</strong> to publish revision.
      </div>
    </div>
  );
}
