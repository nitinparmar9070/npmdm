import React, { useEffect, useState } from 'react';
import {
  Search,
  Globe,
  Users,
  KeyRound,
  Shield,
  Palette,
  Sun,
  Moon,
  Plus,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
  Upload,
  Bold,
  Italic,
  Underline,
  List,
  Link2,
  Layers,
  ChevronDown,
  Smartphone,
  Laptop,
  Settings,
  Lock,
  Pencil,
  X,
  FileCode2,
} from 'lucide-react';
import { apiRequest, getToken } from '../api.js';
import { useI18n } from '../i18n/LanguageContext.jsx';
import { CustomerSettingsView } from './CustomerEnterpriseModules.jsx';
import { M365FederationModal } from './M365FederationModal.jsx';
import {
  WindowsEmmSettingsView,
  SamlSsoSettingsView,
  RelayMeshView,
  AgentPermissionsView,
  RolesAndLicensesPanel,
} from './AccountSettingsExtra.jsx';

export const ACCENT_THEMES = [
  { id: 'indigo', name: 'Electric Indigo', hex: '#4338CA', desc: 'Original Command Deck default' },
  { id: 'cobalt', name: 'Cloud Cobalt', hex: '#1D4ED8', desc: 'Precision IT styling' },
  { id: 'emerald', name: 'Cyber Emerald', hex: '#047857', desc: 'Security operations feel' },
  { id: 'amber', name: 'Saffron Amber', hex: '#B45309', desc: 'Warm industrial tone' },
  { id: 'rose', name: 'Crimson Rose', hex: '#BE123C', desc: 'High-contrast accent' },
  { id: 'teal', name: 'Mineral Teal', hex: '#0F766E', desc: 'Calm alternate palette' },
];

export function AccountSettingsSuite({
  initialTab = 'eula',
  tenant,
  groups = [],
  settingsData,
  idpData,
  themeMode,
  themeAccent,
  onChangeTheme,
  onRefresh,
}) {
  const { t, lang, setLang, languages } = useI18n();
  const [nav, setNav] = useState(initialTab);
  const [toast, setToast] = useState('');

  // EULA state
  const [eulaEnabled, setEulaEnabled] = useState(Boolean(settingsData?.settings?.eula_enabled));
  const [eulaText, setEulaText] = useState(settingsData?.settings?.eula_text || '');

  // Branding state
  const [useLogo, setUseLogo] = useState(Boolean(settingsData?.settings?.use_logo));
  const [logoUrl, setLogoUrl] = useState(settingsData?.settings?.logo_data_url || '');
  const [footerMsg, setFooterMsg] = useState(settingsData?.settings?.message_footer || 'Managed by npsuremdm');

  // Group assignment rules
  const [groupRulesEnabled, setGroupRulesEnabled] = useState(Boolean(settingsData?.settings?.group_rules_enabled));
  const [gRules, setGRules] = useState([]);
  const [addRuleOpen, setAddRuleOpen] = useState(false);
  const [newRule, setNewRule] = useState({ rule_name: '', source_group: groups[0]?.name || 'All Endpoints', include_subgroups: true, destination_group: groups[1]?.name || groups[0]?.name || 'Windows Fleet' });

  // npIDP state
  const [idpTab, setIdpTab] = useState('directory'); // 'directory' | 'apps' | 'providers' | 'policies' | 'audit'
  const [dirSub, setDirSub] = useState('domains'); // 'domains' | 'users' | 'attributes'
  const [domainFilter, setDomainFilter] = useState('All');
  const [userSearch, setUserSearch] = useState('');
  const [selUserIds, setSelUserIds] = useState([]);
  const [openDd, setOpenDd] = useState(''); // 'manage' | 'actions' | 'license' | 'select'
  const [addDomOpen, setAddDomOpen] = useState(false);
  const [newDom, setNewDom] = useState('');
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', first_name: '', last_name: '', domain: '' });
  const [newAttr, setNewAttr] = useState({ attr_name: '', data_type: 'String' });
  const [newPolicy, setNewPolicy] = useState({ name: '', mfa_required: true, auth_methods: 'Password + Passkey', device_trust: 'Compliant Managed Device' });
  const [newProvider, setNewProvider] = useState({ name: '', provider_type: 'SAML 2.0', issuer_url: '' });

  // M365 separate modal state
  const [m365Modal, setM365Modal] = useState(null); // null | { app?, picker? }

  // v7 extra modals (SDM Profile Mapping, npIDP Org Settings, Domain Security)
  const [sdmMapOpen, setSdmMapOpen] = useState(false);
  const [sdmForm, setSdmForm] = useState({ os: 'Windows', mapping_name: '', property: 'Department', condition: 'Contains', value: '', profile_name: '' });
  const [orgModal, setOrgModal] = useState(false);
  const [orgForm, setOrgForm] = useState({
    idp_security_email: settingsData?.settings?.idp_security_email || '',
    idp_welcome_msg: settingsData?.settings?.idp_welcome_msg || 'Sign in with your organization identity',
    idp_cba_enabled: Boolean(settingsData?.settings?.idp_cba_enabled),
  });
  const [domSecModal, setDomSecModal] = useState(false);
  const [domSec, setDomSec] = useState({
    minLen: settingsData?.settings?.domain_sec?.minLen ?? 10,
    history: settingsData?.settings?.domain_sec?.history ?? 5,
    expiryDays: settingsData?.settings?.domain_sec?.expiryDays ?? 45,
    restrictUsername: settingsData?.settings?.domain_sec?.restrictUsername ?? true,
  });

  useEffect(() => {
    setNav(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setEulaEnabled(Boolean(settingsData?.settings?.eula_enabled));
    setEulaText(settingsData?.settings?.eula_text || '');
    setUseLogo(Boolean(settingsData?.settings?.use_logo));
    setLogoUrl(settingsData?.settings?.logo_data_url || '');
    setFooterMsg(settingsData?.settings?.message_footer || 'Managed by npsuremdm');
    setGroupRulesEnabled(Boolean(settingsData?.settings?.group_rules_enabled));
  }, [settingsData?.settings]);

  async function loadGroupRules() {
    const res = await apiRequest('/api/customer/group-rules', {}, 'customer').catch(() => ({ rules: [] }));
    setGRules(res.rules || []);
  }

  useEffect(() => {
    loadGroupRules();
  }, []);

  function flash(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2400);
  }

  async function patchSettings(payload, msg = 'Settings saved.') {
    await apiRequest('/api/customer/settings', { method: 'PATCH', body: JSON.stringify(payload) }, 'customer');
    flash(msg);
    await onRefresh();
  }

  function handleLogoPick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 800 * 1024) {
      flash('Please select an image under 800 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setLogoUrl(String(reader.result || ''));
      setUseLogo(true);
    };
    reader.readAsDataURL(file);
  }

  async function addGroupRule(e) {
    e.preventDefault();
    await apiRequest('/api/customer/group-rules', { method: 'POST', body: JSON.stringify(newRule) }, 'customer');
    setAddRuleOpen(false);
    setNewRule({ ...newRule, rule_name: '' });
    await loadGroupRules();
    flash('Group assignment rule created.');
  }

  async function runUserAction(action, value = '') {
    setOpenDd('');
    if (!selUserIds.length) {
      flash('Select at least one directory user first.');
      return;
    }
    await apiRequest('/api/customer/idp/users/action', { method: 'POST', body: JSON.stringify({ ids: selUserIds, action, value }) }, 'customer');
    if (action === 'delete') setSelUserIds([]);
    flash(`Executed "${action}" on ${selUserIds.length} user(s).`);
    await onRefresh();
  }

  async function saveM365App(form) {
    if (form.id) {
      await apiRequest(`/api/customer/m365-apps/${form.id}`, { method: 'PUT', body: JSON.stringify(form) }, 'customer');
      flash(`Updated "${form.name}".`);
    } else {
      await apiRequest('/api/customer/m365-apps', { method: 'POST', body: JSON.stringify(form) }, 'customer');
      flash(`Connected "${form.name}" for ${tenant?.name}.`);
    }
    setM365Modal(null);
    await onRefresh();
  }

  async function downloadMetadata(appRow) {
    const res = await fetch(`/api/customer/m365-apps/${appRow.id}/metadata`, {
      headers: { Authorization: `Bearer ${getToken('customer')}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `npsuremdm-saml-${tenant?.slug}-${appRow.id}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const domains = idpData?.domains || [];
  const dirUsers = (idpData?.users || []).filter((u) => {
    if (domainFilter !== 'All' && u.domain !== domainFilter) return false;
    const q = userSearch.trim().toLowerCase();
    return !q || u.username.toLowerCase().includes(q) || u.first_name.toLowerCase().includes(q) || u.last_name.toLowerCase().includes(q);
  });
  const m365Apps = idpData?.m365Apps || [];
  const authPolicies = idpData?.authPolicies || [];
  const providers = idpData?.providers || [];
  const attributes = idpData?.attributes || [];
  const auditLogs = idpData?.auditLogs || [];

  const HUB_TABS = [
    { id: 'general', label: t('ws.tabGeneral'), defaultNav: 'eula', subs: [{ id: 'eula', label: 'Acceptable Use' }, { id: 'group-rules', label: 'Group Rules' }, { id: 'branding', label: 'Branding' }] },
    { id: 'identity', label: t('ws.tabIdentity'), defaultNav: 'npidp', subs: [] },
    { id: 'm365-hub', label: t('ws.tabM365'), defaultNav: 'm365', subs: [] },
    { id: 'platforms', label: t('ws.tabPlatforms'), defaultNav: 'windows-emm', subs: [{ id: 'windows-emm', label: 'Windows EMM & Entra' }, { id: 'agent-perms', label: 'Agent Permissions' }, { id: 'sdm', label: 'Shared Device Mode' }] },
    { id: 'sso-relay', label: t('ws.tabSsoRelay'), defaultNav: 'saml-sso', subs: [{ id: 'saml-sso', label: 'SAML SSO' }, { id: 'relay-mesh', label: 'Relay & Mesh' }] },
    { id: 'users-hub', label: t('ws.tabUsersBilling'), defaultNav: 'security-rbac', subs: [] },
    { id: 'appearance-hub', label: t('ws.tabAppearance'), defaultNav: 'appearance', subs: [] },
  ];

  const activeHub = HUB_TABS.find((h) => h.defaultNav === nav || h.subs.some((s) => s.id === nav)) || HUB_TABS[0];

  return (
    <div className="np-ws-shell" onClick={() => openDd && setOpenDd('')}>
      <div>
        <h1 className="np-page-h1">{t('ws.title')}</h1>
        <p className="np-page-sub">{t('ws.subtitle')}</p>
      </div>

      {/* ORIGINAL HORIZONTAL PILL HUB (NO SureMDM white left settings tree!) */}
      <div className="np-ws-pills" role="tablist">
        {HUB_TABS.map((h) => (
          <button
            key={h.id}
            type="button"
            className={`np-ws-pill ${activeHub.id === h.id ? 'active' : ''}`}
            onClick={() => setNav(h.defaultNav)}
          >
            {h.label}
          </button>
        ))}
      </div>

      {activeHub.subs.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {activeHub.subs.map((s) => (
            <button
              key={s.id}
              type="button"
              className={nav === s.id ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'}
              onClick={() => setNav(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {/* HUB CONTENT */}
      <section style={{ minWidth: 0 }}>
        {toast && (
          <div className="diag-box" style={{ background: 'var(--ok-soft)', borderColor: '#A7F3D0', color: '#065F46', fontWeight: 600 }}>
            {toast}
          </div>
        )}

        {/* 1. ACCEPTABLE USE POLICY */}
        {nav === 'eula' && (
          <div>
            <div className="uem-breadcrumb"><strong>Account Settings</strong> › Global Settings › <span style={{ color: 'var(--brand-soft-ink)', fontWeight: 700 }}>Acceptable Use Policy</span></div>
            <div className="panel">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontWeight: 600, marginBottom: 16, cursor: 'pointer' }}>
                <span>Display Acceptable Use Policy</span>
                <input type="checkbox" checked={eulaEnabled} onChange={(e) => setEulaEnabled(e.target.checked)} />
              </label>

              <div className="field-lbl">Acceptable Use Policy Text</div>
              <div style={{ display: 'flex', gap: 4, padding: '7px 10px', border: '1px solid var(--border-strong)', borderBottom: 0, borderRadius: '6px 6px 0 0', background: 'var(--surface-muted)' }}>
                {[Bold, Italic, Underline, List, Link2].map((Icon, idx) => (
                  <button key={idx} type="button" className="uem-tb-btn" onClick={() => setEulaText((t) => `${t}${idx === 3 ? '\n• Policy item' : ''}`)}>
                    <Icon size={14} />
                  </button>
                ))}
              </div>
              <textarea
                className="input-ctrl"
                rows={9}
                style={{ height: 'auto', padding: 12, borderRadius: '0 0 6px 6px' }}
                value={eulaText}
                onChange={(e) => setEulaText(e.target.value)}
                placeholder="Enter corporate Acceptable Use Policy / EULA text displayed to enrolling users..."
              />
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 18 }}>
                <button className="btn-cobalt" style={{ minWidth: 120 }} onClick={() => patchSettings({ eula_enabled: eulaEnabled, eula_text: eulaText }, 'Acceptable Use Policy saved.')}>
                  Save
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. GROUP ASSIGNMENT RULES */}
        {nav === 'group-rules' && (
          <div>
            <div className="uem-breadcrumb"><strong>Account Settings</strong> › Global Settings › <span style={{ color: 'var(--brand-soft-ink)', fontWeight: 700 }}>Group Assignment Rules</span></div>
            <div className="panel">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontWeight: 600, marginBottom: 14, cursor: 'pointer' }}>
                <span>Enable Group Assignment Rule</span>
                <input type="checkbox" checked={groupRulesEnabled} onChange={(e) => { setGroupRulesEnabled(e.target.checked); patchSettings({ group_rules_enabled: e.target.checked }, 'Rule engine updated.'); }} />
              </label>

              <div className="uem-toolbar" style={{ border: '1px solid var(--border)', borderBottom: 0, borderRadius: '6px 6px 0 0', justifyContent: 'flex-end' }}>
                <button className="uem-tb-btn" onClick={() => setAddRuleOpen(true)}><Plus size={13} /> Add Rule</button>
                <button className="uem-tb-btn" onClick={loadGroupRules}><RefreshCw size={13} /> Refresh</button>
              </div>
              <div className="table-wrap" style={{ borderRadius: '0 0 6px 6px' }}>
                <table>
                  <thead><tr><th>Status</th><th>Rule Name</th><th>Source Group</th><th>Include Subgroups</th><th>Destination Group</th><th style={{ textAlign: 'right' }}>Action</th></tr></thead>
                  <tbody>
                    {gRules.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: 34, color: 'var(--ink-muted)' }}>No Rules Available. Click <strong>Add Rule</strong>.</td></tr>
                    ) : (
                      gRules.map((r) => (
                        <tr key={r.id}>
                          <td><span className={`badge ${r.enabled ? 'badge-green' : 'badge-slate'}`}>{r.enabled ? 'Enabled' : 'Disabled'}</span></td>
                          <td style={{ fontWeight: 600 }}>{r.rule_name}</td>
                          <td>{r.source_group}</td>
                          <td>{r.include_subgroups ? 'Yes' : 'No'}</td>
                          <td>{r.destination_group}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button className="btn-secondary btn-sm" onClick={async () => { await apiRequest(`/api/customer/group-rules/${r.id}/toggle`, { method: 'PATCH' }, 'customer'); await loadGroupRules(); }}>Toggle</button>
                              <button className="btn-danger-soft" style={{ height: 28, padding: '0 9px' }} onClick={async () => { await apiRequest(`/api/customer/group-rules/${r.id}`, { method: 'DELETE' }, 'customer'); await loadGroupRules(); }}>Delete</button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 3. BRANDING INFO */}
        {nav === 'branding' && (
          <div>
            <div className="uem-breadcrumb"><strong>Account Settings</strong> › Global Settings › <span style={{ color: 'var(--brand-soft-ink)', fontWeight: 700 }}>Branding Info</span></div>
            <div className="panel" style={{ maxWidth: 680 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontWeight: 600, marginBottom: 14, cursor: 'pointer' }}>
                <input type="checkbox" checked={useLogo} onChange={(e) => setUseLogo(e.target.checked)} />
                <span>Use Custom Organization Logo in Header</span>
              </label>

              <div className="field">
                <label>Logo Upload (recommended 205 × 36px PNG/JPEG/GIF)</label>
                <label className="btn-secondary" style={{ width: 'fit-content', cursor: 'pointer' }}>
                  <Upload size={14} /> Choose Image File
                  <input type="file" accept="image/*" hidden onChange={handleLogoPick} />
                </label>
              </div>

              <div style={{ padding: 18, border: '1px dashed var(--border-strong)', borderRadius: 6, background: 'var(--surface-muted)', textAlign: 'center', marginBottom: 14 }}>
                {logoUrl ? (
                  <img src={logoUrl} alt="Tenant branding preview" style={{ maxHeight: 42, maxWidth: 240, objectFit: 'contain' }} />
                ) : (
                  <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>No custom logo uploaded — showing default npsuremdm mark.</span>
                )}
              </div>

              <div className="field">
                <label>Message Footer</label>
                <input value={footerMsg} onChange={(e) => setFooterMsg(e.target.value)} placeholder="e.g. Managed by npsuremdm" />
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
                <button className="btn-secondary" onClick={() => { setUseLogo(false); setLogoUrl(''); setFooterMsg('Managed by npsuremdm'); }}>Reset to default</button>
                <button className="btn-cobalt" onClick={() => patchSettings({ use_logo: useLogo, logo_data_url: logoUrl, message_footer: footerMsg }, 'Branding updated live.')}>Apply</button>
              </div>
            </div>
          </div>
        )}

        {/* 4. SHARED DEVICE MODE + PROFILE MAPPINGS */}
        {nav === 'sdm' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="uem-breadcrumb"><strong>Account Settings</strong> › <span style={{ color: 'var(--brand-soft-ink)', fontWeight: 700 }}>Shared Device Mode</span></div>
            <div className="three-col">
              {[
                { key: 'sdm_enabled_android', label: 'Android SDM', icon: Smartphone },
                { key: 'sdm_enabled_ios', label: 'iOS / iPadOS SDM', icon: Smartphone },
                { key: 'sdm_enabled_windows', label: 'Windows Shared PC', icon: Laptop },
              ].map((item) => {
                const Icon = item.icon;
                const on = Boolean(settingsData?.settings?.[item.key]);
                return (
                  <div key={item.key} className="panel" style={{ display: 'grid', gap: 12, margin: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}><Icon size={16} color="var(--brand)" /> {item.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Enables multi-user shift sign-in with PIN/npIDP profile isolation.</div>
                    <button className={on ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'} onClick={() => patchSettings({ [item.key]: !on }, `${item.label} ${!on ? 'enabled' : 'disabled'}.`)}>
                      {on ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">Profile Mapping Rules (Property-Based Assignment)</span>
                <button type="button" className="btn-cobalt btn-sm" onClick={() => setSdmMapOpen(true)}><Plus size={12} /> Add Mapping</button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Mapping Name</th><th>OS</th><th>Rule Match</th><th>Target Profile</th><th /></tr></thead>
                  <tbody>
                    {(settingsData?.sdmMappings || []).length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', padding: 20, color: 'var(--ink-muted)' }}>No profile mappings defined yet.</td></tr>
                    ) : (settingsData?.sdmMappings || []).map((m) => (
                      <tr key={m.id}>
                        <td style={{ fontWeight: 600 }}>{m.mapping_name}</td>
                        <td><span className="badge badge-slate">{m.os}</span></td>
                        <td className="mono" style={{ fontSize: 11.5 }}>{m.property} {m.condition} "{m.value}"</td>
                        <td>{m.profile_name}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button type="button" className="btn-danger-soft btn-sm" onClick={async () => { await apiRequest(`/api/customer/sdm-mappings/${m.id}`, { method: 'DELETE' }, 'customer'); await onRefresh(); }}>
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* v7 NEW SETTINGS VIEWS */}
        {nav === 'agent-perms' && (
          <AgentPermissionsView settings={settingsData?.settings} patchSettings={patchSettings} />
        )}
        {nav === 'windows-emm' && (
          <WindowsEmmSettingsView tenant={tenant} settings={settingsData?.settings} onRefresh={onRefresh} flash={flash} />
        )}
        {nav === 'saml-sso' && (
          <SamlSsoSettingsView configs={settingsData?.samlConfigs || []} onRefresh={onRefresh} flash={flash} />
        )}
        {nav === 'relay-mesh' && (
          <RelayMeshView settings={settingsData?.settings} relayServers={settingsData?.relayServers || []} groups={groups} patchSettings={patchSettings} onRefresh={onRefresh} flash={flash} />
        )}

        {/* 5. DAY / NIGHT, MULTI-COLOR THEMES & 11 INDIAN + HINGLISH LANGUAGES */}
        {nav === 'appearance' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="panel" style={{ margin: 0 }}>
              <div className="panel-head">
                <span className="panel-title"><Globe size={15} color="var(--brand)" /> {t('ws.langTitle')}</span>
                <span className="badge badge-blue">11 Languages</span>
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--ink-muted)' }}>{t('ws.langDesc')}</p>
              <div className="np-lang-grid">
                {languages.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    className={`np-lang-card ${lang === l.code ? 'active' : ''}`}
                    onClick={() => {
                      setLang(l.code);
                      flash(`Language switched to ${l.native} (${l.label}).`);
                    }}
                  >
                    <span className="np-lang-short">{l.short}</span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{l.native}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{l.label} • {l.region}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="panel" style={{ margin: 0 }}>
              <div className="panel-head"><span className="panel-title"><Sun size={15} /> Display Mode (Day / Night)</span></div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button
                  className={themeMode === 'light' ? 'btn-cobalt' : 'btn-secondary'}
                  onClick={() => onChangeTheme('light', themeAccent)}
                >
                  <Sun size={15} /> Day Mode (Alabaster Light)
                </button>
                <button
                  className={themeMode === 'dark' ? 'btn-cobalt' : 'btn-secondary'}
                  onClick={() => onChangeTheme('dark', themeAccent)}
                >
                  <Moon size={15} /> Night Mode (Obsidian Dark)
                </button>
              </div>
            </div>

            <div className="panel" style={{ margin: 0 }}>
              <div className="panel-head"><span className="panel-title"><Palette size={15} /> Multi-Color Accent Palette</span></div>
              <div className="swatch-grid">
                {ACCENT_THEMES.map((sw) => (
                  <button
                    key={sw.id}
                    className={`swatch-card ${themeAccent === sw.id ? 'active' : ''}`}
                    onClick={() => onChangeTheme(themeMode, sw.id)}
                  >
                    <span className="swatch-dot" style={{ background: sw.hex }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{sw.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{sw.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 6. SEPARATE TENANT-WISE M365 / ENTRA ID APPS */}
        {nav === 'm365' && (
          <div>
            <div className="uem-breadcrumb"><strong>Account Settings</strong> › Identity &amp; Access › <span style={{ color: 'var(--brand-soft-ink)', fontWeight: 700 }}>M365 / Entra ID Apps</span></div>
            <div className="diag-box" style={{ background: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand-soft-ink)' }}>
              <strong>Tenant-Isolated Microsoft 365 Federation:</strong> Each connection below is strictly isolated to <strong>{tenant?.name}</strong> (<span className="mono">{tenant?.slug}.npsuremdm.io</span>) so multiple customers can connect completely separate Entra ID tenants without cross-tenant conflict.
            </div>

            <div className="uem-toolbar" style={{ border: '1px solid var(--border)', borderBottom: 0, borderRadius: '6px 6px 0 0', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700, fontSize: 13, paddingLeft: 6 }}>Microsoft 365 / Entra Connections ({m365Apps.length})</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn-cobalt btn-sm" onClick={() => setM365Modal({ picker: false, app: null })}>
                  <Plus size={13} /> Connect M365 Tenant
                </button>
                <button className="btn-secondary btn-sm" onClick={() => setM365Modal({ picker: true, app: null })}>
                  <Layers size={13} /> App Catalog
                </button>
              </div>
            </div>

            <div className="table-wrap" style={{ borderRadius: '0 0 6px 6px' }}>
              <table>
                <thead>
                  <tr>
                    <th>Application Name</th>
                    <th>Entra Tenant ID</th>
                    <th>Domains</th>
                    <th>Sync</th>
                    <th>Federation</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {m365Apps.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{a.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{a.app_type} • {a.protocol}</div>
                      </td>
                      <td className="mono" style={{ fontSize: 11 }}>{a.entra_tenant_id || '—'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {(a.domains || []).map((d) => <span key={d} className="badge badge-slate">{d}</span>)}
                        </div>
                      </td>
                      <td style={{ fontSize: 11.5 }}>{a.auto_sync ? `Every ${a.sync_freq_mins}m` : 'Manual'}</td>
                      <td><span className={`badge ${a.federated ? 'badge-green' : 'badge-amber'}`}>{a.federated ? 'Federated' : 'Unfederated'}</span></td>
                      <td><span className={`badge ${a.status === 'Enabled' ? 'badge-green' : 'badge-slate'}`}>{a.status}</span></td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 5 }}>
                          <button className="btn-secondary btn-sm" title="Sync Directory" onClick={async () => { await apiRequest(`/api/customer/m365-apps/${a.id}/sync`, { method: 'POST' }, 'customer'); flash(`Synced ${a.name}.`); await onRefresh(); }}>
                            <RefreshCw size={11} />
                          </button>
                          <button className="btn-secondary btn-sm" title="Download SAML Metadata XML" onClick={() => downloadMetadata(a)}>
                            <FileCode2 size={11} />
                          </button>
                          <button className="btn-secondary btn-sm" onClick={() => setM365Modal({ picker: false, app: a })}>
                            <Pencil size={11} /> Edit
                          </button>
                          <button className="btn-danger-soft" style={{ height: 28, padding: '0 8px' }} onClick={async () => { await apiRequest(`/api/customer/m365-apps/${a.id}`, { method: 'DELETE' }, 'customer'); flash('App deleted.'); await onRefresh(); }}>
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 7. FULL npIDP DIRECTORY & SSO SUITE (Screenshots 4–14) */}
        {nav === 'npidp' && (
          <div>
            <div className="uem-breadcrumb" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span><strong>Account Settings</strong> › Identity &amp; Access › <span style={{ color: 'var(--brand-soft-ink)', fontWeight: 700 }}>npIDP</span></span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Seats: {idpData?.tenant?.license?.idp_used ?? 0} / {idpData?.tenant?.license?.idp_limit ?? 0}
                </span>
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setDomSec({ minLen: settingsData?.settings?.domain_sec?.minLen ?? 10, history: settingsData?.settings?.domain_sec?.history ?? 5, expiryDays: settingsData?.settings?.domain_sec?.expiryDays ?? 45, restrictUsername: settingsData?.settings?.domain_sec?.restrictUsername ?? true }); setDomSecModal(true); }}>
                  <Lock size={12} /> Domain Policy
                </button>
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setOrgForm({ idp_security_email: settingsData?.settings?.idp_security_email || tenant?.primary_admin_email || '', idp_welcome_msg: settingsData?.settings?.idp_welcome_msg || 'Sign in with your organization identity', idp_cba_enabled: Boolean(settingsData?.settings?.idp_cba_enabled) }); setOrgModal(true); }}>
                  <Settings size={12} /> Org Settings
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
              {[
                { id: 'directory', label: 'Directory' },
                { id: 'apps', label: 'Applications' },
                { id: 'providers', label: 'Identity Providers' },
                { id: 'policies', label: 'Authentication Policies' },
                { id: 'audit', label: 'Audit Logs' },
              ].map((t) => (
                <button key={t.id} className={`pill ${idpTab === t.id ? 'active' : ''}`} style={idpTab === t.id ? { background: 'var(--brand)', borderColor: 'var(--brand)', color: '#FFFFFF' } : undefined} onClick={() => setIdpTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>

            {idpTab === 'directory' && (
              <div style={{ display: 'grid', gridTemplateColumns: '140px minmax(0, 1fr)', gap: 16 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {[
                    { id: 'domains', label: 'Domains' },
                    { id: 'users', label: 'Users' },
                    { id: 'attributes', label: 'Attributes' },
                  ].map((s) => (
                    <button key={s.id} className={`uem-sub-item ${dirSub === s.id ? 'active' : ''}`} onClick={() => setDirSub(s.id)}>{s.label}</button>
                  ))}
                </div>

                <div style={{ minWidth: 0 }}>
                  {dirSub === 'domains' && (
                    <div>
                      <div className="uem-toolbar" style={{ border: '1px solid var(--border)', borderBottom: 0, borderRadius: '6px 6px 0 0', justifyContent: 'flex-end' }}>
                        <button className="uem-tb-btn" onClick={() => setAddDomOpen(true)}><Plus size={13} /> Add Domain</button>
                      </div>
                      <div className="table-wrap" style={{ borderRadius: '0 0 6px 6px' }}>
                        <table>
                          <thead><tr><th>Domain Name</th><th>Status</th><th>Associated Users</th><th style={{ textAlign: 'right' }}>Action</th></tr></thead>
                          <tbody>
                            {domains.map((d) => (
                              <tr key={d.id}>
                                <td className="mono" style={{ fontWeight: 600 }}>{d.domain}</td>
                                <td><span className={`badge ${d.status === 'Verified' ? 'badge-green' : 'badge-amber'}`}>{d.status}</span></td>
                                <td className="mono">{d.users_count}</td>
                                <td style={{ textAlign: 'right' }}>
                                  {d.status !== 'Verified' && (
                                    <button className="btn-cobalt btn-sm" style={{ marginRight: 6 }} onClick={async () => { await apiRequest(`/api/customer/idp/domains/${d.id}/verify`, { method: 'POST' }, 'customer'); await onRefresh(); }}>Verify</button>
                                  )}
                                  <button className="btn-danger-soft" style={{ height: 28, padding: '0 8px' }} onClick={async () => { await apiRequest(`/api/customer/idp/domains/${d.id}`, { method: 'DELETE' }, 'customer'); await onRefresh(); }}>Delete</button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {dirSub === 'users' && (
                    <div>
                      <div className="uem-toolbar" style={{ border: '1px solid var(--border)', borderBottom: 0, borderRadius: '6px 6px 0 0', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                        <select className="input-ctrl" style={{ width: 'auto', height: 28, fontSize: 12 }} value={domainFilter} onChange={(e) => setDomainFilter(e.target.value)}>
                          <option value="All">All Domains</option>
                          {domains.map((d) => <option key={d.id} value={d.domain}>{d.domain}</option>)}
                        </select>

                        {/* 1. Manage Users dropdown */}
                        <div className="dd-wrap">
                          <button className="uem-tb-btn" onClick={() => setOpenDd(openDd === 'manage' ? '' : 'manage')}>
                            Manage Users <ChevronDown size={12} />
                          </button>
                          {openDd === 'manage' && (
                            <div className="dd-menu">
                              <button className="acct-item" onClick={() => { setOpenDd(''); setAddUserOpen(true); }}>Add User</button>
                              <button className="acct-item" onClick={() => { setOpenDd(''); setAddUserOpen(true); }}>Invite User</button>
                              <button className="acct-item" onClick={() => { setOpenDd(''); flash('CSV import template ready (username,first_name,last_name).'); }}>Import Users via CSV</button>
                            </div>
                          )}
                        </div>

                        {/* 2. Account Actions dropdown */}
                        <div className="dd-wrap">
                          <button className="uem-tb-btn" onClick={() => setOpenDd(openDd === 'actions' ? '' : 'actions')}>
                            Account Actions <ChevronDown size={12} />
                          </button>
                          {openDd === 'actions' && (
                            <div className="dd-menu">
                              <button className="acct-item" onClick={() => runUserAction('reset-pw')}>Send Password Reset Email</button>
                              <button className="acct-item" onClick={() => runUserAction('force-pw')}>Force Set New Password</button>
                              <button className="acct-item" onClick={() => runUserAction('enable-mfa')}>Enable MFA</button>
                              <button className="acct-item" onClick={() => runUserAction('delete-passkey')}>Delete Passkey</button>
                              <button className="acct-item" onClick={() => runUserAction('set-sdm-pin', '4829')}>Force Set SDM PIN</button>
                              <button className="acct-item" onClick={() => runUserAction('disable')}>Disable User</button>
                              <button className="acct-item" onClick={() => runUserAction('enable')}>Enable User</button>
                              <button className="acct-item" style={{ color: '#DC2626' }} onClick={() => runUserAction('delete')}>Delete User</button>
                            </div>
                          )}
                        </div>

                        {/* 3. Manage License dropdown */}
                        <div className="dd-wrap">
                          <button className="uem-tb-btn" onClick={() => setOpenDd(openDd === 'license' ? '' : 'license')}>
                            Manage License <ChevronDown size={12} />
                          </button>
                          {openDd === 'license' && (
                            <div className="dd-menu">
                              <button className="acct-item" onClick={() => runUserAction('assign-license')}>Assign License</button>
                              <button className="acct-item" onClick={() => runUserAction('revoke-license')}>Revoke License</button>
                            </div>
                          )}
                        </div>

                        {/* 4. Select Users dropdown */}
                        <div className="dd-wrap">
                          <button className="uem-tb-btn" onClick={() => setOpenDd(openDd === 'select' ? '' : 'select')}>
                            Select Users <ChevronDown size={12} />
                          </button>
                          {openDd === 'select' && (
                            <div className="dd-menu">
                              <button className="acct-item" onClick={() => { setSelUserIds(dirUsers.map((u) => u.id)); setOpenDd(''); }}>Select All Users</button>
                              <button className="acct-item" onClick={() => { setSelUserIds([]); setOpenDd(''); }}>Deselect All ({selUserIds.length})</button>
                            </div>
                          )}
                        </div>

                        <div className="search-wrap" style={{ width: 170, marginLeft: 'auto' }}>
                          <Search size={13} />
                          <input className="search-input" style={{ height: 28, fontSize: 12 }} placeholder="Search" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} />
                        </div>
                      </div>

                      <div className="table-wrap" style={{ borderRadius: '0 0 6px 6px' }}>
                        <table>
                          <thead>
                            <tr><th style={{ width: 32 }} /><th>Username</th><th>First Name</th><th>Last Name</th><th>Onboarding</th><th>Passkey</th><th>Status</th><th>MFA</th></tr>
                          </thead>
                          <tbody>
                            {dirUsers.map((u) => (
                              <tr key={u.id}>
                                <td><input type="checkbox" checked={selUserIds.includes(u.id)} onChange={(e) => setSelUserIds((p) => e.target.checked ? [...p, u.id] : p.filter((x) => x !== u.id))} /></td>
                                <td className="mono" style={{ fontWeight: 600 }}>{u.username}</td>
                                <td>{u.first_name}</td>
                                <td>{u.last_name}</td>
                                <td><span className="badge badge-slate">{u.onboarding_status}</span></td>
                                <td><span className={`badge ${u.passkey_status === 'Registered' ? 'badge-green' : 'badge-amber'}`}>{u.passkey_status}</span></td>
                                <td><span className={`badge ${u.account_status === 'Enabled' ? 'badge-green' : 'badge-red'}`}>{u.account_status}</span></td>
                                <td>{u.mfa_enabled ? 'On' : 'Off'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {dirSub === 'attributes' && (
                    <div className="panel">
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          await apiRequest('/api/customer/idp/attributes', { method: 'POST', body: JSON.stringify(newAttr) }, 'customer');
                          setNewAttr({ attr_name: '', data_type: 'String' });
                          await onRefresh();
                        }}
                        style={{ display: 'flex', gap: 8, marginBottom: 12 }}
                      >
                        <input className="input-ctrl mono" placeholder="Attribute name (e.g. cost_center)" value={newAttr.attr_name} onChange={(e) => setNewAttr({ ...newAttr, attr_name: e.target.value })} required />
                        <select className="input-ctrl" style={{ width: 130 }} value={newAttr.data_type} onChange={(e) => setNewAttr({ ...newAttr, data_type: e.target.value })}>
                          <option>String</option><option>Email</option><option>Number</option><option>Boolean</option>
                        </select>
                        <button className="btn-cobalt" type="submit"><Plus size={13} /> Add</button>
                      </form>
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Attribute</th><th>Type</th><th>Required</th><th>Description</th></tr></thead>
                          <tbody>
                            {attributes.map((a) => (
                              <tr key={a.id}><td className="mono" style={{ fontWeight: 600 }}>{a.attr_name}</td><td>{a.data_type}</td><td>{a.required ? 'Yes' : 'No'}</td><td>{a.description}</td></tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {idpTab === 'apps' && (
              <div>
                <div className="uem-toolbar" style={{ border: '1px solid var(--border)', borderBottom: 0, borderRadius: '6px 6px 0 0', justifyContent: 'flex-end' }}>
                  <button className="btn-cobalt btn-sm" onClick={() => setM365Modal({ picker: true, app: null })}>
                    <Plus size={13} /> Add Application
                  </button>
                </div>
                <div className="table-wrap" style={{ borderRadius: '0 0 6px 6px' }}>
                  <table>
                    <thead><tr><th>Application Name</th><th>App Type</th><th>Protocol</th><th>Status</th><th>Created Date</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
                    <tbody>
                      {m365Apps.map((a) => (
                        <tr key={a.id}>
                          <td style={{ fontWeight: 600 }}>{a.name}</td>
                          <td>{a.app_type}</td>
                          <td>{a.protocol}</td>
                          <td><span className={`badge ${a.status === 'Enabled' ? 'badge-green' : 'badge-slate'}`}>{a.status}</span></td>
                          <td className="mono" style={{ fontSize: 11 }}>{a.created_at}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 5 }}>
                              <button className="btn-secondary btn-sm" onClick={() => downloadMetadata(a)}><Download size={11} /> Metadata</button>
                              <button className="btn-secondary btn-sm" onClick={() => setM365Modal({ picker: false, app: a })}>Edit</button>
                              <button className="btn-secondary btn-sm" onClick={async () => { await apiRequest(`/api/customer/m365-apps/${a.id}/toggle`, { method: 'PATCH' }, 'customer'); await onRefresh(); }}>
                                {a.status === 'Enabled' ? 'Disable' : 'Enable'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {idpTab === 'providers' && (
              <div className="panel">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiRequest('/api/customer/idp/providers', { method: 'POST', body: JSON.stringify(newProvider) }, 'customer');
                    setNewProvider({ name: '', provider_type: 'SAML 2.0', issuer_url: '' });
                    await onRefresh();
                  }}
                  style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}
                >
                  <input className="input-ctrl" style={{ flex: 1, minWidth: 160 }} placeholder="Provider name" value={newProvider.name} onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })} required />
                  <input className="input-ctrl mono" style={{ flex: 1.5, minWidth: 220 }} placeholder="https://idp.company.com/issuer" value={newProvider.issuer_url} onChange={(e) => setNewProvider({ ...newProvider, issuer_url: e.target.value })} required />
                  <button className="btn-cobalt" type="submit"><Plus size={13} /> Add IdP</button>
                </form>
                <table>
                  <thead><tr><th>Name</th><th>Type</th><th>Issuer URL</th><th>Status</th></tr></thead>
                  <tbody>
                    {providers.length === 0 ? <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 20 }}>No external Identity Providers configured.</td></tr> : providers.map((p) => (
                      <tr key={p.id}><td style={{ fontWeight: 600 }}>{p.name}</td><td>{p.provider_type}</td><td className="mono">{p.issuer_url}</td><td><span className="badge badge-green">{p.status}</span></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {idpTab === 'policies' && (
              <div className="panel">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiRequest('/api/customer/idp/auth-policies', { method: 'POST', body: JSON.stringify(newPolicy) }, 'customer');
                    setNewPolicy({ ...newPolicy, name: '' });
                    await onRefresh();
                  }}
                  style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}
                >
                  <input className="input-ctrl" style={{ flex: 1, minWidth: 180 }} placeholder="Policy name" value={newPolicy.name} onChange={(e) => setNewPolicy({ ...newPolicy, name: e.target.value })} required />
                  <select className="input-ctrl" style={{ width: 200 }} value={newPolicy.auth_methods} onChange={(e) => setNewPolicy({ ...newPolicy, auth_methods: e.target.value })}>
                    <option>Password</option><option>Password + Passkey</option><option>Password + TOTP</option>
                  </select>
                  <button className="btn-cobalt" type="submit"><Plus size={13} /> Add Policy</button>
                </form>
                <table>
                  <thead><tr><th>Policy Name</th><th>MFA Required</th><th>Methods</th><th>Device Trust</th></tr></thead>
                  <tbody>
                    {authPolicies.map((p) => (
                      <tr key={p.id}><td style={{ fontWeight: 600 }}>{p.name} {p.is_default === 1 && <span className="badge badge-blue">Default</span>}</td><td>{p.mfa_required ? 'Yes' : 'No'}</td><td>{p.auth_methods}</td><td>{p.device_trust}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {idpTab === 'audit' && (
              <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="uem-toolbar" style={{ justifyContent: 'flex-end', borderBottom: '1px solid var(--border)' }}>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      const csv = ['Timestamp,Event,Actor,Message', ...auditLogs.map((a) => `"${a.created_at}","${a.event_type}","${a.actor}","${String(a.message || '').replace(/"/g, '""')}"`)].join('\n');
                      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
                      const el = document.createElement('a');
                      el.href = url;
                      el.download = `npsuremdm-idp-audit-${tenant?.slug}.csv`;
                      el.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download size={12} /> Export CSV
                  </button>
                </div>
                <div className="table-wrap" style={{ border: 0 }}>
                  <table>
                    <thead><tr><th>Timestamp</th><th>Event</th><th>Actor</th><th>Details</th></tr></thead>
                    <tbody>
                      {auditLogs.map((a) => (
                        <tr key={a.id}><td className="mono" style={{ fontSize: 11 }}>{a.created_at}</td><td className="mono">{a.event_type}</td><td>{a.actor}</td><td>{a.message}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 8. EXISTING PASSWORD, RBAC & LICENSE */}
        {nav === 'security-rbac' && (
          <>
            <CustomerSettingsView settingsData={settingsData} onRefresh={onRefresh} />
            <RolesAndLicensesPanel
              roles={settingsData?.roles || []}
              licenseOverview={settingsData?.licenseOverview || []}
              storageSummary={settingsData?.storageSummary || {}}
              tenant={tenant}
              onRefresh={onRefresh}
              flash={flash}
            />
          </>
        )}
      </section>

      {/* Modals */}
      {addRuleOpen && (
        <div className="modal-backdrop" onClick={() => setAddRuleOpen(false)}>
          <form className="modal-card" onSubmit={addGroupRule} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Add Group Assignment Rule</h3>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setAddRuleOpen(false)}><X size={16} /></button>
            </div>
            <div className="field"><label>Rule Name</label><input value={newRule.rule_name} onChange={(e) => setNewRule({ ...newRule, rule_name: e.target.value })} required /></div>
            <div className="two-col">
              <div className="field"><label>Source Group</label><select value={newRule.source_group} onChange={(e) => setNewRule({ ...newRule, source_group: e.target.value })}>{groups.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}</select></div>
              <div className="field"><label>Destination Group</label><select value={newRule.destination_group} onChange={(e) => setNewRule({ ...newRule, destination_group: e.target.value })}>{groups.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}</select></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setAddRuleOpen(false)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Save Rule</button>
            </div>
          </form>
        </div>
      )}

      {addDomOpen && (
        <div className="modal-backdrop" onClick={() => setAddDomOpen(false)}>
          <form className="modal-card" onSubmit={async (e) => { e.preventDefault(); await apiRequest('/api/customer/idp/domains', { method: 'POST', body: JSON.stringify({ domain: newDom }) }, 'customer'); setNewDom(''); setAddDomOpen(false); await onRefresh(); }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Add Corporate Domain</h3>
            <div className="field"><label>Domain Name</label><input className="mono" placeholder="subsidiary.company.com" value={newDom} onChange={(e) => setNewDom(e.target.value)} required /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setAddDomOpen(false)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Add Domain</button>
            </div>
          </form>
        </div>
      )}

      {addUserOpen && (
        <div className="modal-backdrop" onClick={() => setAddUserOpen(false)}>
          <form className="modal-card" onSubmit={async (e) => { e.preventDefault(); await apiRequest('/api/customer/idp/users', { method: 'POST', body: JSON.stringify(newUser) }, 'customer'); setNewUser({ username: '', first_name: '', last_name: '', domain: '' }); setAddUserOpen(false); await onRefresh(); }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Add Directory User</h3>
            <div className="field"><label>Username (Email)</label><input type="email" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} required /></div>
            <div className="two-col">
              <div className="field"><label>First Name</label><input value={newUser.first_name} onChange={(e) => setNewUser({ ...newUser, first_name: e.target.value })} required /></div>
              <div className="field"><label>Last Name</label><input value={newUser.last_name} onChange={(e) => setNewUser({ ...newUser, last_name: e.target.value })} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setAddUserOpen(false)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Create User</button>
            </div>
          </form>
        </div>
      )}

      {m365Modal && (
        <M365FederationModal
          initialApp={m365Modal.app}
          startAtPicker={m365Modal.picker}
          domains={domains}
          authPolicies={authPolicies}
          onClose={() => setM365Modal(null)}
          onSave={saveM365App}
        />
      )}

      {sdmMapOpen && (
        <div className="modal-backdrop" onClick={() => setSdmMapOpen(false)}>
          <form className="modal-card" onSubmit={async (e) => { e.preventDefault(); await apiRequest('/api/customer/sdm-mappings', { method: 'POST', body: JSON.stringify(sdmForm) }, 'customer'); setSdmMapOpen(false); setSdmForm({ ...sdmForm, mapping_name: '', value: '', profile_name: '' }); flash('Profile mapping saved.'); await onRefresh(); }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Add SDM Profile Mapping</h3>
            <div className="two-col">
              <div className="field"><label>Mapping Name</label><input value={sdmForm.mapping_name} onChange={(e) => setSdmForm({ ...sdmForm, mapping_name: e.target.value })} required placeholder="e.g. Lab Shifts" /></div>
              <div className="field"><label>OS Platform</label><select value={sdmForm.os} onChange={(e) => setSdmForm({ ...sdmForm, os: e.target.value })}><option>Windows</option><option>Android</option><option>iOS/iPadOS</option></select></div>
            </div>
            <div className="three-col">
              <div className="field"><label>Property</label><select value={sdmForm.property} onChange={(e) => setSdmForm({ ...sdmForm, property: e.target.value })}><option>Department</option><option>Hostname</option><option>Tag</option></select></div>
              <div className="field"><label>Condition</label><select value={sdmForm.condition} onChange={(e) => setSdmForm({ ...sdmForm, condition: e.target.value })}><option>Contains</option><option>Equals</option><option>Starts With</option></select></div>
              <div className="field"><label>Value</label><input value={sdmForm.value} onChange={(e) => setSdmForm({ ...sdmForm, value: e.target.value })} required placeholder="e.g. Finance" /></div>
            </div>
            <div className="field"><label>Target Profile Name</label><input value={sdmForm.profile_name} onChange={(e) => setSdmForm({ ...sdmForm, profile_name: e.target.value })} required placeholder="e.g. Default Shift Policy" /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setSdmMapOpen(false)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Save Mapping</button>
            </div>
          </form>
        </div>
      )}

      {domSecModal && (
        <div className="modal-backdrop" onClick={() => setDomSecModal(false)}>
          <div className="modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>npIDP Domain Security Policy</h3>
            <div className="two-col">
              <div className="field"><label>Min Password Length</label><input type="number" value={domSec.minLen} onChange={(e) => setDomSec({ ...domSec, minLen: Number(e.target.value) })} /></div>
              <div className="field"><label>Password History</label><input type="number" value={domSec.history} onChange={(e) => setDomSec({ ...domSec, history: Number(e.target.value) })} /></div>
            </div>
            <div className="field"><label>Password Expiration (Days)</label><input type="number" value={domSec.expiryDays} onChange={(e) => setDomSec({ ...domSec, expiryDays: Number(e.target.value) })} /></div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, marginBottom: 14 }}>
              <input type="checkbox" checked={Boolean(domSec.restrictUsername)} onChange={(e) => setDomSec({ ...domSec, restrictUsername: e.target.checked })} />
              Restrict use of username/email inside passwords
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setDomSecModal(false)}>Cancel</button>
              <button type="button" className="btn-cobalt" onClick={async () => { await patchSettings({ domain_sec: domSec }, 'Domain security policy saved.'); setDomSecModal(false); }}>Save Policy</button>
            </div>
          </div>
        </div>
      )}

      {orgModal && (
        <div className="modal-backdrop" onClick={() => setOrgModal(false)}>
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>npIDP Organization Settings</h3>
            <div className="field"><label>Security Notification Email</label><input type="email" value={orgForm.idp_security_email} onChange={(e) => setOrgForm({ ...orgForm, idp_security_email: e.target.value })} /></div>
            <div className="field"><label>Authentication Welcome Message</label><input value={orgForm.idp_welcome_msg} onChange={(e) => setOrgForm({ ...orgForm, idp_welcome_msg: e.target.value })} /></div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, marginBottom: 14 }}>
              <input type="checkbox" checked={Boolean(orgForm.idp_cba_enabled)} onChange={(e) => setOrgForm({ ...orgForm, idp_cba_enabled: e.target.checked })} />
              Enable Certificate-Based Passwordless Sign-In (CBA)
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setOrgModal(false)}>Cancel</button>
              <button type="button" className="btn-cobalt" onClick={async () => { await patchSettings(orgForm, 'npIDP organization settings saved.'); setOrgModal(false); }}>Save Settings</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
