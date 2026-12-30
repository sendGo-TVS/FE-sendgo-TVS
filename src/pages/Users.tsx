import { ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiCallError } from '../api/client';
import { useAuth } from '../auth';
import type { Connection, User } from '../api/types';
import { fetchAllConnections } from '../api/allConnections';
import UserTagsEditor, { preloadUserTags } from '../components/tags/UserTagsEditor';
import Skeleton from '../components/Skeleton';
import ConfirmDialog from '../components/ConfirmDialog';

// Users tab: lists all app users (GET /v1/users), with a "+" to add one and
// click-a-user to view their details + linked WhatsApp connections.
export default function Users() {
  const { session } = useAuth();
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<User | null>(null);

  async function loadUsers() {
    setError(null);
    try {
      const res = await api.get<{ users: User[] }>('/v1/users');
      setUsers(res.users);
    } catch (err) {
      setUsers([]);
      setError(
        err instanceof ApiCallError && err.status === 404
          ? 'Listing users needs a GET /v1/users endpoint on the backend.'
          : err instanceof ApiCallError
            ? err.message
            : String(err),
      );
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  const admins = (users ?? []).filter((u) => u.role === 'admin');
  const standardUsers = (users ?? []).filter((u) => u.role !== 'admin');

  return (
    <div className="page">
      <header className="page-head">
        <h1>Users</h1>
        <p className="muted">App users and their linked WhatsApp connections.</p>
      </header>

      {error && <p className="note note-bad">{error}</p>}

      {users === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="user-sections">
          <UserSection
            title="Admin"
            users={admins}
            emptyText="No admin found."
            onSelect={setSelected}
            action={
              session?.role === 'admin' ? (
                <Link className="icon-btn" to="/users/add" title="Add user" aria-label="Add user">+</Link>
              ) : undefined
            }
          />

          <UserSection
            title="Users"
            users={standardUsers}
            emptyText="No users found."
            onSelect={setSelected}
          />
        </div>
      )}

      {selected && <UserDetailModal user={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function UserSection({
  title,
  users,
  emptyText,
  onSelect,
  action,
}: {
  title: string;
  users: User[];
  emptyText: string;
  onSelect: (user: User) => void;
  action?: ReactNode;
}) {
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title} ({users.length})</h2>
        {action}
      </div>
      {users.length === 0 ? (
        <p className="muted small">{emptyText}</p>
      ) : (
        <ul className="list">
          {users.map((u) => (
            <li
              key={u.id}
              className="list-row clickable"
              onClick={() => onSelect(u)}
            >
              <div>
                <strong>{u.username}</strong>
                <div className="muted small">
                  #{u.id}{u.created_at ? ` · ${new Date(u.created_at).toLocaleDateString()}` : ''}
                </div>
              </div>
              <span className="tag">view</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UserDetailModal({ user, onClose }: { user: User; onClose: () => void }) {
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [allConnections, setAllConnections] = useState<Connection[] | null>(null);
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function loadConnections() {
    setMsg(null);
    try {
      const res = await api.get<{ connections: Connection[] }>(`/v1/users/${user.id}/connections`);
      setConnections(res.connections);
    } catch (err) {
      setConnections([]);
      setMsg({ ok: false, text: err instanceof ApiCallError ? err.message : String(err) });
    }
  }

  useEffect(() => {
    loadConnections();
    fetchAllConnections().then(setAllConnections).catch(() => setAllConnections([]));
    // Start loading tags at once, in parallel with the connections.
    preloadUserTags(user.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Click a card to link it, or a linked card to unlink it (after the popup).
  const [unlinking, setUnlinking] = useState<Connection | null>(null);

  function onCardClick(c: Connection) {
    if (linkedIds.has(String(c.id))) setUnlinking(c);
    else toggleConnection(c);
  }

  async function toggleConnection(c: Connection) {
    const id = String(c.id);
    const unlink = linkedIds.has(id);
    setMsg(null);
    setLinkingId(id);
    try {
      const res = unlink
        ? await api.del<{ connections: Connection[] }>(`/v1/users/${user.id}/connections/${Number(id)}`)
        : await api.post<{ connections: Connection[] }>(`/v1/users/${user.id}/connections`, { connection_id: Number(id) });
      setConnections(res.connections);
      setMsg({ ok: true, text: unlink ? 'Connection unlinked.' : 'Connection linked.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiCallError ? err.message : String(err) });
    } finally {
      setLinkingId(null);
    }
  }

  const linkedIds = new Set((connections ?? []).map((c) => String(c.id)));
  // Every connection, linked ones first; until the full list loads, show the linked ones.
  const shown = [
    ...(connections ?? []),
    ...(allConnections ?? []).filter((c) => !linkedIds.has(String(c.id))),
  ];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <h2>{user.username}</h2>
        <div className="detail-row"><span className="detail-key">ID</span><span>#{user.id}</span></div>

        <div className="detail-row">
          <span className="detail-key">Role</span>
          <span>
            {user.role === 'admin' ? (
              <span className="pill pill-good">Admin</span>
            ) : (
              <span className="pill">User</span>
            )}
          </span>
        </div>

        {user.created_at && (
          <div className="detail-row">
            <span className="detail-key">Created</span>
            <span>{new Date(user.created_at).toLocaleString()}</span>
          </div>
        )}

        <section className="ud-section">
          <div className="ud-section-head">
            <h3>Connections</h3>
            {connections !== null && <span className="ud-count">{connections.length} linked</span>}
          </div>
          <p className="muted small">Linked connections are ticked. Click a connection to link or unlink it.</p>

          {connections === null ? (
            <Skeleton rows={2} />
          ) : shown.length === 0 ? (
            <p className="muted small">No connections available.</p>
          ) : (
            <div className="conn-options">
              {shown.map((c) => {
                const id = String(c.id);
                const linked = linkedIds.has(id);
                const busy = linkingId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`conn-option${linked ? ' linked' : ''}`}
                    disabled={linkingId !== null}
                    onClick={() => onCardClick(c)}
                    title={linked ? 'Click to unlink' : 'Click to link'}
                    aria-pressed={linked}
                  >
                    <span className="conn-check" aria-hidden="true">{linked ? '✓' : ''}</span>
                    <span className="conn-text">
                      <strong>{c.label || c.phone_number}</strong>
                      <span className="muted small">{c.phone_number} · #{id}</span>
                    </span>
                    {busy ? (
                      <span className="spinner" />
                    ) : linked ? (
                      <span className="conn-linked">
                        <span className="pill pill-good">Linked</span>
                        <span className="conn-unlink">Unlink</span>
                      </span>
                    ) : (
                      <span className="conn-action">Link</span>
                    )}
                  </button>
                );
              })}
              {allConnections === null && <Skeleton rows={1} />}
            </div>
          )}
          {msg && <p className={msg.ok ? 'note note-ok' : 'note note-bad'}>{msg.text}</p>}
        </section>

        <UserTagsEditor user={user} connections={connections} />

        {unlinking && (
          <ConfirmDialog
            tone="danger"
            title="Unlink this connection?"
            confirmLabel="Unlink"
            message={
              <p>
                <strong>{user.username}</strong> will lose access to{' '}
                <strong>{unlinking.label || unlinking.phone_number}</strong>, and their inbox tags on it are removed.
              </p>
            }
            onConfirm={() => toggleConnection(unlinking)}
            onClose={() => setUnlinking(null)}
          />
        )}
      </div>
    </div>
  );
}
