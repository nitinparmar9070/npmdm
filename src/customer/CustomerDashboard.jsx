import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  DownloadCloud,
  Laptop,
  RefreshCw,
  ShieldCheck,
  Wifi,
  Terminal,
} from 'lucide-react';

export function CustomerDashboard({ data, onInspectDevice, onNavigate, onQuickSync }) {
  if (!data) {
    return (
      <div className="panel" style={{ padding: 28, textAlign: 'center', color: 'var(--ink-muted)' }}>
        Loading tenant fleet telemetry...
      </div>
    );
  }

  const { tenant, summary, platforms, jobStats, recentLogs, attentionDevices } = data;
  const limit = tenant?.license?.device_limit ?? 0;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{tenant?.name} — Operations Overview</h1>
          <div className="page-sub">
            Isolated tenant scope <span className="mono">{tenant?.slug}.npsuremdm.io</span> • Dual-channel Agent &amp; Native MDM health
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-secondary" onClick={() => onNavigate('devices')}>
            View All Devices ({summary.total})
          </button>
          <button className="btn-cobalt" onClick={() => onNavigate('enrollment')}>
            <DownloadCloud size={14} /> Deploy Agent / Zero-Touch IP
          </button>
        </div>
      </div>

      {/* Unified 6-cell hairline telemetry ledger strip */}
      <div className="ledger-strip cols-6">
        <div className="ledger-cell clickable" onClick={() => onNavigate('devices')}>
          <div className="ledger-label">Enrolled Licenses</div>
          <div className="ledger-value">
            {summary.total} <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink-muted)' }}>/ {limit}</span>
          </div>
          <div className="ledger-meta">{limit ? Math.round((summary.total / limit) * 100) : 0}% capacity used</div>
        </div>

        <div className="ledger-cell clickable" onClick={() => onNavigate('devices', { status: 'Online' })}>
          <div className="ledger-label">Online Heartbeat</div>
          <div className="ledger-value" style={{ color: 'var(--ok)' }}>{summary.online}</div>
          <div className="ledger-meta">{summary.offline} offline endpoints</div>
        </div>

        <div className="ledger-cell">
          <div className="ledger-label">Dual-Channel OK</div>
          <div className="ledger-value">{summary.dualHealthy}</div>
          <div className="ledger-meta">Agent + OS MDM OK</div>
        </div>

        <div className="ledger-cell clickable" onClick={() => onNavigate('devices', { status: 'Non-Compliant' })}>
          <div className="ledger-label">Attention / Drift</div>
          <div className="ledger-value" style={{ color: attentionDevices.length ? 'var(--warn)' : 'var(--ink)' }}>
            {attentionDevices.length}
          </div>
          <div className="ledger-meta">{summary.mdmBroken} MDM/GUID issues</div>
        </div>

        <div className="ledger-cell clickable" onClick={() => onNavigate('jobs')}>
          <div className="ledger-label">Job Pipeline</div>
          <div className="ledger-value">{jobStats.deployed}</div>
          <div className="ledger-meta">{jobStats.pending} pending • {jobStats.failed} failed</div>
        </div>

        <div className="ledger-cell clickable" onClick={() => onNavigate('security')}>
          <div className="ledger-label">Compliance Score</div>
          <div className="ledger-value">{summary.healthScore}%</div>
          <div className="ledger-meta">{summary.encrypted}/{summary.total} disk encrypted</div>
        </div>
      </div>

      {/* Main Asymmetric Split */}
      <div className="grid-asymmetric">
        <div style={{ display: 'grid', gap: 16 }}>
          {/* Attention / Drift Matrix with inline actions */}
          <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="panel-head" style={{ padding: '13px 16px', margin: 0 }}>
              <span className="panel-title">
                <AlertTriangle size={15} color={attentionDevices.length ? 'var(--warn)' : 'var(--ok)'} />
                Endpoints Requiring Attention ({attentionDevices.length})
              </span>
              <button className="btn-ghost btn-sm" onClick={() => onNavigate('devices', { status: 'Non-Compliant' })}>
                Inspect Queue <ArrowRight size={12} />
              </button>
            </div>

            {attentionDevices.length === 0 ? (
              <div style={{ padding: '26px 18px', textAlign: 'center', color: 'var(--ink-muted)' }}>
                <ShieldCheck size={20} color="var(--ok)" style={{ marginBottom: 6 }} />
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>Zero endpoint policy or MDM channel drift</div>
                <div style={{ fontSize: 12, marginTop: 3 }}>All {summary.total} enrolled devices report clean MDM + Agent posture.</div>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Hostname &amp; User</th>
                    <th>Platform</th>
                    <th>Root Finding</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {attentionDevices.slice(0, 6).map((d) => (
                    <tr key={d.id} className="clickable-row" onClick={() => onInspectDevice(d.id)}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{d.hostname}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{d.display_name} • {d.local_ip}</div>
                      </td>
                      <td>
                        <span className="badge badge-slate">{d.platform}</span>
                      </td>
                      <td>
                        {d.orphaned_guid_count > 0 ? (
                          <span className="badge badge-red">{d.orphaned_guid_count} Orphaned MDM GUID(s)</span>
                        ) : d.mdm_channel_ok === 0 ? (
                          <span className="badge badge-amber">Agent Only — MDM Pending</span>
                        ) : (
                          <span className="badge badge-amber">{d.compliance_state}</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {onQuickSync && (
                            <button className="btn-secondary btn-sm" onClick={() => onQuickSync(d.id)}>
                              <RefreshCw size={11} /> Sync
                            </button>
                          )}
                          <button className="btn-primary btn-sm" onClick={() => onInspectDevice(d.id)}>
                            Inspect
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Horizontal OS & Dual-Channel Distribution (No Donut Cliché!) */}
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">
                <Laptop size={15} color="var(--primary)" /> Fleet Platform &amp; Channel Breakdown
              </span>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{platforms.length} active OS families</span>
            </div>

            {platforms.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                No endpoints enrolled yet. Use <strong>Agent &amp; Zero-Touch IP</strong> to roll out your first device.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {platforms.map((p) => {
                  const pct = summary.total ? Math.round((p.total / summary.total) * 100) : 0;
                  const mdmPct = p.total ? Math.round((p.mdmOk / p.total) * 100) : 0;
                  return (
                    <div key={p.platform}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                        <div style={{ fontWeight: 600 }}>{p.platform}</div>
                        <div className="mono" style={{ color: 'var(--ink-secondary)' }}>
                          {p.total} {p.total === 1 ? 'device' : 'devices'} ({pct}%) • {p.online} online • {mdmPct}% MDM OK
                        </div>
                      </div>
                      <div className="bar-track" style={{ height: 8 }}>
                        <div className="bar-fill" style={{ width: `${pct}%`, background: '#2563EB' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Rail: Binary Rollout Shortcut & Live Telemetry Stream */}
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">
                <Wifi size={15} color="var(--primary)" /> Fast Agent Rollout
              </span>
              <span className="badge badge-blue">Ready</span>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              <button className="btn-secondary" style={{ justifyContent: 'space-between' }} onClick={() => onNavigate('enrollment')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <DownloadCloud size={14} color="var(--primary)" /> Windows Native Installer (.exe) &amp; Probe
                </span>
                <ArrowRight size={13} />
              </button>
              <button className="btn-secondary" style={{ justifyContent: 'space-between' }} onClick={() => onNavigate('enrollment')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Wifi size={14} color="var(--ok)" /> Zero-Touch LAN IP Range Discovery
                </span>
                <ArrowRight size={13} />
              </button>
              <button className="btn-secondary" style={{ justifyContent: 'space-between' }} onClick={() => onNavigate('jobs')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Terminal size={14} /> Run Remote PowerShell / Bash Job
                </span>
                <ArrowRight size={13} />
              </button>
            </div>
            <div className="prop-box" style={{ marginTop: 12, fontSize: 11.5 }}>
              <span style={{ color: 'var(--ink-muted)' }}>Tenant Enrollment Key:</span>{' '}
              <span className="mono" style={{ fontWeight: 700 }}>{tenant?.enrollment_token}</span>
            </div>
          </div>

          <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="panel-head" style={{ padding: '13px 16px', margin: 0 }}>
              <span className="panel-title">
                <Activity size={15} /> Recent Activity Stream
              </span>
            </div>
            <div>
              {recentLogs.slice(0, 8).map((l) => {
                const dotCls =
                  l.severity === 'error'
                    ? 'dot-red'
                    : l.severity === 'warning'
                    ? 'dot-amber'
                    : l.severity === 'success'
                    ? 'dot-green'
                    : 'dot-slate';
                return (
                  <div
                    key={l.id}
                    style={{
                      padding: '9px 16px',
                      borderBottom: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                    }}
                  >
                    <span className={`dot ${dotCls}`} style={{ marginTop: 5 }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 12.5, color: 'var(--ink)' }}>{l.message}</div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {l.created_at} • {l.actor}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
