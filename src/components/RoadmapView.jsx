import React from 'react';
import { Layers, CheckCircle2, Clock } from 'lucide-react';

const PHASE_SPECS = {
  phase2: {
    phase: 'Phase 2',
    title: 'Automation Studio & OS Patch Rings',
    summary: 'Execute scripts, composite workflows, and controlled OS patch rings across Windows, macOS, and Linux.',
    deliverables: [
      'PowerShell / Bash / Zsh Script Studio with SYSTEM vs Active User execution context',
      'Composite Multi-Step Pipelines (Profile -> Delay -> Script -> Reboot)',
      'Live Split-Channel Deployment Console (-Agent vs -MDM progress tracking)',
      'OS Update Rings & Maintenance Window scheduling',
    ],
  },
  phase3: {
    phase: 'Phase 3',
    title: 'Policy Studio & Enrollment Hub',
    summary: 'Visual policy builder with channel tagging and clean Dual-Enrollment orchestration.',
    deliverables: [
      'Channel-Tagged Policy Builder (every toggle clearly marked Agent vs OS MDM CSP)',
      'Profile Revision History & JSON/Setting Diff viewer (v1 -> vN)',
      'QR / Provisioning / Apple ADE / Windows Dual-Enrollment Onboarding Hub',
      'Built-in Orphaned MDM GUID Cleaner & Re-Enrollment Pre-Check',
    ],
  },
  phase4: {
    phase: 'Phase 4',
    title: 'npIDP Identity, App Catalog & Content Vault',
    summary: 'Built-in Identity Provider SSO, cross-platform enterprise app deployment, and secure file sync.',
    deliverables: [
      'npIDP: Domain Verification, SAML 2.0 / OIDC Apps, OS Login & MFA Enforcement',
      'Enterprise App Catalog (Windows MSI/EXE, macOS PKG/DMG, Android Play, iOS VPP)',
      'Content Vault for script payloads, branding assets, and device file distribution',
    ],
  },
  phase5: {
    phase: 'Phase 5',
    title: 'Zero-Trust Security, CVE Explorer, Reports & RBAC',
    summary: 'Executive governance, vulnerability correlation, automated compliance remediation, and tenant RBAC.',
    deliverables: [
      'CVE Vulnerability Explorer mapped to exact OS build versions across the fleet',
      'Automated Compliance Rules (BitLocker, Defender, Firewall, USB Read-Only)',
      'On-Demand & Scheduled CSV/JSON Report Builder',
      'Admin RBAC Roles, Mandatory 2FA Enforcement & API Key Management',
    ],
  },
};

export function RoadmapView({ phaseKey }) {
  const spec = PHASE_SPECS[phaseKey] || PHASE_SPECS.phase2;

  return (
    <div className="card" style={{ maxWidth: 820 }}>
      <div className="badge badge-indigo" style={{ marginBottom: 12 }}>
        <Clock size={12} /> {spec.phase} Blueprint — Ready to Build Next
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 8 }}>
        {spec.title}
      </div>
      <div style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: 22 }}>
        {spec.summary}
      </div>

      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 10 }}>
        PLANNED CAPABILITIES FOR {spec.phase.toUpperCase()}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {spec.deliverables.map((item, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '11px 14px',
              borderRadius: 12,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              fontSize: 13.5,
            }}
          >
            <CheckCircle2 size={16} color="#06b6d4" style={{ flexShrink: 0 }} />
            <span>{item}</span>
          </div>
        ))}
      </div>

      <div
        style={{
          marginTop: 20,
          padding: 14,
          borderRadius: 12,
          border: '1px dashed var(--border-strong)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          fontSize: 12.5,
          color: 'var(--text-secondary)',
        }}
      >
        <Layers size={16} color="#818cf8" />
        <span>
          Phase 1 (Core Auth, SQLite Telemetry, Command Center &amp; Dual-Channel Fleet Inspector) is live now. Tell me when you want to build <strong>{spec.phase}</strong>!
        </span>
      </div>
    </div>
  );
}
