import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiCallError } from '../api/client';
import { fetchTemplates } from '../api/templateCache';
import type { TemplateKind } from '../api/types';
import { useConnections } from '../storage';
import { useToast } from '../components/Toast';
import TemplateBubble from '../components/TemplateBubble';

type ButtonType = 'url' | 'call' | 'copy' | 'reply';
interface DraftButton {
  type: ButtonType;
  text: string;
  value: string; // url / phone number / code, depending on type
}

type HeaderFormat = 'NONE' | 'TEXT' | 'IMAGE';

const KINDS: { kind: TemplateKind; label: string }[] = [
  { kind: 'message', label: 'Message' },
  { kind: 'buttons', label: 'Buttons' },
  { kind: 'poll', label: 'Poll' },
];
const BUTTON_TYPES: { type: ButtonType; label: string; placeholder: string; preview: string }[] = [
  { type: 'url', label: 'Link', placeholder: 'https://…', preview: 'URL' },
  { type: 'call', label: 'Call', placeholder: '94771234567', preview: 'PHONE_NUMBER' },
  { type: 'copy', label: 'Copy code', placeholder: 'WIN50', preview: 'COPY_CODE' },
  { type: 'reply', label: 'Reply', placeholder: '', preview: 'QUICK_REPLY' },
];
const MAX_BUTTONS = 3;
const MAX_BUTTON_TEXT = 20;
const MAX_POLL_OPTIONS = 12;

// Saves a template via POST /v1/whatsapp/:connectionId/templates (stored by the
// backend and usable right away), with a live WhatsApp preview. Three kinds:
// a plain message, a message with real WhatsApp buttons, or a poll.
export default function AddTemplate() {
  const navigate = useNavigate();
  const toast = useToast();
  const { items: connections } = useConnections();

  const [connectionId, setConnectionId] = useState<string>(connections[0] ? String(connections[0].id) : '');
  const [kind, setKind] = useState<TemplateKind>('message');
  const [form, setForm] = useState({ name: '', language: 'en_US', body: '', footer: '' });
  // A template has at most one header, in one format.
  const [header, setHeader] = useState({ format: 'NONE' as HeaderFormat, text: '', media: '' });
  const [buttons, setButtons] = useState<DraftButton[]>([{ type: 'url', text: '', value: '' }]);
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [multiple, setMultiple] = useState(false);
  const [busy, setBusy] = useState(false);

  const isPoll = kind === 'poll';
  const setH = (patch: Partial<typeof header>) => setHeader((h) => ({ ...h, ...patch }));
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // Template names must be simple words: lowercase, spaces -> underscore.
  const setName = (e: { target: { value: string } }) =>
    setForm((f) => ({
      ...f,
      name: e.target.value.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, ''),
    }));

  const setButton = (i: number, patch: Partial<DraftButton>) =>
    setButtons((prev) => prev.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const setOption = (i: number, value: string) =>
    setPollOptions((prev) => prev.map((o, j) => (j === i ? value : o)));

  const filledButtons = buttons.filter((b) => b.text.trim());
  const filledOptions = pollOptions.map((o) => o.trim()).filter(Boolean);

  function buildHeader() {
    if (header.format === 'TEXT' && header.text.trim()) return { format: 'TEXT', text: header.text.trim() };
    if (header.format === 'IMAGE' && header.media.trim()) return { format: 'IMAGE', example: header.media.trim() };
    return undefined;
  }

  function buildPayload() {
    const base = { name: form.name.trim(), language: form.language.trim() || 'en_US', body: form.body.trim() };
    if (isPoll) return { ...base, poll: { options: filledOptions, multiple } };
    return {
      ...base,
      header: buildHeader(),
      footer: form.footer.trim() || undefined,
      buttons:
        kind === 'buttons'
          ? filledButtons.map((b) => {
              const text = b.text.trim();
              const value = b.value.trim();
              if (b.type === 'url') return { type: 'url', text, url: value };
              if (b.type === 'call') return { type: 'call', text, phone_number: value };
              if (b.type === 'copy') return { type: 'copy', text, copy_code: value };
              return { type: 'reply', text };
            })
          : undefined,
    };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!connectionId) return toast.warning('Pick a connection.');
    if (!form.name.trim()) return toast.warning('Template name is required.');
    if (!form.body.trim()) return toast.warning(isPoll ? 'Write the poll question.' : 'Message text is required.');
    if (!isPoll && header.format === 'IMAGE' && !header.media.trim()) return toast.warning('Add an image URL for the header.');
    if (kind === 'buttons') {
      if (!filledButtons.length) return toast.warning('Add at least one button.');
      const missing = filledButtons.find((b) => b.type !== 'reply' && !b.value.trim());
      if (missing) return toast.warning(`Button "${missing.text}" needs a ${BUTTON_TYPES.find((t) => t.type === missing.type)?.label.toLowerCase()} value.`);
    }
    if (isPoll && filledOptions.length < 2) return toast.warning('A poll needs at least 2 options.');

    setBusy(true);
    try {
      const res = await api.post<{ status?: string; name?: string }>(`/v1/whatsapp/${connectionId}/templates`, buildPayload());
      await fetchTemplates(Number(connectionId)).catch(() => {});
      toast.success(`Template saved${res.status ? ` (${res.status})` : ''}.`);
      navigate('/templates');
    } catch (err) {
      toast.error(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <button className="link" onClick={() => navigate('/templates')}>← Back to templates</button>
        <h1>Add template</h1>
        <p className="muted">Create a reusable message and preview how it looks.</p>
      </header>

      <form className="card" onSubmit={submit}>
        <div className="add-preview-layout">
          <div className="add-fields">
            <label className="field-label">Connection</label>
            <select className="select block" value={connectionId} onChange={(e) => setConnectionId(e.target.value)} required>
              <option value="">Select connection…</option>
              {connections.map((c) => (
                <option key={c.id} value={String(c.id)}>{c.label || c.phone_number} (#{c.id})</option>
              ))}
            </select>

            <div className="add-form-grid">
              <input value={form.name} onChange={setName} placeholder="template_name (lowercase)" required />
              <input list="lang-codes" value={form.language} onChange={set('language')} placeholder="en_US" />
              <datalist id="lang-codes">
                <option value="en_US">English (US)</option>
                <option value="en">English</option>
                <option value="si_LK">Sinhala</option>
                <option value="ta_LK">Tamil</option>
              </datalist>
            </div>

            <label className="field-label">Type</label>
            <div className="range-tabs kind-tabs" role="tablist">
              {KINDS.map((k) => (
                <button
                  key={k.kind}
                  type="button"
                  role="tab"
                  aria-selected={kind === k.kind}
                  className={`range-tab${kind === k.kind ? ' active' : ''}`}
                  onClick={() => setKind(k.kind)}
                >
                  {k.label}
                </button>
              ))}
            </div>

            {!isPoll && (
              <>
                <label className="field-label">Header</label>
                <div className="btn-row">
                  <select className="select" value={header.format} onChange={(e) => setH({ format: e.target.value as HeaderFormat })}>
                    <option value="NONE">None</option>
                    <option value="TEXT">Text</option>
                    <option value="IMAGE">Image</option>
                  </select>
                  {header.format === 'TEXT' && (
                    <input value={header.text} onChange={(e) => setH({ text: e.target.value })} placeholder="Header text" />
                  )}
                  {header.format === 'IMAGE' && (
                    <input value={header.media} onChange={(e) => setH({ media: e.target.value })} placeholder="https://…/image.jpg (public URL)" />
                  )}
                </div>
                {header.format === 'IMAGE' && <p className="muted small">Use a public image URL. It can be swapped per campaign.</p>}
              </>
            )}

            <textarea
              className="add-field"
              value={form.body}
              onChange={set('body')}
              placeholder={isPoll ? 'Poll question — e.g. Who wins tonight?' : 'Message text — links you paste here are clickable'}
              rows={isPoll ? 2 : 5}
              required
            />

            {!isPoll && (
              <input className="add-field" value={form.footer} onChange={set('footer')} placeholder="Footer text (optional)" />
            )}

            {kind === 'buttons' && (
              <div className="btn-builder">
                <div className="section-head">
                  <span className="section-title">Buttons</span>
                  {buttons.length < MAX_BUTTONS && (
                    <button type="button" className="link" onClick={() => setButtons((prev) => [...prev, { type: 'url', text: '', value: '' }])}>
                      + Add button
                    </button>
                  )}
                </div>
                {buttons.map((b, i) => {
                  const meta = BUTTON_TYPES.find((t) => t.type === b.type)!;
                  return (
                    <div key={i} className="btn-row">
                      <select className="select" value={b.type} onChange={(e) => setButton(i, { type: e.target.value as ButtonType, value: '' })}>
                        {BUTTON_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
                      </select>
                      <input value={b.text} onChange={(e) => setButton(i, { text: e.target.value })} placeholder="Button text" maxLength={MAX_BUTTON_TEXT} />
                      {b.type !== 'reply' && (
                        <input value={b.value} onChange={(e) => setButton(i, { value: e.target.value })} placeholder={meta.placeholder} />
                      )}
                      <button type="button" className="btn-ghost" onClick={() => setButtons((prev) => prev.filter((_, j) => j !== i))} title="Remove">✕</button>
                    </div>
                  );
                })}
                <p className="muted small">
                  Up to {MAX_BUTTONS} buttons, {MAX_BUTTON_TEXT} characters each. WhatsApp buttons can stop working after
                  WhatsApp updates — if they're rejected, the message is sent with the links as text instead.
                </p>
              </div>
            )}

            {isPoll && (
              <div className="btn-builder">
                <div className="section-head">
                  <span className="section-title">Options</span>
                  {pollOptions.length < MAX_POLL_OPTIONS && (
                    <button type="button" className="link" onClick={() => setPollOptions((prev) => [...prev, ''])}>
                      + Add option
                    </button>
                  )}
                </div>
                {pollOptions.map((o, i) => (
                  <div key={i} className="btn-row">
                    <input value={o} onChange={(e) => setOption(i, e.target.value)} placeholder={`Option ${i + 1}`} maxLength={100} />
                    {pollOptions.length > 2 && (
                      <button type="button" className="btn-ghost" onClick={() => setPollOptions((prev) => prev.filter((_, j) => j !== i))} title="Remove">✕</button>
                    )}
                  </div>
                ))}
                <label className="check-row">
                  <input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} />
                  Allow more than one answer
                </label>
              </div>
            )}

            <div className="form-actions">
              <button type="button" className="btn-secondary" onClick={() => navigate('/templates')}>Cancel</button>
              <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Create template'}</button>
            </div>
          </div>

          <div className="add-preview">
            <TemplateBubble
              parts={
                isPoll
                  ? { body: form.body || undefined, poll: { options: pollOptions, multiple } }
                  : {
                      headerText: header.format === 'TEXT' ? header.text || undefined : undefined,
                      headerMedia: header.format === 'IMAGE' ? 'IMAGE' : undefined,
                      body: form.body || undefined,
                      footer: form.footer || undefined,
                      buttons:
                        kind === 'buttons'
                          ? filledButtons.map((b) => ({ type: BUTTON_TYPES.find((t) => t.type === b.type)!.preview, text: b.text }))
                          : [],
                    }
              }
            />
          </div>
        </div>
      </form>
    </div>
  );
}
