import React, { useState } from 'react';
import {
  Building2,
  Plus,
  KeyRound,
  Laptop,
  ShieldCheck,
  ArrowRight,
  SlidersHorizontal,
  X,
  Check,
  History,
} from 'lucide-react';
import { apiRequest } from '../api.js';

const ALL_MODULES = ['Dual-MDM', 'npIDP-SSO', 'Patch-CVE', 'USB-DLP', 'Audit-Reports'];

export function ProviderHubView({ section, data, onRefresh, onOpenTenant }) {
  const [createOpen, setCreateOpen] = useState(false);
  const [licenseTarget, setLicenseTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [newForm, setNewForm] = useState({
    name: '',
    slug: '',
    primary_admin_name: '',
    primary_admin_email: '',
    industry: 'Enterprise',
    plan_tier: 'Growth',
    status: 'Active',
    device_limit: 50,
    idp_limit: 75,
    admin_seat_limit: 10,
    valid_until: '2027-12-31',
    modules: ['Dual-MDM', 'npIDP-SSO', 'Patch-CVE'],
  });

  const [licForm, setLicForm] = useState({
    device_limit: 50,
    idp_limit: 75,
    admin_seat_limit: 10,
    plan_tier: 'Growth',
    status: 'Active',
    valid_until: '2027-12-31',
    modules: [],
    note: '',
  });

  if (!data) return <div className="card">Loading SaaS Provider Hub...</div>;
  const { totals, tenants, recentLedger, globalAudit } = data;

  function openLicenseModal(t) {
    setError('');
    setLicForm({
      device_limit: t.license.device_limit,
      idp_limit: t.license.idp_limit,
      admin_seat_limit: t.license.admin_seat_limit,
      plan_tier: t.plan_tier,
      status: t.status,
      valid_until: t.license.valid_until || '2027-12-31',
      modules: t.license.modules || ['Dual-MDM', 'npIDP-SSO'],
      note: 'Quota updated via Provider Hub',
    });
    setLicenseTarget(t);
  }

  async function handleCreateTenant(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest('/api/tenants', {
        method: 'POST',
        body: JSON.stringify(newForm),
      });
      setCreateOpen(false);
      setNewForm({
        name: '',
        slug: '',
        primary_admin_name: '',
        primary_admin_email: '',
        industry: 'Enterprise',
        plan_tier: 'Growth',
        status: 'Active',
        device_limit: 50,
        idp_limit: 75,
        admin_seat_limit: 10,
        valid_until: '2027-12-31',
        modules: ['Dual-MDM', 'npIDP-SSO', 'Patch-CVE'],
      });
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveLicenses(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/tenants/${licenseTarget.id}/licenses`, {
        method: 'PUT',
        body: JSON.stringify(licForm),
      });
      setLicenseTarget(null);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function toggleModule(list, setList, mod) {
    const exists = list.includes(mod);
    setList(exists ? list.filter((m) => m !== mod) : [...list, mod]);
  }

  const deviceUtilPct = totals.deviceLimit ? Math.round((totals.deviceUsed / totals.deviceLimit) * 100) : 0;
  const idpUtilPct = totals.idpLimit ? Math.round((totals.idpUsed / totals.idpLimit) * 100) : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {section === 'overview' && 'SaaS Provider Overview'}
            {section === 'tenants' && 'Client Tenants & License Allocation'}
            {section === 'ledger' && 'Multi-Tenant License Ledger'}
            {section === 'audit' && 'Global Cross-Tenant Audit'}
          </h1>
          <div className="page-sub">
            Onboard client organizations, assign Device &amp; npIDP license pools, and launch any client workspace.
          </div>
        </div>
        <button
          className="btn-primary"
          onClick={() => {
            setError('');
            setCreateOpen(true);
          }}
        >
          <Plus size={15} /> Create Client Tenant
        </button>
      </div>

      {section === 'overview' && (
        <>
          <div className="kpi-grid">
            <div className="card">
              <div className="kpi-label">
                <span>Client Tenants</span>
                <Building2 size={16} color="#2563EB" />
              </div>
              <div className="kpi-val">{totals.tenants}</div>
              <div className="kpi-meta">
                {totals.activeTenants} Active • {totals.trialTenants} Trial • {totals.suspendedTenants} Suspended
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">
                <span>Device Licenses Assigned</span>
                <Laptop size={16} color="#0D9488" />
              </div>
              <div className="kpi-val">
                {totals.deviceUsed} <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>/ {totals.deviceLimit}</span>
              </div>
              <div className="kpi-meta">{deviceUtilPct}% fleet license utilization</div>
              <div className="meter">
                <div className="meter-fill" style={{ width: `${deviceUtilPct}%`, background: '#0D9488' }} />
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">
                <span>npIDP Identity Seats</span>
                <KeyRound size={16} color="#2563EB" />
              </div>
              <div className="kpi-val">
                {totals.idpUsed} <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>/ {totals.idpLimit}</span>
              </div>
              <div className="kpi-meta">{idpUtilPct}% identity seat utilization</div>
              <div className="meter">
                <div className="meter-fill" style={{ width: `${idpUtilPct}%`, background: '#2563EB' }} />
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">
                <span>Admin Seats &amp; Alerts</span>
                <ShieldCheck size={16} color={totals.mdmIssues > 0 ? '#D97706' : '#059669'} />
              </div>
              <div className="kpi-val">
                {totals.adminUsed} <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>/ {totals.adminLimit}</span>
              </div>
              <div className="kpi-meta">{totals.mdmIssues} endpoint MDM issue(s) across clients</div>
            </div>
          </div>
        </>
      )}

      {(section === 'overview' || section === 'tenants') && (
        <div className="table-wrap" style={{ marginBottom: 18 }}>
          <table>
            <thead>
              <tr>
                <th>Client Tenant</th>
                <th>Plan &amp; Status</th>
                <th>Device Licenses</th>
                <th>npIDP Licenses</th>
                <th>Entitlements &amp; Expiry</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => {
                const dPct = t.license.device_limit
                  ? Math.min(100, Math.round((t.license.device_used / t.license.device_limit) * 100))
                  : 0;
                const iPct = t.license.idp_limit
                  ? Math.min(100, Math.round((t.license.idp_used / t.license.idp_limit) * 100))
                  : 0;
                return (
                  <tr key={t.id}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{t.name}</div>
                      <div className="mono" style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                        {t.slug}.npsuremdm.io • {t.primary_admin_email}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-blue">{t.plan_tier}</span>
                        <span
                          className={`badge ${
                            t.status === 'Active'
                              ? 'badge-green'
                              : t.status === 'Trial'
                              ? 'badge-amber'
                              : 'badge-rose'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>
                        {t.license.device_used} / {t.license.device_limit}
                      </div>
                      <div className="meter" style={{ width: 130, marginTop: 5 }}>
                        <div className="meter-fill" style={{ width: `${dPct}%`, background: '#0D9488' }} />
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>
                        {t.license.idp_used} / {t.license.idp_limit}
                      </div>
                      <div className="meter" style={{ width: 130, marginTop: 5 }}>
                        <div className="meter-fill" style={{ width: `${iPct}%`, background: '#2563EB' }} />
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 4 }}>
                        {t.license.modules.map((m) => (
                          <span key={m} className="badge badge-slate">
                            {m}
                          </span>
                        ))}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        Valid until {t.license.valid_until} • {t.license.admin_seat_used}/{t.license.admin_seat_limit} admins
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 8 }}>
                        <button className="btn-secondary" onClick={() => openLicenseModal(t)}>
                          <SlidersHorizontal size={13} /> Assign Licenses
                        </button>
                        <button className="btn-primary" onClick={() => onOpenTenant(t.id)}>
                          Open Console <ArrowRight size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(section === 'overview' || section === 'ledger') && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 14.5, display: 'flex', alignItems: 'center', gap: 8 }}>
              <History size={16} color="#2563EB" /> License Allocation Ledger
            </div>
            <span className="badge badge-slate">{recentLedger.length} entries</span>
          </div>
          <div className="table-wrap" style={{ boxShadow: 'none' }}>
            <table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>License Pool</th>
                  <th>Change</th>
                  <th>New Limit</th>
                  <th>Note &amp; Assigned By</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {recentLedger.map((row) => (
                  <tr key={row.id}>
                    <td style={{ fontWeight: 600 }}>{row.tenant_name}</td>
                    <td>
                      <span className={`badge ${row.license_type === 'npIDP' ? 'badge-blue' : 'badge-green'}`}>
                        {row.license_type}
                      </span>
                    </td>
                    <td className="mono" style={{ fontWeight: 700, color: row.delta_qty >= 0 ? '#047857' : '#be123c' }}>
                      {row.delta_qty >= 0 ? `+${row.delta_qty}` : row.delta_qty}
                    </td>
                    <td style={{ fontWeight: 700 }}>{row.new_limit}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>
                      {row.note} ({row.assigned_by})
                    </td>
                    <td className="mono" style={{ color: 'var(--text-muted)' }}>
                      {row.created_at}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'audit' && (
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>Global Cross-Tenant Activity</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {globalAudit.map((a) => (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <span className="badge badge-blue">{a.tenant_name || 'Platform'}</span>
                  <span className="badge badge-slate">{a.event_type}</span>
                  <span style={{ fontSize: 13 }}>{a.message}</span>
                </div>
                <span className="mono" style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                  {a.created_at}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Client Tenant Modal */}
      {createOpen && (
        <div className="modal-backdrop" onClick={() => setCreateOpen(false)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateTenant}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18 }}>Create Client Tenant &amp; Assign Licenses</h3>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Provisions isolated tenant workspace, default device groups, npIDP domain &amp; license quotas.
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setCreateOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {error && <div className="diag-box critical" style={{ fontSize: 12.5, color: '#be123c' }}>{error}</div>}

            <div className="prop-grid">
              <div className="field">
                <label>Organization Name</label>
                <input
                  value={newForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    const autoSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
                    setNewForm((f) => ({ ...f, name, slug: f.slug ? f.slug : autoSlug }));
                  }}
                  placeholder="e.g. Horizon MedTech Pvt Ltd"
                  required
                />
              </div>
              <div className="field">
                <label>Tenant Slug (.npsuremdm.io)</label>
                <input
                  value={newForm.slug}
                  onChange={(e) => setNewForm((f) => ({ ...f, slug: e.target.value }))}
                  placeholder="horizon-medtech"
                  required
                />
              </div>
              <div className="field">
                <label>Primary Admin Name</label>
                <input
                  value={newForm.primary_admin_name}
                  onChange={(e) => setNewForm((f) => ({ ...f, primary_admin_name: e.target.value }))}
                  placeholder="Rajesh Patel"
                />
              </div>
              <div className="field">
                <label>Primary Admin Email (auto-creates npIDP domain)</label>
                <input
                  type="email"
                  value={newForm.primary_admin_email}
                  onChange={(e) => setNewForm((f) => ({ ...f, primary_admin_email: e.target.value }))}
                  placeholder="itadmin@horizonmed.in"
                  required
                />
              </div>
              <div className="field">
                <label>Plan Tier</label>
                <select value={newForm.plan_tier} onChange={(e) => setNewForm((f) => ({ ...f, plan_tier: e.target.value }))}>
                  <option value="Starter">Starter</option>
                  <option value="Growth">Growth</option>
                  <option value="Enterprise">Enterprise</option>
                </select>
              </div>
              <div className="field">
                <label>Status</label>
                <select value={newForm.status} onChange={(e) => setNewForm((f) => ({ ...f, status: e.target.value }))}>
                  <option value="Active">Active</option>
                  <option value="Trial">Trial</option>
                </select>
              </div>
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', margin: '8px 0 8px' }}>
              LICENSE ALLOCATION
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
              <div className="field">
                <label>Device Licenses</label>
                <input
                  type="number"
                  min="1"
                  value={newForm.device_limit}
                  onChange={(e) => setNewForm((f) => ({ ...f, device_limit: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>npIDP Licenses</label>
                <input
                  type="number"
                  min="0"
                  value={newForm.idp_limit}
                  onChange={(e) => setNewForm((f) => ({ ...f, idp_limit: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Admin Seats</label>
                <input
                  type="number"
                  min="1"
                  value={newForm.admin_seat_limit}
                  onChange={(e) => setNewForm((f) => ({ ...f, admin_seat_limit: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Valid Until</label>
                <input
                  type="date"
                  value={newForm.valid_until}
                  onChange={(e) => setNewForm((f) => ({ ...f, valid_until: e.target.value }))}
                />
              </div>
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
              ENABLED MODULES
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
              {ALL_MODULES.map((mod) => {
                const selected = newForm.modules.includes(mod);
                return (
                  <button
                    key={mod}
                    type="button"
                    className={`check-chip ${selected ? 'selected' : ''}`}
                    onClick={() =>
                      toggleModule(newForm.modules, (next) => setNewForm((f) => ({ ...f, modules: next })), mod)
                    }
                  >
                    {selected && <Check size={12} />} {mod}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Provisioning...' : 'Provision Tenant & Assign Licenses'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign / Manage Licenses Modal */}
      {licenseTarget && (
        <div className="modal-backdrop" onClick={() => setLicenseTarget(null)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveLicenses}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18 }}>Manage Licenses — {licenseTarget.name}</h3>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Currently using {licenseTarget.license.device_used} Device &amp; {licenseTarget.license.idp_used} npIDP licenses.
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setLicenseTarget(null)}>
                <X size={16} />
              </button>
            </div>

            {error && <div className="diag-box critical" style={{ fontSize: 12.5, color: '#be123c' }}>{error}</div>}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              <div className="field">
                <label>Device License Limit</label>
                <input
                  type="number"
                  min={licenseTarget.license.device_used || 1}
                  value={licForm.device_limit}
                  onChange={(e) => setLicForm((f) => ({ ...f, device_limit: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>npIDP License Limit</label>
                <input
                  type="number"
                  min="0"
                  value={licForm.idp_limit}
                  onChange={(e) => setLicForm((f) => ({ ...f, idp_limit: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Admin Seat Limit</label>
                <input
                  type="number"
                  min="1"
                  value={licForm.admin_seat_limit}
                  onChange={(e) => setLicForm((f) => ({ ...f, admin_seat_limit: Number(e.target.value) }))}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              <div className="field">
                <label>Plan Tier</label>
                <select value={licForm.plan_tier} onChange={(e) => setLicForm((f) => ({ ...f, plan_tier: e.target.value }))}>
                  <option value="Starter">Starter</option>
                  <option value="Growth">Growth</option>
                  <option value="Enterprise">Enterprise</option>
                </select>
              </div>
              <div className="field">
                <label>Tenant Status</label>
                <select value={licForm.status} onChange={(e) => setLicForm((f) => ({ ...f, status: e.target.value }))}>
                  <option value="Active">Active</option>
                  <option value="Trial">Trial</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
              <div className="field">
                <label>Valid Until</label>
                <input
                  type="date"
                  value={licForm.valid_until}
                  onChange={(e) => setLicForm((f) => ({ ...f, valid_until: e.target.value }))}
                />
              </div>
            </div>

            <div className="field">
              <label>Audit Note</label>
              <input value={licForm.note} onChange={(e) => setLicForm((f) => ({ ...f, note: e.target.value }))} />
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
              MODULE ENTITLEMENTS
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
              {ALL_MODULES.map((mod) => {
                const selected = licForm.modules.includes(mod);
                return (
                  <button
                    key={mod}
                    type="button"
                    className={`check-chip ${selected ? 'selected' : ''}`}
                    onClick={() =>
                      toggleModule(licForm.modules, (next) => setLicForm((f) => ({ ...f, modules: next })), mod)
                    }
                  >
                    {selected && <Check size={12} />} {mod}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-secondary" onClick={() => setLicenseTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Saving...' : 'Save License Allocation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
