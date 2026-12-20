import React, { useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  LayoutGrid,
  List,
  Plus,
  Laptop,
  Smartphone,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  SlidersHorizontal,
  Download,
  Terminal,
  Play,
  HardDrive,
  Cpu,
} from 'lucide-react';
import { apiRequest } from '../api.js';
import { useI18n } from '../i18n/LanguageContext.jsx';

export function CustomerHomeView({
  groups = [],
  devices = [],
  selectedGroup,
  onSelectGroup,
  platformFilter,
  onPlatformChange,
  statusFilter,
  onStatusChange,
  search,
  onSearchChange,
  onInspectDevice,
  onRefresh,
  onApplyQuick,
}) {
  const { t } = useI18n();
  const [chip, setChip] = useState('all'); // all | online | offline | mdm | unapproved | preapproved | blocklisted | recycled | unlicensed
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'cards'
  const [selectedIds, setSelectedIds] = useState([]);
  const [addingGrp, setAddingGrp] = useState(false);
  const [newGrp, setNewGrp] = useState('');
  const [colOpen, setColOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [cols, setCols] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('np_fleet_cols') || 'null');
      if (saved && typeof saved === 'object') {
        return { device: true, user: true, model: true, status: true, ...saved, health: saved.health ?? true };
      }
    } catch {}
    return { device: true, user: true, model: true, health: true, status: true, localIp: false, serial: false, lastSeen: false, notes: false };
  });

  function toggleCol(k) {
    setCols((prev) => {
      const next = { ...prev, [k]: !prev[k] };
      localStorage.setItem('np_fleet_cols', JSON.stringify(next));
      return next;
    });
  }

  const counts = useMemo(() => {
    const active = devices.filter((d) => (d.bucket || 'active') === 'active');
    return {
      all: active.length,
      online: active.filter((d) => d.agent_online === 1).length,
      offline: active.filter((d) => d.agent_online === 0).length,
      mdm: active.filter((d) => d.mdm_channel_ok === 0 || d.orphaned_guid_count > 0).length,
      unapproved: devices.filter((d) => d.bucket === 'unapproved').length,
      preapproved: devices.filter((d) => d.bucket === 'preapproved').length,
      blocklisted: devices.filter((d) => d.bucket === 'blocklisted').length,
      recycled: devices.filter((d) => d.bucket === 'recycled').length,
      unlicensed: devices.filter((d) => d.bucket === 'unlicensed').length,
    };
  }, [devices]);

  const visible = useMemo(() => {
    return devices.filter((d) => {
      const b = d.bucket || 'active';
      if (['unapproved', 'preapproved', 'blocklisted', 'recycled', 'unlicensed'].includes(chip)) return b === chip;
      if (b !== 'active') return false;
      if (chip === 'online') return d.agent_online === 1;
      if (chip === 'offline') return d.agent_online === 0;
      if (chip === 'mdm') return d.mdm_channel_ok === 0 || d.orphaned_guid_count > 0;
      return true;
    });
  }, [devices, chip]);

  async function createGroup(e) {
    e.preventDefault();
    if (!newGrp.trim()) return;
    await apiRequest('/api/customer/groups', { method: 'POST', body: JSON.stringify({ name: newGrp.trim() }) }, 'customer');
    setNewGrp('');
    setAddingGrp(false);
    setToast(`Group "${newGrp.trim()}" added.`);
    setTimeout(() => setToast(''), 2000);
    await onRefresh();
  }

  function exportCsv() {
    const headers = ['Hostname', 'User', 'Platform', 'Model', 'Serial', 'LocalIP', 'Online', 'MDM_OK', 'Encrypted', 'LastSeen'];
    const lines = [
      headers.join(','),
      ...visible.map((d) => [d.hostname, d.user_email, d.platform, d.model, d.serial_number, d.local_ip, d.agent_online ? 'Yes' : 'No', d.mdm_channel_ok ? 'Yes' : 'No', d.encryption_on ? 'Yes' : 'No', d.last_seen].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const url = URL.createObjectURL(new Blob([lines], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'npsuremdm-fleet.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const statChips = [
    { id: 'all', label: t('fleet.all'), count: counts.all },
    { id: 'online', label: t('fleet.online'), count: counts.online },
    { id: 'offline', label: t('fleet.offline'), count: counts.offline },
    { id: 'mdm', label: t('fleet.mdmDrift'), count: counts.mdm },
    { id: 'unapproved', label: t('fleet.unapproved'), count: counts.unapproved },
    { id: 'preapproved', label: t('fleet.preapproved'), count: counts.preapproved },
    { id: 'blocklisted', label: t('fleet.blocklisted'), count: counts.blocklisted },
    { id: 'recycled', label: t('fleet.recycled'), count: counts.recycled },
    { id: 'unlicensed', label: t('fleet.unlicensed'), count: counts.unlicensed },
  ];

  return (
    <div className="np-fleet-page">
      {/* Original Page Header */}
      <div className="np-fleet-head">
        <div>
          <h1 className="np-page-h1">{t('fleet.title')}</h1>
          <p className="np-page-sub">{t('fleet.subtitle')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary btn-sm" onClick={exportCsv}>
            <Download size={13} /> {t('fleet.exportCsv')}
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={onRefresh}>
            <RefreshCw size={13} /> {t('fleet.refresh')}
          </button>
          <button type="button" className="btn-cobalt btn-sm" onClick={() => onApplyQuick?.()}>
            <Play size={13} /> {t('nav.runbooks')}
          </button>
        </div>
      </div>

      {/* Horizontal Status & Lifecycle Filter Chips (NO SureMDM left vertical icon strip!) */}
      <div className="np-stat-strip">
        {statChips.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`np-stat-chip ${chip === s.id ? 'active' : ''}`}
            onClick={() => setChip(s.id)}
          >
            <span>{s.label}</span>
            <span className="np-stat-chip-cnt">{s.count}</span>
          </button>
        ))}
      </div>

      {/* Clean Unified Action Bar */}
      <div className="np-fleet-toolbar">
        <div className="search-wrap" style={{ width: 260 }}>
          <Search size={14} />
          <input
            className="search-input"
            style={{ height: 34, fontSize: 12.5 }}
            placeholder={t('fleet.search')}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <select className="input-ctrl" style={{ width: 170, height: 34, fontSize: 12.5 }} value={selectedGroup} onChange={(e) => onSelectGroup(e.target.value)}>
          <option value="">{t('fleet.allGroups')}</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.device_count})</option>)}
        </select>

        <select className="input-ctrl" style={{ width: 130, height: 34, fontSize: 12.5 }} value={platformFilter} onChange={(e) => onPlatformChange(e.target.value)}>
          {['All', 'Windows', 'macOS', 'Android', 'iOS', 'Linux'].map((p) => <option key={p} value={p}>{p === 'All' ? 'All OS' : p}</option>)}
        </select>

        <button type="button" className="btn-secondary btn-sm" onClick={() => setAddingGrp((v) => !v)}>
          <Plus size={13} /> {t('fleet.newGroup')}
        </button>

        <div style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, position: 'relative' }}>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setColOpen((v) => !v)}>
            <SlidersHorizontal size={13} /> {t('fleet.columns')}
          </button>
          <div style={{ display: 'inline-flex', padding: 3, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border)', gap: 2 }}>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title={t('fleet.tableView')}
              style={{
                width: 30,
                height: 26,
                borderRadius: 6,
                border: 0,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: viewMode === 'table' ? 'var(--brand)' : 'transparent',
                color: viewMode === 'table' ? '#FFFFFF' : 'var(--ink-muted)',
              }}
            >
              <List size={14} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              title={t('fleet.cardView')}
              style={{
                width: 30,
                height: 26,
                borderRadius: 6,
                border: 0,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: viewMode === 'cards' ? 'var(--brand)' : 'transparent',
                color: viewMode === 'cards' ? '#FFFFFF' : 'var(--ink-muted)',
              }}
            >
              <LayoutGrid size={14} />
            </button>
          </div>

          {colOpen && (
            <div className="home-popover" style={{ width: 224, top: 38, right: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 8 }}>Visible Fleet Columns</div>
              <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
                {[
                  ['device', t('fleet.colDevice')],
                  ['user', t('fleet.colUser')],
                  ['model', t('fleet.colPlatform')],
                  ['health', t('fleet.colHealth')],
                  ['status', t('fleet.colStatus')],
                  ['localIp', t('fleet.colIp')],
                  ['serial', t('fleet.colSerial')],
                  ['lastSeen', t('fleet.colLastSeen')],
                  ['notes', t('fleet.colNotes')],
                ].map(([k, lbl]) => (
                  <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, cursor: 'pointer' }}>
                    <input type="checkbox" checked={Boolean(cols[k])} onChange={() => toggleCol(k)} /> {lbl}
                  </label>
                ))}
              </div>
              <button type="button" className="btn-cobalt btn-sm" style={{ width: '100%' }} onClick={() => setColOpen(false)}>{t('common.close')}</button>
            </div>
          )}
        </div>
      </div>

      {addingGrp && (
        <form onSubmit={createGroup} className="panel" style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}>
          <input className="input-ctrl" style={{ maxWidth: 320 }} value={newGrp} onChange={(e) => setNewGrp(e.target.value)} placeholder="e.g. Pune Engineering Laptops" required />
          <button type="submit" className="btn-cobalt btn-sm">{t('common.add')}</button>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setAddingGrp(false)}>{t('common.cancel')}</button>
        </form>
      )}

      {toast && (
        <div className="diag-box" style={{ background: 'var(--ok-soft)', borderColor: '#A7F3D0', color: '#065F46', fontWeight: 600 }}>
          {toast}
        </div>
      )}

      {/* VIEW A: Sleek Full-Width Table with Slide-Over Inspector */}
      {viewMode === 'table' ? (
        <div className="table-wrap" style={{ borderRadius: 12 }}>
          <table>
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  <input
                    type="checkbox"
                    checked={visible.length > 0 && selectedIds.length === visible.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? visible.map((d) => d.id) : [])}
                  />
                </th>
                {cols.device && <th>{t('fleet.colDevice')}</th>}
                {cols.user && <th>{t('fleet.colUser')}</th>}
                {cols.model && <th>{t('fleet.colPlatform')}</th>}
                {cols.health && <th>{t('fleet.colHealth')}</th>}
                {cols.status && <th>{t('fleet.colStatus')}</th>}
                {cols.localIp && <th>{t('fleet.colIp')}</th>}
                {cols.serial && <th>{t('fleet.colSerial')}</th>}
                {cols.lastSeen && <th>{t('fleet.colLastSeen')}</th>}
                {cols.notes && <th>{t('fleet.colNotes')}</th>}
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: 48, color: 'var(--ink-muted)' }}>{t('fleet.empty')}</td>
                </tr>
              ) : visible.map((d) => {
                const isMobile = d.platform === 'Android' || d.platform === 'iOS';
                const mdmIssue = d.mdm_channel_ok === 0 || d.orphaned_guid_count > 0;
                return (
                  <tr key={d.id} className="clickable-row" onClick={() => onInspectDevice(d.id, 'overview')}>
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(d.id)}
                        onChange={() => setSelectedIds((p) => (p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id]))}
                      />
                    </td>
                    {cols.device && (
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <span style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--brand-soft)', color: 'var(--brand-soft-ink)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            {isMobile ? <Smartphone size={14} /> : <Laptop size={14} />}
                          </span>
                          <div>
                            <div style={{ fontWeight: 700 }}>{d.hostname}</div>
                            <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>{d.os_version}</div>
                          </div>
                        </div>
                      </td>
                    )}
                    {cols.user && <td style={{ fontSize: 12.5 }}>{d.user_email || d.display_name}</td>}
                    {cols.model && (
                      <td>
                        <span className="badge badge-slate" style={{ marginRight: 6 }}>{d.platform}</span>
                        <span style={{ fontSize: 12 }}>{d.model}</span>
                      </td>
                    )}
                    {cols.health && (
                      <td>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className={`np-pill-dot ${mdmIssue ? 'bad' : 'ok'}`}>
                            {mdmIssue ? <ShieldAlert size={11} /> : <ShieldCheck size={11} />}
                            {mdmIssue ? (d.orphaned_guid_count > 0 ? 'GUID Drift' : 'Agent Only') : 'Dual OK'}
                          </span>
                          {d.os_login_enabled === 1 && (
                            <span className="badge badge-blue" style={{ fontSize: 10 }}>OS Login</span>
                          )}
                          {d.encryption_on ? <Lock size={12} color="#059669" title="Encrypted" /> : <Unlock size={12} color="#D97706" title="Not Encrypted" />}
                        </div>
                      </td>
                    )}
                    {cols.status && (
                      <td>
                        <span className={`np-pill-dot ${d.agent_online ? 'ok' : 'off'}`}>
                          <span className={`dot ${d.agent_online ? 'dot-green' : 'dot-slate'}`} />
                          {d.agent_online ? t('fleet.online') : t('fleet.offline')}
                        </span>
                      </td>
                    )}
                    {cols.localIp && <td className="mono" style={{ fontSize: 11.5 }}>{d.local_ip || '—'}</td>}
                    {cols.serial && <td className="mono" style={{ fontSize: 11 }}>{d.serial_number || '—'}</td>}
                    {cols.lastSeen && <td className="mono" style={{ fontSize: 11 }}>{d.last_seen || '—'}</td>}
                    {cols.notes && <td style={{ fontSize: 11.5, color: 'var(--ink-muted)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.notes || '—'}</td>}
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="btn-secondary btn-sm" style={{ marginRight: 5 }} onClick={() => onInspectDevice(d.id, 'terminal')} title="Remote Shell">
                        <Terminal size={12} />
                      </button>
                      <button type="button" className="btn-cobalt btn-sm" onClick={() => onInspectDevice(d.id, 'overview')}>
                        {t('fleet.inspect')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* VIEW B: Modern Device Card Grid */
        <div className="np-dev-cards">
          {visible.length === 0 ? (
            <div className="panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 40, color: 'var(--ink-muted)' }}>{t('fleet.empty')}</div>
          ) : visible.map((d) => {
            const mdmIssue = d.mdm_channel_ok === 0 || d.orphaned_guid_count > 0;
            const diskPct = Math.round(((d.disk_total_gb - d.disk_free_gb) / Math.max(1, d.disk_total_gb)) * 100);
            return (
              <div key={d.id} className="np-dev-card" onClick={() => onInspectDevice(d.id, 'overview')}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <span style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      {d.platform === 'Android' || d.platform === 'iOS' ? <Smartphone size={16} /> : <Laptop size={16} />}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.hostname}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.user_email}</div>
                    </div>
                  </div>
                  <span className={`np-pill-dot ${d.agent_online ? 'ok' : 'off'}`}>
                    {d.agent_online ? t('fleet.online') : t('fleet.offline')}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge badge-slate">{d.platform}</span>
                  <span className={`np-pill-dot ${mdmIssue ? 'bad' : 'ok'}`}>{mdmIssue ? 'MDM Issue' : 'Dual OK'}</span>
                  {d.os_login_enabled === 1 && <span className="badge badge-blue" style={{ fontSize: 10 }}>OS Login</span>}
                  <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 'auto' }}>{d.local_ip || '—'}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Cpu size={12} /> CPU {d.cpu_pct}%</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><HardDrive size={12} /> Disk {diskPct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Subtle Footer Summary */}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--ink-muted)', padding: '0 4px' }}>
        <span>
          <strong>{visible.length}</strong> devices shown • {selectedIds.length} {t('common.selected')}
        </span>
        <span className="mono">{counts.online} online • {counts.mdm} need attention</span>
      </div>
    </div>
  );
}
