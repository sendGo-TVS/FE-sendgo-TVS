import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiCallError } from '../api/client';
import type { StatusPost } from '../api/types';
import { useConnections } from '../storage';
import { useToast } from '../components/Toast';

const COLORS = ['#25D366', '#128C7E', '#075E54', '#34B7F1', '#7E57C2', '#E91E63', '#FF7043', '#263238'];

// Status page: post a WhatsApp Status (story) that the number's contacts see
// for 24 hours, plus a history of past posts.
export default function Status() {
  const { items: connections } = useConnections();
  const toast = useToast();
  const [connectionId, setConnectionId] = useState<string>(connections[0] ? String(connections[0].id) : '');
  const [type, setType] = useState<'text' | 'image'>('text');
  const [caption, setCaption] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [media, setMedia] = useState('');
  const [onlyTo, setOnlyTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<StatusPost[]>([]);

  const loadHistory = useCallback(async () => {
    if (!connectionId) return setHistory([]);
    try {
      const res = await api.get<{ statuses: StatusPost[] }>(`/v1/status?connection_id=${connectionId}`);
      setHistory(res.statuses);
    } catch {
      /* history is best-effort */
    }
  }, [connectionId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const contacts = onlyTo.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!connectionId) return toast.warning('Pick a connection.');
    if (type === 'text' && !caption.trim()) return toast.warning('Write the status text.');
    if (type === 'image' && !media.trim()) return toast.warning('Add an image URL.');
    if (!contacts.length && !confirm('Post this status to ALL your WhatsApp contacts?')) return;

    setBusy(true);
    try {
      await api.post<StatusPost>('/v1/status', {
        connection_id: Number(connectionId),
        type,
        caption: caption.trim() || undefined,
        ...(type === 'text' ? { background_color: color } : { media: media.trim() }),
        ...(contacts.length ? { contacts } : {}),
      });
      toast.success(contacts.length ? `Status posted for ${contacts.length} number${contacts.length === 1 ? '' : 's'}.` : 'Status posted to all contacts.');
      setCaption('');
      setMedia('');
      loadHistory();
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head dash-head">
        <div>
          <h1>Status</h1>
          <p className="muted">Post a WhatsApp Status — your contacts see it for 24 hours.</p>
        </div>
        <select className="select" value={connectionId} onChange={(e) => setConnectionId(e.target.value)}>
          <option value="">Select connection…</option>
          {connections.map((c) => (
            <option key={c.id} value={String(c.id)}>{c.label || c.phone_number} (#{c.id})</option>
          ))}
        </select>
      </header>

      <div className="grid">
        <form className="card" onSubmit={submit}>
          <div className="card-head">
            <h2>New status</h2>
            <div className="range-tabs" role="tablist">
              {(['text', 'image'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={type === t}
                  className={`range-tab${type === t ? ' active' : ''}`}
                  onClick={() => setType(t)}
                >
                  {t === 'text' ? 'Text' : 'Image'}
                </button>
              ))}
            </div>
          </div>

          {type === 'image' && (
            <label>
              Image URL
              <input value={media} onChange={(e) => setMedia(e.target.value)} placeholder="https://…/image.jpg (public URL)" />
            </label>
          )}

          <label>
            {type === 'text' ? 'Text' : <>Caption <span className="muted">(optional)</span></>}
            <textarea className="add-field" value={caption} onChange={(e) => setCaption(e.target.value)} rows={3} placeholder="ඔබ සුදානම්ද? Play the game and win!" />
          </label>

          {type === 'text' && (
            <>
              <label className="field-label">Background</label>
              <div className="color-swatches">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`color-swatch${color === c ? ' active' : ''}`}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                    aria-label={`Background ${c}`}
                  />
                ))}
              </div>
            </>
          )}

          <label>
            Only show to <span className="muted">(optional — leave empty for all contacts)</span>
            <input value={onlyTo} onChange={(e) => setOnlyTo(e.target.value)} placeholder="94771234567, 94761234567" />
          </label>
          <p className="muted small">Tip: put your own number here to test a status before posting it to everyone.</p>

          <div className="form-actions">
            <button className="btn" type="submit" disabled={busy || !connectionId}>
              {busy ? 'Posting…' : contacts.length ? `Post for ${contacts.length} number${contacts.length === 1 ? '' : 's'}` : 'Post to all contacts'}
            </button>
          </div>
        </form>

        <div className="card">
          <h2>Preview</h2>
          {type === 'text' ? (
            <div className="status-preview" style={{ background: color }}>
              {caption || <span style={{ opacity: 0.6 }}>Your status text…</span>}
            </div>
          ) : (
            <div className="status-preview image" style={media.trim() ? { backgroundImage: `url("${media.trim()}")` } : undefined}>
              {caption ? <span>{caption}</span> : !media.trim() && <span className="muted">Image preview</span>}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h2>Recent posts</h2>
        {history.length === 0 ? (
          <p className="muted">No status posts yet.</p>
        ) : (
          <ul className="list">
            {history.map((s) => (
              <li key={s.id} className="list-row">
                <span
                  className="status-thumb"
                  style={s.type === 'image' && s.media_url ? { backgroundImage: `url("${s.media_url}")` } : { background: s.background_color ?? COLORS[0] }}
                />
                <div className="row-main">
                  <strong>{s.caption || (s.type === 'image' ? 'Image' : '(no text)')}</strong>
                  <div className="muted small">
                    {new Date(s.created_at).toLocaleString()} · {s.audience ? `${s.audience.length} number${s.audience.length === 1 ? '' : 's'}` : 'all contacts'}
                  </div>
                </div>
                <span className={`badge badge-${isLive(s.created_at) ? 'approved' : 'pending'}`}>
                  {isLive(s.created_at) ? 'live' : 'expired'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// WhatsApp removes a status 24 hours after posting.
const isLive = (iso: string) => Date.now() - new Date(iso).getTime() < 24 * 60 * 60 * 1000;
