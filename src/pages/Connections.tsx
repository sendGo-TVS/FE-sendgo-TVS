import { FormEvent, useState } from 'react';
import { api, ApiCallError } from '../api/client';
import type { Connection } from '../api/types';
import { useConnections } from '../storage';

const EMPTY = {
  access_token: '',
  label: '',
};

// Create or edit a WhatsApp connection (POST /v1/connections). A connection is
// a Whapi.Cloud channel: the backend checks the token with Whapi and reads the
// linked phone number, and re-saving the same channel updates it.
// Connections are kept in a local list (the backend has no list-all endpoint).
export default function Connections() {
  const { items, add, remove } = useConnections();
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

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
        <p className="muted">Connect a WhatsApp number through its Whapi.Cloud channel token.</p>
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
            Whapi channel token
            <input value={form.access_token} onChange={set('access_token')} placeholder="From your channel in the Whapi dashboard" type="password" required />
          </label>
          <p className="muted small">
            In the Whapi dashboard, scan the channel's QR code with WhatsApp (Linked devices) first. The phone number is detected automatically.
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
                  <button
                    className="btn-ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (editingId === c.id) cancelEdit();
                      remove((x) => x.id === c.id);
                    }}
                    title="Remove from this list"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
