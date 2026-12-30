import { useEffect, useState } from 'react';
import { api, ApiCallError } from '../../api/client';
import type { Connection, Tag, User, UserTag } from '../../api/types';
import Skeleton from '../Skeleton';

interface Props {
  user: User;
  // The user's linked connections (null while loading): their tags can be assigned.
  connections: Connection[] | null;
}

// Requests started before the editor renders (see preloadUserTags), so the
// popup's tags don't wait for its connections to load first.
const assignedRequests = new Map<string, Promise<UserTag[]>>();
const tagLists = new Map<string, Promise<Tag[]>>();

export function preloadUserTags(userId: number | string) {
  const key = String(userId);
  const p = api.get<{ tags: UserTag[] }>(`/v1/users/${key}/tags`).then((r) => r.tags);
  assignedRequests.set(key, p);
  p.catch(() => assignedRequests.delete(key));
  return p;
}

function connectionTags(connectionId: number | string) {
  const key = String(connectionId);
  let p = tagLists.get(key);
  if (!p) {
    p = api.get<{ tags: Tag[] }>(`/v1/tags?account_id=${Number(key)}`).then((r) => r.tags);
    tagLists.set(key, p);
    // Keep only for this popup's lifetime-ish: refetch next time it opens.
    p.finally(() => setTimeout(() => tagLists.delete(key), 30_000));
  }
  return p;
}

// Assign tags to a user. A non-admin user sees only inbox chats whose number is
// in one of their tags, and no chats when they have none.
export default function UserTagsEditor({ user, connections }: Props) {
  const [tagsByConn, setTagsByConn] = useState<Record<string, Tag[]>>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [assignedLoaded, setAssignedLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const fail = (err: unknown) => setMsg({ ok: false, text: err instanceof ApiCallError ? err.message : String(err) });

  // Changes when a connection is linked or unlinked.
  const connKey = (connections ?? []).map((c) => c.id).join(',');

  // The user's assigned tags: reuse the request the popup already started.
  useEffect(() => {
    let cancelled = false;
    const key = String(user.id);
    const req = assignedRequests.get(key) ?? preloadUserTags(user.id);
    assignedRequests.delete(key);
    req
      .then((list) => {
        if (cancelled) return;
        const ids = new Set(list.map((t) => Number(t.id)));
        setSelected(ids);
        setSaved(new Set(ids));
        setAssignedLoaded(true);
      })
      .catch((err) => !cancelled && fail(err));
    return () => {
      cancelled = true;
    };
  }, [user.id, connKey]);

  // Each linked connection's tags, all in parallel; a newly linked one loads on its own.
  useEffect(() => {
    let cancelled = false;
    for (const c of connections ?? []) {
      const key = String(c.id);
      connectionTags(c.id)
        .then((list) => !cancelled && setTagsByConn((prev) => ({ ...prev, [key]: list })))
        .catch((err) => !cancelled && fail(err));
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connKey]);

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
    <section className="ud-section">
      <div className="ud-section-head">
        <h3>Inbox tags</h3>
        {assignedLoaded && user.role !== 'admin' && (
          <span className={`ud-count${selected.size === 0 ? ' warn' : ''}`}>
            {selected.size === 0 ? 'No tags · no chats' : `${selected.size} selected`}
          </span>
        )}
      </div>
      <p className="muted small">
        {user.role === 'admin'
          ? "Admins see every inbox chat, so tags don't limit them."
          : 'This user sees only inbox chats from numbers in the selected tags.'}
      </p>

      {connections === null ? (
        <Skeleton rows={2} />
      ) : connections.length === 0 ? (
        <p className="muted small">Link a connection first to assign its tags.</p>
      ) : (
        connections.map((c) => {
          const list = tagsByConn[String(c.id)];
          return (
            <div key={c.id} className="tag-group">
              <span className="tag-group-title">{c.label || c.phone_number}</span>
              {!list || !assignedLoaded ? (
                <div className="tag-chips">
                  <span className="skeleton-chip" />
                  <span className="skeleton-chip" />
                  <span className="skeleton-chip" />
                </div>
              ) : list.length === 0 ? (
                <p className="muted small">No tags on this connection yet.</p>
              ) : (
                <div className="tag-chips">
                  {list.map((t) => {
                    const on = selected.has(Number(t.id));
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`tag-chip${on ? ' on' : ''}`}
                        aria-pressed={on}
                        onClick={() => toggle(Number(t.id))}
                      >
                        {on && <span aria-hidden="true">✓ </span>}
                        {t.tag}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })
      )}

      {assignedLoaded && !!connections?.length && (
        <div className="ud-footer">
          <span className="muted small">{changed ? 'Unsaved changes' : 'All changes saved'}</span>
          <button type="button" className="btn" onClick={save} disabled={saving || !changed}>
            {saving ? <><span className="spinner" /> Saving…</> : 'Save tags'}
          </button>
        </div>
      )}
      {msg && <p className={msg.ok ? 'note note-ok' : 'note note-bad'}>{msg.text}</p>}
    </section>
  );
}
