import React, { useEffect, useRef, useState } from 'react';
import { Globe, Check, ChevronDown } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.jsx';

export function LanguageSwitcher({ compact = false, onDark = false }) {
  const { lang, setLang, languages, currentLang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onDoc(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`np-lang-btn ${onDark ? 'on-dark' : ''}`}
        title="Switch Language / Bhasha"
      >
        <Globe size={14} />
        <span>{compact ? currentLang.short : currentLang.native}</span>
        <ChevronDown size={12} />
      </button>

      {open && (
        <div className="np-lang-menu">
          <div className="np-lang-menu-hdr">Language / भाषा / Bhasha</div>
          <div className="np-lang-list">
            {languages.map((l) => {
              const active = l.code === lang;
              return (
                <button
                  key={l.code}
                  type="button"
                  className={`np-lang-item ${active ? 'active' : ''}`}
                  onClick={() => {
                    setLang(l.code);
                    setOpen(false);
                  }}
                >
                  <span className="np-lang-short">{l.short}</span>
                  <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.2 }}>
                    <span style={{ fontWeight: active ? 700 : 600, fontSize: 12.5 }}>{l.native}</span>
                    <span style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>{l.label} • {l.region}</span>
                  </span>
                  {active && <Check size={14} color="var(--brand)" style={{ marginLeft: 'auto' }} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
