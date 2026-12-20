import React, { useState } from 'react';
import { X, Plus, Trash2, Check, Globe, Shield, KeyRound, Layers } from 'lucide-react';

const SAML_CATALOG = [
  { id: 'Google Workspace', label: 'Google Workspace', desc: 'Single sign-on for Google Workspace apps & Gmail.', protocol: 'SAML' },
  { id: 'Microsoft Entra ID/M365', label: 'Microsoft Entra ID / M365', desc: 'Federate tenant-specific M365 domains & auto-sync users.', protocol: 'SAML' },
  { id: 'Okta', label: 'Okta', desc: 'Connect Okta-managed workforce applications.', protocol: 'SAML' },
  { id: 'Zoho', label: 'Zoho', desc: 'Federate Zoho Mail, CRM, and productivity suite.', protocol: 'SAML' },
  { id: 'Custom SAML 2.0', label: 'Custom SAML 2.0', desc: 'Any enterprise SAML 2.0 compliant service provider.', protocol: 'SAML' },
  { id: 'Atlassian Products', label: 'Atlassian Products', desc: 'Jira & Confluence Cloud SSO.', protocol: 'SAML', soon: true },
];

const OIDC_CATALOG = [
  { id: 'Microsoft Entra OIDC', label: 'Microsoft Entra OIDC', desc: 'OpenID Connect authorization for M365 / Azure apps.', protocol: 'OIDC' },
  { id: 'Google OIDC', label: 'Google Cloud OIDC', desc: 'OpenID Connect sign-in for Google Cloud apps.', protocol: 'OIDC' },
  { id: 'Custom OIDC App', label: 'Custom OIDC App', desc: 'Standard OAuth 2.0 / OIDC relying party.', protocol: 'OIDC' },
];

const DEFAULT_CLAIMS = [
  { attr: 'username', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name' },
  { attr: 'email', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress' },
  { attr: 'first_name', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname' },
  { attr: 'last_name', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname' },
];

export function M365FederationModal({ initialApp = null, startAtPicker = false, domains = [], authPolicies = [], onClose, onSave }) {
  const [phase, setPhase] = useState(startAtPicker && !initialApp ? 'picker' : 'wizard');
  const [protoTab, setProtoTab] = useState('SAML');
  const [selectedTile, setSelectedTile] = useState('Microsoft Entra ID/M365');
  const [step, setStep] = useState(1);

  const [form, setForm] = useState(() => ({
    id: initialApp?.id || null,
    name: initialApp?.name || '',
    description: initialApp?.description || '',
    app_type: initialApp?.app_type || 'Microsoft Entra ID/M365',
    protocol: initialApp?.protocol || 'SAML',
    entra_tenant_id: initialApp?.entra_tenant_id || '',
    client_id: initialApp?.client_id || '',
    auth_policy_id: initialApp?.auth_policy_id || authPolicies[0]?.id || '',
    domains: Array.isArray(initialApp?.domains) ? [...initialApp.domains] : [],
    auto_sync: initialApp ? Boolean(initialApp.auto_sync) : true,
    sync_freq_mins: initialApp?.sync_freq_mins || 30,
    send_invite: initialApp ? Boolean(initialApp.send_invite) : true,
    federated: initialApp ? Boolean(initialApp.federated) : true,
    attr_mapping: initialApp?.attr_mapping?.length ? initialApp.attr_mapping.map((m) => ({ ...m })) : DEFAULT_CLAIMS.map((m) => ({ ...m })),
  }));
  const [domainInput, setDomainInput] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const tiles = protoTab === 'SAML' ? SAML_CATALOG : OIDC_CATALOG;

  function proceedFromPicker() {
    const picked = tiles.find((t) => t.id === selectedTile) || tiles[0];
    setForm((p) => ({
      ...p,
      app_type: picked.id,
      protocol: picked.protocol,
      name: p.name || `${picked.label.split(' ')[0]} SSO`,
    }));
    setPhase('wizard');
    setStep(1);
  }

  function addDomainChip(val) {
    const clean = String(val || '').trim().toLowerCase();
    if (!clean) return;
    if (!form.domains.includes(clean)) {
      setForm((p) => ({ ...p, domains: [...p.domains, clean] }));
    }
    setDomainInput('');
  }

  function addAttrRow() {
    setForm((p) => ({
      ...p,
      attr_mapping: [...p.attr_mapping, { attr: '', assertion: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/' }],
    }));
  }

  async function handleSubmit() {
    if (!form.name.trim()) {
      setErr('Application Name is required.');
      setStep(1);
      return;
    }
    setErr('');
    setSaving(true);
    try {
      await onSave(form);
    } catch (e) {
      setErr(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 'min(760px, 96vw)', padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 700 }}>
            {phase === 'picker'
              ? 'Select Enterprise Application'
              : `${form.id ? 'Edit' : 'Connect'} App Details (${form.app_type})`}
          </h3>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ padding: '20px 26px', maxHeight: '78vh', overflowY: 'auto' }}>
          {phase === 'picker' ? (
            <>
              <div style={{ display: 'flex', gap: 18, borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
                {['SAML', 'OIDC'].map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    className={`admin-tab ${protoTab === pt ? 'active' : ''}`}
                    style={{ borderBottomColor: protoTab === pt ? 'var(--brand)' : 'transparent', color: protoTab === pt ? 'var(--brand-soft-ink)' : 'var(--ink-muted)' }}
                    onClick={() => {
                      setProtoTab(pt);
                      setSelectedTile(pt === 'SAML' ? 'Microsoft Entra ID/M365' : 'Microsoft Entra OIDC');
                    }}
                  >
                    {pt}
                  </button>
                ))}
              </div>

              <div className="app-tile-grid">
                {tiles.map((t) => {
                  const Icon = t.id.includes('Microsoft') ? Layers : t.id.includes('Okta') ? Shield : t.id.includes('Google') ? Globe : KeyRound;
                  const sel = selectedTile === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={t.soon}
                      className={`app-tile ${sel ? 'selected' : ''}`}
                      onClick={() => setSelectedTile(t.id)}
                      style={{ opacity: t.soon ? 0.55 : 1 }}
                    >
                      <span style={{ width: 42, height: 42, borderRadius: '50%', background: 'var(--brand-soft)', color: 'var(--brand-soft-ink)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon size={20} />
                      </span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{t.label}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.4 }}>{t.desc}</div>
                      {t.soon && <span className="badge badge-slate" style={{ fontSize: 10 }}>Coming Soon</span>}
                      {sel && !t.soon && <Check size={14} color="var(--brand)" />}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 22 }}>
                <button className="btn-cobalt" style={{ minWidth: 130 }} onClick={proceedFromPicker}>Next</button>
              </div>
            </>
          ) : (
            <>
              {/* 3-Step Indicator */}
              <div className="wizard-steps">
                {[
                  { n: 1, title: 'Application Configuration' },
                  { n: 2, title: 'Federation Settings' },
                  { n: 3, title: 'Attribute Mapping' },
                ].map((s, idx) => (
                  <React.Fragment key={s.n}>
                    <div className={`wizard-step ${step === s.n ? 'active' : step > s.n ? 'done' : ''}`}>
                      <span className="wizard-circle">{step > s.n ? <Check size={14} /> : s.n}</span>
                      <span>{s.title}</span>
                    </div>
                    {idx < 2 && <div className={`wizard-line ${step > s.n ? 'done' : ''}`} />}
                  </React.Fragment>
                ))}
              </div>

              {err && <div className="diag-box critical">{err}</div>}

              {step === 1 && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div className="field">
                    <label><span style={{ color: '#DC2626' }}>*</span> Application Name</label>
                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Kritva M365 Entra" required />
                  </div>
                  <div className="field">
                    <label><span style={{ color: '#DC2626' }}>*</span> Description</label>
                    <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Tenant-isolated Microsoft 365 / Entra ID SSO connection" />
                  </div>
                  <div className="two-col">
                    <div className="field">
                      <label>Microsoft Entra Tenant ID (GUID)</label>
                      <input className="mono" value={form.entra_tenant_id} onChange={(e) => setForm({ ...form, entra_tenant_id: e.target.value })} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                    </div>
                    <div className="field">
                      <label>Client / Application ID</label>
                      <input className="mono" value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} placeholder="Optional OAuth/SAML Client ID" />
                    </div>
                  </div>
                  <div className="field">
                    <label><span style={{ color: '#DC2626' }}>*</span> Authentication Policy</label>
                    <select value={form.auth_policy_id} onChange={(e) => setForm({ ...form, auth_policy_id: e.target.value })}>
                      {authPolicies.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.auth_methods})</option>
                      ))}
                    </select>
                  </div>
                  <div className="prop-box" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                    <strong>Note:</strong> The default policy allows password sign-in. Select a Zero-Trust policy to enforce MFA or compliant managed devices for this tenant&apos;s M365 users.
                  </div>
                </div>
              )}

              {step === 2 && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div>
                    <label className="field-lbl"><span style={{ color: '#DC2626' }}>*</span> Verified Domains (Tenant-Scoped)</label>
                    <div className="domain-chips">
                      {form.domains.map((d) => (
                        <span key={d} className="domain-chip">
                          {d}
                          <button type="button" style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit', padding: 0 }} onClick={() => setForm({ ...form, domains: form.domains.filter((x) => x !== d) })}>×</button>
                        </span>
                      ))}
                      <input
                        style={{ border: 0, outline: 'none', background: 'transparent', color: 'var(--ink)', flex: 1, minWidth: 140, fontSize: 12.5 }}
                        value={domainInput}
                        onChange={(e) => setDomainInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addDomainChip(domainInput);
                          }
                        }}
                        placeholder="Type domain & press Enter"
                      />
                    </div>
                    {domains.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 7 }}>
                        {domains.filter((d) => !form.domains.includes(d.domain)).map((d) => (
                          <button key={d.id} type="button" className="btn-secondary btn-sm" onClick={() => addDomainChip(d.domain)}>
                            + {d.domain}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.auto_sync} onChange={(e) => setForm({ ...form, auto_sync: e.target.checked })} />
                    <strong>Enable Auto User Synchronization</strong>
                  </label>

                  <div className="field" style={{ maxWidth: 260 }}>
                    <label>Sync Frequency in Mins (min 30)</label>
                    <input type="number" min={30} value={form.sync_freq_mins} onChange={(e) => setForm({ ...form, sync_freq_mins: Number(e.target.value) })} />
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.send_invite} onChange={(e) => setForm({ ...form, send_invite: e.target.checked })} />
                    <span>Send Password Reset Invite to Synced Users</span>
                  </label>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Federate with npIDP</span>
                    <div style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden' }}>
                      <button
                        type="button"
                        style={{ padding: '7px 18px', border: 0, cursor: 'pointer', fontWeight: 600, background: form.federated ? 'var(--brand)' : 'var(--surface)', color: form.federated ? '#FFFFFF' : 'var(--ink-secondary)' }}
                        onClick={() => setForm({ ...form, federated: true })}
                      >
                        Enable
                      </button>
                      <button
                        type="button"
                        style={{ padding: '7px 18px', border: 0, borderLeft: '1px solid var(--border-strong)', cursor: 'pointer', fontWeight: 600, background: !form.federated ? 'var(--brand)' : 'var(--surface)', color: !form.federated ? '#FFFFFF' : 'var(--ink-secondary)' }}
                        onClick={() => setForm({ ...form, federated: false })}
                      >
                        Disable
                      </button>
                    </div>
                  </div>

                  <div className="prop-box" style={{ fontSize: 12, color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                    <strong style={{ color: '#DC2626' }}>Notes:</strong> Enabling federation scopes the selected domains strictly to this customer tenant&apos;s npIDP identity provider. Removing a domain disables federation on save.
                  </div>
                </div>
              )}

              {step === 3 && (
                <div style={{ display: 'grid', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-outline-teal btn-sm" onClick={addAttrRow}>
                      <Plus size={13} /> Add Attribute
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '180px minmax(0, 1fr) 36px', gap: 8, fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)' }}>
                    <div>npIDP Attribute</div>
                    <div>Assertion Claim URI</div>
                    <div />
                  </div>
                  {form.attr_mapping.map((row, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '180px minmax(0, 1fr) 36px', gap: 8, alignItems: 'center' }}>
                      <input
                        className="input-ctrl mono"
                        value={row.attr}
                        onChange={(e) => {
                          const next = [...form.attr_mapping];
                          next[idx] = { ...next[idx], attr: e.target.value };
                          setForm({ ...form, attr_mapping: next });
                        }}
                        placeholder="attribute"
                      />
                      <input
                        className="input-ctrl mono"
                        value={row.assertion}
                        onChange={(e) => {
                          const next = [...form.attr_mapping];
                          next[idx] = { ...next[idx], assertion: e.target.value };
                          setForm({ ...form, attr_mapping: next });
                        }}
                        placeholder="http://schemas.xmlsoap.org/ws/2005/05/identity/claims/..."
                      />
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => setForm({ ...form, attr_mapping: form.attr_mapping.filter((_, i) => i !== idx) })}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 26 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minWidth: 110 }}
                  onClick={() => (step > 1 ? setStep(step - 1) : onClose())}
                >
                  {step > 1 ? 'Previous' : 'Cancel'}
                </button>
                {step < 3 ? (
                  <button type="button" className="btn-cobalt" style={{ minWidth: 110 }} onClick={() => setStep(step + 1)}>
                    Next
                  </button>
                ) : (
                  <button type="button" className="btn-cobalt" style={{ minWidth: 110 }} disabled={saving} onClick={handleSubmit}>
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
