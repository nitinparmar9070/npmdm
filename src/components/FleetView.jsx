import React, { useState } from 'react';
import {
  Search,
  FolderTree,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Unlock,
  Laptop,
  Smartphone,
  Plus,
  X,
} from 'lucide-react';
import { apiRequest } from '../api.js';

export function FleetView({
  tenant,
  tenantId,
  groups,
  devices,
  selectedGroup,
  onSelectGroup,
  platformFilter,
  onPlatformChange,
  statusFilter,
  onStatusChange,
  search,
  onSearchChange,
  onInspectDevice,
  onRefresh,
}) {
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({
    hostname: '',
    display_name: '',
    user_email: '',
    platform: 'Windows',
    model: 'Lenovo ThinkPad T14',
    enrollment_mode: 'Dual-Enrolled',
  });

  const platforms = ['All', 'Windows', 'macOS', 'iOS', 'Android', 'Linux'];
  const statuses = [
    { key: 'All', label: 'All' },
    { key: 'Online', label: 'Online' },
    { key: 'Offline', label: 'Offline' },
    { key: 'MDM-Issue', label: 'MDM Issue' },
    { key: 'Non-Compliant', label: 'Attention' },
  ];

  async function handleEnroll(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await apiRequest(`/api/tenant/devices?tenantId=${tenantId}`, {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setEnrollOpen(false);
      setForm({ hostname: '', display_name: '', user_email: '', platform: 'Windows', model: 'Lenovo ThinkPad T14', enrollment_mode: 'Dual-Enrolled' });
      await onRefresh();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Endpoints — {tenant?.name}</h1>
          <div className="page-sub">
            Using <strong>{tenant?.license?.device_used ?? 0}</strong> of{' '}
            <strong>{tenant?.license?.device_limit ?? 0}</strong> allocated Device Licenses
          </div>
        </div>
        <button
          className="btn-primary"
          onClick={() => {
            setErr('');
            setEnrollOpen(true);
          }}
        >
          <Plus size={15} /> Enroll Endpoint
        </button>
      </div>

      <div className="fleet-layout">
        <div className="group-box">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
            <FolderTree size={14} /> DEVICE GROUPS
          </div>
          {groups.map((g) => {
            const indent = g.parent_id ? 12 : 0;
            return (
              <button
                key={g.id}
                className={`group-btn ${selectedGroup === g.id ? 'active' : ''}`}
                style={{ paddingLeft: 9 + indent }}
                onClick={() => onSelectGroup(g.id)}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  {g.issue_count > 0 && <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#e11d48' }} />}
                  <span className="kbd">{g.device_count}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div>
          <div className="filter-bar">
            <div className="search-wrap">
              <Search size={14} />
              <input
                className="search-input"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search hostname, user, email, serial..."
              />
            </div>

            {platforms.map((p) => (
              <button
                key={p}
                className={`pill ${platformFilter === p ? 'active' : ''}`}
                onClick={() => onPlatformChange(p)}
              >
                {p}
              </button>
            ))}

            {statuses.map((s) => (
              <button
                key={s.key}
                className={`pill ${statusFilter === s.key ? 'active' : ''}`}
                onClick={() => onStatusChange(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Endpoint &amp; Identity</th>
                  <th>Platform &amp; Hardware</th>
                  <th>Dual-Channel Health</th>
                  <th>Compliance</th>
                  <th>Jobs</th>
                </tr>
              </thead>
              <tbody>
                {devices.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 34, color: 'var(--text-secondary)' }}>
                      No endpoints in this view. Click <strong>Enroll Endpoint</strong> to onboard a device.
                    </td>
                  </tr>
                ) : (
                  devices.map((d) => {
                    const isMobile = d.platform === 'iOS' || d.platform === 'Android';
                    return (
                      <tr key={d.id} className="clickable" onClick={() => onInspectDevice(d.id)}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 8,
                                background: 'var(--bg-subtle)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {isMobile ? <Smartphone size={15} color="#0D9488" /> : <Laptop size={15} color="#2563EB" />}
                            </div>
                            <div>
                              <div style={{ fontWeight: 700 }}>{d.hostname}</div>
                              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                {d.display_name} • <span className="mono">{d.user_email}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div style={{ fontWeight: 600 }}>
                            {d.platform} • {d.model}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {d.os_version} • <span className="mono">{d.serial_number}</span>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            <span className={`badge ${d.agent_online ? 'badge-green' : 'badge-slate'}`}>
                              Agent: {d.agent_online ? 'Online' : 'Offline'}
                            </span>
                            <span
                              className={`badge ${
                                d.orphaned_guid_count > 0
                                  ? 'badge-rose'
                                  : d.mdm_channel_ok
                                  ? 'badge-blue'
                                  : 'badge-amber'
                              }`}
                            >
                              {d.orphaned_guid_count > 0 ? (
                                <>
                                  <AlertTriangle size={11} /> Orphaned ({d.orphaned_guid_count})
                                </>
                              ) : d.mdm_channel_ok ? (
                                <>
                                  <CheckCircle2 size={11} /> {d.enrollment_mode}
                                </>
                              ) : (
                                'MDM Missing'
                              )}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {d.encryption_on ? <Lock size={14} color="#059669" /> : <Unlock size={14} color="#e11d48" />}
                            <span
                              className={`badge ${
                                d.compliance_state === 'Compliant'
                                  ? 'badge-green'
                                  : d.compliance_state === 'Non-Compliant'
                                  ? 'badge-rose'
                                  : 'badge-amber'
                              }`}
                            >
                              {d.compliance_state}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            {d.job_counts.deployed > 0 && <span className="badge badge-green">{d.job_counts.deployed} OK</span>}
                            {d.job_counts.pending > 0 && <span className="badge badge-amber">{d.job_counts.pending} Pending</span>}
                            {d.job_counts.failed > 0 && <span className="badge badge-rose">{d.job_counts.failed} Failed</span>}
                            {d.job_counts.deployed + d.job_counts.pending + d.job_counts.failed === 0 && (
                              <span className="badge badge-slate">Idle</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {enrollOpen && (
        <div className="modal-backdrop" onClick={() => setEnrollOpen(false)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleEnroll}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18 }}>Enroll Endpoint — {tenant?.name}</h3>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Consumes 1 Device License ({tenant?.license?.device_used}/{tenant?.license?.device_limit} used).
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setEnrollOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {err && <div className="diag-box critical" style={{ fontSize: 12.5, color: '#be123c' }}>{err}</div>}

            <div className="prop-grid">
              <div className="field">
                <label>Hostname</label>
                <input
                  value={form.hostname}
                  onChange={(e) => setForm((f) => ({ ...f, hostname: e.target.value }))}
                  placeholder="e.g. HORIZON-LAP-01"
                  required
                />
              </div>
              <div className="field">
                <label>Employee Name</label>
                <input
                  value={form.display_name}
                  onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))}
                  placeholder="Amit Joshi"
                />
              </div>
              <div className="field">
                <label>User Email</label>
                <input
                  type="email"
                  value={form.user_email}
                  onChange={(e) => setForm((f) => ({ ...f, user_email: e.target.value }))}
                  placeholder="amit@company.com"
                  required
                />
              </div>
              <div className="field">
                <label>Platform</label>
                <select value={form.platform} onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value }))}>
                  <option value="Windows">Windows</option>
                  <option value="macOS">macOS</option>
                  <option value="iOS">iOS</option>
                  <option value="Android">Android</option>
                  <option value="Linux">Linux</option>
                </select>
              </div>
              <div className="field">
                <label>Hardware Model</label>
                <input value={form.model} onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))} />
              </div>
              <div className="field">
                <label>Enrollment Mode</label>
                <select
                  value={form.enrollment_mode}
                  onChange={(e) => setForm((f) => ({ ...f, enrollment_mode: e.target.value }))}
                >
                  <option value="Dual-Enrolled">Dual-Enrolled (Agent + MDM)</option>
                  <option value="ADE-Supervised">ADE-Supervised (Apple)</option>
                  <option value="Android-Work">Android Work Profile</option>
                  <option value="Agent-Only">Agent-Only</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
              <button type="button" className="btn-secondary" onClick={() => setEnrollOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Enrolling...' : 'Enroll Device'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
