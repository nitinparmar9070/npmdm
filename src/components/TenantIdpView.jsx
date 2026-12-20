import React, { useState } from 'react';
import { Globe, KeyRound, Plus, CheckCircle2, Power } from 'lucide-react';
import { apiRequest } from '../api.js';

export function TenantIdpView({ data, tenantId, onRefresh }) {
  const [domainInput, setDomainInput] = useState('');
  const [domainUsers, setDomainUsers] = useState(10);
  const [appName, setAppName] = useState('');
  const [appProtocol, setAppProtocol] = useState('SAML 2.0');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!data) return <div className="card">Loading npIDP workspace...</div>;
  const { tenant, domains, apps } = data;
  const idpPct = tenant.license.idp_limit
    ? Math.min(100, Math.round((tenant.license.idp_used / tenant.license.idp_limit) * 100))
    : 0;

  async function addDomain(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest(`/api/tenant/idp/domains?tenantId=${tenantId}`, {
        method: 'POST',
        body: JSON.stringify({ domain: domainInput, users_count: domainUsers }),
      });
      setDomainInput('');
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function addApp(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest(`/api/tenant/idp/apps?tenantId=${tenantId}`, {
        method: 'POST',
        body: JSON.stringify({ name: appName, protocol: appProtocol, users_assigned: 15 }),
      });
      setAppName('');
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleApp(appId) {
    await apiRequest(`/api/tenant/idp/apps/${appId}?tenantId=${tenantId}`, { method: 'PATCH' });
    await onRefresh();
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">npIDP &amp; Identity Access</h1>
          <div className="page-sub">
            Identity provider domains, OS Login integration, and SSO apps for <strong>{tenant.name}</strong>.
          </div>
        </div>
        <div className="card" style={{ padding: '10px 16px', minWidth: 260 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700 }}>
            <span>npIDP Seat Quota</span>
            <span>
              {tenant.license.idp_used} / {tenant.license.idp_limit}
            </span>
          </div>
          <div className="meter" style={{ marginTop: 6 }}>
            <div className="meter-fill" style={{ width: `${idpPct}%`, background: '#2563EB' }} />
          </div>
        </div>
      </div>

      {error && (
        <div className="diag-box critical" style={{ fontSize: 13, color: '#be123c', marginBottom: 14 }}>
          {error}
        </div>
      )}

      <div className="two-col">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, marginBottom: 12 }}>
            <Globe size={16} color="#2563EB" /> Verified Identity Domains
          </div>

          <form onSubmit={addDomain} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input
              className="search-input"
              style={{ paddingLeft: 12 }}
              value={domainInput}
              onChange={(e) => setDomainInput(e.target.value)}
              placeholder="Add domain (e.g. corp.company.com)"
              required
            />
            <input
              type="number"
              min="1"
              style={{ width: 88, padding: '8px 10px', borderRadius: 9, border: '1px solid var(--border-strong)' }}
              value={domainUsers}
              onChange={(e) => setDomainUsers(Number(e.target.value))}
              title="Seats to allocate"
            />
            <button className="btn-primary" type="submit" disabled={busy}>
              <Plus size={14} /> Add
            </button>
          </form>

          <div className="table-wrap" style={{ boxShadow: 'none' }}>
            <table>
              <thead>
                <tr>
                  <th>Domain</th>
                  <th>Status</th>
                  <th>Users</th>
                  <th>OS Login</th>
                </tr>
              </thead>
              <tbody>
                {domains.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 700 }}>{d.domain}</td>
                    <td>
                      <span className="badge badge-green">
                        <CheckCircle2 size={11} /> {d.status}
                      </span>
                    </td>
                    <td className="mono">{d.users_count}</td>
                    <td>
                      <span className="badge badge-blue">{d.os_login_enabled ? 'Enabled' : 'Off'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, marginBottom: 12 }}>
            <KeyRound size={16} color="#0D9488" /> SAML / OIDC Applications
          </div>

          <form onSubmit={addApp} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input
              className="search-input"
              style={{ paddingLeft: 12 }}
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="New SSO App (e.g. Synology NAS)"
              required
            />
            <select
              value={appProtocol}
              onChange={(e) => setAppProtocol(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 9, border: '1px solid var(--border-strong)' }}
            >
              <option value="SAML 2.0">SAML 2.0</option>
              <option value="OIDC">OIDC</option>
            </select>
            <button className="btn-primary" type="submit" disabled={busy}>
              <Plus size={14} /> Add
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {apps.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No SSO apps configured yet for this tenant.</div>
            ) : (
              apps.map((a) => (
                <div
                  key={a.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{a.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {a.protocol} • {a.users_assigned} assigned users
                    </div>
                  </div>
                  <button
                    className="btn-secondary"
                    onClick={() => toggleApp(a.id)}
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                  >
                    <Power size={12} color={a.status === 'Enabled' ? '#059669' : '#64748b'} />
                    {a.status}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
