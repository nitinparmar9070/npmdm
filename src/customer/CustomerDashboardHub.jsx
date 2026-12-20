import React, { useEffect, useState } from 'react';
import { Plus, Trash2, CheckCircle2, Star, Search, RefreshCw, X } from 'lucide-react';
import { apiRequest } from '../api.js';
import { CustomerDashboard } from './CustomerDashboard.jsx';

export function CustomerDashboardHub({ data, onInspectDevice, onNavigate, onQuickSync }) {
  const [sub, setSub] = useState('custom'); // 'custom' | 'favorite' | 'default'
  const [dashboards, setDashboards] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  async function loadDashboards() {
    try {
      const res = await apiRequest('/api/customer/dashboards', {}, 'customer');
      setDashboards(res.dashboards || []);
    } catch {}
  }

  useEffect(() => {
    loadDashboards();
  }, []);

  async function createDash(e) {
    e.preventDefault();
    if (!name.trim()) return;
    await apiRequest('/api/customer/dashboards', { method: 'POST', body: JSON.stringify({ name }) }, 'customer');
    setName('');
    setCreating(false);
    await loadDashboards();
  }

  async function deleteDash(id) {
    await apiRequest(`/api/customer/dashboards/${id}`, { method: 'DELETE' }, 'customer');
    setSelectedId(null);
    await loadDashboards();
  }

  async function makeDefault(id) {
    await apiRequest(`/api/customer/dashboards/${id}/default`, { method: 'POST' }, 'customer');
    await loadDashboards();
  }

  async function toggleStar(id) {
    await apiRequest(`/api/customer/dashboards/${id}/star`, { method: 'POST' }, 'customer');
    await loadDashboards();
  }

  const list = dashboards
    .filter((d) => (sub === 'favorite' ? d.starred === 1 : true))
    .filter((d) => !search.trim() || d.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="uem-sub-split">
      <aside className="uem-sub-rail">
        <div className="uem-sub-group-hdr">Dashboards</div>
        <button className={`uem-sub-item ${sub === 'custom' ? 'active' : ''}`} onClick={() => setSub('custom')}>
          Custom Dashboards
        </button>
        <button className={`uem-sub-item ${sub === 'favorite' ? 'active' : ''}`} onClick={() => setSub('favorite')}>
          Favorite Dashboards
        </button>
        <button className={`uem-sub-item ${sub === 'default' ? 'active' : ''}`} onClick={() => setSub('default')}>
          Default Dashboard
        </button>
      </aside>

      <section className="uem-sub-main">
        {sub === 'default' ? (
          <CustomerDashboard data={data} onInspectDevice={onInspectDevice} onNavigate={onNavigate} onQuickSync={onQuickSync} />
        ) : (
          <div>
            <div className="uem-breadcrumb">
              <strong>Dashboard</strong> <span>›</span> Dashboards <span>›</span>{' '}
              <span style={{ color: 'var(--brand)', fontWeight: 700 }}>
                {sub === 'favorite' ? 'Favorite Dashboards' : 'Custom Dashboards'}
              </span>
            </div>

            <div className="uem-toolbar" style={{ border: '1px solid #E2E8F0', borderBottom: 0, borderRadius: '6px 6px 0 0', justifyContent: 'flex-end' }}>
              <button className="uem-tb-btn" onClick={() => setCreating(true)}><Plus size={13} /> Create Dashboard</button>
              <button className="uem-tb-btn" disabled={!selectedId} onClick={() => deleteDash(selectedId)}><Trash2 size={13} /> Delete</button>
              <button className="uem-tb-btn" disabled={!selectedId} onClick={() => makeDefault(selectedId)}><CheckCircle2 size={13} /> Make Default</button>
              <div className="search-wrap" style={{ width: 200 }}>
                <Search size={13} />
                <input className="search-input" style={{ height: 28, fontSize: 12 }} placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <button className="uem-tb-btn" onClick={loadDashboards}><RefreshCw size={13} /></button>
            </div>

            <div className="table-wrap" style={{ borderRadius: '0 0 6px 6px' }}>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 34 }} />
                    <th>Name</th>
                    <th>Owner</th>
                    <th>Created</th>
                    <th>Access</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((d) => (
                    <tr key={d.id} className={selectedId === d.id ? 'home-row-active' : 'clickable-row'} onClick={() => setSelectedId(d.id)}>
                      <td onClick={(e) => { e.stopPropagation(); toggleStar(d.id); }}>
                        <Star size={14} color={d.starred ? '#F59E0B' : '#CBD5E1'} fill={d.starred ? '#F59E0B' : 'none'} />
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {d.name} {d.is_default === 1 && <span className="badge badge-blue" style={{ fontSize: 10 }}>Default</span>}
                      </td>
                      <td className="mono">{d.owner}</td>
                      <td className="mono" style={{ fontSize: 11.5 }}>{d.created_at}</td>
                      <td>{d.access_scope}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="btn-link-teal" onClick={() => setSub('default')}>View</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {creating && (
        <div className="modal-backdrop" onClick={() => setCreating(false)}>
          <form className="modal-card" onSubmit={createDash} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Create Custom Dashboard</h3>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setCreating(false)}><X size={16} /></button>
            </div>
            <div className="field">
              <label>Dashboard Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Executive Security Overview" required />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setCreating(false)}>Cancel</button>
              <button type="submit" className="btn-cobalt">Create</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
