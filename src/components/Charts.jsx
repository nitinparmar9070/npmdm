import React from 'react';

export function DonutChart({ segments, centerValue, centerLabel }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = 42;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
      <svg width="116" height="116" viewBox="0 0 116 116">
        <circle cx="58" cy="58" r={r} fill="none" stroke="#E2E8F0" strokeWidth="14" />
        {segments.map((seg, i) => {
          const dash = (seg.value / total) * circ;
          const curOffset = offset;
          offset += dash;
          if (!seg.value) return null;
          return (
            <circle
              key={i}
              cx="58"
              cy="58"
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth="14"
              strokeDasharray={`${dash} ${circ - dash}`}
              strokeDashoffset={-curOffset}
              transform="rotate(-90 58 58)"
            />
          );
        })}
        <text x="58" y="55" textAnchor="middle" fontSize="18" fontWeight="800" fill="#0F172A">
          {centerValue}
        </text>
        <text x="58" y="71" textAnchor="middle" fontSize="10" fontWeight="600" fill="#64748B">
          {centerLabel}
        </text>
      </svg>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 140 }}>
        {segments.map((seg, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#334155', fontWeight: 500 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: seg.color }} />
              {seg.label}
            </span>
            <strong className="mono">{seg.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
