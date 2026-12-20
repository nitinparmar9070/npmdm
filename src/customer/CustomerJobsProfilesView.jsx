import React, { useState } from 'react';
import {
  Plus,
  Play,
  Terminal,
  Sliders,
  X,
  Check,
  Pencil,
  Copy,
  Trash2,
  Star,
  FolderPlus,
  Search,
  RefreshCw,
  CheckCircle2,
  Laptop,
  Apple,
  Smartphone,
  Server,
  Globe,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../api.js';
import { PROFILE_PAYLOADS_BY_PLATFORM } from '../data/catalog.js';
import { AutomationStudioModal } from './AutomationStudioModal.jsx';
import { ProfilePayloadEditor } from './ProfilePayloadEditors.jsx';

export function CustomerJobsView({ jobs, onRefresh }) {
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState('');
  const [platFilter, setPlatFilter] = useState('All');
  const [modal, setModal] = useState(null); // null | { mode: 'create' | 'edit', job? }
  const [toast, setToast] = useState('');
  const [infoJob, setInfoJob] = useState(null);

  const selectedJob = jobs.find((j) => j.id === selectedId) || null;

  const shown = jobs.filter((j) => {
    if (platFilter !== 'All' && j.platform !== platFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || j.name.toLowerCase().includes(q) || j.job_type.toLowerCase().includes(q);
  });

  function openCreate() {
    setModal({ mode: 'create', job: null });
  }

  function openEdit() {
    if (!selectedJob) return;
    setModal({ mode: 'edit', id: selectedJob.id, job: selectedJob });
  }

  async function saveStudioJob(payload) {
    if (modal.mode === 'create') {
      await apiRequest('/api/customer/jobs', { method: 'POST', body: JSON.stringify(payload) }, 'customer');
      setToast(`Created job "${payload.name}" in Automation Studio.`);
    } else {
      await apiRequest(`/api/customer/jobs/${modal.id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'customer');
      setToast(`Saved new revision for "${payload.name}".`);
    }
    setModal(null);
    await onRefresh();
  }

  async function copyJob() {
    if (!selectedJob) return;
    await apiRequest(`/api/customer/jobs/${selectedJob.id}/copy`, { method: 'POST' }, 'customer');
    setToast(`Duplicated "${selectedJob.name}".`);
    await onRefresh();
  }

  async function deleteJob() {
    if (!selectedJob) return;
    await apiRequest(`/api/customer/jobs/${selectedJob.id}`, { method: 'DELETE' }, 'customer');
    setSelectedId(null);
    setToast(`Deleted "${selectedJob.name}".`);
    await onRefresh();
  }

  async function toggleStar(id, e) {
    e.stopPropagation();
    await apiRequest(`/api/customer/jobs/${id}/star`, { method: 'POST' }, 'customer');
    await onRefresh();
  }

  async function deployJob(job) {
    const res = await apiRequest(`/api/customer/jobs/${job.id}/deploy`, { method: 'POST', body: JSON.stringify({}) }, 'customer');
    setToast(`Pushed "${job.name}" to ${res.total} ${job.platform} device(s): ${res.deployed} deployed, ${res.pending} pending.`);
    await onRefresh();
  }

  return (
    <div style={{ padding: '16px 20px' }}>
      {/* Action Toolbar matching Screenshot 4 */}
      <div className="uem-toolbar" style={{ border: '1px solid #E2E8F0', borderRadius: 6, marginBottom: 14 }}>
        <button className="uem-tb-btn" onClick={openCreate}><Plus size={13} /> New Job</button>
        <button className="uem-tb-btn" disabled={!selectedJob} onClick={openEdit}><Pencil size={13} /> Modify</button>
        <button className="uem-tb-btn" disabled={!selectedJob} onClick={copyJob}><Copy size={13} /> Copy</button>
        <button className="uem-tb-btn" disabled={!selectedJob} onClick={deleteJob}><Trash2 size={13} /> Delete</button>
        <button className="uem-tb-btn" disabled={!selectedJob} onClick={() => selectedJob && deployJob(selectedJob)}><Play size={13} /> Push</button>
        <button className="uem-tb-btn" onClick={() => setModal({ mode: 'create', job: { folder: 'Scripts', platform: 'Windows', job_type: 'Run Script' } })}><FolderPlus size={13} /> New Folder</button>
        <button className="uem-tb-btn" disabled={!selectedJob} onClick={() => selectedJob && setInfoJob(selectedJob)}><CheckCircle2 size={13} /> Details</button>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
          <select className="input-ctrl" style={{ width: 'auto', height: 28, fontSize: 12 }} value={platFilter} onChange={(e) => setPlatFilter(e.target.value)}>
            {['All', 'Windows', 'macOS', 'Android', 'iOS/iPadOS', 'Linux'].map((p) => <option key={p}>{p}</option>)}
          </select>
          <div className="search-wrap" style={{ width: 200 }}>
            <Search size={13} />
            <input className="search-input" style={{ height: 28, fontSize: 12 }} placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className="uem-tb-btn" onClick={onRefresh}><RefreshCw size={13} /></button>
        </div>
      </div>

      <h1 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 10px', color: 'var(--ink)' }}>Runbooks</h1>

      {toast && (
        <div className="diag-box" style={{ background: 'var(--ok-soft)', borderColor: '#A7F3D0', color: '#065F46', fontWeight: 600 }}>
          {toast}
        </div>
      )}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ width: 32 }} />
              <th>Job/Folder Name</th>
              <th>Version</th>
              <th>Platform</th>
              <th>Type</th>
              <th>Size</th>
              <th>Last Modified</th>
              <th>Job Folder Path</th>
              <th>Upload Status</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((j) => (
              <tr key={j.id} className={selectedId === j.id ? 'home-row-active' : 'clickable-row'} onClick={() => setSelectedId(j.id)}>
                <td onClick={(e) => toggleStar(j.id, e)}>
                  <Star size={13} color={j.starred ? '#F59E0B' : '#CBD5E1'} fill={j.starred ? '#F59E0B' : 'none'} />
                </td>
                <td style={{ fontWeight: 600 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Terminal size={13} color="var(--brand)" /> {j.name}
                  </span>
                </td>
                <td className="mono">{j.version}</td>
                <td><span className="badge badge-slate">{j.platform}</span></td>
                <td>{j.job_type}</td>
                <td className="mono">{j.size_kb} KB</td>
                <td className="mono" style={{ fontSize: 11 }}>{j.updated_at}</td>
                <td className="mono" style={{ color: '#64748B' }}>{j.folder === 'Root' ? '-' : j.folder}</td>
                <td><span className="badge badge-green">{j.upload_status || 'Uploaded'}</span></td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn-cobalt btn-sm" onClick={(e) => { e.stopPropagation(); deployJob(j); }}>
                    <Play size={11} /> Push
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <AutomationStudioModal
          mode={modal.mode}
          initialJob={modal.job}
          existingJobs={jobs}
          onClose={() => setModal(null)}
          onSave={saveStudioJob}
        />
      )}

      {infoJob && (
        <div className="modal-backdrop" onClick={() => setInfoJob(null)}>
          <div className="modal-card" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>{infoJob.name}</h3>
              <button className="btn-ghost btn-sm" onClick={() => setInfoJob(null)}><X size={16} /></button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <span className="badge badge-blue">{infoJob.platform}</span>
              <span className="badge badge-slate">{infoJob.job_type}</span>
              <span className="badge badge-green mono">{infoJob.version}</span>
              <span className="badge badge-slate">{infoJob.channel}</span>
            </div>
            <div className="field-lbl">Configured Payload / Sequence</div>
            <pre className="mono" style={{ whiteSpace: 'pre-wrap', padding: 12, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-muted)', fontSize: 11.5, maxHeight: 220, overflowY: 'auto' }}>
              {infoJob.payload_preview}
            </pre>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <button className="btn-secondary" onClick={() => setInfoJob(null)}>Close</button>
              <button className="btn-cobalt" onClick={() => { const j = infoJob; setInfoJob(null); deployJob(j); }}><Play size={13} /> Push to {infoJob.platform} Fleet</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const PROFILE_OS_NAV = [
  { id: 'Android', label: 'Android', icon: Smartphone },
  { id: 'iOS/iPadOS', label: 'iOS/iPadOS', icon: Apple },
  { id: 'Windows', label: 'Windows', icon: Laptop },
  { id: 'Windows Server', label: 'Windows Server', icon: Server, isNew: true },
  { id: 'macOS', label: 'macOS', icon: Laptop },
  { id: 'tvOS', label: 'tvOS', icon: Globe },
  { id: 'Linux', label: 'Linux', icon: Terminal },
  { id: 'Office 365', label: 'Office 365', icon: Globe },
];

export function CustomerProfilesView({ profiles, onRefresh }) {
  const [osTab, setOsTab] = useState('Windows');
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  // Visual Profile Builder Editor state (Screenshot 6!)
  const [editing, setEditing] = useState(null); // null | { id?, name, platform, payloads: string[], payload_config: {} }
  const [payloadSearch, setPayloadSearch] = useState('');
  const [activePayload, setActivePayload] = useState('Password Policy');

  const osProfiles = profiles.filter((p) => {
    const matchOs = osTab === 'Windows Server' ? p.platform === 'Windows' : p.platform === osTab;
    if (!matchOs) return false;
    const q = search.trim().toLowerCase();
    return !q || p.name.toLowerCase().includes(q);
  });

  const selectedProf = osProfiles.find((p) => p.id === selectedId) || null;

  function openNewProfile() {
    const list = PROFILE_PAYLOADS_BY_PLATFORM[osTab === 'Windows Server' ? 'Windows' : osTab] || PROFILE_PAYLOADS_BY_PLATFORM.Windows;
    setEditing({ name: '', platform: osTab === 'Windows Server' ? 'Windows' : osTab, payloads: [], payload_config: {} });
    setActivePayload(list[0]?.name || 'Password Policy');
  }

  function normalizePayloadName(x) {
    return typeof x === 'string' ? x : (x?.name || '');
  }

  function openModify(prof) {
    const p = prof || selectedProf;
    if (!p) return;
    const list = PROFILE_PAYLOADS_BY_PLATFORM[p.platform] || PROFILE_PAYLOADS_BY_PLATFORM.Windows;
    const normNames = (p.payloads || []).map(normalizePayloadName).filter(Boolean);
    const nextCfg = { ...(p.payload_config || {}) };
    normNames.forEach((n) => {
      if (!nextCfg[n]) nextCfg[n] = { enabled: true, policyValue: 'Enforced', minLength: 10 };
    });
    setEditing({
      id: p.id,
      name: p.name,
      platform: p.platform,
      payloads: normNames,
      payload_config: nextCfg,
    });
    setActivePayload(normNames[0] || list[0]?.name || 'Password Policy');
  }

  async function saveProfile() {
    if (!editing?.name?.trim()) {
      setToast('Profile Name is required.');
      return;
    }
    const baseCatalog = PROFILE_PAYLOADS_BY_PLATFORM[editing.platform] || PROFILE_PAYLOADS_BY_PLATFORM.Windows;
    const channelMap = new Map(baseCatalog.map((item) => [item.name, item.channel]));
    const payloadObjects = editing.payloads.map((n) => ({
      name: n,
      channel: channelMap.get(n) || 'MDM',
    }));
    const body = { ...editing, payloads: payloadObjects };
    if (editing.id) {
      await apiRequest(`/api/customer/profiles/${editing.id}`, { method: 'PUT', body: JSON.stringify(body) }, 'customer');
      setToast(`Updated profile "${editing.name}".`);
    } else {
      await apiRequest('/api/customer/profiles', { method: 'POST', body: JSON.stringify(body) }, 'customer');
      setToast(`Created profile "${editing.name}".`);
    }
    setEditing(null);
    await onRefresh();
  }

  async function copyProfile() {
    if (!selectedProf) return;
    await apiRequest(`/api/customer/profiles/${selectedProf.id}/copy`, { method: 'POST' }, 'customer');
    await onRefresh();
  }

  async function deleteProfile() {
    if (!selectedProf) return;
    await apiRequest(`/api/customer/profiles/${selectedProf.id}`, { method: 'DELETE' }, 'customer');
    setSelectedId(null);
    await onRefresh();
  }

  async function setDefault() {
    if (!selectedProf) return;
    await apiRequest(`/api/customer/profiles/${selectedProf.id}/default`, { method: 'POST' }, 'customer');
    await onRefresh();
  }

  async function deployProfile(prof) {
    const res = await apiRequest(`/api/customer/profiles/${prof.id}/deploy`, { method: 'POST', body: JSON.stringify({}) }, 'customer');
    setToast(`Applied "${prof.name}" to ${res.total} ${prof.platform} endpoint(s): ${res.deployed} deployed, ${res.pending} pending.`);
    await onRefresh();
  }

  const baseList = PROFILE_PAYLOADS_BY_PLATFORM[editing?.platform || (osTab === 'Windows Server' ? 'Windows' : osTab)] || PROFILE_PAYLOADS_BY_PLATFORM.Windows;
  const knownNames = new Set(baseList.map((i) => i.name));
  const extraConfigured = (editing?.payloads || [])
    .filter((n) => !knownNames.has(n))
    .map((n) => ({ name: n, channel: 'MDM' }));
  const catalogPayloads = [...extraConfigured, ...baseList]
    .filter((pl) => !payloadSearch.trim() || pl.name.toLowerCase().includes(payloadSearch.toLowerCase()));

  const isConfigured = editing?.payloads?.includes(activePayload);

  function configureActivePayload() {
    if (!editing) return;
    setEditing((prev) => ({
      ...prev,
      payloads: prev.payloads.includes(activePayload) ? prev.payloads : [...prev.payloads, activePayload],
      payload_config: {
        ...prev.payload_config,
        [activePayload]: prev.payload_config[activePayload] || { enabled: true, policyValue: 'Enforced', minLength: 10 },
      },
    }));
  }

  function removeActivePayload() {
    if (!editing) return;
    const nextCfg = { ...editing.payload_config };
    delete nextCfg[activePayload];
    setEditing((prev) => ({
      ...prev,
      payloads: prev.payloads.filter((x) => x !== activePayload),
      payload_config: nextCfg,
    }));
  }

  return (
    <div className="uem-sub-split">
      {/* OS Sidebar matching Screenshots 5 & 6 */}
      <aside className="uem-sub-rail">
        {PROFILE_OS_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`uem-sub-item ${osTab === item.id ? 'active' : ''}`}
              onClick={() => {
                setOsTab(item.id);
                setEditing(null);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Icon size={14} /> {item.label}
              </span>
              {item.isNew && <span style={{ marginLeft: 'auto', fontSize: 9.5, fontWeight: 700, background: '#0F172A', color: '#FFFFFF', padding: '1px 5px', borderRadius: 3 }}>New</span>}
            </button>
          );
        })}
      </aside>

      {/* Main Content: List View OR Full Profile Builder Editor */}
      <section className="uem-sub-main" style={{ padding: editing ? 0 : undefined }}>
        {!editing ? (
          <div>
            <div className="uem-toolbar" style={{ border: '1px solid #E2E8F0', borderRadius: 6, marginBottom: 14 }}>
              <button className="uem-tb-btn" onClick={openNewProfile}><Plus size={13} /> New Profile</button>
              <button className="uem-tb-btn" disabled={!selectedProf} onClick={() => openModify()}><Pencil size={13} /> Modify</button>
              <button className="uem-tb-btn" disabled={!selectedProf} onClick={copyProfile}><Copy size={13} /> Copy</button>
              <button className="uem-tb-btn" disabled={!selectedProf} onClick={deleteProfile}><Trash2 size={13} /> Delete</button>
              <button className="uem-tb-btn" disabled={!selectedProf} onClick={setDefault}><CheckCircle2 size={13} /> Set As Default</button>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                <div className="search-wrap" style={{ width: 200 }}>
                  <Search size={13} />
                  <input className="search-input" style={{ height: 28, fontSize: 12 }} placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <button className="uem-tb-btn" onClick={onRefresh}><RefreshCw size={13} /></button>
              </div>
            </div>

            <h1 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 10px', color: 'var(--brand)' }}>Blueprints</h1>

            {toast && (
              <div className="diag-box" style={{ background: 'var(--ok-soft)', borderColor: '#A7F3D0', color: '#065F46', fontWeight: 600 }}>
                {toast}
              </div>
            )}

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Version</th>
                    <th>Type</th>
                    <th>Size</th>
                    <th>Profile path</th>
                    <th>Last Modified</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {osProfiles.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', padding: 30, color: '#64748B' }}>No profiles created for {osTab}. Click <strong>+ New Profile</strong> to build one.</td></tr>
                  ) : (
                    osProfiles.map((p) => (
                      <tr key={p.id} className={selectedId === p.id ? 'home-row-active' : 'clickable-row'} onClick={() => setSelectedId(p.id)} onDoubleClick={() => openModify(p)}>
                        <td style={{ fontWeight: 600 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                            <Sliders size={13} color="var(--brand)" /> {p.name}
                            {p.is_default === 1 && <span className="badge badge-green" style={{ fontSize: 10 }}>Default</span>}
                          </span>
                        </td>
                        <td className="mono">{p.version}</td>
                        <td>{p.platform} Profile</td>
                        <td className="mono">{p.size_kb} KB</td>
                        <td className="mono">{p.folder || '\\'}</td>
                        <td className="mono" style={{ fontSize: 11 }}>{p.updated_at}</td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button className="btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); openModify(p); }}>Edit</button>
                            <button className="btn-cobalt btn-sm" onClick={(e) => { e.stopPropagation(); deployProfile(p); }}><Play size={11} /> Push</button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* FULL PROFILE BUILDER EDITOR (Screenshot 6!) */
          <div className="prof-builder">
            <div className="prof-builder-top">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                <label style={{ fontSize: 12.5, fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap' }}>
                  <span style={{ color: '#DC2626' }}>*</span> Profile Name
                </label>
                <input
                  className="input-ctrl"
                  style={{ maxWidth: 420, height: 32 }}
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g. Windows-OS-Login-Policy"
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn-secondary btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                <button className="btn-cobalt btn-sm" onClick={saveProfile}>Save</button>
              </div>
            </div>

            <div className="prof-builder-body">
              {/* Payload catalog sidebar */}
              <div className="prof-payload-list">
                <div style={{ padding: 8, borderBottom: '1px solid #E2E8F0' }}>
                  <div className="search-wrap">
                    <Search size={13} />
                    <input className="search-input" style={{ height: 30, fontSize: 12 }} placeholder="Search payloads..." value={payloadSearch} onChange={(e) => setPayloadSearch(e.target.value)} />
                  </div>
                </div>
                <div style={{ overflowY: 'auto', flex: 1, padding: 6 }}>
                  {catalogPayloads.map((pl) => {
                    const active = activePayload === pl.name;
                    const configured = editing.payloads.includes(pl.name);
                    return (
                      <button
                        key={pl.name}
                        className={`prof-payload-item ${active ? 'active' : ''}`}
                        onClick={() => setActivePayload(pl.name)}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.name}</span>
                        {configured && <CheckCircle2 size={14} color="var(--brand)" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right configuration canvas */}
              <div className="prof-payload-canvas">
                {!isConfigured ? (
                  <div style={{ textAlign: 'center', maxWidth: 360 }}>
                    <div style={{ width: 96, height: 96, borderRadius: '50%', background: '#F1F5F9', border: '1px dashed #CBD5E1', margin: '0 auto 14px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <ShieldCheck size={38} strokeWidth={1.3} color="#64748B" />
                    </div>
                    <div style={{ fontSize: 13.5, color: '#475569', marginBottom: 14 }}>
                      Use this section to configure <strong>{activePayload}</strong> policy for {editing.platform} devices.
                    </div>
                    <button className="btn-cobalt" onClick={configureActivePayload}>
                      Configure
                    </button>
                  </div>
                ) : (
                  <ProfilePayloadEditor
                    payloadName={activePayload}
                    config={editing.payload_config[activePayload] || {}}
                    onUpdate={(nextCfg) =>
                      setEditing({
                        ...editing,
                        payload_config: {
                          ...editing.payload_config,
                          [activePayload]: nextCfg,
                        },
                      })
                    }
                    onRemove={removeActivePayload}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
