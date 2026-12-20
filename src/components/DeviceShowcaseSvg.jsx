import React from 'react';

/**
 * Original vector illustration depicting unified multi-endpoint management
 * (desktop monitor, laptop, tablet, phone, rugged scanner, and IoT edge node).
 */
export function DeviceShowcaseSvg() {
  return (
    <svg
      viewBox="0 0 560 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', maxWidth: 480, height: 'auto', display: 'block', margin: '0 auto' }}
      aria-label="Unified endpoint fleet illustration"
    >
      {/* Subtle architectural grid backdrop */}
      <circle cx="280" cy="112" r="96" fill="#F1F5F9" />
      <circle cx="280" cy="112" r="118" stroke="#E2E8F0" strokeDasharray="4 5" strokeWidth="1.2" />

      {/* Telemetry connector lines */}
      <path d="M126 142 C 150 96, 175 90, 198 92" stroke="#0D9488" strokeWidth="1.4" strokeDasharray="4 4" opacity="0.65" />
      <path d="M362 92 C 392 84, 418 96, 434 128" stroke="#1D4ED8" strokeWidth="1.4" strokeDasharray="4 4" opacity="0.65" />
      <path d="M210 158 C 185 170, 165 172, 152 172" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.55" />

      {/* Floating gear accent (top-left) */}
      <g transform="translate(154, 42)" opacity="0.5">
        <circle cx="14" cy="14" r="11" stroke="#94A3B8" strokeWidth="2.5" strokeDasharray="4 3" />
        <circle cx="14" cy="14" r="4.5" stroke="#94A3B8" strokeWidth="2" />
      </g>

      {/* Floating cloud/sync node (top-right) */}
      <g transform="translate(392, 34)">
        <rect x="0" y="0" width="54" height="32" rx="16" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
        <circle cx="18" cy="16" r="4" fill="#0D9488" />
        <path d="M26 16H41" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Main Desktop Display */}
      <g transform="translate(178, 36)">
        <rect x="0" y="0" width="194" height="122" rx="10" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.4" />
        <rect x="8" y="8" width="178" height="94" rx="5" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1.2" />
        {/* Inner UEM console mockup inside monitor */}
        <rect x="16" y="16" width="162" height="12" rx="3" fill="#0F172A" />
        <circle cx="24" cy="22" r="2.2" fill="#0D9488" />
        <rect x="31" y="20" width="38" height="4" rx="2" fill="#64748B" />
        <rect x="150" y="19.5" width="20" height="5" rx="2.5" fill="#1D4ED8" />

        {/* 3 mini telemetry cards */}
        <rect x="16" y="34" width="50" height="24" rx="4" fill="#FFFFFF" stroke="#E2E8F0" />
        <rect x="22" y="40" width="24" height="3.5" rx="1.5" fill="#94A3B8" />
        <rect x="22" y="47" width="18" height="5" rx="2" fill="#0D9488" />

        <rect x="72" y="34" width="50" height="24" rx="4" fill="#FFFFFF" stroke="#E2E8F0" />
        <rect x="78" y="40" width="26" height="3.5" rx="1.5" fill="#94A3B8" />
        <rect x="78" y="47" width="20" height="5" rx="2" fill="#1D4ED8" />

        <rect x="128" y="34" width="50" height="24" rx="4" fill="#FFFFFF" stroke="#E2E8F0" />
        <rect x="134" y="40" width="24" height="3.5" rx="1.5" fill="#94A3B8" />
        <rect x="134" y="47" width="16" height="5" rx="2" fill="#059669" />

        {/* Shield check + rows */}
        <rect x="16" y="64" width="162" height="30" rx="4" fill="#FFFFFF" stroke="#E2E8F0" />
        <path d="M33 70L41 73V79C41 83.2 37.8 86.4 33 88C28.2 86.4 25 83.2 25 79V73L33 70Z" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
        <path d="M29.8 78.8L32.1 81.1L36.5 76.4" stroke="#059669" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="49" y="73" width="66" height="4" rx="2" fill="#334155" />
        <rect x="49" y="81" width="92" height="3.5" rx="1.5" fill="#CBD5E1" />
        <rect x="150" y="75" width="20" height="8" rx="4" fill="#DBEAFE" />

        {/* Monitor stand */}
        <rect x="82" y="122" width="30" height="18" fill="#E2E8F0" stroke="#0F172A" strokeWidth="2" />
        <path d="M62 140H132" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
      </g>

      {/* Left Tablet */}
      <g transform="translate(86, 108)">
        <rect x="0" y="0" width="76" height="88" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
        <rect x="7" y="10" width="62" height="62" rx="3" fill="#F0FDFA" stroke="#99F6E4" strokeWidth="1.2" />
        <path d="M38 24L49 28.5V37.5C49 44.5 44.2 50 38 52.5C31.8 50 27 44.5 27 37.5V28.5L38 24Z" fill="#0D9488" />
        <path d="M33.5 38.2L36.8 41.5L43 34.8" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="38" cy="80" r="2.8" fill="#CBD5E1" />
      </g>

      {/* Left Smartphone overlapping tablet */}
      <g transform="translate(56, 134)">
        <rect x="0" y="0" width="38" height="62" rx="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.1" />
        <rect x="4" y="8" width="30" height="44" rx="2.5" fill="#EFF6FF" />
        <rect x="9" y="16" width="20" height="4" rx="2" fill="#1D4ED8" />
        <rect x="9" y="24" width="15" height="3.5" rx="1.5" fill="#93C5FD" />
        <rect x="9" y="32" width="18" height="3.5" rx="1.5" fill="#93C5FD" />
        <circle cx="19" cy="56.5" r="2" fill="#CBD5E1" />
      </g>

      {/* Right Laptop */}
      <g transform="translate(328, 108)">
        <rect x="10" y="0" width="124" height="80" rx="7" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
        <rect x="17" y="7" width="110" height="66" rx="3" fill="#F8FAFC" stroke="#E2E8F0" />
        {/* Laptop monogram N/M mark */}
        <rect x="54" y="22" width="36" height="36" rx="8" fill="#0F172A" />
        <path d="M62 49V31L72 41L82 31V49" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="69.5" y="26.5" width="5" height="5" rx="1.2" fill="#0D9488" />
        {/* Laptop base */}
        <path d="M0 80H144L138 88H6L0 80Z" fill="#E2E8F0" stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" />
      </g>

      {/* Right Handheld / IoT Edge */}
      <g transform="translate(466, 128)">
        <rect x="0" y="0" width="36" height="68" rx="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
        <rect x="5" y="8" width="26" height="22" rx="2" fill="#ECFDF5" stroke="#A7F3D0" />
        <circle cx="18" cy="19" r="5" fill="#059669" />
        <rect x="8" y="38" width="6" height="5" rx="1" fill="#CBD5E1" />
        <rect x="15.5" y="38" width="6" height="5" rx="1" fill="#CBD5E1" />
        <rect x="23" y="38" width="6" height="5" rx="1" fill="#CBD5E1" />
        <rect x="8" y="47" width="6" height="5" rx="1" fill="#CBD5E1" />
        <rect x="15.5" y="47" width="6" height="5" rx="1" fill="#CBD5E1" />
        <rect x="23" y="47" width="6" height="5" rx="1" fill="#CBD5E1" />
        <rect x="11" y="56" width="14" height="5" rx="2" fill="#0F172A" />
      </g>

      {/* Baseline ground rule */}
      <path d="M36 196H524" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
