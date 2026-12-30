import { FormEvent, useState } from 'react';
import { api, ApiCallError } from '../api/client';
import type { Connection } from '../api/types';
import { useConnections } from '../storage';
import { useAuth } from '../auth';
import ConfirmDialog from '../components/ConfirmDialog';
import { clearCachedTemplates } from '../api/templateCache';

const EMPTY = {
  access_token: '',
  label: '',
};

// Create or edit a WhatsApp connection (POST /v1/connections). A connection is
// a channel: the backend checks the token and reads the
// linked phone number, and re-saving the same channel updates it.
// Admins can delete a connection for everyone, after confirming in a popup.
export default function Connections() {
  const { items, add, remove } = useConnections();
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deleting, setDeleting] = useState<Connection | null>(null);
  const { session } = useAuth();
  const isAdmin = session?.role === 'admin';

  async function deleteConnection(c: Connection) {
    try {
      await api.del(`/v1/connections/${Number(c.id)}`);
    } catch (err) {
      // Already gone on the server: still drop it from this list.
      if (!(err instanceof ApiCallError && err.status === 404)) throw err;
    }
    if (editingId === c.id) cancelEdit();
    remove((x) => String(x.id) === String(c.id));
    clearCachedTemplates(Number(c.id));
    setMsg({ ok: true, text: `Connection ${c.label || c.phone_number} deleted.` });
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // Load a saved connection into the form for editing.
  function startEdit(c: Connection) {
    setForm({
      access_token: c.access_token ?? '',
      label: c.label ?? '',
    });
    setEditingId(c.id);
    setMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setForm(EMPTY);
    setEditingId(null);
    setMsg(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const conn = await api.post<Connection>('/v1/connections', {
        access_token: form.access_token.trim(),
        label: form.label || undefined,
      });
      // The API returns the full row (token included), so editing can prefill it.
      remove((x) => String(x.id) === String(conn.id)); // replace any existing entry
      add(conn);
      setForm(EMPTY);
      setEditingId(null);
      setMsg({ ok: true, text: `Connection #${conn.id} saved — linked to ${conn.phone_number}.` });
    } catch (err) {
      const m = err instanceof ApiCallError ? err.message : String(err);
      setMsg({ ok: false, text: m });
    } finally {
      setBusy(false);
    }
  }

  const editing = editingId !== null;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Connections</h1>
        <p className="muted">Connect a WhatsApp number with its token.</p>
      </header>

      <div className="grid">
        <form className="card" onSubmit={onSubmit}>
          <div className="card-head">
            <h2>{editing ? `Edit connection #${editingId}` : 'Add connection'}</h2>
            {editing && (
              <button type="button" className="link" onClick={cancelEdit}>
                Cancel
              </button>
            )}
          </div>
          <label>
            Token
            <input value={form.access_token} onChange={set('access_token')} placeholder="Paste your token" type="password" required />
          </label>
          <p className="muted small">
            Scan the channel's QR code with WhatsApp (Linked devices) first. The phone number is detected automatically.
          </p>
          <label>
            Label <span className="muted">(optional)</span>
            <input value={form.label} onChange={set('label')} placeholder="Main support line" />
          </label>

          <button className="btn" disabled={busy} type="submit">
            {busy ? 'Checking…' : editing ? 'Update connection' : 'Save connection'}
          </button>
          {msg && <p className={msg.ok ? 'note note-ok' : 'note note-bad'}>{msg.text}</p>}
        </form>

        <div className="card">
          <h2>Saved connections</h2>
          {items.length === 0 ? (
            <p className="muted">No connections yet.</p>
          ) : (
            <ul className="list">
              {items.map((c) => (
                <li
                  key={c.id}
                  className={`list-row clickable${editingId === c.id ? ' selected' : ''}`}
                  onClick={() => startEdit(c)}
                  title="Click to edit"
                >
                  <div>
                    <strong>{c.label || c.phone_number}</strong>
                    <div className="muted small">
                      #{c.id} · {c.phone_number} · channel {c.phone_number_id}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      className="btn-ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleting(c);
                      }}
                      title="Delete connection"
                      aria-label={`Delete ${c.label || c.phone_number}`}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {deleting && (
        <ConfirmDialog
          tone="danger"
          title="Delete this connection?"
          confirmLabel="Delete connection"
          requireText={deleting.phone_number}
          message={
            <>
              <p>
                <strong>{deleting.label || deleting.phone_number}</strong> ({deleting.phone_number}) will be deleted for
                everyone. This also permanently deletes its:
              </p>
              <ul>
                <li>templates and campaigns (with delivery history)</li>
                <li>tags and their numbers, and the block list</li>
                <li>links to users</li>
              </ul>
              <p className="muted small">This can't be undone. The WhatsApp number itself isn't affected.</p>
            </>
          }
          onConfirm={() => deleteConnection(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
