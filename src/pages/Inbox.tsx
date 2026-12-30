import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiCallError, BASE_URL } from '../api/client';
import type { Conversation, ConversationThread, ThreadMessage } from '../api/types';
import { useConnections } from '../storage';
import { useToast } from '../components/Toast';

const LIST_POLL_MS = 8000;
const THREAD_POLL_MS = 5000;

// Inbox: WhatsApp-Web style chat — conversation list on the left, thread on the
// right. Both poll for live updates (WhatsApp can't push to the frontend).
export default function Inbox() {
  const { items: connections } = useConnections();
  const toast = useToast();
  const [connectionId, setConnectionId] = useState<string>(connections[0] ? String(connections[0].id) : '');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<string | null>(null); // from_number
  const [thread, setThread] = useState<ConversationThread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [replyImage, setReplyImage] = useState('');
  const [sending, setSending] = useState(false);
  // Non-admin with no tagged numbers on this connection: the inbox is empty on purpose.
  const [noTags, setNoTags] = useState(false);

  const loadConversations = useCallback(async () => {
    if (!connectionId) {
      setConversations([]);
      return;
    }
    try {
      const res = await api.get<{ conversations: Conversation[]; restricted?: boolean; tag_numbers?: number | null }>(
        `/v1/conversations?connection_id=${connectionId}`,
      );
      setConversations(res.conversations);
      setNoTags(!!res.restricted && !res.tag_numbers);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [connectionId]);

  const loadThread = useCallback(async (number: string) => {
    if (!connectionId) return;
    try {
      const res = await api.get<ConversationThread>(`/v1/conversations/${encodeURIComponent(number)}?connection_id=${connectionId}`);
      setThread(res);
    } catch {
      /* keep last thread on transient errors */
    }
  }, [connectionId]);

  // Send a free-text reply (only allowed inside the 24h window).
  async function sendReply(e: FormEvent) {
    e.preventDefault();
    const text = reply.trim();
    const image = replyImage.trim();
    if ((!text && !image) || !active || !connectionId) return; // at least one required
    setSending(true);
    try {
      await api.post(`/v1/conversations/${encodeURIComponent(active)}/reply`, {
        connection_id: Number(connectionId),
        text: text || undefined,   // caption when image is set
        image: image || undefined, // public https URL or media id
      });
      setReply('');
      setReplyImage('');
      await loadThread(active); // show it immediately
      loadConversations();
    } catch (err) {
      const msg = err instanceof ApiCallError ? err.message : String(err);
      toast.error(msg);
      // A 409 means the 24h window closed — refresh so the box disables.
      if (err instanceof ApiCallError && err.status === 409) loadThread(active);
    } finally {
      setSending(false);
    }
  }

  // Conversation list: load + poll. Reset the open thread on connection change.
  useEffect(() => {
    setActive(null);
    setThread(null);
    setReply('');
    setReplyImage('');
    loadConversations();
    const t = setInterval(loadConversations, LIST_POLL_MS);
    return () => clearInterval(t);
  }, [loadConversations]);

  // Open thread: load on select + poll while open.
  useEffect(() => {
    if (!active) return;
    loadThread(active);
    const t = setInterval(() => loadThread(active), THREAD_POLL_MS);
    return () => clearInterval(t);
  }, [active, loadThread]);

  return (
    <div className="page">
      <header className="page-head dash-head">
        <div>
          <h1>Inbox</h1>
          <p className="muted">Live WhatsApp chats for the selected number.</p>
        </div>
        <select className="select" value={connectionId} onChange={(e) => setConnectionId(e.target.value)}>
          <option value="">Select connection…</option>
          {connections.map((c) => (
            <option key={c.id} value={String(c.id)}>{c.label || c.phone_number} (#{c.id})</option>
          ))}
        </select>
      </header>

      {error && <p className="note note-bad">{error}</p>}

      <div className="chat-layout card">
        {/* Conversation list */}
        <aside className="chat-list">
          {!connectionId ? (
            <p className="muted chat-empty">Pick a connection.</p>
          ) : conversations.length === 0 ? (
            <p className="muted chat-empty">
              {noTags
                ? 'No tags with numbers are assigned to you on this connection. Ask an admin to assign you a tag.'
                : 'No conversations yet.'}
            </p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.from_number}
                className={`chat-item${active === c.from_number ? ' active' : ''}`}
                onClick={() => setActive(c.from_number)}
              >
                <div className="chat-item-top">
                  <span className="chat-name">{c.contact_name || c.from_number}</span>
                  <span className="chat-time">{fmtTime(c.last_at)}</span>
                </div>
                <div className="chat-preview">
                  {c.last_direction === 'outbound' && <span className="muted">You: </span>}
                  {c.last_media_url || c.last_media_id ? '📷 ' : ''}
                  {c.last_body || <span className="muted">({c.last_type || 'message'})</span>}
                </div>
              </button>
            ))
          )}
        </aside>

        {/* Thread */}
        <section className="chat-thread">
          {!active ? (
            <div className="chat-placeholder muted">Select a conversation to view messages.</div>
          ) : (
            <>
              <div className="chat-thread-head">
                {conversations.find((c) => c.from_number === active)?.contact_name || active}
                <span className="muted small"> · {active}</span>
              </div>
              <div className="chat-messages">
                {thread?.messages.length ? (
                  thread.messages.map((m, i) => (
                    <MessageBubble key={i} msg={m} connectionId={connectionId} />
                  ))
                ) : (
                  <p className="muted chat-empty">No messages.</p>
                )}
              </div>

              {/* Reply composer — free text only inside the 24h window */}
              {thread?.reply_window?.open === false ? (
                <div className="chat-closed">
                  24-hour window closed — send a template instead (Campaigns).
                </div>
              ) : (
                <form className="chat-composer" onSubmit={sendReply}>
                  {replyImage.trim() && (
                    <div className="reply-preview">
                      <img src={replyImage.trim()} alt="attachment preview" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      <button type="button" className="reply-preview-x" onClick={() => setReplyImage('')} aria-label="Remove image">×</button>
                    </div>
                  )}
                  <div className="chat-composer-row">
                    <input
                      value={replyImage}
                      onChange={(e) => setReplyImage(e.target.value)}
                      placeholder="Image URL (optional)"
                      disabled={sending || !thread}
                    />
                  </div>
                  <div className="chat-composer-row">
                    <input
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder={replyImage.trim() ? 'Caption (optional)' : 'Type a reply…'}
                      disabled={sending || !thread}
                    />
                    <button className="btn" type="submit" disabled={sending || (!reply.trim() && !replyImage.trim())}>
                      {sending ? 'Sending…' : 'Send'}
                    </button>
                  </div>
                </form>
              )}
              {thread?.reply_window?.open && thread.reply_window.expires_at && (
                <div className="chat-window-note muted small">
                  Replies close at {new Date(thread.reply_window.expires_at).toLocaleString()}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

// One chat bubble. Images get a small "!" toggle explaining media expiry.
function MessageBubble({ msg, connectionId }: { msg: ThreadMessage; connectionId: string }) {
  const [failed, setFailed] = useState(false);

  // Outbound templates/replies carry a direct URL; inbound customer media comes
  // as a media_id served by the backend proxy. Only proxy (media_id) images are
  // WhatsApp-hosted and expire, so the "!" note applies to those.
  const viaProxy = !msg.media_url && !!msg.media_id;
  const img = msg.media_url
    ? msg.media_url
    : msg.media_id
      ? `${BASE_URL}/v1/media/${msg.media_id}?connection_id=${connectionId}`
      : null;

  return (
    <div className={`chat-bubble ${msg.direction === 'outbound' ? 'out' : 'in'}`}>
      {img && (
        <div className="chat-img-wrap">
          {failed ? (
            <div className="chat-img-failed muted">Image unavailable — the media link may have expired.</div>
          ) : (
            <a href={img} target="_blank" rel="noreferrer">
              <img className="chat-bubble-img" src={img} alt="attachment" loading="lazy" onError={() => setFailed(true)} />
            </a>
          )}
          {viaProxy && !failed && (
            <span className="chat-img-info" role="note" tabIndex={0} aria-label="About this image">
              !
              <span className="chat-img-tip">
                WhatsApp media links expire about 30 days after the message is sent. Older images may no
                longer load — save anything you need to keep.
              </span>
            </span>
          )}
        </div>
      )}
      {msg.body && <div className="chat-bubble-body">{msg.body}</div>}
      {!img && !msg.body && <div className="chat-bubble-body muted">({msg.type || 'message'})</div>}
      <div className="chat-bubble-time">{fmtTime(msg.received_at)}</div>
    </div>
  );
}

// UTC ISO -> local short time.
function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
