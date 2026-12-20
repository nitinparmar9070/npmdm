import React, { useState } from 'react';
import {
  ShieldCheck,
  Activity,
  Cpu,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.jsx';
import { LanguageSwitcher } from './LanguageSwitcher.jsx';

export function CustomerAuthScreen({
  mode, // 'lookup' | 'login'
  hostSlug = '',
  workspace = null,
  wsError = '',
  slugLookup = '',
  onSlugLookupChange,
  lookupErr = '',
  onLookupSubmit,
  email = '',
  onEmailChange,
  password = '',
  onPasswordChange,
  loginErr = '',
  loggedOut = false,
  onLoginSubmit,
}) {
  const { t } = useI18n();
  const [showPw, setShowPw] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState(null);
  const [forgotBusy, setForgotBusy] = useState(false);

  async function submitForgot(e) {
    e.preventDefault();
    setForgotBusy(true);
    setForgotStatus(null);
    try {
      const res = await fetch('/api/public/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Could not process request.');
      setForgotStatus({ kind: 'ok', text: j.message || 'If the account exists, reset instructions were logged for your workspace admin.' });
    } catch (err) {
      setForgotStatus({ kind: 'err', text: err.message });
    } finally {
      setForgotBusy(false);
    }
  }

  return (
    <div className="np-auth-grid">
      {/* LEFT: Original Deep Obsidian/Indigo Architecture Panel (ZERO SureMDM resemblance) */}
      <section className="np-auth-hero">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
              <div className="np-rail-logo-box" style={{ width: 38, height: 38, fontSize: 14 }}>np</div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.025em', color: '#FFFFFF' }}>npsuremdm</div>
                <div style={{ fontSize: 10.5, letterSpacing: '0.09em', textTransform: 'uppercase', color: '#8F98B8' }}>
                  Endpoint Command Deck
                </div>
              </div>
            </div>
            <LanguageSwitcher onDark />
          </div>

          <h1 className="np-auth-hero-title">{t('auth.heroTitle')}</h1>
          <p className="np-auth-hero-sub">{t('auth.heroSub')}</p>

          <div className="np-auth-features">
            {[
              { icon: ShieldCheck, title: t('auth.feat1Title'), sub: t('auth.feat1Sub') },
              { icon: Activity, title: t('auth.feat2Title'), sub: t('auth.feat2Sub') },
              { icon: Cpu, title: t('auth.feat3Title'), sub: t('auth.feat3Sub') },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="np-auth-feature">
                  <span style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(99, 102, 241, 0.22)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: '#A5B4FC' }}>
                    <Icon size={16} />
                  </span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: '#FFFFFF' }}>{f.title}</div>
                    <div style={{ fontSize: 12, color: '#9CA6C2', marginTop: 2 }}>{f.sub}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11.5, color: '#7D87A6', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 14 }}>
          <span>© 2026 npsuremdm • Built in India</span>
          <span>English • Hinglish • 9 Indian Languages</span>
        </div>
      </section>

      {/* RIGHT: Clean Asymmetric Porcelain Form Card */}
      <aside className="np-auth-pane">
        <div className="np-auth-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 28, height: 28, borderRadius: 7, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <Lock size={14} />
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ink-muted)' }}>
                {mode === 'lookup' ? 'Organization Access' : `${workspace?.slug || 'tenant'}.npsuremdm.io`}
              </span>
            </div>
            <LanguageSwitcher compact />
          </div>

          {mode === 'lookup' ? (
            <>
              <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800, letterSpacing: '-0.025em' }}>
                {hostSlug ? 'Workspace Not Found' : t('auth.lookupTitle')}
              </h2>
              <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                {hostSlug
                  ? `Workspace "${hostSlug}" could not be resolved. Enter a valid organization ID.`
                  : t('auth.lookupSub')}
              </p>

              {(wsError || lookupErr) && (
                <div className="diag-box critical" style={{ marginBottom: 14 }}>{lookupErr || wsError}</div>
              )}

              <form onSubmit={onLookupSubmit} style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', border: '1px solid var(--border-strong)', borderRadius: 9, overflow: 'hidden', background: 'var(--surface)' }}>
                  <input
                    className="mono"
                    style={{ flex: 1, height: 42, border: 0, outline: 'none', padding: '0 12px', background: 'transparent', color: 'var(--ink)' }}
                    placeholder="company-slug"
                    value={slugLookup}
                    onChange={(e) => onSlugLookupChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    required
                  />
                  <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', padding: '0 12px', background: 'var(--surface-subtle)', borderLeft: '1px solid var(--border)', color: 'var(--ink-muted)', fontSize: 12 }}>
                    .npsuremdm.io
                  </span>
                </div>
                <button className="btn-cobalt" style={{ height: 42, justifyContent: 'center', borderRadius: 9, fontSize: 13.5 }} type="submit">
                  {t('auth.continue')} <ArrowRight size={15} />
                </button>
              </form>
            </>
          ) : forgotMode ? (
            <>
              <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800, letterSpacing: '-0.025em' }}>
                {t('auth.resetTitle')}
              </h2>
              <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--ink-muted)' }}>{workspace?.name}</p>

              {forgotStatus && (
                <div className="diag-box" style={{ marginBottom: 14, background: forgotStatus.kind === 'err' ? 'var(--danger-soft)' : 'var(--ok-soft)', borderColor: forgotStatus.kind === 'err' ? '#FECACA' : '#A7F3D0', color: forgotStatus.kind === 'err' ? '#991B1B' : '#065F46' }}>
                  {forgotStatus.kind === 'ok' && <CheckCircle2 size={14} style={{ verticalAlign: -2, marginRight: 6 }} />}
                  {forgotStatus.text}
                </div>
              )}

              <form onSubmit={submitForgot} style={{ display: 'grid', gap: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>{t('auth.email')}</label>
                  <input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required placeholder="name@company.com" />
                </div>
                <button className="btn-cobalt" style={{ height: 42, justifyContent: 'center', borderRadius: 9 }} type="submit" disabled={forgotBusy}>
                  {forgotBusy ? '...' : t('auth.resetBtn')}
                </button>
                <button type="button" className="btn-ghost" style={{ justifyContent: 'center' }} onClick={() => { setForgotMode(false); setForgotStatus(null); }}>
                  <ArrowLeft size={14} /> {t('auth.backSignIn')}
                </button>
              </form>
            </>
          ) : (
            <>
              <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800, letterSpacing: '-0.025em' }}>
                {t('auth.title')}
              </h2>
              <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--ink-muted)' }}>
                {workspace?.name}
              </p>

              {loggedOut && !loginErr && (
                <div className="diag-box" style={{ marginBottom: 14, background: 'var(--ok-soft)', borderColor: '#A7F3D0', color: '#065F46' }}>
                  <CheckCircle2 size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
                  {t('auth.signedOut')}
                </div>
              )}

              {loginErr && <div className="diag-box critical" style={{ marginBottom: 14 }}>{loginErr}</div>}

              <form onSubmit={onLoginSubmit} style={{ display: 'grid', gap: 13 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>{t('auth.email')}</label>
                  <input
                    type="email"
                    placeholder="it@company.com"
                    value={email}
                    onChange={(e) => onEmailChange(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>

                <div className="field" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <label style={{ margin: 0 }}>{t('auth.password')}</label>
                    <button type="button" className="btn-link-teal" style={{ fontSize: 11.5 }} onClick={() => { setForgotEmail(email); setForgotMode(true); }}>
                      {t('auth.forgot')}
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', overflow: 'hidden' }}>
                    <input
                      style={{ flex: 1, height: 40, border: 0, outline: 'none', padding: '0 12px', background: 'transparent', color: 'var(--ink)' }}
                      type={showPw ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => onPasswordChange(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      style={{ width: 38, height: 40, border: 0, background: 'transparent', color: 'var(--ink-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                    >
                      {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <button className="btn-cobalt" style={{ height: 42, justifyContent: 'center', borderRadius: 9, fontSize: 13.5, marginTop: 4 }} type="submit">
                  {t('auth.signIn')} <ArrowRight size={15} />
                </button>
              </form>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
