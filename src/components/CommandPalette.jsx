import React, { useEffect, useRef, useState } from 'react';
import { Search, Laptop, ArrowRight, Globe, Sun, Moon } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.jsx';

export function CommandPalette({ open, onClose, navItems = [], devices = [], onSelectNav, onInspectDevice, onToggleTheme, themeMode }) {
  const { t, languages, setLang, lang } = useI18n();
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedNav = navItems.filter((n) => !q || n.label.toLowerCase().includes(q) || n.id.includes(q));
  const matchedDevs = devices
    .filter((d) => !q || d.hostname.toLowerCase().includes(q) || (d.user_email || '').toLowerCase().includes(q))
    .slice(0, 5);
  const matchedLangs = q
    ? languages.filter((l) => l.label.toLowerCase().includes(q) || l.native.toLowerCase().includes(q))
    : languages.slice(0, 4);

  return (
    <div className="modal-backdrop" style={{ alignItems: 'flex-start', paddingTop: '11vh' }} onClick={onClose}>
      <div className="np-cmd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="np-cmd-input-row">
          <Search size={16} color="var(--ink-muted)" />
          <input
            ref={inputRef}
            className="np-cmd-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('top.searchPlaceholder')}
          />
          <button type="button" className="np-kbd-chip" onClick={onClose}>ESC</button>
        </div>

        <div className="np-cmd-body">
          {matchedNav.length > 0 && (
            <div className="np-cmd-group">
              <div className="np-cmd-label">Modules</div>
              {matchedNav.map((n) => {
                const Icon = n.icon;
                return (
                  <button
                    key={n.id}
                    type="button"
                    className="np-cmd-row"
                    onClick={() => {
                      onSelectNav(n.id);
                      onClose();
                    }}
                  >
                    <Icon size={15} color="var(--brand)" />
                    <span style={{ fontWeight: 600 }}>{n.label}</span>
                    <ArrowRight size={13} color="var(--ink-muted)" style={{ marginLeft: 'auto' }} />
                  </button>
                );
              })}
            </div>
          )}

          {matchedDevs.length > 0 && (
            <div className="np-cmd-group">
              <div className="np-cmd-label">Endpoints</div>
              {matchedDevs.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="np-cmd-row"
                  onClick={() => {
                    onInspectDevice(d.id);
                    onClose();
                  }}
                >
                  <Laptop size={15} color="var(--ink-muted)" />
                  <span style={{ fontWeight: 600 }}>{d.hostname}</span>
                  <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{d.user_email}</span>
                  <span className={`np-pill-dot ${d.agent_online ? 'ok' : 'off'}`} style={{ marginLeft: 'auto' }}>
                    {d.agent_online ? 'Online' : 'Offline'}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="np-cmd-group">
            <div className="np-cmd-label">Quick Actions &amp; Language</div>
            <button type="button" className="np-cmd-row" onClick={() => { onToggleTheme(); onClose(); }}>
              {themeMode === 'dark' ? <Sun size={15} color="#F59E0B" /> : <Moon size={15} color="var(--brand)" />}
              <span style={{ fontWeight: 600 }}>Switch to {themeMode === 'dark' ? 'Day Mode' : 'Night Mode'}</span>
            </button>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '6px 10px' }}>
              {matchedLangs.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`np-lang-chip ${lang === l.code ? 'active' : ''}`}
                  onClick={() => { setLang(l.code); onClose(); }}
                >
                  <Globe size={11} /> {l.native}
                </button>
              ))}
            </div>
          </div>

          {!matchedNav.length && !matchedDevs.length && !matchedLangs.length && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-muted)', fontSize: 13 }}>
              {t('cmd.noResults')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
