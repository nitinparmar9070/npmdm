import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Laptop,
  Download,
  Terminal,
  Sliders,
  Package,
  ShieldCheck,
  BarChart3,
  Inbox,
  Settings,
  LogOut,
  Search,
  Sun,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Layers,
  Users,
  Globe,
  KeyRound,
} from 'lucide-react';
import { apiRequest, getToken, setToken } from '../api.js';
import { LanguageProvider, useI18n } from '../i18n/LanguageContext.jsx';
import { LanguageSwitcher } from '../components/LanguageSwitcher.jsx';
import { CommandPalette } from '../components/CommandPalette.jsx';
import { CustomerAuthScreen } from '../components/CustomerAuthScreen.jsx';
import { CustomerHomeView } from './CustomerHomeView.jsx';
import { CustomerDashboardHub } from './CustomerDashboardHub.jsx';
import { CustomerDeviceDrawer } from './CustomerDeviceDrawer.jsx';
import { EnrollmentView } from './EnrollmentView.jsx';
import { CustomerJobsView, CustomerProfilesView } from './CustomerJobsProfilesView.jsx';
import { CustomerInboxView } from './CustomerInboxView.jsx';
import { AccountSettingsSuite, ACCENT_THEMES } from './AccountSettingsSuite.jsx';
import {
  CustomerAppsFilesView,
  CustomerSecurityView,
  CustomerReportsView,
} from './CustomerEnterpriseModules.jsx';

function CustomerPortalInner({ hostSlug = '' }) {
  const tokenScope = 'customer';
  const { t, lang, setLang } = useI18n();

  const [wsLoading, setWsLoading] = useState(true);
  const [workspace, setWorkspace] = useState(null);
  const [wsError, setWsError] = useState('');
  const [slugLookup, setSlugLookup] = useState('');
  const [lookupErr, setLookupErr] = useState('');

  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [loggedOutBanner, setLoggedOutBanner] = useState(false);

  const [section, setSection] = useState('fleet');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [settingsSub, setSettingsSub] = useState('eula');
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('np_theme_mode') || 'light');
  const [themeAccent, setThemeAccent] = useState(() => localStorage.getItem('np_theme_accent') || 'indigo');
  const [selectedGroup, setSelectedGroup] = useState('');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [popover, setPopover] = useState(''); // '' | 'theme' | 'account'
  const [cmdOpen, setCmdOpen] = useState(false);

  const [dashData, setDashData] = useState(null);
  const [groups, setGroups] = useState([]);
  const [devices, setDevices] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [appsData, setAppsData] = useState(null);
  const [secData, setSecData] = useState(null);
  const [idpData, setIdpData] = useState(null);
  const [settingsData, setSettingsData] = useState(null);
  const [inboxData, setInboxData] = useState({ messages: [], unreadCount: 0 });
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerInitTab, setDrawerInitTab] = useState('overview');

  useEffect(() => {
    (async () => {
      try {
        const ws = await fetch('/api/public/workspace').then((r) => r.json().then((j) => ({ ok: r.ok, ...j })));
        if (ws.resolved && ws.tenant) setWorkspace(ws.tenant);
        else {
          setWorkspace(null);
          if (ws.error) setWsError(ws.error);
        }

        if (getToken(tokenScope) && ws.resolved) {
          try {
            const me = await apiRequest('/api/auth/me', {}, tokenScope);
            if (me.user?.scope === 'customer' && me.tenant?.slug === ws.tenant.slug) {
              setUser(me.user);
              setTenant(me.tenant);
            } else {
              setToken('', tokenScope);
            }
          } catch {
            setToken('', tokenScope);
          }
        }
      } catch {
        setWsError('Unable to reach workspace resolution endpoint.');
      } finally {
        setWsLoading(false);
      }
    })();
  }, [hostSlug]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    document.documentElement.setAttribute('data-accent', themeAccent);
    localStorage.setItem('np_theme_mode', themeMode);
    localStorage.setItem('np_theme_accent', themeAccent);
  }, [themeMode, themeAccent]);

  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setPopover('');
        setCmdOpen(false);
        setDrawerDetail(null);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function applyTheme(nextMode, nextAccent) {
    setThemeMode(nextMode);
    setThemeAccent(nextAccent);
    if (user) {
      await apiRequest('/api/customer/settings', { method: 'PATCH', body: JSON.stringify({ theme_mode: nextMode, theme_accent: nextAccent }) }, tokenScope).catch(() => {});
    }
  }

  function openSettingsTab(sub) {
    setSettingsSub(sub);
    setSection('settings');
    setPopover('');
  }

  const loadAll = useCallback(async () => {
    if (!user) return;
    const q = new URLSearchParams({ groupId: selectedGroup, platform: platformFilter, status: statusFilter, search });
    const [d, g, dev, j, p, a, s, i, st, ib] = await Promise.all([
      apiRequest('/api/customer/dashboard', {}, tokenScope),
      apiRequest('/api/customer/groups', {}, tokenScope),
      apiRequest(`/api/customer/devices?${q.toString()}`, {}, tokenScope),
      apiRequest('/api/customer/jobs', {}, tokenScope),
      apiRequest('/api/customer/profiles', {}, tokenScope),
      apiRequest('/api/customer/apps', {}, tokenScope),
      apiRequest('/api/customer/security', {}, tokenScope),
      apiRequest('/api/customer/idp', {}, tokenScope),
      apiRequest('/api/customer/settings', {}, tokenScope),
      apiRequest('/api/customer/inbox', {}, tokenScope).catch(() => ({ messages: [], unreadCount: 0 })),
    ]);
    setDashData(d);
    setTenant(d.tenant);
    setGroups(g.groups);
    setDevices(dev.devices);
    setJobs(j.jobs);
    setProfiles(p.profiles);
    setAppsData(a);
    setSecData(s);
    setIdpData(i);
    setSettingsData(st);
    setInboxData(ib);
    if (st?.settings?.theme_mode) setThemeMode(st.settings.theme_mode);
    if (st?.settings?.theme_accent && !localStorage.getItem('np_accent_user')) {
      setThemeAccent('indigo');
    } else if (st?.settings?.theme_accent) {
      setThemeAccent(st.settings.theme_accent);
    }
    if (st?.settings?.language && !localStorage.getItem('np_lang_user')) {
      setLang(st.settings.language);
    }
  }, [user, selectedGroup, platformFilter, statusFilter, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleWorkspaceLookup(e) {
    e.preventDefault();
    setLookupErr('');
    try {
      const res = await fetch('/api/public/lookup-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: slugLookup }),
      }).then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Workspace lookup failed');
        return j;
      });
      window.location.href = res.redirectUrl;
    } catch (err) {
      setLookupErr(err.message);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setLoginErr('');
    try {
      const res = await apiRequest('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, tokenScope);
      setToken(res.token, tokenScope);
      setUser(res.user);
      setTenant(res.tenant);
      setLoggedOutBanner(false);
      setSection('fleet');
    } catch (err) {
      setLoginErr(err.message);
    }
  }

  async function handleLogout() {
    await apiRequest('/api/auth/logout', { method: 'POST' }, tokenScope).catch(() => {});
    setToken('', tokenScope);
    setUser(null);
    setTenant(null);
    setDashData(null);
    setDrawerDetail(null);
    setPopover('');
    setLoggedOutBanner(true);
  }

  async function inspectDevice(id, initTab = 'overview') {
    const res = await apiRequest(`/api/customer/devices/${id}`, {}, tokenScope);
    setDrawerInitTab(initTab);
    setDrawerDetail(res);
  }

  async function reloadInspector() {
    await loadAll();
    if (drawerDetail?.device?.id) {
      const res = await apiRequest(`/api/customer/devices/${drawerDetail.device.id}`, {}, tokenScope);
      setDrawerDetail(res);
    }
  }

  if (wsLoading) {
    return (
      <div className="auth-screen">
        <div className="auth-card-single" style={{ textAlign: 'center', fontWeight: 600 }}>Resolving Workspace...</div>
      </div>
    );
  }

  if (!workspace) {
    return (
      <CustomerAuthScreen
        mode="lookup"
        hostSlug={hostSlug}
        wsError={wsError}
        slugLookup={slugLookup}
        onSlugLookupChange={setSlugLookup}
        lookupErr={lookupErr}
        onLookupSubmit={handleWorkspaceLookup}
      />
    );
  }

  if (!user) {
    return (
      <CustomerAuthScreen
        mode="login"
        hostSlug={hostSlug}
        workspace={workspace}
        email={email}
        onEmailChange={setEmail}
        password={password}
        onPasswordChange={setPassword}
        loginErr={loginErr}
        loggedOut={loggedOutBanner}
        onLoginSubmit={handleLogin}
      />
    );
  }

  const unreadCount = inboxData?.unreadCount || 0;
  const usedSeats = tenant?.license?.device_used ?? devices.length;
  const limitSeats = tenant?.license?.device_limit ?? 50;
  const seatPct = Math.min(100, Math.round((usedSeats / Math.max(1, limitSeats)) * 100));

  const NAV_SECTIONS = [
    {
      label: t('sec.command'),
      items: [
        { id: 'pulse', label: t('nav.pulse'), icon: Activity },
        { id: 'fleet', label: t('nav.fleet'), icon: Laptop },
        { id: 'onboard', label: t('nav.onboard'), icon: Download },
      ],
    },
    {
      label: t('sec.orchestrate'),
      items: [
        { id: 'runbooks', label: t('nav.runbooks'), icon: Terminal },
        { id: 'blueprints', label: t('nav.blueprints'), icon: Sliders },
        { id: 'software', label: t('nav.software'), icon: Package },
      ],
    },
    {
      label: t('sec.defend'),
      items: [
        { id: 'compliance', label: t('nav.compliance'), icon: ShieldCheck },
        { id: 'analytics', label: t('nav.analytics'), icon: BarChart3 },
        { id: 'comms', label: t('nav.comms'), icon: Inbox, badge: unreadCount > 0 ? unreadCount : 0 },
      ],
    },
    {
      label: t('sec.govern'),
      items: [
        { id: 'settings', label: t('nav.workspace'), icon: Settings },
      ],
    },
  ];

  const allNavFlat = NAV_SECTIONS.flatMap((s) => s.items);
  const currentLabel = allNavFlat.find((i) => i.id === section)?.label || t('nav.fleet');
  const initials = String(user.name || user.email || 'NP')
    .split(/\s+/)
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={`np-deck-shell ${railCollapsed ? 'collapsed' : ''}`} onClick={() => popover && setPopover('')}>
      {/* ORIGINAL LEFT GRAPHITE WORKSPACE RAIL */}
      <aside className="np-rail">
        <div className="np-rail-brand">
          <div className="np-rail-logo-box">
            {settingsData?.settings?.use_logo && settingsData?.settings?.logo_data_url ? (
              <img src={settingsData.settings.logo_data_url} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 8 }} />
            ) : 'np'}
          </div>
          {!railCollapsed && (
            <div style={{ minWidth: 0 }}>
              <div className="np-rail-orgname">{tenant?.name || workspace.name}</div>
              <div className="np-rail-slug mono">{workspace.slug}.npsuremdm.io</div>
            </div>
          )}
          <button
            type="button"
            className="np-rail-collapse"
            title={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setRailCollapsed((v) => !v)}
          >
            {railCollapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
          </button>
        </div>

        <nav className="np-rail-nav" aria-label="Workspace navigation">
          {NAV_SECTIONS.map((sec) => (
            <div key={sec.label}>
              {!railCollapsed && <div className="np-rail-section">{sec.label}</div>}
              <div style={{ display: 'grid', gap: 2 }}>
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={railCollapsed ? item.label : undefined}
                      className={`np-rail-btn ${active ? 'active' : ''}`}
                      style={railCollapsed ? { justifyContent: 'center', padding: '9px 0' } : undefined}
                      onClick={() => setSection(item.id)}
                    >
                      <Icon size={16} />
                      {!railCollapsed && (
                        <>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                          {item.badge > 0 && <span className="np-rail-badge">{item.badge}</span>}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {!railCollapsed && (
          <div className="np-rail-foot">
            <div className="np-rail-quota">
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#E2E5F0', fontWeight: 600 }}>
                <span>{tenant?.plan_tier || 'Active'} Plan</span>
                <span className="mono">{usedSeats}/{limitSeats}</span>
              </div>
              <div className="np-rail-qbar"><span style={{ width: `${seatPct}%` }} /></div>
            </div>
          </div>
        )}
      </aside>

      {/* RIGHT MAIN DECK */}
      <div className="np-deck-main">
        {/* SLIM LIGHT COMMAND BAR */}
        <header className="np-cmdbar">
          <div className="np-crumb">
            <span>{workspace.name}</span>
            <span>/</span>
            <strong>{currentLabel}</strong>
          </div>

          <button type="button" className="np-cmd-trigger" onClick={() => setCmdOpen(true)}>
            <Search size={14} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t('top.searchPlaceholder')}</span>
            <span className="np-kbd-chip">⌘K</span>
          </button>

          <div className="np-util-group" onClick={(e) => e.stopPropagation()}>
            <LanguageSwitcher />

            <button
              type="button"
              className="np-icon-pill"
              title={themeMode === 'dark' ? t('top.day') : t('top.night')}
              onClick={() => applyTheme(themeMode === 'dark' ? 'light' : 'dark', themeAccent)}
            >
              {themeMode === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <button
              type="button"
              className="np-icon-pill"
              title={t('top.themes')}
              onClick={() => setPopover(popover === 'theme' ? '' : 'theme')}
            >
              <Palette size={15} />
            </button>

            <button
              type="button"
              className="np-avatar-btn"
              onClick={() => setPopover(popover === 'account' ? '' : 'account')}
            >
              <span className="np-avatar-circle">{initials}</span>
              <span style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</span>
            </button>

            {/* THEME PICKER */}
            {popover === 'theme' && (
              <div className="uem-popover" style={{ width: 256, padding: 12, top: 42, right: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', marginBottom: 8 }}>
                  {t('top.themes')}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
                  <button type="button" className={themeMode === 'light' ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'} onClick={() => applyTheme('light', themeAccent)}>
                    <Sun size={13} /> {t('top.day')}
                  </button>
                  <button type="button" className={themeMode === 'dark' ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'} onClick={() => applyTheme('dark', themeAccent)}>
                    <Moon size={13} /> {t('top.night')}
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {ACCENT_THEMES.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      className={`swatch-card ${themeAccent === sw.id ? 'active' : ''}`}
                      style={{ padding: '7px 5px', flexDirection: 'column', gap: 4, justifyContent: 'center' }}
                      onClick={() => {
                        localStorage.setItem('np_accent_user', '1');
                        applyTheme(themeMode, sw.id);
                      }}
                    >
                      <span className="swatch-dot" style={{ width: 17, height: 17, background: sw.hex }} />
                      <span style={{ fontSize: 10.5, fontWeight: 600 }}>{sw.id[0].toUpperCase() + sw.id.slice(1)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ACCOUNT DROPDOWN */}
            {popover === 'account' && (
              <div className="uem-popover acct-popover" style={{ top: 42, right: 0 }}>
                <div className="acct-header">
                  <div className="acct-grid">
                    <div><div className="acct-lbl">User</div><div className="acct-val">{user.email}</div></div>
                    <div><div className="acct-lbl">{t('top.accountId')}</div><div className="acct-val mono">{tenant?.account_id || '—'}</div></div>
                    <div><div className="acct-lbl">{t('top.plan')}</div><span className="badge badge-blue">{tenant?.plan_tier || 'Standard'}</span></div>
                    <div><div className="acct-lbl">{t('top.language')}</div><div className="acct-val">{lang.toUpperCase()}</div></div>
                  </div>
                </div>
                <div className="acct-links">
                  <button type="button" className="acct-item" onClick={() => openSettingsTab('eula')}><Settings size={14} /> {t('top.settings')}</button>
                  <button type="button" className="acct-item" onClick={() => openSettingsTab('m365')}><Layers size={14} /> {t('top.m365')}</button>
                  <button type="button" className="acct-item" onClick={() => openSettingsTab('npidp')}><KeyRound size={14} /> npIDP Directory</button>
                  <button type="button" className="acct-item" onClick={() => openSettingsTab('security-rbac')}><Users size={14} /> {t('top.usersBilling')}</button>
                  <button type="button" className="acct-item" onClick={() => openSettingsTab('appearance')}><Globe size={14} /> {t('top.appearance')}</button>
                </div>
                <div style={{ borderTop: '1px solid var(--border)', padding: '8px 12px' }}>
                  <button type="button" className="acct-item" style={{ width: '100%', fontWeight: 700 }} onClick={handleLogout}>
                    <LogOut size={14} /> {t('top.logout')}
                  </button>
                </div>
                <div className="acct-foot">
                  <div>npsuremdm v5.1 • Command Deck</div>
                  <div>© 2026 npsuremdm</div>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* WORKSPACE CONTENT */}
        <main className="np-deck-content">
          {section === 'fleet' && (
            <CustomerHomeView
              groups={groups}
              devices={devices}
              selectedGroup={selectedGroup}
              onSelectGroup={setSelectedGroup}
              platformFilter={platformFilter}
              onPlatformChange={setPlatformFilter}
              statusFilter={statusFilter}
              onStatusChange={setStatusFilter}
              search={search}
              onSearchChange={setSearch}
              onInspectDevice={inspectDevice}
              onRefresh={loadAll}
              onApplyQuick={() => setSection('runbooks')}
            />
          )}

          {section === 'pulse' && (
            <CustomerDashboardHub
              data={dashData}
              onInspectDevice={inspectDevice}
              onNavigate={(sec) => {
                if (sec === 'devices' || sec === 'home') setSection('fleet');
                else if (sec === 'enrollment') setSection('onboard');
                else if (sec === 'jobs') setSection('runbooks');
                else if (sec === 'profiles') setSection('blueprints');
                else setSection(sec);
              }}
              onQuickSync={async (id) => {
                await apiRequest(`/api/customer/devices/${id}/actions`, { method: 'POST', body: JSON.stringify({ action: 'sync' }) }, tokenScope);
                await loadAll();
              }}
            />
          )}

          {section === 'onboard' && <EnrollmentView tenant={tenant} groups={groups} onEnrolled={loadAll} />}
          {section === 'runbooks' && <CustomerJobsView jobs={jobs} onRefresh={loadAll} />}
          {section === 'blueprints' && <CustomerProfilesView profiles={profiles} onRefresh={loadAll} />}
          {section === 'software' && <div style={{ padding: '20px 24px' }}><CustomerAppsFilesView appsData={appsData} onRefresh={loadAll} /></div>}
          {section === 'compliance' && <div style={{ padding: '20px 24px' }}><CustomerSecurityView secData={secData} onRefresh={loadAll} /></div>}
          {section === 'analytics' && <div style={{ padding: '20px 24px' }}><CustomerReportsView /></div>}
          {section === 'comms' && <CustomerInboxView messages={inboxData?.messages || []} onRefresh={loadAll} />}
          {section === 'settings' && (
            <AccountSettingsSuite
              initialTab={settingsSub}
              tenant={tenant}
              groups={groups}
              settingsData={settingsData}
              idpData={idpData}
              themeMode={themeMode}
              themeAccent={themeAccent}
              onChangeTheme={(m, a) => {
                localStorage.setItem('np_accent_user', '1');
                applyTheme(m, a);
              }}
              onRefresh={loadAll}
            />
          )}
        </main>
      </div>

      {/* SLIDE-OVER ENDPOINT INSPECTOR */}
      {drawerDetail && (
        <CustomerDeviceDrawer
          detail={drawerDetail}
          initialTab={drawerInitTab}
          onClose={() => setDrawerDetail(null)}
          onUpdated={reloadInspector}
        />
      )}

      {/* GLOBAL COMMAND PALETTE (⌘K) */}
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        navItems={allNavFlat}
        devices={devices}
        onSelectNav={setSection}
        onInspectDevice={(id) => inspectDevice(id, 'overview')}
        onToggleTheme={() => applyTheme(themeMode === 'dark' ? 'light' : 'dark', themeAccent)}
        themeMode={themeMode}
      />
    </div>
  );
}

export function CustomerPortal({ hostSlug = '' }) {
  function persistLang(nextLang) {
    const tok = getToken('customer');
    if (!tok) return;
    apiRequest('/api/customer/settings', { method: 'PATCH', body: JSON.stringify({ language: nextLang }) }, 'customer').catch(() => {});
  }
  return (
    <LanguageProvider onLangPersist={persistLang}>
      <CustomerPortalInner hostSlug={hostSlug} />
    </LanguageProvider>
  );
}
