import React from 'react';
import { Activity } from 'lucide-react';

export function ActivityView({ logs, tenantName, onInspectDevice }) {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Telemetry &amp; Audit — {tenantName}</h1>
          <div className="page-sub">Tenant-isolated endpoint events, MDM alerts, and admin actions.</div>
        </div>
        <span className="badge badge-blue">{logs.length} Events</span>
      </div>

      <div className="card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {logs.map((log) => (
            <div
              key={log.id}
              onClick={() => log.device_id && onInspectDevice(log.device_id)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                cursor: log.device_id ? 'pointer' : 'default',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Activity size={14} color="#2563EB" />
                <span
                  className={`badge ${
                    log.severity === 'error'
                      ? 'badge-rose'
                      : log.severity === 'warning'
                      ? 'badge-amber'
                      : log.severity === 'success'
                      ? 'badge-green'
                      : 'badge-blue'
                  }`}
                >
                  {log.event_type}
                </span>
                <div>
                  <div style={{ fontSize: 13 }}>{log.message}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Actor: {log.actor} {log.hostname ? `• ${log.hostname}` : ''}
                  </div>
                </div>
              </div>
              <span className="mono" style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                {log.created_at}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
