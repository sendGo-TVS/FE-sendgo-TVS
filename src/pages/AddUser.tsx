import { FormEvent, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, ApiCallError } from '../api/client';
import { useAuth } from '../auth';
import type { Connection, User, UserRole } from '../api/types';
import { connectionLabel, fetchAllConnections } from '../api/allConnections';

// Dedicated page for creating an app user.
export default function AddUser() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [creds, setCreds] = useState({ username: '', password: '' });
  const [role, setRole] = useState<UserRole>('user');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allConnections, setAllConnections] = useState<Connection[]>([]);
  const [linkIds, setLinkIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (session?.role !== 'admin') return;
    fetchAllConnections().then(setAllConnections).catch(() => setAllConnections([]));
  }, [session?.role]);

  function toggleLink(id: string) {
    setLinkIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  // Fail closed: only authenticated administrators may access this page
  if (session?.role !== 'admin') {
    return <Navigate to="/users" replace />;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    let created: User;
    try {
      created = await api.post<User>('/v1/users', { ...creds, role });
    } catch (err) {
      setError(err instanceof ApiCallError ? err.message : String(err));
      setBusy(false);
      return;
    }
    try {
      for (const id of linkIds) {
        await api.post(`/v1/users/${created.id}/connections`, { connection_id: Number(id) });
      }
      navigate('/users');
    } catch (err) {
      const why = err instanceof ApiCallError ? err.message : String(err);
      setError(`User created, but linking a connection failed: ${why}. Link it from the Users page.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <button className="link" onClick={() => navigate('/users')}>← Back to users</button>
        <h1>Add user</h1>
        <p className="muted">Create an app user (username + password + role).</p>
      </header>

      <form className="card" onSubmit={submit}>
        <label>
          Username
          <input
            value={creds.username}
            onChange={(e) => setCreds((c) => ({ ...c, username: e.target.value }))}
            placeholder="alice"
            required
            autoFocus
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={creds.password}
            onChange={(e) => setCreds((c) => ({ ...c, password: e.target.value }))}
            required
          />
        </label>
        <label>
          Role
          <select
            className="select block"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
          >
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <div>
          <span className="field-label">Connections <span className="muted">(optional)</span></span>
          {allConnections.length === 0 ? (
            <p className="muted small">No connections available.</p>
          ) : (
            allConnections.map((c) => (
              <label key={c.id} className="check-row">
                <input
                  type="checkbox"
                  checked={linkIds.has(String(c.id))}
                  onChange={() => toggleLink(String(c.id))}
                />
                {connectionLabel(c)} <span className="muted small">#{c.id}</span>
              </label>
            ))
          )}
        </div>
        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={() => navigate('/users')}>Cancel</button>
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create user'}</button>
        </div>
        {error && <p className="note note-bad">{error}</p>}
      </form>
    </div>
  );
}
