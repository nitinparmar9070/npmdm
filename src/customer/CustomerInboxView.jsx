import React, { useState } from 'react';
import { Mail, Reply, CheckSquare, MailOpen, RefreshCw, Search, Send } from 'lucide-react';
import { apiRequest } from '../api.js';

export function CustomerInboxView({ messages = [], onRefresh }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [search, setSearch] = useState('');
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [toast, setToast] = useState('');

  const filtered = messages.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.subject.toLowerCase().includes(q) ||
      m.sender.toLowerCase().includes(q) ||
      m.body.toLowerCase().includes(q)
    );
  });

  const activeMsg = filtered.find((m) => m.id === activeId) || null;

  async function markRead(ids, isRead) {
    if (!ids.length) return;
    await apiRequest('/api/customer/inbox/read', { method: 'PATCH', body: JSON.stringify({ ids, is_read: isRead }) }, 'customer');
    await onRefresh();
  }

  async function openMessage(m) {
    setActiveId(m.id);
    setReplyOpen(false);
    setReplyText('');
    if (!m.is_read) await markRead([m.id], 1);
  }

  async function sendReply(e) {
    e.preventDefault();
    if (!activeMsg || !replyText.trim()) return;
    await apiRequest(`/api/customer/inbox/${activeMsg.id}/reply`, { method: 'POST', body: JSON.stringify({ reply_text: replyText }) }, 'customer');
    setReplyText('');
    setReplyOpen(false);
    setToast('Reply saved to message thread.');
    setTimeout(() => setToast(''), 2000);
    await onRefresh();
  }

  function toggleAll() {
    if (selectedIds.length === filtered.length) setSelectedIds([]);
    else setSelectedIds(filtered.map((m) => m.id));
  }

  return (
    <div className="inbox-split">
      {/* Left list pane */}
      <div className="inbox-left">
        <div className="uem-toolbar">
          <button className="uem-tb-btn" onClick={toggleAll}>
            <CheckSquare size={13} /> Select All
          </button>
          <button
            className="uem-tb-btn"
            disabled={!activeMsg}
            onClick={() => setReplyOpen(true)}
          >
            <Reply size={13} /> Reply
          </button>
          <button
            className="uem-tb-btn"
            disabled={!selectedIds.length && !activeMsg}
            onClick={() => markRead(selectedIds.length ? selectedIds : activeMsg ? [activeMsg.id] : [], 1)}
          >
            <MailOpen size={13} /> Mark As Read
          </button>
          <button
            className="uem-tb-btn"
            disabled={!selectedIds.length && !activeMsg}
            onClick={() => markRead(selectedIds.length ? selectedIds : activeMsg ? [activeMsg.id] : [], 0)}
          >
            <Mail size={13} /> Mark As Unread
          </button>
          <div className="search-wrap" style={{ flex: 1, minWidth: 140 }}>
            <Search size={13} />
            <input
              className="search-input"
              style={{ height: 30, fontSize: 12 }}
              placeholder="Search inbox..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button className="uem-tb-btn" onClick={onRefresh} title="Refresh">
            <RefreshCw size={13} />
          </button>
        </div>

        <div className="inbox-list">
          {filtered.length === 0 ? (
            <div className="inbox-empty">
              <Mail size={44} strokeWidth={1.3} color="#94A3B8" />
              <div style={{ marginTop: 10, fontWeight: 600, color: '#475569' }}>No Message Found</div>
            </div>
          ) : (
            filtered.map((m) => (
              <div
                key={m.id}
                className={`inbox-row ${activeId === m.id ? 'active' : ''} ${!m.is_read ? 'unread' : ''}`}
                onClick={() => openMessage(m)}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(m.id)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    setSelectedIds((prev) =>
                      e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                    )
                  }
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: !m.is_read ? 700 : 600, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {m.subject}
                    </span>
                    <span className="badge badge-slate" style={{ fontSize: 10 }}>{m.category}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                    {m.sender} • <span className="mono" style={{ fontSize: 10.5 }}>{m.created_at}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right reading pane */}
      <div className="inbox-right">
        {!activeMsg ? (
          <div className="inbox-empty">
            <MailOpen size={46} strokeWidth={1.2} color="#94A3B8" />
            <div style={{ marginTop: 10, fontWeight: 600, color: '#64748B' }}>No Message Selected</div>
          </div>
        ) : (
          <div style={{ padding: 24, maxWidth: 740 }}>
            {toast && (
              <div className="diag-box" style={{ background: 'var(--ok-soft)', borderColor: '#A7F3D0', color: '#065F46' }}>
                {toast}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, borderBottom: '1px solid #E2E8F0', paddingBottom: 14, marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0F172A' }}>{activeMsg.subject}</h2>
                <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 4 }}>
                  From: <strong>{activeMsg.sender}</strong> • <span className="mono">{activeMsg.created_at}</span>
                </div>
              </div>
              <button className="btn-secondary btn-sm" onClick={() => setReplyOpen((v) => !v)}>
                <Reply size={13} /> Reply
              </button>
            </div>
            <p style={{ fontSize: 13.5, lineHeight: 1.65, color: '#1E293B', whiteSpace: 'pre-wrap' }}>{activeMsg.body}</p>

            {activeMsg.reply_text && (
              <div className="prop-box" style={{ marginTop: 18, borderLeft: '3px solid var(--brand)' }}>
                <div className="prop-label">Your Reply • {activeMsg.replied_at}</div>
                <div style={{ marginTop: 5, fontSize: 13, color: '#0F172A' }}>{activeMsg.reply_text}</div>
              </div>
            )}

            {replyOpen && (
              <form onSubmit={sendReply} style={{ marginTop: 18, display: 'grid', gap: 10 }}>
                <textarea
                  className="input-ctrl"
                  rows={3}
                  style={{ height: 'auto', padding: 10 }}
                  placeholder="Write your reply..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  required
                />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setReplyOpen(false)}>Cancel</button>
                  <button type="submit" className="btn-cobalt btn-sm"><Send size={12} /> Send Reply</button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
