import React, { useState } from 'react';
import {
  X,
  RefreshCw,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Terminal,
  Lock,
  MapPin,
  MonitorSmartphone,
  Power,
} from 'lucide-react';
import { apiRequest } from '../api.js';

export function CustomerDeviceDrawer({ detail, initialTab = 'overview', onClose, onReload }) {
  const [tab, setTab] = useState(initialTab);
  React.useEffect(() => {
    setTab(initialTab || 'overview');
  }, [initialTab, detail?.device?.id]);
  const [jobSubTab, setJobSubTab] = useState('All');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [cmdInput, setCmdInput] = useState('get-mdm');
  const [termLogs, setTermLogs] = useState(['npsuremdm Remote Shell ready. Type: help, get-mdm, ipconfig, disk, systeminfo']);

  if (!detail) return null;
  const { device, jobs, logs, diagnostics } = detail;

  async function runAction(action, jobId = null) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest(
        `/api/customer/devices/${device.id}/actions`,
        { method: 'POST', body: JSON.stringify({ action, jobId }) },
        'customer'
      );
      setFeedback({ type: 'success', text: res.message });
      await onReload(device.id);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function runTerminal(e) {
    e.preventDefault();
    if (!cmdInput.trim()) return;
    const cmd = cmdInput.trim();
    const res = await apiRequest(
      `/api/customer/devices/${device.id}/terminal`,
      { method: 'POST', body: JSON.stringify({ command: cmd }) },
      'customer'
    );
    setTermLogs((prev) => [...prev, `PS ${device.hostname}> ${cmd}`, res.output]);
    setCmdInput('');
    await onReload(device.id);
  }

  const filteredJobs = jobs.filter((j) => {
    if (jobSubTab === 'Incomplete') return j.status === 'Pending';
    if (jobSubTab === 'Failed') return j.status === 'Failed';
    if (jobSubTab === 'Completed') return j.status === 'Deployed';
    return true;
  });

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>{device.hostname}</span>
              <span className={`badge ${device.agent_online ? 'badge-green' : 'badge-slate'}`}>
                {device.agent_online ? 'Agent Online' : 'Offline'}
              </span>
              <span className={`badge ${device.mdm_channel_ok ? 'badge-blue' : 'badge-rose'}`}>
                {device.mdm_channel_ok ? 'OS MDM Healthy' : 'OS MDM Broken'}
              </span>
              {device.os_login_enabled === 1 && <span className="badge badge-green">OS Login Ready</span>}
              {device.kiosk_locked === 1 && <span className="badge badge-amber">Kiosk Locked</span>}
              {device.lost_mode === 1 && <span className="badge badge-rose">Lost Mode</span>}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-2)', marginTop: 4 }}>
              {device.display_name} • {device.user_email} • {device.group_name}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 7 }}>
            <button className="btn-secondary" disabled={busy} onClick={() => runAction('refresh')}>
              <RefreshCw size={13} /> Refresh
            </button>
            <button className="icon-btn" onClick={onClose}><X size={16} /></button>
          </div>
        </div>

        <div className="drawer-tabs">
          <button className={`tab-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
            Overview &amp; Info ({diagnostics.length})
          </button>
          <button className={`tab-btn ${tab === 'jobs' ? 'active' : ''}`} onClick={() => setTab('jobs')}>
            Job History ({jobs.length})
          </button>
          <button className={`tab-btn ${tab === 'shell' ? 'active' : ''}`} onClick={() => setTab('shell')}>
            Remote Shell
          </button>
          <button className={`tab-btn ${tab === 'logs' ? 'active' : ''}`} onClick={() => setTab('logs')}>
            Logs ({logs.length})
          </button>
        </div>

        <div className="drawer-body">
          {feedback && (
            <div
              className="diag-box"
              style={{
                background: feedback.type === 'error' ? '#fff1f2' : '#ecfdf5',
                borderColor: feedback.type === 'error' ? '#fecdd3' : '#a7f3d0',
                color: feedback.type === 'error' ? '#be123c' : '#047857',
                fontSize: 12.5,
              }}
            >
              {feedback.text}
            </div>
          )}

          {tab === 'overview' && (
            <>
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 14 }}>
                <button className="btn-secondary" disabled={busy} onClick={() => runAction('locate')}><MapPin size={13} /> Locate</button>
                <button className="btn-secondary" disabled={busy} onClick={() => runAction('lock')}><Lock size={13} /> Lock</button>
                <button className="btn-secondary" disabled={busy} onClick={() => runAction('toggle-kiosk')}><MonitorSmartphone size={13} /> {device.kiosk_locked ? 'Disable Kiosk' : 'Kiosk Lock'}</button>
                <button className="btn-secondary" disabled={busy} onClick={() => runAction('toggle-lost-mode')}><AlertTriangle size={13} /> {device.lost_mode ? 'Clear Lost Mode' : 'Lost Mode'}</button>
                <button className="btn-secondary" disabled={busy} onClick={() => runAction('reboot')}><Power size={13} /> Reboot</button>
              </div>

              {diagnostics.length > 0 ? (
                <div style={{ marginBottom: 16 }}>
                  {diagnostics.map((d, i) => (
                    <div key={i} className={`diag-box ${d.severity}`}>
                      <div style={{ fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 7 }}>
                        <AlertTriangle size={15} color={d.severity === 'critical' ? '#e11d48' : '#d97706'} /> {d.title}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-2)', marginTop: 4 }}>{d.detail}</div>
                      <div style={{ fontSize: 12, marginTop: 4 }}><strong>Fix:</strong> {d.remediation}</div>
                    </div>
                  ))}
                  {(device.orphaned_guid_count > 0 || device.mdm_channel_ok === 0) && (
                    <button className="btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => runAction('clear-orphan-mdm')}>
                      <Wrench size={14} /> Repair Dual-Channel MDM &amp; Re-Sync Stuck Jobs
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ padding: 11, borderRadius: 10, background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                  <CheckCircle2 size={16} /> Dual-Channel telemetry healthy.
                </div>
              )}

              <div className="prop-grid">
                <div className="prop-box"><div className="prop-label">Enrollment Mode</div><div className="prop-val">{device.enrollment_mode}</div></div>
                <div className="prop-box"><div className="prop-label">OS Login (npIDP)</div><div className="prop-val">{device.os_login_enabled === 1 ? `Ready (${device.user_email})` : 'Not Enabled'}</div></div>
                <div className="prop-box"><div className="prop-label">Active MDM GUID</div><div className="prop-val mono">{device.mdm_enrollment_guid || 'None'}</div></div>
                <div className="prop-box"><div className="prop-label">OS Version</div><div className="prop-val">{device.os_version}</div></div>
                <div className="prop-box"><div className="prop-label">Model / Serial</div><div className="prop-val">{device.model} (<span className="mono">{device.serial_number}</span>)</div></div>
                <div className="prop-box"><div className="prop-label">Installed Profile</div><div className="prop-val">{device.installed_profile || 'Unassigned'}</div></div>
                <div className="prop-box"><div className="prop-label">Location</div><div className="prop-val">{device.location_label}</div></div>
                <div className="prop-box"><div className="prop-label">CPU / RAM / Battery</div><div className="prop-val">CPU {device.cpu_pct}% • RAM {device.ram_used_gb}/{device.ram_total_gb}GB • Batt {device.battery_pct ?? 'AC'}%</div></div>
                <div className="prop-box"><div className="prop-label">Network &amp; Storage</div><div className="prop-val mono">{device.local_ip} • {device.disk_free_gb}/{device.disk_total_gb}GB free</div></div>
              </div>
            </>
          )}

          {tab === 'jobs' && (
            <>
              <div className="filter-bar" style={{ marginBottom: 12 }}>
                {['All', 'Incomplete', 'Failed', 'Completed'].map((st) => (
                  <button key={st} className={`pill ${jobSubTab === st ? 'active' : ''}`} onClick={() => setJobSubTab(st)}>
                    {st}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {filteredJobs.map((j) => (
                  <div key={j.id} className="prop-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{j.job_name} <span className="mono">({j.version})</span></div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{j.category} • Channel: {j.channel} • {j.scheduled_at}</div>
                      </div>
                      <span className={`badge ${j.status === 'Deployed' ? 'badge-green' : j.status === 'Failed' ? 'badge-rose' : 'badge-amber'}`}>{j.status}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      {j.agent_substatus && <span className={`badge ${j.agent_substatus === 'Deployed' ? 'badge-green' : 'badge-amber'}`}>Agent: {j.agent_substatus}</span>}
                      {j.mdm_substatus && <span className={`badge ${j.mdm_substatus === 'Deployed' ? 'badge-green' : 'badge-rose'}`}>OS MDM: {j.mdm_substatus}</span>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 6 }}>{j.status_message}</div>
                    {j.status !== 'Deployed' && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 9 }}>
                        <button className="btn-secondary" disabled={busy} onClick={() => runAction('retry-job', j.id)}><RotateCcw size={12} /> Retry</button>
                        <button className="btn-danger-soft" disabled={busy} onClick={() => runAction('remove-job', j.id)}><Trash2 size={12} /> Remove</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'shell' && (
            <div>
              <div className="terminal-box" style={{ minHeight: 240, maxHeight: 360, overflowY: 'auto', marginBottom: 12 }}>
                {termLogs.map((line, i) => (
                  <pre key={i} style={{ margin: '0 0 6px', whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{line}</pre>
                ))}
              </div>
              <form onSubmit={runTerminal} style={{ display: 'flex', gap: 8 }}>
                <input
                  className="search-input"
                  style={{ paddingLeft: 12 }}
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  placeholder="Enter command (help, get-mdm, ipconfig, disk, systeminfo)"
                />
                <button className="btn-primary" type="submit"><Terminal size={14} /> Run</button>
              </form>
            </div>
          )}

          {tab === 'logs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {logs.map((l) => (
                <div key={l.id} className="prop-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="badge badge-blue">{l.event_type}</span>
                    <span className="mono" style={{ color: 'var(--ink-muted)' }}>{l.created_at}</span>
                  </div>
                  <div style={{ fontSize: 12.5 }}>{l.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
