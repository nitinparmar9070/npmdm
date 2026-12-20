import React, { useEffect, useState } from 'react';
import { ShieldCheck, Building2, ArrowRight, Laptop, KeyRound } from 'lucide-react';
import { NpLogo } from './Logo.jsx';

export function GatewayView({ onNavigate }) {
  const [tenants, setTenants] = useState([]);

  useEffect(() => {
    fetch('/api/public/portals')
      .then((r) => r.json())
      .then((d) => setTenants(d.tenants || []))
      .catch(() => {});
  }, []);

  return (
    <div className="gateway-shell">
      <NpLogo size={42} subtitle="MULTI-TENANT UEM & IDENTITY SAAS" />
      <h1 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', margin: '18px 0 8px', textAlign: 'center' }}>
        Select Your npsuremdm Portal
      </h1>
      <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 15, textAlign: 'center', maxWidth: 620 }}>
        Cleanly separated architecture: SaaS Provider Admin manages plans, clients, and license quotas;
        each Customer accesses an isolated UEM console to download agents and manage devices.
      </p>

      <div className="gateway-grid">
        <div className="gateway-card" style={{ borderTop: '4px solid #4F46E5' }}>
          <div>
            <span className="badge badge-indigo">Portal 1 • SaaS Provider</span>
            <h2 style={{ fontSize: 21, margin: '14px 0 8px' }}>SaaS Super Admin Console</h2>
            <p style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.55, marginBottom: 18 }}>
              Create customer tenants, configure subscription plans, assign Device &amp; npIDP licenses,
              track utilization ledger, and issue customer login portals.
            </p>
            <div className="prop-box" style={{ marginBottom: 18 }}>
              <div className="prop-label">Super Admin Route &amp; Demo Login</div>
              <div className="mono">/admin • admin@npsuremdm.io / NpAdmin@2026</div>
            </div>
          </div>

          <button className="btn-primary admin-btn" style={{ width: '100%' }} onClick={() => onNavigate('/admin')}>
            <ShieldCheck size={16} /> Open SaaS Admin Console <ArrowRight size={15} />
          </button>
        </div>

        <div className="gateway-card" style={{ borderTop: '4px solid #0284C7' }}>
          <div>
            <span className="badge badge-blue">Portal 2 • Isolated Customer Consoles</span>
            <h2 style={{ fontSize: 21, margin: '14px 0 8px' }}>Customer UEM &amp; Agent Portals</h2>
            <p style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.55, marginBottom: 16 }}>
              Each client gets a dedicated console URL to download endpoint agents, enroll devices,
              deploy scripts &amp; profiles, manage npIDP SSO, and view compliance &amp; reports.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {tenants.map((t) => (
                <div
                  key={t.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 11,
                    border: '1px solid var(--border)',
                    background: 'var(--subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Building2 size={14} color="#0284C7" /> {t.name}
                    </div>
                    <div className="mono" style={{ color: 'var(--ink-muted)', marginTop: 2 }}>
                      /c/{t.slug} • {t.primary_admin_email}
                    </div>
                  </div>
                  <button className="btn-primary" onClick={() => onNavigate(`/c/${t.slug}`)}>
                    Launch <ArrowRight size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 14, display: 'flex', gap: 14, fontSize: 12, color: 'var(--ink-muted)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Laptop size={13} /> Agent Bootstrap Downloads</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><KeyRound size={13} /> Tenant-Scoped npIDP</span>
          </div>
        </div>
      </div>
    </div>
  );
}
