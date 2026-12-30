import { useEffect, useState } from 'react';
import { api, ApiCallError } from '../../api/client';
import type { Connection, Tag, User, UserTag } from '../../api/types';

interface Props {
  user: User;
  // The user's linked connections: their tags are the ones that can be assigned.
  connections: Connection[];
}

// Assign tags to a user. A non-admin user sees only inbox chats whose number is
// in one of their tags, and no chats when they have none.
export default function UserTagsEditor({ user, connections }: Props) {
  const [tagsByConn, setTagsByConn] = useState<Record<string, Tag[]>>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const connKey = connections.map((c) => c.id).join(',');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.get<{ tags: UserTag[] }>(`/v1/users/${user.id}/tags`),
      ...connections.map((c) =>
        api.get<{ tags: Tag[] }>(`/v1/tags?account_id=${Number(c.id)}`).then((r) => [String(c.id), r.tags] as const),
      ),
    ])
      .then(([assigned, ...lists]) => {
        if (cancelled) return;
        const ids = new Set((assigned as { tags: UserTag[] }).tags.map((t) => Number(t.id)));
        setSelected(ids);
        setSaved(new Set(ids));
        setTagsByConn(Object.fromEntries(lists as (readonly [string, Tag[]])[]));
      })
      .catch((err) => !cancelled && setMsg({ ok: false, text: err instanceof ApiCallError ? err.message : String(err) }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, connKey]);

  function toggle(id: number) {
    setMsg(null);
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await api.put<{ tags: UserTag[] }>(`/v1/users/${user.id}/tags`, { tag_ids: [...selected] });
      const ids = new Set(res.tags.map((t) => Number(t.id)));
      setSelected(ids);
      setSaved(new Set(ids));
      setMsg({ ok: true, text: 'Tags saved.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiCallError ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  }

  const changed = selected.size !== saved.size || [...selected].some((id) => !saved.has(id));

  return (
    <div>
      <h3>Inbox tags</h3>
      {user.role === 'admin' ? (
        <p className="muted small">Admins see every inbox chat, so tags don't limit them.</p>
      ) : (
        <p className="muted small">
          This user sees only inbox chats from numbers in the tags ticked here.
          {selected.size === 0 && <strong> With no tags, they see no chats.</strong>}
        </p>
      )}

      {loading ? (
        <p className="muted small">Loading tags…</p>
      ) : connections.length === 0 ? (
        <p className="muted small">Link a connection first to assign its tags.</p>
      ) : (
        connections.map((c) => {
          const list = tagsByConn[String(c.id)] ?? [];
          return (
            <div key={c.id}>
              <span className="field-label">{c.label ? `${c.label} · ${c.phone_number}` : c.phone_number}</span>
              {list.length === 0 ? (
                <p className="muted small">No tags on this connection yet.</p>
              ) : (
                list.map((t) => (
                  <label key={t.id} className="check-row">
                    <input type="checkbox" checked={selected.has(Number(t.id))} onChange={() => toggle(Number(t.id))} />
                    {t.tag}
                  </label>
                ))
              )}
            </div>
          );
        })
      )}

      {!loading && connections.length > 0 && (
        <div className="form-actions">
          <button type="button" className="btn" onClick={save} disabled={saving || !changed}>
            {saving ? 'Saving…' : 'Save tags'}
          </button>
        </div>
      )}
      {msg && <p className={msg.ok ? 'note note-ok' : 'note note-bad'}>{msg.text}</p>}
    </div>
  );
}
