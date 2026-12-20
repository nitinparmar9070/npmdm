import React from 'react';

export function NpLogo({ size = 28, variant = 'customer', subtitle = 'UNIFIED ENDPOINT PLATFORM' }) {
  const isDarkBg = variant === 'dark' || variant === 'rail-admin';
  const accent = variant === 'admin' || variant === 'dark' ? '#6366F1' : '#2563EB';
  const inkColor = isDarkBg ? '#FAFAFA' : '#09090B';
  const subColor = isDarkBg ? '#A1A1AA' : '#71717A';

  return (
    <div className="np-brand">
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className="np-brand-mark" aria-label="npsuremdm mark">
        <rect x="1.5" y="1.5" width="29" height="29" rx="6" fill={isDarkBg ? '#18181B' : '#09090B'} stroke={isDarkBg ? '#3F3F46' : '#09090B'} strokeWidth="1.2" />
        <path d="M9 22V10L16 17L23 10V22" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="14.5" y="7" width="3" height="3" rx="0.8" fill={accent} />
      </svg>
      <div>
        <div className="np-wordmark" style={{ color: inkColor }}>
          <span style={{ color: accent }}>np</span>suremdm
        </div>
        {subtitle && (
          <div className="np-wordmark-sub" style={{ color: subColor }}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
