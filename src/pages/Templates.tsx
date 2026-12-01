import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiCallError } from '../api/client';
import { fetchTemplates, getCachedTemplates } from '../api/templateCache';
import { templateKind, type TemplateMetaComponent, type WhatsAppTemplate } from '../api/types';
import { useConnections, useTemplates, type Template } from '../storage';
import TemplatePreview from '../components/TemplatePreview';

// Templates page: a white box with a "+" (top-right) that opens the Add
// Template page, and below it the real templates fetched from a selected
// connection's token. Data is read from the cache first (prefetched on Home),
// so no manual refresh is needed. Click a template to preview it.
export default function Templates() {
  const { items: connections } = useConnections();
  const { items: local, remove } = useTemplates();

  // Postgres returns the connection id as a string, so coerce to a number.
  const firstId = connections[0]?.id != null ? Number(connections[0].id) : '';
  const [connectionId, setConnectionId] = useState<number | ''>(firstId);
  const [remote, setRemote] = useState<WhatsAppTemplate[] | null>(
    typeof firstId === 'number' ? getCachedTemplates(firstId) ?? null : null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<WhatsAppTemplate | null>(null);

  const refresh = useCallback(async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      setRemote(await fetchTemplates(id));
    } catch (err) {
      setError(err instanceof ApiCallError ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // When the connection changes: show cached data instantly, and only hit the
  // network if nothing is cached yet.
  useEffect(() => {
    if (connectionId === '') {
      setRemote(null);
      return;
    }
    const cached = getCachedTemplates(connectionId);
    setRemote(cached ?? null);
    if (!cached) refresh(connectionId);
  }, [connectionId, refresh]);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Templates</h1>
        <p className="muted">Saved message templates for each connection — ready to use in campaigns.</p>
      </header>

      <div className="card">
        <div className="card-head">
          <h2>Templates</h2>
          <div className="card-head-actions">
            <select
              className="select"
              value={connectionId}
              onChange={(e) => setConnectionId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">Select connection…</option>
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label || c.phone_number} (#{c.id})
                </option>
              ))}
            </select>
            <Link className="icon-btn" to="/templates/add" title="Add a template" aria-label="Add a template">
              +
            </Link>
          </div>
        </div>

        {connections.length === 0 && (
          <p className="muted">No connections yet — add one first to fetch its templates.</p>
        )}

        {connectionId !== '' && (
          <div className="section">
            <div className="section-head">
              <span className="section-title">Saved templates</span>
              <button className="link" onClick={() => refresh(connectionId)} disabled={loading}>
                {loading ? 'Loading…' : 'Refresh'}
              </button>
            </div>
            {error && <p className="note note-bad">{error}</p>}
            {remote && remote.length === 0 && !error && (
              <p className="muted">No templates returned for this connection.</p>
            )}
            {remote && remote.length > 0 && (
              <ul className="list">
                {remote.map((t) => (
                  <li
                    key={`${t.name}-${t.language}`}
                    className="list-row clickable"
                    onClick={() => setSelected(t)}
                    title="Click to preview"
                  >
                    <div>
                      <strong>{t.name}</strong> <span className="tag">{t.language}</span>
                      {templateKind(t) !== 'message' && (
                        <span className="tag">{templateKind(t) === 'poll' ? '📊 Poll' : '🔘 Buttons'}</span>
                      )}
                    </div>
                    <span className={`badge badge-${t.status?.toLowerCase()}`}>{t.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {local.length > 0 && (
          <div className="section">
            <div className="section-head">
              <span className="section-title">Local drafts</span>
            </div>
            <ul className="list">
              {local.map((t) => (
                <li
                  key={t.id}
                  className="list-row clickable"
                  onClick={() => setSelected(draftToTemplate(t))}
                  title="Click to preview"
                >
                  <div>
                    <strong>{t.name}</strong> <span className="tag">{t.language}</span>
                    <div className="muted small">
                      {t.variables.length ? t.variables.map((v) => `{{${v}}}`).join(' ') : 'no variables'}
                    </div>
                  </div>
                  <button
                    className="btn-ghost"
                    onClick={(e) => { e.stopPropagation(); remove((x) => x.id === t.id); }}
                    title="Delete"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {selected && <TemplatePreview template={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

// Convert a local draft into the WhatsAppTemplate shape so it reuses the modal.
function draftToTemplate(t: Template): WhatsAppTemplate {
  const components: TemplateMetaComponent[] = [];
  if (t.header) components.push({ type: 'HEADER', format: 'TEXT', text: t.header });
  if (t.body) components.push({ type: 'BODY', text: t.body });
  if (t.footer) components.push({ type: 'FOOTER', text: t.footer });
  if (t.buttonText)
    components.push({
      type: 'BUTTONS',
      buttons: [{ type: t.buttonUrl ? 'URL' : 'QUICK_REPLY', text: t.buttonText, url: t.buttonUrl }],
    });
  return { name: t.name, language: t.language, status: 'DRAFT', category: 'LOCAL', components };
}
