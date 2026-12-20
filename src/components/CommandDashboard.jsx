import React from 'react';
import {
  ShieldCheck,
  Wifi,
  AlertTriangle,
  CheckCircle2,
  Activity,
  Lock,
  ArrowUpRight,
  Cpu,
  KeyRound,
} from 'lucide-react';

export function CommandDashboard({ data, onInspectDevice, onNavigateFleet, onOpenIdp }) {
  if (!data) return <div className="card">Loading tenant console...</div>;

  const { tenant, summary, platforms, jobStats, recentLogs, attentionDevices } = data;
  const onlinePct = summary.total ? Math.round((summary.online / summary.total) * 100) : 100;
  const dualPct = summary.total ? Math.round((summary.dualHealthy / summary.total) * 100) : 100;
  const deviceQuotaPct = tenant.license.device_limit
    ? Math.min(100, Math.round((tenant.license.device_used / tenant.license.device_limit) * 100))
    : 0;
  const idpQuotaPct = tenant.license.idp_limit
    ? Math.min(100, Math.round((tenant.license.idp_used / tenant.license.idp_limit) * 100))
    : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{tenant.name} — Tenant Overview</h1>
          <div className="page-sub">
            <span className="mono">{tenant.slug}.npsuremdm.io</span> • Plan: <strong>{tenant.plan_tier}</strong> • Valid until{' '}
            {tenant.license.valid_until}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {tenant.license.modules.map((m) => (
            <span key={m} className="badge badge-blue">
              {m}
            </span>
          ))}
        </div>
      </div>

      {/* License Allocation & Fleet KPIs */}
      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label">
            <span>Device License Quota</span>
            <ShieldCheck size={16} color="#0D9488" />
          </div>
          <div className="kpi-val">
            {tenant.license.device_used}{' '}
            <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>/ {tenant.license.device_limit}</span>
          </div>
          <div className="kpi-meta">{deviceQuotaPct}% device licenses consumed</div>
          <div className="meter">
            <div className="meter-fill" style={{ width: `${deviceQuotaPct}%`, background: '#0D9488' }} />
          </div>
        </div>

        <div className="card" style={{ cursor: 'pointer' }} onClick={onOpenIdp}>
          <div className="kpi-label">
            <span>npIDP Identity Quota</span>
            <KeyRound size={16} color="#2563EB" />
          </div>
          <div className="kpi-val">
            {tenant.license.idp_used}{' '}
            <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>/ {tenant.license.idp_limit}</span>
          </div>
          <div className="kpi-meta">{idpQuotaPct}% npIDP seats active • Click to manage</div>
          <div className="meter">
            <div className="meter-fill" style={{ width: `${idpQuotaPct}%`, background: '#2563EB' }} />
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">
            <span>Agent Heartbeat</span>
            <Wifi size={16} color="#2563EB" />
          </div>
          <div className="kpi-val">
            {summary.online} <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>/ {summary.total}</span>
          </div>
          <div className="kpi-meta">
            {onlinePct}% online • {summary.offline} offline endpoints
          </div>
          <div className="meter">
            <div className="meter-fill" style={{ width: `${onlinePct}%`, background: '#2563EB' }} />
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">
            <span>Dual-Channel MDM</span>
            <Cpu size={16} color={summary.mdmBroken > 0 ? '#D97706' : '#059669'} />
          </div>
          <div className="kpi-val">
            {summary.dualHealthy} <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>/ {summary.total}</span>
          </div>
          <div className="kpi-meta">
            {summary.mdmBroken} MDM issue(s) • {jobStats.pending} pending job(s)
          </div>
          <div className="meter">
            <div
              className="meter-fill"
              style={{ width: `${dualPct}%`, background: summary.mdmBroken > 0 ? '#D97706' : '#059669' }}
            />
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Endpoints Requiring Attention</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Click any endpoint to open Dual-Channel diagnostics &amp; repair
              </div>
            </div>
            <button className="btn-secondary" onClick={() => onNavigateFleet('MDM-Issue')}>
              Filter Issues <ArrowUpRight size={14} />
            </button>
          </div>

          {attentionDevices.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
              <CheckCircle2 size={26} color="#059669" style={{ marginBottom: 6 }} />
              <div>All enrolled endpoints in this tenant are healthy.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {attentionDevices.map((d) => (
                <div
                  key={d.id}
                  onClick={() => onInspectDevice(d.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{d.hostname}</span>
                      <span className="badge badge-slate">{d.platform}</span>
                      {d.orphaned_guid_count > 0 && (
                        <span className="badge badge-rose">
                          <AlertTriangle size={11} /> {d.orphaned_guid_count} Orphaned GUIDs
                        </span>
                      )}
                      {d.mdm_channel_ok === 0 && d.orphaned_guid_count === 0 && (
                        <span className="badge badge-amber">Agent-Only</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {d.display_name} ({d.user_email})
                    </div>
                  </div>
                  <ArrowUpRight size={15} color="var(--text-muted)" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Platform Breakdown</div>
            <span className="badge badge-green">
              <Lock size={11} /> {summary.encrypted}/{summary.total} Encrypted
            </span>
          </div>

          {platforms.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No endpoints enrolled in this tenant yet. Go to <strong>Endpoints</strong> to enroll your first device.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {platforms.map((p) => {
                const pct = Math.round((p.online / p.total) * 100);
                return (
                  <div
                    key={p.platform}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}>
                      <span>{p.platform}</span>
                      <span className="mono">
                        {p.online}/{p.total} online • {p.mdmOk}/{p.total} MDM OK
                      </span>
                    </div>
                    <div className="meter" style={{ marginTop: 7 }}>
                      <div
                        className="meter-fill"
                        style={{ width: `${pct}%`, background: p.mdmOk < p.total ? '#D97706' : '#0D9488' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14.5, marginBottom: 10 }}>
          <Activity size={16} color="#2563EB" /> Recent Tenant Telemetry
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {recentLogs.slice(0, 6).map((l) => (
            <div
              key={l.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                padding: '9px 12px',
                borderRadius: 9,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                fontSize: 12.5,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <span
                  className={`badge ${
                    l.severity === 'error'
                      ? 'badge-rose'
                      : l.severity === 'warning'
                      ? 'badge-amber'
                      : l.severity === 'success'
                      ? 'badge-green'
                      : 'badge-blue'
                  }`}
                >
                  {l.event_type}
                </span>
                <span>{l.message}</span>
              </div>
              <span className="mono" style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                {l.created_at}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
