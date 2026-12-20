import React, { createContext, useContext, useEffect, useState } from 'react';
import { LANGUAGES, TRANSLATIONS } from './translations.js';

const LanguageContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (k, fallback) => fallback || k,
  languages: LANGUAGES,
  currentLang: LANGUAGES[0],
});

export function LanguageProvider({ children, initialLang = null, onLangPersist = null }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem('np_lang');
    if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
    if (initialLang && LANGUAGES.some((l) => l.code === initialLang)) return initialLang;
    return 'en';
  });

  useEffect(() => {
    if (initialLang && LANGUAGES.some((l) => l.code === initialLang) && !localStorage.getItem('np_lang_user')) {
      setLangState(initialLang);
    }
  }, [initialLang]);

  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
    localStorage.setItem('np_lang', lang);
  }, [lang]);

  function setLang(next) {
    if (!LANGUAGES.some((l) => l.code === next)) return;
    localStorage.setItem('np_lang_user', '1');
    setLangState(next);
    if (onLangPersist) onLangPersist(next);
  }

  function t(key, fallback = '') {
    return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? fallback ?? key;
  }

  const currentLang = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, languages: LANGUAGES, currentLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useI18n() {
  return useContext(LanguageContext);
}
