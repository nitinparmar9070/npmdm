import React, { useState } from 'react';
import {
  X,
  RefreshCw,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Shield,
  HardDrive,
  Wifi,
  Cpu,
} from 'lucide-react';
import { apiRequest } from '../api.js';

export function DeviceDrawer({ detail, tenantId, onClose, onReload }) {
  const [tab, setTab] = useState('overview');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  if (!detail) return null;
  const { device, jobs, logs, diagnostics } = detail;
  const diskPct = Math.round(((device.disk_total_gb - device.disk_free_gb) / device.disk_total_gb) * 100);
  const ramPct = Math.round((device.ram_used_gb / device.ram_total_gb) * 100);

  async function runAction(action, jobId = null) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest(`/api/tenant/devices/${device.id}/actions?tenantId=${tenantId}`, {
        method: 'POST',
        body: JSON.stringify({ action, jobId }),
      });
      setFeedback({ type: 'success', text: res.message });
      await onReload(device.id);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>{device.hostname}</span>
              <span className={`badge ${device.agent_online ? 'badge-green' : 'badge-slate'}`}>
                {device.agent_online ? 'Agent Online' : 'Agent Offline'}
              </span>
              <span className={`badge ${device.mdm_channel_ok ? 'badge-blue' : 'badge-rose'}`}>
                {device.mdm_channel_ok ? 'OS MDM Healthy' : 'OS MDM Broken'}
              </span>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
              {device.display_name} • {device.user_email} • {device.group_name}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-secondary" disabled={busy} onClick={() => runAction('refresh')}>
              <RefreshCw size={13} /> Refresh
            </button>
            <button className="icon-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-tabs">
          <button className={`tab-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
            Diagnostics &amp; Specs ({diagnostics.length})
          </button>
          <button className={`tab-btn ${tab === 'jobs' ? 'active' : ''}`} onClick={() => setTab('jobs')}>
            Split-Channel Jobs ({jobs.length})
          </button>
          <button className={`tab-btn ${tab === 'logs' ? 'active' : ''}`} onClick={() => setTab('logs')}>
            Audit ({logs.length})
          </button>
        </div>

        <div className="drawer-body">
          {feedback && (
            <div
              className={`diag-box ${feedback.type === 'error' ? 'critical' : 'warning'}`}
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
              {diagnostics.length > 0 ? (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                    PRE-FLIGHT DIAGNOSTICS
                  </div>
                  {diagnostics.map((d, idx) => (
                    <div key={idx} className={`diag-box ${d.severity}`}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13 }}>
                        <AlertTriangle size={15} color={d.severity === 'critical' ? '#e11d48' : '#d97706'} />
                        {d.title}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>{d.detail}</div>
                      <div style={{ fontSize: 12, marginTop: 5 }}>
                        <strong>Fix:</strong> {d.remediation}
                      </div>
                    </div>
                  ))}
                  {(device.orphaned_guid_count > 0 || device.mdm_channel_ok === 0) && (
                    <button
                      className="btn-primary"
                      style={{ width: '100%' }}
                      disabled={busy}
                      onClick={() => runAction('clear-orphan-mdm')}
                    >
                      <Wrench size={14} /> Repair Dual-Channel MDM &amp; Re-Sync Stuck Jobs
                    </button>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 11,
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#047857',
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <CheckCircle2 size={16} /> Agent &amp; OS MDM channels are healthy.
                </div>
              )}

              <div className="prop-grid" style={{ marginBottom: 14 }}>
                <div className="prop-box">
                  <div className="prop-label">Enrollment Mode</div>
                  <div className="prop-val">{device.enrollment_mode}</div>
                </div>
                <div className="prop-box">
                  <div className="prop-label">MDM GUID</div>
                  <div className="prop-val mono">{device.mdm_enrollment_guid || 'None'}</div>
                </div>
                <div className="prop-box">
                  <div className="prop-label">OS Version</div>
                  <div className="prop-val">{device.os_version}</div>
                </div>
                <div className="prop-box">
                  <div className="prop-label">Hardware / Serial</div>
                  <div className="prop-val">
                    {device.model} (<span className="mono">{device.serial_number}</span>)
                  </div>
                </div>
                <div className="prop-box">
                  <div className="prop-label"><Cpu size={11} /> CPU / RAM</div>
                  <div className="prop-val">
                    {device.cpu_pct}% • {device.ram_used_gb}/{device.ram_total_gb} GB ({ramPct}%)
                  </div>
                </div>
                <div className="prop-box">
                  <div className="prop-label"><HardDrive size={11} /> Storage</div>
                  <div className="prop-val">
                    {device.disk_free_gb} GB free / {device.disk_total_gb} GB ({diskPct}% used)
                  </div>
                </div>
                <div className="prop-box">
                  <div className="prop-label"><Wifi size={11} /> Network</div>
                  <div className="prop-val mono">
                    {device.wifi_ssid} • {device.local_ip}
                  </div>
                </div>
                <div className="prop-box">
                  <div className="prop-label"><Shield size={11} /> Security</div>
                  <div className="prop-val">
                    Encryption: {device.encryption_on ? 'On' : 'Off'} • Defender: {device.defender_on ? 'On' : 'Off'}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'jobs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {jobs.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No jobs recorded.</div>
              ) : (
                jobs.map((job) => (
                  <div key={job.id} className="prop-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                          {job.job_name} <span className="mono">({job.version})</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {job.category} • Channel: {job.channel} • {job.scheduled_at}
                        </div>
                      </div>
                      <span
                        className={`badge ${
                          job.status === 'Deployed' ? 'badge-green' : job.status === 'Failed' ? 'badge-rose' : 'badge-amber'
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      {job.agent_substatus && (
                        <span className={`badge ${job.agent_substatus === 'Deployed' ? 'badge-green' : 'badge-amber'}`}>
                          Agent: {job.agent_substatus}
                        </span>
                      )}
                      {job.mdm_substatus && (
                        <span className={`badge ${job.mdm_substatus === 'Deployed' ? 'badge-green' : 'badge-rose'}`}>
                          OS MDM: {job.mdm_substatus}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 7 }}>{job.status_message}</div>
                    {job.status !== 'Deployed' && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 9 }}>
                        <button className="btn-secondary" disabled={busy} onClick={() => runAction('retry-job', job.id)}>
                          <RotateCcw size={12} /> Retry
                        </button>
                        <button className="btn-danger-soft" disabled={busy} onClick={() => runAction('remove-job', job.id)}>
                          <Trash2 size={12} /> Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'logs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {logs.map((l) => (
                <div key={l.id} className="prop-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="badge badge-blue">{l.event_type}</span>
                    <span className="mono" style={{ color: 'var(--text-muted)' }}>{l.created_at}</span>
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
