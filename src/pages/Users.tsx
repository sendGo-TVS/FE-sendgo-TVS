import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiCallError } from '../api/client';
import { useAuth } from '../auth';
import type { Connection, User } from '../api/types';
import { connectionLabel, fetchAllConnections } from '../api/allConnections';
import UserTagsEditor from '../components/tags/UserTagsEditor';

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
  const [allConnections, setAllConnections] = useState<Connection[]>([]);
  const [linkId, setLinkId] = useState('');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function linkConnection(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.post<{ connections: Connection[] }>(
        `/v1/users/${user.id}/connections`,
        { connection_id: Number(linkId) },
      );
      setConnections(res.connections);
      setLinkId('');
      setMsg({ ok: true, text: 'Connection linked.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiCallError ? err.message : String(err) });
    }
  }

  const linkedIds = new Set((connections ?? []).map((c) => String(c.id)));
  const unlinked = allConnections.filter((c) => !linkedIds.has(String(c.id)));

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

        <h3>Linked connections</h3>
        {connections === null ? (
          <p className="muted small">Loading connections…</p>
        ) : connections.length === 0 ? (
          <p className="muted small">No WhatsApp connections linked to this user yet.</p>
        ) : (
          <ul className="list">
            {connections.map((c) => (
              <li key={c.id} className="list-row">
                <div>
                  <strong>{c.label || c.phone_number}</strong>
                  <div className="muted small">#{c.id} · {c.phone_number} · channel {c.phone_number_id}</div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form className="inline-form" onSubmit={linkConnection}>
          <select className="select" value={linkId} onChange={(e) => setLinkId(e.target.value)} required>
            <option value="">
              {unlinked.length ? 'Select a connection to link…' : 'All connections are already linked'}
            </option>
            {unlinked.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {connectionLabel(c)} (#{c.id})
              </option>
            ))}
          </select>
          <button className="btn" type="submit" disabled={!linkId}>Link</button>
        </form>
        {msg && <p className={msg.ok ? 'note note-ok' : 'note note-bad'}>{msg.text}</p>}

        {connections !== null && <UserTagsEditor user={user} connections={connections} />}
      </div>
    </div>
  );
}
