import React, { useEffect, useState } from 'react';
import {
  Building2,
  CreditCard,
  Plus,
  ExternalLink,
  SlidersHorizontal,
  LogOut,
  Search,
  CheckCircle2,
  X,
  FileSpreadsheet,
  Activity,
  Lock,
  Copy,
  Check,
  RefreshCw,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  CalendarPlus,
  Power,
} from 'lucide-react';
import { apiRequest, getToken, setToken } from '../api.js';
import { NpLogo } from '../components/Logo.jsx';

const ALL_MODULES = [
  { key: 'uem', label: 'UEM Core & Profiles' },
  { key: 'apps', label: 'App & File Store' },
  { key: 'remote', label: 'Remote Desktop & Shell' },
  { key: 'kiosk', label: 'Kiosk Lockdown' },
  { key: 'idp', label: 'npIDP Identity & SSO' },
  { key: 'patch', label: 'OS Patch Management' },
  { key: 'security', label: 'Security & EDR' },
  { key: 'reports', label: 'Executive Reports' },
];

const inrFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function formatInr(amount) {
  return inrFmt.format(Number(amount || 0));
}

function generateStrongPassword(len = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const syms = '@#$!%*?';
  const all = upper + lower + digits + syms;
  const buf = new Uint32Array(len);
  window.crypto.getRandomValues(buf);
  const chars = [
    upper[buf[0] % upper.length],
    lower[buf[1] % lower.length],
    digits[buf[2] % digits.length],
    syms[buf[3] % syms.length],
  ];
  for (let i = 4; i < len; i += 1) chars.push(all[buf[i] % all.length]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = buf[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function AdminPortal() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('admin@npsuremdm.io');
  const [password, setPassword] = useState('NpAdmin@2026');
  const [authErr, setAuthErr] = useState('');

  const [tab, setTab] = useState('tenants');
  const [overview, setOverview] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [toast, setToast] = useState(null);
  const [copiedId, setCopiedId] = useState('');
  const [showCreatePw, setShowCreatePw] = useState(true);
  const [resetResult, setResetResult] = useState(null);
  const [resetBusy, setResetBusy] = useState(false);

  const [drawer, setDrawer] = useState(null); // { mode: 'create' | 'edit', tenant? }
  const [createForm, setCreateForm] = useState({
    name: '',
    slug: '',
    primary_admin_name: '',
    primary_admin_email: '',
    primary_admin_password: '',
    industry: 'Manufacturing & Engineering',
    region: 'India (ap-south-1)',
    plan_id: 'plan-growth',
    status: 'Active',
    device_limit: 50,
    idp_limit: 50,
    admin_seat_limit: 5,
    valid_until: '2027-12-31',
    modules: ['uem', 'apps', 'remote', 'kiosk', 'idp', 'patch'],
  });
  const [editForm, setEditForm] = useState(null);
  const [orgModal, setOrgModal] = useState(null); // { id, slug, name, industry, region, primary_admin_name, primary_admin_email }
  const [renewModal, setRenewModal] = useState(null); // { tenant, months, valid_until, activate, note }
  const [statusConfirm, setStatusConfirm] = useState(null); // { tenant, targetStatus, reason }

  async function loadOverview() {
    const data = await apiRequest('/api/admin/overview', {}, 'admin');
    setOverview(data);
  }

  useEffect(() => {
    (async () => {
      try {
        if (getToken('admin')) {
          const me = await apiRequest('/api/auth/me', {}, 'admin');
          setUser(me.user);
          await loadOverview();
        }
      } catch {
        setToken('', 'admin');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthErr('');
    try {
      const res = await apiRequest(
        '/api/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
        'admin'
      );
      setToken(res.token, 'admin');
      setUser(res.user);
      await loadOverview();
    } catch (err) {
      setAuthErr(err.message);
    }
  }

  async function handleLogout() {
    await apiRequest('/api/auth/logout', { method: 'POST' }, 'admin').catch(() => {});
    setToken('', 'admin');
    setUser(null);
    setOverview(null);
  }

  function openCreateDrawer() {
    const growth = overview?.plans?.find((p) => p.id === 'plan-growth') || overview?.plans?.[0];
    setShowCreatePw(true);
    setResetResult(null);
    setCreateForm({
      name: '',
      slug: '',
      primary_admin_name: '',
      primary_admin_email: '',
      primary_admin_password: generateStrongPassword(14),
      industry: 'Enterprise IT',
      region: 'India (ap-south-1)',
      plan_id: growth?.id || 'plan-growth',
      status: 'Active',
      device_limit: growth?.default_devices || 50,
      idp_limit: growth?.default_idp || 50,
      admin_seat_limit: growth?.default_admins || 5,
      valid_until: '2027-12-31',
      modules: growth?.modules || ['uem', 'apps', 'remote', 'kiosk', 'idp', 'patch'],
    });
    setDrawer({ mode: 'create' });
  }

  function handlePlanPick(planId) {
    const p = overview?.plans?.find((x) => x.id === planId);
    if (!p) return;
    setCreateForm((prev) => ({
      ...prev,
      plan_id: p.id,
      device_limit: p.default_devices,
      idp_limit: p.default_idp,
      admin_seat_limit: p.default_admins,
      modules: [...p.modules],
    }));
  }

  function openEditDrawer(tenant) {
    setResetResult(null);
    setEditForm({
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      primary_admin_email: tenant.primary_admin_email,
      plan_id: tenant.plan_id,
      status: tenant.status,
      device_limit: tenant.license.device_limit,
      idp_limit: tenant.license.idp_limit,
      admin_seat_limit: tenant.license.admin_seat_limit,
      valid_until: tenant.license.valid_until,
      modules: [...(tenant.license.modules || [])],
      note: 'Quota adjustment via SaaS Control Plane',
    });
    setDrawer({ mode: 'edit', tenant });
  }

  async function submitCreate(e) {
    e.preventDefault();
    try {
      const res = await apiRequest(
        '/api/admin/tenants',
        { method: 'POST', body: JSON.stringify(createForm) },
        'admin'
      );
      setDrawer(null);
      const credText = `Portal: ${res.tenant.prod_url}\nEmail: ${res.customerAdmin.email}\nTemporary Password: ${res.customerAdmin.password}\nEnroll Token: ${res.tenant.enrollment_token}`;
      setToast({
        kind: 'ok',
        title: `Provisioned ${res.tenant.name}`,
        detail: `Workspace: ${res.tenant.prod_url} • Admin: ${res.customerAdmin.email} • Initial Password: ${res.customerAdmin.password} (Customer can change it inside Settings)`,
        copyValue: credText,
        link: res.tenant.local_url,
      });
      await loadOverview();
    } catch (err) {
      setToast({ kind: 'err', title: 'Provisioning failed', detail: err.message });
    }
  }

  async function submitEdit(e) {
    e.preventDefault();
    try {
      await apiRequest(
        `/api/admin/tenants/${editForm.id}/licenses`,
        { method: 'PUT', body: JSON.stringify(editForm) },
        'admin'
      );
      setDrawer(null);
      setToast({ kind: 'ok', title: 'License entitlement updated', detail: `${editForm.name} updated and recorded in License Ledger.` });
      await loadOverview();
    } catch (err) {
      setToast({ kind: 'err', title: 'Update failed', detail: err.message });
    }
  }

  async function handleResetTenantPassword() {
    if (!editForm?.id) return;
    setResetBusy(true);
    try {
      const tempPw = generateStrongPassword(14);
      const res = await apiRequest(
        `/api/admin/tenants/${editForm.id}/reset-password`,
        { method: 'POST', body: JSON.stringify({ new_password: tempPw }) },
        'admin'
      );
      setResetResult({ email: res.email, password: res.temp_password });
      await loadOverview();
    } catch (err) {
      setToast({ kind: 'err', title: 'Password reset failed', detail: err.message });
    } finally {
      setResetBusy(false);
    }
  }

  function addMonthsToDate(baseStr, months) {
    const today = new Date().toISOString().slice(0, 10);
    const start = baseStr && baseStr > today ? baseStr : today;
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + months);
    return d.toISOString().slice(0, 10);
  }

  function openOrgEdit(t) {
    setOrgModal({
      id: t.id,
      slug: t.slug,
      name: t.name,
      industry: t.industry || 'Enterprise IT',
      region: t.region || 'India (ap-south-1)',
      primary_admin_name: t.primary_admin_name,
      primary_admin_email: t.primary_admin_email,
    });
  }

  async function submitOrgEdit(e) {
    e.preventDefault();
    try {
      await apiRequest(`/api/admin/tenants/${orgModal.id}`, { method: 'PATCH', body: JSON.stringify(orgModal) }, 'admin');
      setToast({ kind: 'ok', title: 'Tenant updated', detail: `Saved organization details for "${orgModal.name}".` });
      setOrgModal(null);
      await loadOverview();
    } catch (err) {
      setToast({ kind: 'err', title: 'Edit failed', detail: err.message });
    }
  }

  function openRenew(t) {
    setRenewModal({
      tenant: t,
      months: 12,
      valid_until: addMonthsToDate(t.license.valid_until, 12),
      activate: true,
      note: '',
    });
  }

  async function submitRenew(e) {
    e.preventDefault();
    try {
      const res = await apiRequest(
        `/api/admin/tenants/${renewModal.tenant.id}/renew`,
        {
          method: 'POST',
          body: JSON.stringify({
            months: renewModal.months,
            valid_until: renewModal.valid_until,
            activate: renewModal.activate,
            note: renewModal.note,
          }),
        },
        'admin'
      );
      setToast({ kind: 'ok', title: 'Subscription renewed', detail: `${renewModal.tenant.name} renewed until ${res.valid_until}.` });
      setRenewModal(null);
      await loadOverview();
    } catch (err) {
      setToast({ kind: 'err', title: 'Renewal failed', detail: err.message });
    }
  }

  async function confirmStatusChange(e) {
    e.preventDefault();
    const { tenant, targetStatus, reason } = statusConfirm;
    try {
      await apiRequest(
        `/api/admin/tenants/${tenant.id}/status`,
        { method: 'POST', body: JSON.stringify({ status: targetStatus, reason }) },
        'admin'
      );
      setToast({
        kind: 'ok',
        title: targetStatus === 'Suspended' ? 'Tenant deactivated' : 'Tenant activated',
        detail: `${tenant.name} is now ${targetStatus}.`,
      });
      setStatusConfirm(null);
      await loadOverview();
    } catch (err) {
      setToast({ kind: 'err', title: 'Status change failed', detail: err.message });
    }
  }

  async function savePlan(plan) {
    await apiRequest(`/api/admin/plans/${plan.id}`, { method: 'PUT', body: JSON.stringify(plan) }, 'admin');
    setToast({ kind: 'ok', title: `${plan.name} saved`, detail: 'New customer quotes will use updated INR pricing and baseline quotas.' });
    await loadOverview();
  }

  function copyText(id, val) {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1600);
  }

  if (loading) {
    return (
      <div className="auth-screen">
        <div className="auth-card-single" style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 600 }}>Initializing SaaS Control Plane...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-screen">
        <div className="auth-split">
          <div className="auth-left">
            <div>
              <NpLogo variant="dark" size={32} subtitle="PROVIDER CONTROL PLANE" />
              <h1 style={{ fontSize: 24, fontWeight: 700, margin: '26px 0 10px', letterSpacing: '-0.025em', lineHeight: 1.2 }}>
                Multi-Tenant Provisioning &amp; License Governance
              </h1>
              <p style={{ color: '#A1A1AA', fontSize: 13.5, margin: 0, lineHeight: 1.6 }}>
                Dedicated provider control plane strictly separated from isolated customer UEM
                workspaces (<span className="mono">&lt;tenant&gt;.npsuremdm.io</span>).
              </p>
            </div>
            <div style={{ borderTop: '1px solid #27272A', paddingTop: 18, fontSize: 12.5, color: '#D4D4D8', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={14} color="#34D399" /> Provision isolated customer workspaces with auto-generated credentials
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={14} color="#34D399" /> Enforce Device, npIDP SSO, and Admin seat quotas in INR
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={14} color="#34D399" /> Immutable license ledger &amp; cross-tenant audit log
              </div>
            </div>
          </div>

          <div className="auth-right">
            <div style={{ marginBottom: 18 }}>
              <span className="badge badge-indigo">PROVIDER ADMIN ONLY</span>
              <h2 style={{ fontSize: 19, fontWeight: 700, margin: '10px 0 4px' }}>Sign in to Control Plane</h2>
              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Customer admin accounts are restricted to their dedicated workspace.</div>
            </div>

            {authErr && (
              <div className="diag-box" style={{ background: 'var(--danger-soft)', borderColor: '#FECACA', color: 'var(--danger)' }}>
                {authErr}
              </div>
            )}

            <form onSubmit={handleLogin} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="field-lbl">Super Admin Email</label>
                <input className="input-ctrl" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div>
                <label className="field-lbl">Password</label>
                <input className="input-ctrl" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <button className="btn-primary" type="submit" style={{ width: '100%', height: 38, marginTop: 4 }}>
                <Lock size={14} /> Sign In to Control Plane
              </button>
            </form>

            <div className="prop-box" style={{ marginTop: 16, fontSize: 12, color: 'var(--ink-secondary)' }}>
              <strong>Provider Demo Credentials:</strong>{' '}
              <span className="mono">admin@npsuremdm.io</span> / <span className="mono">NpAdmin@2026</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const tenants = (overview?.tenants || []).filter((t) => {
    if (statusFilter !== 'All' && t.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.slug.toLowerCase().includes(q) ||
      t.primary_admin_email.toLowerCase().includes(q)
    );
  });

  const totals = overview?.totals || {};
  const poolPct = totals.deviceLimit ? Math.min(100, Math.round((totals.deviceUsed / totals.deviceLimit) * 100)) : 0;

  return (
    <div className="admin-shell">
      {/* Top obsidian control strip */}
      <header className="admin-header-top">
        <div className="admin-header-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <NpLogo variant="dark" size={26} subtitle="PROVIDER CONTROL PLANE" />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{user.name}</div>
              <div className="mono" style={{ fontSize: 11, color: '#A1A1AA' }}>{user.email}</div>
            </div>
            <button
              className="btn-secondary btn-sm"
              style={{ background: '#18181B', borderColor: '#3F3F46', color: '#FAFAFA' }}
              onClick={handleLogout}
            >
              <LogOut size={13} /> Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Crisp horizontal subnav */}
      <nav className="admin-header-subnav">
        <div className="admin-subnav-inner">
          <div className="admin-tabs">
            {[
              { id: 'tenants', label: 'Customer Tenants', icon: Building2 },
              { id: 'plans', label: 'Plans & Quotas', icon: CreditCard },
              { id: 'ledger', label: 'License Ledger', icon: FileSpreadsheet },
              { id: 'audit', label: 'Control Audit', icon: Activity },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  className={`admin-tab ${tab === item.id ? 'active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={14} /> {item.label}
                </button>
              );
            })}
          </div>
          <button className="btn-cobalt btn-sm" onClick={openCreateDrawer}>
            <Plus size={14} /> Provision Customer Tenant
          </button>
        </div>
      </nav>

      <main className="admin-main">
        {toast && (
          <div
            className="diag-box"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              background: toast.kind === 'err' ? 'var(--danger-soft)' : 'var(--ok-soft)',
              borderColor: toast.kind === 'err' ? '#FECACA' : '#A7F3D0',
              color: toast.kind === 'err' ? '#991B1B' : '#065F46',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <strong>{toast.title}:</strong> {toast.detail}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              {toast.copyValue && (
                <button className="btn-secondary btn-sm" onClick={() => copyText('toast-cred', toast.copyValue)}>
                  {copiedId === 'toast-cred' ? <Check size={12} color="var(--ok)" /> : <Copy size={12} />} Copy Details
                </button>
              )}
              {toast.link && (
                <a className="btn-primary btn-sm" href={toast.link} target="_blank" rel="noreferrer">
                  Open UEM <ExternalLink size={12} />
                </a>
              )}
              <button className="btn-ghost btn-sm" onClick={() => setToast(null)}>
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Unified 5-Cell SaaS Capacity Ledger Strip */}
        <div className="ledger-strip">
          <div className="ledger-cell">
            <div className="ledger-label">Customer Workspaces</div>
            <div className="ledger-value">{totals.tenants ?? 0}</div>
            <div className="ledger-meta">{totals.active ?? 0} Active • {totals.trial ?? 0} Trial • {totals.suspended ?? 0} Susp</div>
          </div>
          <div className="ledger-cell">
            <div className="ledger-label">Device License Pool</div>
            <div className="ledger-value">
              {totals.deviceUsed ?? 0} <span style={{ fontSize: 14, color: 'var(--ink-muted)', fontWeight: 500 }}>/ {totals.deviceLimit ?? 0}</span>
            </div>
            <div className="bar-track" style={{ marginTop: 7 }}>
              <div className="bar-fill" style={{ width: `${poolPct}%`, background: '#2563EB' }} />
            </div>
          </div>
          <div className="ledger-cell">
            <div className="ledger-label">npIDP Identity Seats</div>
            <div className="ledger-value">
              {totals.idpUsed ?? 0} <span style={{ fontSize: 14, color: 'var(--ink-muted)', fontWeight: 500 }}>/ {totals.idpLimit ?? 0}</span>
            </div>
            <div className="ledger-meta">SAML / OIDC / OS-Login quotas</div>
          </div>
          <div className="ledger-cell">
            <div className="ledger-label">Tenant Admin Seats</div>
            <div className="ledger-value">
              {totals.adminUsed ?? 0} <span style={{ fontSize: 14, color: 'var(--ink-muted)', fontWeight: 500 }}>/ {totals.adminLimit ?? 0}</span>
            </div>
            <div className="ledger-meta">Dedicated customer RBAC seats</div>
          </div>
          <div className="ledger-cell">
            <div className="ledger-label">Committed MRR (INR)</div>
            <div className="ledger-value">{formatInr(totals.mrrInr ?? 0)}</div>
            <div className="ledger-meta">Active billable subscriptions / month</div>
          </div>
        </div>

        {/* TAB 1: TENANTS */}
        {tab === 'tenants' && (
          <div>
            <div className="page-head" style={{ alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                <div className="search-wrap" style={{ width: 320 }}>
                  <Search size={14} className="search-icon" />
                  <input
                    className="search-input"
                    placeholder="Search customer, subdomain, or admin email..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div className="filter-bar" style={{ margin: 0 }}>
                  {['All', 'Active', 'Trial', 'Suspended'].map((s) => (
                    <button key={s} className={`pill ${statusFilter === s ? 'active' : ''}`} onClick={() => setStatusFilter(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Showing {tenants.length} organization(s)</div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer Organization</th>
                    <th>Dedicated Customer Portal</th>
                    <th>Primary Admin</th>
                    <th>Plan &amp; Status</th>
                    <th>Device Utilization</th>
                    <th>npIDP / Seats</th>
                    <th style={{ textAlign: 'right' }}>Controls</th>
                  </tr>
                </thead>
                <tbody>
                  {tenants.map((t) => {
                    const pct = t.license.device_limit ? Math.min(100, Math.round((t.license.device_used / t.license.device_limit) * 100)) : 0;
                    const badgeCls = t.status === 'Active' ? 'badge-green' : t.status === 'Trial' ? 'badge-amber' : 'badge-red';
                    return (
                      <tr key={t.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{t.industry} • {t.region}</div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <a
                              href={t.local_url}
                              target="_blank"
                              rel="noreferrer"
                              className="mono"
                              style={{ color: 'var(--primary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}
                            >
                              {String(t.prod_url || `${t.slug}.kritva.com`).replace(/^https?:\/\//, '')} <ExternalLink size={11} />
                            </a>
                            <button
                              className="btn-ghost btn-sm"
                              style={{ height: 22, padding: '0 5px' }}
                              onClick={() => copyText(t.id, t.local_url)}
                              title="Copy Customer Workspace Link"
                            >
                              {copiedId === t.id ? <Check size={12} color="#059669" /> : <Copy size={11} />}
                            </button>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>Isolated workspace</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{t.primary_admin_name}</div>
                          <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{t.primary_admin_email}</div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="badge badge-slate">{t.plan_tier}</span>
                            <span className={`badge ${badgeCls}`}>{t.status}</span>
                          </div>
                          <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>Exp: {t.license.valid_until}</div>
                        </td>
                        <td style={{ minWidth: 135 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }} className="tabular">
                            <strong>{t.license.device_used} / {t.license.device_limit}</strong>
                            <span style={{ color: 'var(--ink-muted)' }}>{pct}%</span>
                          </div>
                          <div className="bar-track" style={{ marginTop: 5 }}>
                            <div className="bar-fill" style={{ width: `${pct}%`, background: pct > 90 ? 'var(--danger)' : 'var(--primary)' }} />
                          </div>
                        </td>
                        <td className="mono">
                          <div>npIDP: {t.license.idp_used}/{t.license.idp_limit}</div>
                          <div style={{ color: 'var(--ink-muted)' }}>Admins: {t.license.admin_seat_used}/{t.license.admin_seat_limit}</div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <button className="btn-secondary btn-sm" title="Edit Tenant Details" onClick={() => openOrgEdit(t)}>
                              <Pencil size={12} /> Edit
                            </button>
                            <button className="btn-secondary btn-sm" title="Renew Subscription" onClick={() => openRenew(t)}>
                              <CalendarPlus size={12} /> Renew
                            </button>
                            <button
                              className={t.status === 'Suspended' ? 'btn-secondary btn-sm' : 'btn-danger-soft btn-sm'}
                              style={t.status === 'Suspended' ? { color: '#059669', borderColor: '#A7F3D0', background: '#ECFDF5' } : undefined}
                              title={t.status === 'Suspended' ? 'Reactivate Tenant' : 'Deactivate / Suspend Tenant'}
                              onClick={() => setStatusConfirm({ tenant: t, targetStatus: t.status === 'Suspended' ? 'Active' : 'Suspended', reason: '' })}
                            >
                              <Power size={12} /> {t.status === 'Suspended' ? 'Activate' : 'Deactivate'}
                            </button>
                            <button className="btn-secondary btn-sm" onClick={() => openEditDrawer(t)}>
                              <SlidersHorizontal size={12} /> Quotas
                            </button>
                            <a className="btn-primary btn-sm" href={t.local_url} target="_blank" rel="noreferrer">
                              Open <ExternalLink size={12} />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: PLANS */}
        {tab === 'plans' && (
          <div className="three-col">
            {(overview?.plans || []).map((p) => (
              <PlanEditorCard key={p.id} plan={p} onSave={savePlan} />
            ))}
          </div>
        )}

        {/* TAB 3: LICENSE LEDGER */}
        {tab === 'ledger' && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Customer</th>
                  <th>License Type</th>
                  <th>Delta</th>
                  <th>Resulting Limit</th>
                  <th>Authorized By</th>
                  <th>Audit Note</th>
                </tr>
              </thead>
              <tbody>
                {(overview?.ledger || []).map((l) => (
                  <tr key={l.id}>
                    <td className="mono" style={{ color: 'var(--ink-muted)' }}>{l.created_at}</td>
                    <td>
                      <strong>{l.tenant_name}</strong>{' '}
                      <span className="mono" style={{ color: 'var(--ink-muted)' }}>({l.tenant_slug})</span>
                    </td>
                    <td><span className="badge badge-indigo">{l.license_type}</span></td>
                    <td className="mono" style={{ fontWeight: 700, color: l.delta_qty >= 0 ? 'var(--ok)' : 'var(--danger)' }}>
                      {l.delta_qty >= 0 ? `+${l.delta_qty}` : l.delta_qty}
                    </td>
                    <td className="mono">{l.new_limit}</td>
                    <td>{l.assigned_by}</td>
                    <td style={{ color: 'var(--ink-secondary)' }}>{l.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 4: AUDIT */}
        {tab === 'audit' && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Scope</th>
                  <th>Event</th>
                  <th>Actor</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {(overview?.audit || []).map((a) => (
                  <tr key={a.id}>
                    <td className="mono" style={{ color: 'var(--ink-muted)' }}>{a.created_at}</td>
                    <td><span className="badge badge-slate">{a.tenant_name || 'Global Control Plane'}</span></td>
                    <td><span className="mono">{a.event_type}</span></td>
                    <td>{a.actor}</td>
                    <td>{a.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* SLIDE-OVER PROVISIONING & LICENSE DRAWER */}
      {drawer && (
        <div className="drawer-backdrop" onClick={() => setDrawer(null)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  {drawer.mode === 'create' ? 'Provision Isolated Customer Tenant' : `Manage Tenant — ${editForm.name}`}
                </h2>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                  {drawer.mode === 'create'
                    ? 'Creates dedicated tenant DB scope, admin login, generated password, and agent token.'
                    : `Workspace: https://${editForm.slug}.npsuremdm.io`}
                </div>
              </div>
              <button className="btn-ghost btn-sm" onClick={() => setDrawer(null)}>
                <X size={16} />
              </button>
            </div>

            {drawer.mode === 'create' ? (
              <form onSubmit={submitCreate} className="drawer-body" style={{ display: 'grid', gap: 13 }}>
                <div className="two-col">
                  <div>
                    <label className="field-lbl">Organization Legal Name</label>
                    <input
                      className="input-ctrl"
                      required
                      placeholder="e.g. Bharat Precision Works"
                      value={createForm.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        const autoSlug = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20);
                        setCreateForm((p) => ({ ...p, name: val, slug: p.slug ? p.slug : autoSlug }));
                      }}
                    />
                  </div>
                  <div>
                    <label className="field-lbl">Subdomain Slug</label>
                    <input
                      className="input-ctrl mono"
                      required
                      placeholder="bharat"
                      value={createForm.slug}
                      onChange={(e) => setCreateForm((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
                    />
                    <div className="mono" style={{ fontSize: 11, color: 'var(--primary)', marginTop: 4 }}>
                      https://{createForm.slug || 'slug'}.npsuremdm.io
                    </div>
                  </div>
                </div>

                <div className="two-col">
                  <div>
                    <label className="field-lbl">Primary IT Admin Name</label>
                    <input
                      className="input-ctrl"
                      required
                      placeholder="e.g. Rohan Deshmukh"
                      value={createForm.primary_admin_name}
                      onChange={(e) => setCreateForm((p) => ({ ...p, primary_admin_name: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="field-lbl">Customer Admin Login Email</label>
                    <input
                      className="input-ctrl"
                      type="email"
                      required
                      placeholder="it@company.com"
                      value={createForm.primary_admin_email}
                      onChange={(e) => setCreateForm((p) => ({ ...p, primary_admin_email: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="field-lbl">Initial Customer Password (auto-generated • customer can change later)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input-ctrl mono"
                      type={showCreatePw ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={createForm.primary_admin_password}
                      onChange={(e) => setCreateForm((p) => ({ ...p, primary_admin_password: e.target.value }))}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      title={showCreatePw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowCreatePw((v) => !v)}
                    >
                      {showCreatePw ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      title="Generate strong password"
                      onClick={() => setCreateForm((p) => ({ ...p, primary_admin_password: generateStrongPassword(14) }))}
                    >
                      <RefreshCw size={13} /> Generate
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      title="Copy password"
                      onClick={() => copyText('gen-pw', createForm.primary_admin_password)}
                    >
                      {copiedId === 'gen-pw' ? <Check size={13} color="var(--ok)" /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="field-lbl">Subscription Plan Tier (INR)</label>
                  <select className="input-ctrl" value={createForm.plan_id} onChange={(e) => handlePlanPick(e.target.value)}>
                    {(overview?.plans || []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({formatInr(p.price_monthly_inr)}/dev/mo)</option>
                    ))}
                  </select>
                </div>

                <div className="three-col">
                  <div>
                    <label className="field-lbl">Device Licenses</label>
                    <input
                      className="input-ctrl tabular"
                      type="number"
                      min="1"
                      value={createForm.device_limit}
                      onChange={(e) => setCreateForm((p) => ({ ...p, device_limit: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <label className="field-lbl">npIDP SSO Seats</label>
                    <input
                      className="input-ctrl tabular"
                      type="number"
                      min="0"
                      value={createForm.idp_limit}
                      onChange={(e) => setCreateForm((p) => ({ ...p, idp_limit: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <label className="field-lbl">Admin RBAC Seats</label>
                    <input
                      className="input-ctrl tabular"
                      type="number"
                      min="1"
                      value={createForm.admin_seat_limit}
                      onChange={(e) => setCreateForm((p) => ({ ...p, admin_seat_limit: Number(e.target.value) }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="field-lbl">Enabled UEM Entitlements</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {ALL_MODULES.map((m) => {
                      const on = createForm.modules.includes(m.key);
                      return (
                        <button
                          key={m.key}
                          type="button"
                          className={`pill ${on ? 'active' : ''}`}
                          onClick={() =>
                            setCreateForm((p) => ({
                              ...p,
                              modules: on ? p.modules.filter((k) => k !== m.key) : [...p.modules, m.key],
                            }))
                          }
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                  <button type="button" className="btn-secondary" onClick={() => setDrawer(null)}>Cancel</button>
                  <button type="submit" className="btn-cobalt">Provision Customer Portal</button>
                </div>
              </form>
            ) : (
              <form onSubmit={submitEdit} className="drawer-body" style={{ display: 'grid', gap: 13 }}>
                <div className="two-col">
                  <div>
                    <label className="field-lbl">Plan Tier</label>
                    <select className="input-ctrl" value={editForm.plan_id} onChange={(e) => setEditForm((p) => ({ ...p, plan_id: e.target.value }))}>
                      {(overview?.plans || []).map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({formatInr(p.price_monthly_inr)}/dev/mo)</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-lbl">Subscription Status</label>
                    <select className="input-ctrl" value={editForm.status} onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}>
                      <option value="Active">Active</option>
                      <option value="Trial">Trial</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </div>
                </div>

                <div className="three-col">
                  <div>
                    <label className="field-lbl">Device License Cap</label>
                    <input
                      className="input-ctrl tabular"
                      type="number"
                      min="1"
                      value={editForm.device_limit}
                      onChange={(e) => setEditForm((p) => ({ ...p, device_limit: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <label className="field-lbl">npIDP SSO Seats</label>
                    <input
                      className="input-ctrl tabular"
                      type="number"
                      min="0"
                      value={editForm.idp_limit}
                      onChange={(e) => setEditForm((p) => ({ ...p, idp_limit: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <label className="field-lbl">Admin Seats</label>
                    <input
                      className="input-ctrl tabular"
                      type="number"
                      min="1"
                      value={editForm.admin_seat_limit}
                      onChange={(e) => setEditForm((p) => ({ ...p, admin_seat_limit: Number(e.target.value) }))}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  {[10, 25, 50].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => setEditForm((p) => ({ ...p, device_limit: p.device_limit + inc }))}
                    >
                      +{inc} Devices
                    </button>
                  ))}
                </div>

                <div>
                  <label className="field-lbl">Enabled Entitlements</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {ALL_MODULES.map((m) => {
                      const on = editForm.modules.includes(m.key);
                      return (
                        <button
                          key={m.key}
                          type="button"
                          className={`pill ${on ? 'active' : ''}`}
                          onClick={() =>
                            setEditForm((p) => ({
                              ...p,
                              modules: on ? p.modules.filter((k) => k !== m.key) : [...p.modules, m.key],
                            }))
                          }
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="two-col">
                  <div>
                    <label className="field-lbl">License Expiry Date</label>
                    <input className="input-ctrl mono" value={editForm.valid_until} onChange={(e) => setEditForm((p) => ({ ...p, valid_until: e.target.value }))} />
                  </div>
                  <div>
                    <label className="field-lbl">Ledger Audit Note</label>
                    <input className="input-ctrl" value={editForm.note} onChange={(e) => setEditForm((p) => ({ ...p, note: e.target.value }))} />
                  </div>
                </div>

                {/* Reset Primary Customer Admin Password */}
                <div className="prop-box" style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <KeyRound size={13} color="var(--primary)" /> Reset Customer Admin Password
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{editForm.primary_admin_email}</div>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={resetBusy}
                      onClick={handleResetTenantPassword}
                    >
                      <RefreshCw size={12} /> {resetBusy ? 'Resetting...' : 'Generate & Reset'}
                    </button>
                  </div>
                  {resetResult && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: 'var(--ok-soft)', border: '1px solid #A7F3D0', borderRadius: 6, padding: '7px 10px', fontSize: 12, color: '#065F46' }}>
                      <span>
                        New temp password for <strong>{resetResult.email}</strong>:{' '}
                        <span className="mono" style={{ fontWeight: 700 }}>{resetResult.password}</span>
                      </span>
                      <button type="button" className="btn-secondary btn-sm" onClick={() => copyText('rst-pw', resetResult.password)}>
                        {copiedId === 'rst-pw' ? <Check size={12} color="var(--ok)" /> : <Copy size={12} />} Copy
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                  <button type="button" className="btn-secondary" onClick={() => setDrawer(null)}>Cancel</button>
                  <button type="submit" className="btn-primary">Save License Changes</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* EDIT TENANT DETAILS MODAL */}
      {orgModal && (
        <div className="modal-backdrop" onClick={() => setOrgModal(null)}>
          <form className="modal-card" style={{ maxWidth: 480 }} onSubmit={submitOrgEdit} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0 }}>Edit Tenant</h3>
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>Slug: {orgModal.slug} (locked)</div>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setOrgModal(null)}><X size={16} /></button>
            </div>
            <div className="field">
              <label>Organization Name</label>
              <input value={orgModal.name} onChange={(e) => setOrgModal({ ...orgModal, name: e.target.value })} required />
            </div>
            <div className="two-col">
              <div className="field">
                <label>Industry</label>
                <input value={orgModal.industry} onChange={(e) => setOrgModal({ ...orgModal, industry: e.target.value })} />
              </div>
              <div className="field">
                <label>Region</label>
                <input value={orgModal.region} onChange={(e) => setOrgModal({ ...orgModal, region: e.target.value })} />
              </div>
            </div>
            <div className="field">
              <label>Primary Admin Name</label>
              <input value={orgModal.primary_admin_name} onChange={(e) => setOrgModal({ ...orgModal, primary_admin_name: e.target.value })} required />
            </div>
            <div className="field">
              <label>Primary Admin Email</label>
              <input type="email" value={orgModal.primary_admin_email} onChange={(e) => setOrgModal({ ...orgModal, primary_admin_email: e.target.value })} required />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setOrgModal(null)}>Cancel</button>
              <button type="submit" className="btn-primary">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* RENEW SUBSCRIPTION MODAL */}
      {renewModal && (() => {
        const planObj = (overview?.plans || []).find((p) => p.id === renewModal.tenant.plan_id);
        const monthlyInr = (renewModal.tenant.license.device_limit || 0) * (planObj?.price_monthly_inr || 0);
        const estTotal = monthlyInr * (renewModal.months || 0);
        return (
          <div className="modal-backdrop" onClick={() => setRenewModal(null)}>
            <form className="modal-card" style={{ maxWidth: 480 }} onSubmit={submitRenew} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div>
                  <h3 style={{ margin: 0 }}>Renew Subscription</h3>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{renewModal.tenant.name} • Current Exp: <span className="mono">{renewModal.tenant.license.valid_until}</span></div>
                </div>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setRenewModal(null)}><X size={16} /></button>
              </div>
              <div className="field">
                <label>Quick Renewal Term</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[[1, '+1 Mo'], [3, '+3 Mo'], [6, '+6 Mo'], [12, '+1 Yr'], [24, '+2 Yr']].map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      className={renewModal.months === m ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                      onClick={() => setRenewModal((p) => ({ ...p, months: m, valid_until: addMonthsToDate(p.tenant.license.valid_until, m) }))}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>New Expiry Date</label>
                <input type="date" className="mono" value={renewModal.valid_until} onChange={(e) => setRenewModal((p) => ({ ...p, valid_until: e.target.value }))} required />
              </div>
              <div className="prop-box" style={{ marginBottom: 12, fontSize: 12.5 }}>
                Estimated Renewal ({renewModal.tenant.license.device_limit} devices × {formatInr(planObj?.price_monthly_inr || 0)}/mo × {renewModal.months} mo):{' '}
                <strong className="mono">{formatInr(estTotal)}</strong>
              </div>
              <div className="field">
                <label>Invoice / PO Note (Optional)</label>
                <input value={renewModal.note} onChange={(e) => setRenewModal((p) => ({ ...p, note: e.target.value }))} placeholder="e.g. INV-2026-1042 Paid via NEFT" />
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, marginBottom: 14 }}>
                <input type="checkbox" checked={renewModal.activate} onChange={(e) => setRenewModal((p) => ({ ...p, activate: e.target.checked }))} />
                Set tenant status to Active immediately
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setRenewModal(null)}>Cancel</button>
                <button type="submit" className="btn-primary">Confirm Renewal</button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* ACTIVATE / DEACTIVATE CONFIRM MODAL */}
      {statusConfirm && (
        <div className="modal-backdrop" onClick={() => setStatusConfirm(null)}>
          <form className="modal-card" style={{ maxWidth: 440 }} onSubmit={confirmStatusChange} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>
              {statusConfirm.targetStatus === 'Suspended' ? 'Deactivate Tenant?' : 'Activate Tenant?'}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
              {statusConfirm.targetStatus === 'Suspended'
                ? `Deactivating "${statusConfirm.tenant.name}" will immediately pause customer logins and new agent enrollments. No tenant data or devices will be deleted — you can reactivate anytime.`
                : `Reactivating "${statusConfirm.tenant.name}" will restore customer console sign-in and agent enrollment immediately.`}
            </p>
            <div className="field">
              <label>Audit Reason (Optional)</label>
              <input value={statusConfirm.reason} onChange={(e) => setStatusConfirm((p) => ({ ...p, reason: e.target.value }))} placeholder="e.g. Payment pending / Maintenance / Renewed" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setStatusConfirm(null)}>Cancel</button>
              <button type="submit" className={statusConfirm.targetStatus === 'Suspended' ? 'btn-danger-soft' : 'btn-primary'}>
                {statusConfirm.targetStatus === 'Suspended' ? 'Deactivate Tenant' : 'Activate Tenant'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function PlanEditorCard({ plan, onSave }) {
  const [draft, setDraft] = useState(plan);
  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{draft.name}</div>
          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{draft.tagline}</div>
        </div>
        <span className="mono" style={{ fontSize: 17, fontWeight: 700 }}>{formatInr(draft.price_monthly_inr)}<span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>/mo</span></span>
      </div>

      <div className="three-col" style={{ gap: 8 }}>
        <div>
          <label className="field-lbl">INR/dev</label>
          <input className="input-ctrl tabular" type="number" value={draft.price_monthly_inr} onChange={(e) => setDraft({ ...draft, price_monthly_inr: Number(e.target.value) })} />
        </div>
        <div>
          <label className="field-lbl">Devices</label>
          <input className="input-ctrl tabular" type="number" value={draft.default_devices} onChange={(e) => setDraft({ ...draft, default_devices: Number(e.target.value) })} />
        </div>
        <div>
          <label className="field-lbl">npIDP</label>
          <input className="input-ctrl tabular" type="number" value={draft.default_idp} onChange={(e) => setDraft({ ...draft, default_idp: Number(e.target.value) })} />
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {draft.modules.map((m) => (
          <span key={m} className="badge badge-slate">{m}</span>
        ))}
      </div>

      <button className="btn-secondary btn-sm" style={{ marginTop: 'auto' }} onClick={() => onSave(draft)}>
        Update Plan Baseline
      </button>
    </div>
  );
}
