import React, { useMemo, useState } from 'react';
import {
  X,
  Search,
  Star,
  Terminal,
  Package,
  GitBranch,
  Bell,
  ArrowUpCircle,
  MessageSquare,
  Shield,
  HardDrive,
  Wifi,
  Lock,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Clock,
  ChevronLeft,
  CheckCircle2,
  Play,
  Copy,
} from 'lucide-react';
import { JOB_TYPES_BY_PLATFORM } from '../data/catalog.js';

const SCRIPT_LIBRARY = [
  {
    category: 'Security & BitLocker',
    items: [
      {
        title: 'Check BitLocker Protection Status',
        lang: 'PowerShell',
        code: 'Get-BitLockerVolume | Select-Object MountPoint, ProtectionStatus, EncryptionPercentage, KeyProtector',
      },
      {
        title: 'Run Microsoft Defender Quick Scan',
        lang: 'PowerShell',
        code: 'Start-MpScan -ScanType QuickScan\nGet-MpComputerStatus | Select-Object AntivirusEnabled, RealTimeProtectionEnabled, QuickScanEndTime',
      },
    ],
  },
  {
    category: 'USB & Data Protection',
    items: [
      {
        title: 'Set USB Storage Read-Only',
        lang: 'PowerShell',
        code: 'New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\StorageDevicePolicies" -Force | Out-Null\nSet-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\StorageDevicePolicies" -Name "WriteProtect" -Type DWord -Value 1',
      },
      {
        title: 'Re-Enable USB Storage Writes',
        lang: 'PowerShell',
        code: 'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\StorageDevicePolicies" -Name "WriteProtect" -Type DWord -Value 0',
      },
    ],
  },
  {
    category: 'Diagnostics & MDM Health',
    items: [
      {
        title: 'Audit Windows MDM Enrollment GUIDs',
        lang: 'PowerShell',
        code: 'Get-ChildItem "HKLM:\\SOFTWARE\\Microsoft\\Enrollments" | ForEach-Object {\n  $p = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue\n  if ($p.ProviderID -eq "MDMServer") { [PSCustomObject]@{ GUID=$_.PSChildName; State=$p.EnrollmentState; UPN=$p.UPN } }\n} | Format-Table -AutoSize',
      },
      {
        title: 'Clear Temporary Windows Cache',
        lang: 'PowerShell',
        code: 'Remove-Item "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue\nWrite-Output "Cleaned temporary files safely."',
      },
    ],
  },
  {
    category: 'User & Session Control',
    items: [
      {
        title: 'List Active Console & RDP Sessions',
        lang: 'PowerShell',
        code: 'query session',
      },
      {
        title: 'Promote Existing User to Local Admin',
        lang: 'PowerShell',
        code: 'Add-LocalGroupMember -Group "Administrators" -Member "<DOMAIN_OR_LOCAL_USER>"',
      },
    ],
  },
  {
    category: 'Network & Mapped Drives',
    items: [
      {
        title: 'Flush DNS & Renew IPv4 Lease',
        lang: 'PowerShell',
        code: 'Clear-DnsClientCache\nipconfig /renew',
      },
      {
        title: 'Verify NAS Share Reachability',
        lang: 'PowerShell',
        code: 'Test-NetConnection -ComputerName "<NAS_HOST_OR_IP>" -Port 445',
      },
    ],
  },
];

const SWITCH_CHIPS = ['/qn', '/quiet', '/silent', '/verysilent', '/norestart', '/forcerestart', '/i'];

const RECIPE_ICON = (name) => {
  const n = name.toLowerCase();
  if (n.includes('script')) return Terminal;
  if (n.includes('install') || n.includes('chrome') || n.includes('app')) return Package;
  if (n.includes('composite')) return GitBranch;
  if (n.includes('notification') || n.includes('alert')) return Bell;
  if (n.includes('upgrade')) return ArrowUpCircle;
  if (n.includes('message')) return MessageSquare;
  if (n.includes('bitlocker') || n.includes('compliance') || n.includes('firewall')) return Shield;
  if (n.includes('wi-fi') || n.includes('proxy')) return Wifi;
  if (n.includes('lock') || n.includes('laps')) return Lock;
  return HardDrive;
};

const RECIPE_HINT = {
  'Run Script': 'Execute PowerShell, CMD, or Bash with safe system snippets.',
  'Install Application': 'Deploy MSI/EXE/PKG packages with silent switches.',
  'Deploy Google Chrome': 'Silent managed browser rollout and auto-update channel.',
  'Composite Job': 'Chain multiple jobs sequentially with timed delay steps.',
  'Notification Policy': 'Trigger alerts on low battery, offline gap, or reconnect.',
  'Windows 11 OS Upgrade': 'Guided feature upgrade with disk and hardware checklist.',
  'Text Message': 'Broadcast plain or rich message with force-read options.',
  'Alert Message': 'Full-screen urgent banner notification with sound alert.',
  'File Transfer': 'Push certificates, wallpapers, or config bundles to endpoints.',
  'BitLocker Management': 'Enforce XTS-AES-256 disk encryption and key escrow.',
  'Firewall Policy': 'Turn on OS firewall and restrict outbound domain lists.',
};

export function AutomationStudioModal({ mode = 'create', initialJob = null, existingJobs = [], onClose, onSave }) {
  const [step, setStep] = useState(mode === 'edit' ? 2 : 1);
  const [favOnly, setFavOnly] = useState(false);
  const [favs, setFavs] = useState(['Run Script', 'Install Application', 'Composite Job', 'Notification Policy']);
  const [recipeSearch, setRecipeSearch] = useState('');
  const [snippetSearch, setSnippetSearch] = useState('');

  const [form, setForm] = useState(() => ({
    id: initialJob?.id || undefined,
    name: initialJob?.name || '',
    platform: initialJob?.platform || 'Windows',
    job_type: initialJob?.job_type || 'Run Script',
    channel: initialJob?.channel || 'Agent',
    run_context: initialJob?.run_context || 'SYSTEM',
    folder: initialJob?.folder || 'Root',
    payload_preview: initialJob?.payload_preview || '',
    install_args: initialJob?.install_args || '/qn /norestart',
    steps: Array.isArray(initialJob?.steps) ? initialJob.steps : [],
  }));

  // App installer builder fields
  const [appSource, setAppSource] = useState('URL');
  const [appTarget, setAppTarget] = useState('');
  const [deleteAfter, setDeleteAfter] = useState(true);

  // Notification policy fields
  const [battThr, setBattThr] = useState(20);
  const [offlineMins, setOfflineMins] = useState(120);
  const [notifyOnline, setNotifyOnline] = useState(true);
  const [alertChannels, setAlertChannels] = useState(['Console', 'Email']);

  // Text/Alert message fields
  const [msgForceRead, setMsgForceRead] = useState(false);
  const [msgBuzz, setMsgBuzz] = useState(false);

  // Win11 prereq ack
  const [win11Ack, setWin11Ack] = useState(false);

  const recipes = useMemo(() => {
    const list = JOB_TYPES_BY_PLATFORM[form.platform] || JOB_TYPES_BY_PLATFORM.Windows;
    const q = recipeSearch.trim().toLowerCase();
    return list.filter((r) => {
      if (favOnly && !favs.includes(r)) return false;
      return !q || r.toLowerCase().includes(q);
    });
  }, [form.platform, recipeSearch, favOnly, favs]);

  function toggleFav(name, e) {
    e.stopPropagation();
    setFavs((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  }

  function appendSwitch(sw) {
    setForm((prev) => {
      const cur = prev.install_args.trim();
      if (cur.split(/\s+/).includes(sw)) return prev;
      return { ...prev, install_args: `${cur} ${sw}`.trim() };
    });
  }

  function addCompositeStep(job) {
    setForm((prev) => ({
      ...prev,
      steps: [...prev.steps, { kind: 'job', refId: job.id, label: job.name, jobType: job.job_type }],
    }));
  }

  function addDelayStep(sec = 60) {
    setForm((prev) => ({
      ...prev,
      steps: [...prev.steps, { kind: 'delay', seconds: sec, label: `Wait ${sec}s before next step` }],
    }));
  }

  function moveStep(idx, dir) {
    setForm((prev) => {
      const arr = [...prev.steps];
      const next = idx + dir;
      if (next < 0 || next >= arr.length) return prev;
      [arr[idx], arr[next]] = [arr[next], arr[idx]];
      return { ...prev, steps: arr };
    });
  }

  function submitStudio(e) {
    e.preventDefault();
    let preview = form.payload_preview;
    if (form.job_type === 'Install Application') {
      preview = `${appSource === 'URL' ? appTarget || 'https://repo.company.internal/setup.msi' : 'Uploaded package'} ${form.install_args}`.trim();
    } else if (form.job_type === 'Composite Job' && form.steps.length) {
      preview = form.steps.map((s, i) => `Step ${i + 1}: ${s.label}`).join(' → ');
    } else if (form.job_type === 'Notification Policy') {
      preview = `Battery < ${battThr}% | Offline > ${offlineMins}m | OnlineAlert=${notifyOnline} | Targets: ${alertChannels.join(', ')}`;
    } else if (form.job_type === 'Text Message' || form.job_type === 'Alert Message') {
      preview = `${form.payload_preview || 'Attention: Please reconnect to corporate Wi-Fi.'} [ForceRead=${msgForceRead}, Buzz=${msgBuzz}]`;
    } else if (form.job_type === 'Windows 11 OS Upgrade') {
      preview = 'Windows 11 24H2 feature upgrade bundle (64GB free disk + x64 + TPM 2.0 verified)';
    }
    onSave({ ...form, payload_preview: preview });
  }

  const isScript = form.job_type === 'Run Script';
  const isInstall = form.job_type === 'Install Application' || form.job_type === 'Deploy Google Chrome';
  const isComposite = form.job_type === 'Composite Job';
  const isNotify = form.job_type === 'Notification Policy';
  const isWin11 = form.job_type === 'Windows 11 OS Upgrade';
  const isMsg = form.job_type === 'Text Message' || form.job_type === 'Alert Message';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 960, width: '96vw', padding: 0, overflow: 'hidden', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Studio Bar */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--surface-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--brand)' }}>
              Automation Studio {step === 1 ? '› Select Recipe' : `› Configure ${form.job_type}`}
            </div>
            <h3 style={{ margin: '2px 0 0', fontSize: 16 }}>
              {mode === 'edit' ? `Edit Revision: ${form.name}` : step === 1 ? 'Choose Platform & Job Blueprint' : `Configure ${form.platform} Job`}
            </h3>
          </div>
          <button type="button" className="btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        {/* STEP 1: OS PILLS + RECIPE CARD GRID */}
        {step === 1 && (
          <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              {Object.keys(JOB_TYPES_BY_PLATFORM).map((os) => (
                <button
                  key={os}
                  type="button"
                  className={form.platform === os ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'}
                  onClick={() => setForm((p) => ({ ...p, platform: os, job_type: (JOB_TYPES_BY_PLATFORM[os] || ['Run Script'])[0] }))}
                >
                  {os}
                </button>
              ))}
              <div className="search-wrap" style={{ marginLeft: 'auto', width: 220 }}>
                <Search size={13} />
                <input
                  className="search-input"
                  style={{ height: 30, fontSize: 12 }}
                  placeholder="Search job recipes..."
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                />
              </div>
              <button
                type="button"
                className={favOnly ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'}
                title="Show Favorites"
                onClick={() => setFavOnly((v) => !v)}
              >
                <Star size={13} /> Favorites
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 10 }}>
              {recipes.map((r) => {
                const Icon = RECIPE_ICON(r);
                const isFav = favs.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setForm((p) => ({ ...p, job_type: r, name: p.name || `${p.platform} ${r}` }));
                      setStep(2);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: 13,
                      borderRadius: 10,
                      border: `1px solid ${form.job_type === r ? 'var(--brand)' : 'var(--border)'}`,
                      background: form.job_type === r ? 'var(--brand-soft)' : 'var(--surface)',
                      color: 'var(--ink)',
                      cursor: 'pointer',
                      display: 'grid',
                      gap: 7,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 7,
                          background: 'var(--surface-muted)',
                          border: '1px solid var(--border)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--brand)',
                        }}
                      >
                        <Icon size={15} />
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 12.5, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r}
                      </span>
                      <span onClick={(e) => toggleFav(r, e)} title="Pin favorite">
                        <Star size={13} color={isFav ? '#F59E0B' : 'var(--ink-faint)'} fill={isFav ? '#F59E0B' : 'none'} />
                      </span>
                    </div>
                    <div style={{ fontSize: 11.2, color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                      {RECIPE_HINT[r] || `Policy or remote command blueprint for ${form.platform}.`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: DYNAMIC CONFIGURATOR */}
        {step === 2 && (
          <form onSubmit={submitStudio} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
            <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'grid', gap: 14 }}>
              <div className="three-col">
                <div className="field" style={{ gridColumn: 'span 2', marginBottom: 0 }}>
                  <label>Job Name</label>
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. BitLocker Fleet Audit" required />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Folder Path</label>
                  <input value={form.folder} onChange={(e) => setForm({ ...form, folder: e.target.value })} />
                </div>
              </div>

              <div className="three-col">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Delivery Channel</label>
                  <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                    <option>Agent</option>
                    <option>MDM</option>
                    <option>Dual</option>
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Execution Context</label>
                  <select value={form.run_context} onChange={(e) => setForm({ ...form, run_context: e.target.value })}>
                    <option>SYSTEM</option>
                    <option>Logged-In User</option>
                    <option>root</option>
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Platform / Type</label>
                  <input value={`${form.platform} • ${form.job_type}`} readOnly />
                </div>
              </div>

              {/* RUN SCRIPT WITH SNIPPET LIBRARY */}
              {isScript && (
                <div style={{ display: 'grid', gridTemplateColumns: '270px 1fr', gap: 12, border: '1px solid var(--border)', borderRadius: 10, padding: 12, background: 'var(--surface-muted)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
                    <div className="search-wrap">
                      <Search size={12} />
                      <input className="search-input" style={{ height: 28, fontSize: 11.5 }} placeholder="Filter safe snippets..." value={snippetSearch} onChange={(e) => setSnippetSearch(e.target.value)} />
                    </div>
                    {SCRIPT_LIBRARY.map((grp) => {
                      const items = grp.items.filter((i) => !snippetSearch.trim() || i.title.toLowerCase().includes(snippetSearch.toLowerCase()) || grp.category.toLowerCase().includes(snippetSearch.toLowerCase()));
                      if (!items.length) return null;
                      return (
                        <div key={grp.category}>
                          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', marginBottom: 4 }}>{grp.category}</div>
                          {items.map((it) => (
                            <button
                              key={it.title}
                              type="button"
                              onClick={() => setForm((p) => ({ ...p, payload_preview: `${p.payload_preview ? p.payload_preview + '\n\n' : ''}${it.code}` }))}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '6px 8px',
                                marginBottom: 4,
                                borderRadius: 6,
                                border: '1px solid var(--border)',
                                background: 'var(--surface)',
                                color: 'var(--ink)',
                                fontSize: 11.5,
                                cursor: 'pointer',
                              }}
                            >
                              {it.title}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label style={{ fontSize: 12, fontWeight: 700 }}>Script Editor (PowerShell / Bash)</label>
                      <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={form.run_context === 'Logged-In User'}
                          onChange={(e) => setForm({ ...form, run_context: e.target.checked ? 'Logged-In User' : 'SYSTEM' })}
                        />
                        Execute in logged-in user session
                      </label>
                    </div>
                    <textarea
                      rows={11}
                      className="mono"
                      style={{
                        width: '100%',
                        padding: 10,
                        borderRadius: 8,
                        border: '1px solid var(--border-strong)',
                        background: 'var(--surface)',
                        color: 'var(--ink)',
                        fontSize: 12,
                      }}
                      value={form.payload_preview}
                      onChange={(e) => setForm({ ...form, payload_preview: e.target.value })}
                      placeholder="Click any snippet on the left or write your command script..."
                    />
                  </div>
                </div>
              )}

              {/* INSTALL APPLICATION WITH SILENT SWITCH CHIPS */}
              {isInstall && (
                <div className="panel" style={{ margin: 0, display: 'grid', gap: 12 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {['URL', 'Uploaded File'].map((src) => (
                      <button key={src} type="button" className={appSource === src ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'} onClick={() => setAppSource(src)}>
                        {src}
                      </button>
                    ))}
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>{appSource === 'URL' ? 'Installer Package URL (.msi / .exe / .pkg)' : 'Package Reference Name'}</label>
                    <input value={appTarget} onChange={(e) => setAppTarget(e.target.value)} placeholder="https://packages.company.internal/app-setup.msi" />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Silent Install Arguments</label>
                    <input className="mono" value={form.install_args} onChange={(e) => setForm({ ...form, install_args: e.target.value })} />
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                      {SWITCH_CHIPS.map((sw) => (
                        <button key={sw} type="button" className="btn-secondary btn-sm mono" onClick={() => appendSwitch(sw)}>
                          + {sw}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                    <input type="checkbox" checked={deleteAfter} onChange={(e) => setDeleteAfter(e.target.checked)} />
                    Delete cached installer package after successful deployment
                  </label>
                </div>
              )}

              {/* COMPOSITE JOB SEQUENCE CHAIN */}
              {isComposite && (
                <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 12 }}>
                  <div className="panel" style={{ margin: 0, maxHeight: 280, overflowY: 'auto' }}>
                    <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 8 }}>Add Existing Job Step</div>
                    <button type="button" className="btn-secondary btn-sm" style={{ width: '100%', marginBottom: 8, justifyContent: 'center' }} onClick={() => addDelayStep(60)}>
                      <Clock size={12} /> + Insert 60s Delay
                    </button>
                    {existingJobs.filter((j) => j.id !== form.id).map((j) => (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() => addCompositeStep(j)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '6px 8px',
                          marginBottom: 4,
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                          background: 'var(--surface-muted)',
                          color: 'var(--ink)',
                          fontSize: 11.5,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Plus size={12} color="var(--brand)" /> <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="panel" style={{ margin: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 8 }}>Execution Sequence ({form.steps.length} step{form.steps.length === 1 ? '' : 's'})</div>
                    {form.steps.length === 0 ? (
                      <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-muted)', fontSize: 12.5 }}>
                        Add jobs or delay timers from the left palette to compose an ordered deployment chain.
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gap: 6 }}>
                        {form.steps.map((st, idx) => (
                          <div key={`${st.label}-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface-muted)' }}>
                            <span className="badge badge-blue mono">{idx + 1}</span>
                            <span style={{ fontWeight: 600, fontSize: 12.5, flex: 1 }}>{st.label}</span>
                            <button type="button" className="btn-ghost btn-sm" onClick={() => moveStep(idx, -1)}><ArrowUp size={13} /></button>
                            <button type="button" className="btn-ghost btn-sm" onClick={() => moveStep(idx, 1)}><ArrowDown size={13} /></button>
                            <button type="button" className="btn-danger-soft btn-sm" onClick={() => setForm((p) => ({ ...p, steps: p.steps.filter((_, i) => i !== idx) }))}><Trash2 size={12} /></button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* NOTIFICATION POLICY */}
              {isNotify && (
                <div className="panel" style={{ margin: 0, display: 'grid', gap: 12 }}>
                  <div className="two-col">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Alert when Battery drops below ({battThr}%)</label>
                      <input type="range" min={5} max={50} value={battThr} onChange={(e) => setBattThr(Number(e.target.value))} />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Alert when Offline for (minutes)</label>
                      <input type="number" min={15} value={offlineMins} onChange={(e) => setOfflineMins(Number(e.target.value))} />
                    </div>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                    <input type="checkbox" checked={notifyOnline} onChange={(e) => setNotifyOnline(e.target.checked)} />
                    Notify when offline device reconnects online
                  </label>
                  <div>
                    <div className="field-lbl">Delivery Targets</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {['Console', 'Device Popup', 'Email', 'SMS'].map((ch) => {
                        const on = alertChannels.includes(ch);
                        return (
                          <button
                            key={ch}
                            type="button"
                            className={on ? 'btn-cobalt btn-sm' : 'btn-secondary btn-sm'}
                            onClick={() => setAlertChannels((prev) => (prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]))}
                          >
                            {on && <CheckCircle2 size={12} />} {ch}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* WIN11 UPGRADE CHECKLIST */}
              {isWin11 && (
                <div className="panel" style={{ margin: 0, display: 'grid', gap: 8 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Windows 11 Feature Upgrade Prerequisites</div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-muted)', lineHeight: 1.7 }}>
                    <li>Minimum 64 GB free system disk space recommended for rollback safety.</li>
                    <li>64-bit (x64) architecture with TPM 2.0 and AC power connected.</li>
                    <li>Licensed Windows 10 22H2+ or Windows 11 23H2+ base operating system.</li>
                    <li>Ensure Dual Enrollment MDM channel is healthy before scheduling.</li>
                  </ul>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 12.5, marginTop: 4 }}>
                    <input type="checkbox" checked={win11Ack} onChange={(e) => setWin11Ack(e.target.checked)} />
                    Acknowledge prerequisites and enable pre-flight compliance check
                  </label>
                </div>
              )}

              {/* TEXT / ALERT MESSAGE */}
              {isMsg && (
                <div className="panel" style={{ margin: 0, display: 'grid', gap: 10 }}>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Message Body</label>
                    <textarea rows={4} value={form.payload_preview} onChange={(e) => setForm({ ...form, payload_preview: e.target.value })} placeholder="Enter announcement text pushed to endpoints..." />
                  </div>
                  <div style={{ display: 'flex', gap: 16 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                      <input type="checkbox" checked={msgForceRead} onChange={(e) => setMsgForceRead(e.target.checked)} /> Force Read Acknowledgement
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                      <input type="checkbox" checked={msgBuzz} onChange={(e) => setMsgBuzz(e.target.checked)} /> Audible Attention Chime
                    </label>
                  </div>
                </div>
              )}

              {/* FALLBACK GENERIC PAYLOAD */}
              {!isScript && !isInstall && !isComposite && !isNotify && !isWin11 && !isMsg && (
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Policy / Job Parameters</label>
                  <textarea rows={5} className="mono" value={form.payload_preview} onChange={(e) => setForm({ ...form, payload_preview: e.target.value })} placeholder="Enter configuration JSON, CLI flags, or description..." />
                </div>
              )}
            </div>

            <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)', background: 'var(--surface-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                {mode === 'create' && (
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setStep(1)}>
                    <ChevronLeft size={14} /> Change Recipe
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                <button type="submit" className="btn-cobalt">
                  <Play size={13} /> {mode === 'edit' ? 'Save Revision' : 'Save Automation Job'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
