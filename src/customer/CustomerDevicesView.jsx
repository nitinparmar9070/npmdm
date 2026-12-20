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
  Download,
} from 'lucide-react';
import { apiRequest } from '../api.js';

export function CustomerDevicesView({
  tenant,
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
  onGoEnrollment,
  onRefresh,
}) {
  const [newGrp, setNewGrp] = useState('');
  const [addingGrp, setAddingGrp] = useState(false);

  const platforms = ['All', 'Windows', 'macOS', 'iOS', 'Android', 'Linux'];
  const statuses = [
    { key: 'All', label: 'All' },
    { key: 'Online', label: 'Online' },
    { key: 'Offline', label: 'Offline' },
    { key: 'MDM-Issue', label: 'MDM Issue' },
    { key: 'Non-Compliant', label: 'Attention' },
  ];

  async function addGroup(e) {
    e.preventDefault();
    if (!newGrp.trim()) return;
    await apiRequest('/api/customer/groups', { method: 'POST', body: JSON.stringify({ name: newGrp }) }, 'customer');
    setNewGrp('');
    setAddingGrp(false);
    await onRefresh();
  }

  function exportCsv() {
    const headers = ['Hostname', 'User', 'Email', 'Platform', 'OS', 'Model', 'Serial', 'EnrollmentMode', 'Online', 'MDM_OK', 'Compliance'];
    const lines = [
      headers.join(','),
      ...devices.map((d) =>
        [d.hostname, d.display_name, d.user_email, d.platform, d.os_version, d.model, d.serial_number, d.enrollment_mode, d.agent_online, d.mdm_channel_ok, d.compliance_state]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `npsuremdm-${tenant?.slug || 'devices'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Devices &amp; Groups</h1>
          <div className="page-sub">
            Enrolled: <strong>{tenant?.license?.device_used ?? devices.length}</strong> /{' '}
            <strong>{tenant?.license?.device_limit ?? 0}</strong> Device Licenses • Click any row to inspect &amp; run remote actions
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-secondary" onClick={exportCsv}>
            <Download size={14} /> Export CSV
          </button>
          <button className="btn-primary" onClick={onGoEnrollment}>
            <Plus size={14} /> Download Agent / Enroll
          </button>
        </div>
      </div>

      <div className="fleet-layout">
        <div className="group-box">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)' }}>
              <FolderTree size={13} /> GROUPS
            </span>
            <button
              type="button"
              onClick={() => setAddingGrp((v) => !v)}
              style={{ background: 'transparent', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: 11.5, fontWeight: 700 }}
            >
              + New
            </button>
          </div>

          {addingGrp && (
            <form onSubmit={addGroup} style={{ display: 'flex', gap: 5, marginBottom: 8 }}>
              <input
                value={newGrp}
                onChange={(e) => setNewGrp(e.target.value)}
                placeholder="Group name"
                style={{ flex: 1, padding: '5px 8px', fontSize: 12, borderRadius: 7, border: '1px solid var(--border-strong)' }}
              />
              <button className="btn-primary" style={{ padding: '5px 9px', fontSize: 11.5 }} type="submit">Add</button>
            </form>
          )}

          {groups.map((g) => {
            const indent = g.parent_id ? 12 : 0;
            return (
              <button
                key={g.id}
                className={`group-btn ${selectedGroup === g.id || (!selectedGroup && g.parent_id === null) ? 'active' : ''}`}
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
          <div className="filter-bar" style={{ gap: 8 }}>
            <div className="search-wrap" style={{ minWidth: 210 }}>
              <Search size={14} />
              <input
                className="search-input"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search hostname, user, IP, serial..."
              />
            </div>

            <select
              className="input-ctrl"
              style={{ width: 'auto', minWidth: 122 }}
              value={platformFilter}
              onChange={(e) => onPlatformChange(e.target.value)}
            >
              {platforms.map((p) => (
                <option key={p} value={p}>{p === 'All' ? 'All OS Platforms' : p}</option>
              ))}
            </select>

            {statuses.map((s) => (
              <button key={s.key} className={`pill ${statusFilter === s.key ? 'active' : ''}`} onClick={() => onStatusChange(s.key)}>
                {s.label === 'All' ? 'All Health' : s.label}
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
                  <th>Security</th>
                  <th>Jobs</th>
                </tr>
              </thead>
              <tbody>
                {devices.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 34, color: 'var(--ink-2)' }}>
                      No devices match this filter. Download the Agent from <strong>Agent &amp; Zero-Touch IP</strong> to onboard endpoints.
                    </td>
                  </tr>
                ) : (
                  devices.map((d) => {
                    const isMobile = d.platform === 'iOS' || d.platform === 'Android';
                    return (
                      <tr key={d.id} className="clickable" onClick={() => onInspectDevice(d.id)}>
                        <td style={{ maxWidth: 210 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{ width: 28, height: 28, borderRadius: 7, background: 'var(--subtle)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              {isMobile ? <Smartphone size={14} color="#0D9488" /> : <Laptop size={14} color="#0284C7" />}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: 12.5 }}>{d.hostname}</div>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.display_name}</div>
                            </div>
                          </div>
                        </td>

                        <td style={{ maxWidth: 185 }}>
                          <div style={{ fontWeight: 600, fontSize: 12.5 }}>{d.platform} • {d.model}</div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{d.os_version}</div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            <span className={`badge ${d.agent_online ? 'badge-green' : 'badge-slate'}`}>
                              Agent: {d.agent_online ? 'Online' : 'Offline'}
                            </span>
                            <span className={`badge ${d.orphaned_guid_count > 0 ? 'badge-rose' : d.mdm_channel_ok ? 'badge-blue' : 'badge-amber'}`}>
                              {d.orphaned_guid_count > 0 ? (
                                <><AlertTriangle size={11} /> Orphaned ({d.orphaned_guid_count})</>
                              ) : d.mdm_channel_ok ? (
                                <><CheckCircle2 size={11} /> {d.enrollment_mode}</>
                              ) : (
                                'MDM Missing'
                              )}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {d.encryption_on ? <Lock size={14} color="#059669" /> : <Unlock size={14} color="#e11d48" />}
                            <span className={`badge ${d.compliance_state === 'Compliant' ? 'badge-green' : d.compliance_state === 'Non-Compliant' ? 'badge-rose' : 'badge-amber'}`}>
                              {d.compliance_state}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            {d.job_counts.deployed > 0 && <span className="badge badge-green">{d.job_counts.deployed} OK</span>}
                            {d.job_counts.pending > 0 && <span className="badge badge-amber">{d.job_counts.pending} Pending</span>}
                            {d.job_counts.failed > 0 && <span className="badge badge-rose">{d.job_counts.failed} Failed</span>}
                            {d.job_counts.deployed + d.job_counts.pending + d.job_counts.failed === 0 && <span className="badge badge-slate">Idle</span>}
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
    </div>
  );
}
