import React, { useMemo, useRef } from 'react';
import { Download, Printer, Maximize2, Share2 } from 'lucide-react';

function hashBit(seed, r, c) {
  let h = (seed ^ (r * 374761393) ^ (c * 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) & 1;
}

function isFinder(r, c, n) {
  const inBox = (br, bc) => {
    const dr = r - br;
    const dc = c - bc;
    if (dr < 0 || dr > 6 || dc < 0 || dc > 6) return null;
    if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return 1;
    if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return 1;
    return 0;
  };
  const a = inBox(0, 0);
  if (a !== null) return a;
  const b = inBox(0, n - 7);
  if (b !== null) return b;
  const d = inBox(n - 7, 0);
  if (d !== null) return d;
  // quiet separators
  if ((r === 7 && c <= 7) || (c === 7 && r <= 7)) return 0;
  if ((r === 7 && c >= n - 8) || (c === n - 8 && r <= 7)) return 0;
  if ((r === n - 8 && c <= 7) || (c === 7 && r >= n - 8)) return 0;
  return null;
}

export function QrCodeCard({ name, targetGroup, payloadText, onShare, onFullscreen }) {
  const svgRef = useRef(null);
  const size = 25;

  const matrix = useMemo(() => {
    let seed = 2166136261;
    for (let i = 0; i < payloadText.length; i += 1) {
      seed ^= payloadText.charCodeAt(i);
      seed = Math.imul(seed, 16777619) >>> 0;
    }
    const rows = [];
    for (let r = 0; r < size; r += 1) {
      const row = [];
      for (let c = 0; c < size; c += 1) {
        const f = isFinder(r, c, size);
        if (f !== null) row.push(f);
        else if (r === 6 || c === 6) row.push((r + c) % 2 === 0 ? 1 : 0);
        else row.push(hashBit(seed, r, c));
      }
      rows.push(row);
    }
    return rows;
  }, [payloadText]);

  function downloadSvg() {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `npsuremdm-qr-${(name || 'enroll').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0F172A', marginBottom: 2 }}>
          Name : <span style={{ fontWeight: 700 }}>{name}</span>
        </div>
        <div style={{ fontSize: 12, color: '#475569', marginBottom: 10 }}>
          Target Group : <strong style={{ color: '#0F172A' }}>{targetGroup}</strong>
        </div>
        <div style={{ display: 'inline-block', padding: 10, background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 4 }}>
          <svg
            ref={svgRef}
            width="168"
            height="168"
            viewBox={`0 0 ${size + 2} ${size + 2}`}
            xmlns="http://www.w3.org/2000/svg"
            shapeRendering="crispEdges"
            aria-label="Enrollment payload QR preview"
          >
            <rect width={size + 2} height={size + 2} fill="#FFFFFF" />
            {matrix.map((row, r) =>
              row.map((cell, c) =>
                cell ? <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width="1" height="1" fill="#0F172A" /> : null
              )
            )}
          </svg>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 152 }}>
        <button className="btn-outline-teal" onClick={downloadSvg}>
          <Download size={13} /> Download QR
        </button>
        <button className="btn-outline-teal" onClick={() => window.print()}>
          <Printer size={13} /> Print QR
        </button>
        <button className="btn-outline-teal" onClick={onFullscreen}>
          <Maximize2 size={13} /> Full Screen
        </button>
        <button className="btn-outline-teal" onClick={onShare}>
          <Share2 size={13} /> Share QR / JSON
        </button>
      </div>
    </div>
  );
}
