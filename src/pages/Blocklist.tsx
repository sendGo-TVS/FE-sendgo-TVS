import { FormEvent, useEffect, useState } from 'react';
import { api, ApiCallError } from '../api/client';
import type { AddBlockedResponse, BlockedNumber, BlockedNumbersResponse, TagPagination } from '../api/types';
import { useConnections } from '../storage';
import { useToast } from '../components/Toast';

// Block list: numbers here never receive campaign messages from the selected
// connection. Campaigns still list them, marked "blocked".
export default function Blocklist() {
  const { items: connections } = useConnections();
  const toast = useToast();

  const [connectionId, setConnectionId] = useState<string>(connections[0] ? String(connections[0].id) : '');
  const [numbers, setNumbers] = useState<BlockedNumber[]>([]);
  const [pagination, setPagination] = useState<TagPagination | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!connectionId && connections[0]) setConnectionId(String(connections[0].id));
  }, [connections, connectionId]);

  useEffect(() => {
    if (!connectionId) {
      setNumbers([]);
      setPagination(null);
      return;
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionId, page, search]);

  async function load() {
    setLoading(true);
    try {
      const q = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : '';
      const res = await api.get<BlockedNumbersResponse>(
        `/v1/blocklist?account_id=${Number(connectionId)}&page=${page}&limit=50${q}`,
      );
      setNumbers(res.numbers ?? []);
      setPagination(res.pagination ?? null);
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    const tokens = text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!connectionId || tokens.length === 0) return;
    setAdding(true);
    try {
      const res = await api.post<AddBlockedResponse>('/v1/blocklist', {
        account_id: Number(connectionId),
        phone_numbers: tokens,
        reason: reason.trim() || undefined,
      });
      const skipped: string[] = [];
      if (res.existing > 0) skipped.push(`${res.existing} already blocked`);
      if (res.invalid > 0) skipped.push(`${res.invalid} invalid`);
      toast.success(
        `${res.added} number${res.added === 1 ? '' : 's'} blocked` + (skipped.length ? ` (${skipped.join(', ')})` : ''),
      );
      setText('');
      setReason('');
      if (page === 1) await load();
      else setPage(1);
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setAdding(false);
    }
  }

  async function onRemove(phone: string) {
    if (!confirm(`Unblock ${phone}? Campaigns will send to it again.`)) return;
    try {
      await api.del(`/v1/blocklist/${encodeURIComponent(phone)}?account_id=${Number(connectionId)}`);
      toast.success(`${phone} unblocked`);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    }
  }

  return (
    <div className="page">
      <header className="page-head dash-head">
        <div>
          <h1>Block List</h1>
          <p className="muted">
            Blocked numbers are skipped in every campaign from this connection and shown as “blocked” in the results.
          </p>
        </div>
        <div>
          <select className="select" value={connectionId} onChange={(e) => { setConnectionId(e.target.value); setPage(1); }}>
            <option value="">Select connection…</option>
            {connections.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.label ? `${c.label} · ${c.phone_number}` : c.phone_number}
              </option>
            ))}
          </select>
        </div>
      </header>

      {!connectionId ? (
        <div className="card tag-empty-state">
          <p className="muted">Select a connection to manage its block list.</p>
        </div>
      ) : (
        <>
          <form className="add-numbers-card" onSubmit={onAdd}>
            <h3>Block numbers</h3>
            <p className="muted small">Sri Lankan mobile numbers (+947… or 947…), one per line or comma-separated.</p>
            <textarea
              className="add-field"
              rows={4}
              placeholder={'94771234567\n94712345678'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={adding}
            />
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (optional), e.g. Asked to opt out"
              maxLength={200}
              disabled={adding}
            />
            <div className="add-numbers-actions">
              <span className="muted small">Numbers already in the list are skipped.</span>
              <button type="submit" className="btn" disabled={adding || !text.trim()}>
                {adding ? 'Blocking…' : '+ Add to Block List'}
              </button>
            </div>
          </form>

          <div className="card tag-numbers-panel">
            <div className="tag-header-bar">
              <div className="tag-header-info">
                <h2>Blocked numbers</h2>
                <span className="muted small">
                  {pagination ? `${pagination.total} number${pagination.total === 1 ? '' : 's'}` : ''}
                </span>
              </div>
              <div className="numbers-search-bar">
                <input
                  type="search"
                  className="numbers-search-input"
                  placeholder="Search numbers…"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                />
              </div>
            </div>

            {loading ? (
              <div className="tag-empty-state"><p className="muted">Loading…</p></div>
            ) : numbers.length === 0 ? (
              <div className="tag-empty-state">
                <p className="muted">{search ? 'No numbers match your search.' : 'No blocked numbers for this connection.'}</p>
              </div>
            ) : (
              <>
                <table className="tag-numbers-table">
                  <thead>
                    <tr>
                      <th>Phone Number</th>
                      <th>Reason</th>
                      <th>Blocked On</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {numbers.map((n) => (
                      <tr key={n.id}>
                        <td className="tag-number-cell">{n.phone_number}</td>
                        <td className="muted small">{n.reason || '—'}</td>
                        <td className="muted small">{new Date(n.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                        <td>
                          <button type="button" className="btn-ghost small" onClick={() => onRemove(n.phone_number)}>
                            Unblock ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {pagination && pagination.totalPages > 1 && (
                  <div className="tag-pagination">
                    <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
                    <div className="tag-pagination-btns">
                      <button type="button" className="btn-secondary small" disabled={pagination.page <= 1} onClick={() => setPage(pagination.page - 1)}>
                        ← Prev
                      </button>
                      <button type="button" className="btn-secondary small" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage(pagination.page + 1)}>
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
