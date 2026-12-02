import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiCallError } from '../api/client';
import type { Campaign, CampaignDetail } from '../api/types';
import { recipientBadge } from '../lib/status';

// Campaigns page: a list of campaigns with a "+" (top-right) that opens the
// New Campaign page. Supports single + bulk delete and per-recipient detail.
export default function SendMessage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadCampaigns() {
    try {
      const res = await api.get<{ campaigns: Campaign[] }>('/v1/campaigns');
      setCampaigns(res.campaigns);
    } catch {
      /* list is best-effort */
    }
  }

  useEffect(() => {
    loadCampaigns();
  }, []);

  async function openDetail(id: number | string) {
    try {
      setDetail(await api.get<CampaignDetail>(`/v1/campaigns/${id}`));
    } catch (err) {
      setError(err instanceof ApiCallError ? err.message : String(err));
    }
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function deleteOne(id: number | string) {
    if (!confirm('Delete this campaign and its recipients?')) return;
    setError(null);
    try {
      await api.del(`/v1/campaigns/${id}`);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(String(id));
        return next;
      });
      loadCampaigns();
    } catch (err) {
      setError(err instanceof ApiCallError ? err.message : String(err));
    }
  }

  async function deleteSelected() {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    if (!confirm(`Delete ${ids.length} campaign${ids.length === 1 ? '' : 's'}?`)) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await api.del<{ requested: number; deleted_count: number; deleted: string[] }>(
        '/v1/campaigns',
        { ids: ids.map(Number) },
      );
      if (res.deleted_count < res.requested) {
        setError(`Deleted ${res.deleted_count} of ${res.requested} — some no longer existed.`);
      }
      setSelectedIds(new Set());
      loadCampaigns();
    } catch (err) {
      setError(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Campaigns</h1>
        <p className="muted">Send a template to one or many recipients and track delivery.</p>
      </header>

      <div className="card">
        <div className="card-head">
          <h2>Campaigns</h2>
          <div className="card-head-actions">
            {selectedIds.size > 0 && (
              <button className="btn-danger" onClick={deleteSelected} disabled={deleting}>
                {deleting ? 'Deleting…' : `Delete selected (${selectedIds.size})`}
              </button>
            )}
            <Link className="icon-btn" to="/campaigns/add" title="New campaign" aria-label="New campaign">+</Link>
          </div>
        </div>

        {error && <p className="note note-bad">{error}</p>}

        {campaigns.length === 0 ? (
          <p className="muted">No campaigns yet — hit + to send one.</p>
        ) : (
          <ul className="list">
            {campaigns.map((c) => {
              const idStr = String(c.id);
              return (
                <li key={c.id} className="list-row">
                  <input
                    type="checkbox"
                    className="row-check"
                    checked={selectedIds.has(idStr)}
                    onChange={() => toggleSelected(idStr)}
                    aria-label={`Select ${c.name}`}
                  />
                  <div className="row-main clickable" onClick={() => openDetail(c.id)} title="View delivery status">
                    <strong>{c.name}</strong> <span className="tag">{c.template}</span>
                    <div className="muted small">
                      #{c.id} · {c.sent}/{c.total} sent{c.failed ? ` · ${c.failed} failed` : ''}{c.blocked ? ` · ${c.blocked} blocked` : ''}
                    </div>
                  </div>
                  <span className={`badge badge-${c.status === 'completed' ? 'approved' : c.status === 'failed' ? 'rejected' : 'pending'}`}>
                    {c.status}
                  </span>
                  <button className="btn-ghost" onClick={() => deleteOne(c.id)} title="Delete campaign">✕</button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {detail && <CampaignDetailModal detail={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function CampaignDetailModal({ detail, onClose }: { detail: CampaignDetail; onClose: () => void }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <h2>{detail.name}</h2>
        <div className="detail-row"><span className="detail-key">Template</span><span>{detail.template} ({detail.language})</span></div>
        <div className="detail-row"><span className="detail-key">Status</span><span>{detail.status}</span></div>
        <div className="detail-row"><span className="detail-key">Totals</span><span>{detail.sent} sent · {detail.failed} failed{detail.blocked ? ` · ${detail.blocked} blocked` : ''} · {detail.total} total</span></div>

        <h3>Recipients</h3>
        <ul className="list">
          {detail.recipients.map((r) => (
            <li key={r.id} className="list-row">
              <div>
                <strong>{r.phone_number}</strong>
                {r.wa_message_id && <div className="muted small">{r.wa_message_id}</div>}
                {r.error && <div className="note-bad small">{r.error}</div>}
              </div>
              <span className={recipientBadge(r.status)}>
                {r.status}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
