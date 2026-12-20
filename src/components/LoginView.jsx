import React, { useState } from 'react';
import { Building2, KeyRound, ShieldCheck, Activity, ArrowRight } from 'lucide-react';
import { NpLogo } from './Logo.jsx';
import { apiRequest, setToken } from '../api.js';

export function LoginView({ onSuccess }) {
  const [email, setEmail] = useState('admin@npsuremdm.io');
  const [password, setPassword] = useState('NpAdmin@2026');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(data.token);
      onSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-hero">
        <NpLogo size={38} />

        <div>
          <div className="badge badge-blue" style={{ marginBottom: 16 }}>
            Multi-Tenant B2B UEM &amp; Identity SaaS
          </div>
          <h1 className="login-headline">
            Provision Client Tenants. <span>Allocate Licenses.</span> Command Every Endpoint.
          </h1>
          <p className="login-desc">
            A clean, purpose-built multi-tenant SaaS platform where you onboard client organizations,
            assign Device &amp; npIDP license quotas, and manage endpoints with zero-blind-spot Dual-Channel MDM visibility.
          </p>

          <div className="login-pillars">
            <div className="pillar-card">
              <Building2 size={18} color="#2563EB" />
              <div className="pillar-title">Provider Multi-Tenant Hub</div>
              <div className="pillar-sub">Create client tenants, set tiers &amp; expiry, and switch into any workspace instantly.</div>
            </div>
            <div className="pillar-card">
              <KeyRound size={18} color="#0D9488" />
              <div className="pillar-title">Device + npIDP Licensing</div>
              <div className="pillar-sub">Allocate Device, npIDP SSO, and Admin Seat quotas with live utilization enforcement.</div>
            </div>
            <div className="pillar-card">
              <Activity size={18} color="#2563EB" />
              <div className="pillar-title">Dual-Channel MDM Diagnostics</div>
              <div className="pillar-sub">Separates Agent Heartbeat from OS MDM / OMA-DM and spots orphaned GUIDs.</div>
            </div>
            <div className="pillar-card">
              <ShieldCheck size={18} color="#059669" />
              <div className="pillar-title">Tenant-Isolated Workspaces</div>
              <div className="pillar-sub">Each client gets isolated groups, endpoints, npIDP domains, and audit trails.</div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          npsuremdm SaaS Platform • SQLite Multi-Tenant Engine
        </div>
      </div>

      <div className="login-panel">
        <form className="login-card" onSubmit={handleSubmit}>
          <h2>Sign in to npsuremdm</h2>
          <p>Access the SaaS Provider Hub or your Client Tenant Console.</p>

          {error && (
            <div className="diag-box critical" style={{ fontSize: 12.5, color: '#be123c', marginBottom: 14 }}>
              {error}
            </div>
          )}

          <div className="field">
            <label htmlFor="np-email">Email</label>
            <input id="np-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>

          <div className="field">
            <label htmlFor="np-pass">Password</label>
            <input id="np-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>

          <button className="btn-primary" style={{ width: '100%' }} type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'} <ArrowRight size={15} />
          </button>

          <div className="demo-box">
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>SaaS Super Admin</div>
              <code className="mono">admin@npsuremdm.io / NpAdmin@2026</code>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setEmail('admin@npsuremdm.io');
                setPassword('NpAdmin@2026');
              }}
            >
              Fill
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
