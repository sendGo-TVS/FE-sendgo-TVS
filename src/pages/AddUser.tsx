import { FormEvent, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, ApiCallError } from '../api/client';
import { useAuth } from '../auth';
import type { User, UserRole } from '../api/types';

// Dedicated page for creating an app user.
export default function AddUser() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [creds, setCreds] = useState({ username: '', password: '' });
  const [role, setRole] = useState<UserRole>('user');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fail closed: only authenticated administrators may access this page
  if (session?.role !== 'admin') {
    return <Navigate to="/users" replace />;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post<User>('/v1/users', { ...creds, role });
      navigate('/users');
    } catch (err) {
      setError(err instanceof ApiCallError ? err.message : String(err));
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
        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={() => navigate('/users')}>Cancel</button>
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create user'}</button>
        </div>
        {error && <p className="note note-bad">{error}</p>}
      </form>
    </div>
  );
}
