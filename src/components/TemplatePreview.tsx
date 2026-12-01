import type { TemplateMetaComponent, WhatsAppTemplate } from '../api/types';
import TemplateBubble, { type BubbleParts } from './TemplateBubble';

// Shows a fetched template as a WhatsApp bubble plus its raw details, in a modal.

function find(components: TemplateMetaComponent[] | undefined, type: string) {
  return components?.find((c) => c.type?.toUpperCase() === type);
}

function toParts(template: WhatsAppTemplate): BubbleParts {
  const header = find(template.components, 'HEADER');
  return {
    headerText: header?.format === 'TEXT' ? header.text : undefined,
    headerMedia: header && header.format !== 'TEXT' ? header.format : undefined,
    body: find(template.components, 'BODY')?.text,
    footer: find(template.components, 'FOOTER')?.text,
    buttons: find(template.components, 'BUTTONS')?.buttons ?? [],
    poll: (() => {
      const poll = find(template.components, 'POLL');
      return poll?.options ? { options: poll.options, multiple: poll.multiple } : undefined;
    })(),
  };
}

export default function TemplatePreview({
  template,
  onClose,
}: {
  template: WhatsAppTemplate;
  onClose: () => void;
}) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>

        <div className="preview-layout">
          <TemplateBubble parts={toParts(template)} />

          <div className="preview-details">
            <h2>{template.name}</h2>
            <div className="detail-row">
              <span className="detail-key">Status</span>
              <span className={`badge badge-${template.status?.toLowerCase()}`}>{template.status}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Language</span>
              <span>{template.language}</span>
            </div>
            {template.category && (
              <div className="detail-row">
                <span className="detail-key">Category</span>
                <span>{template.category}</span>
              </div>
            )}
            {template.id && (
              <div className="detail-row">
                <span className="detail-key">ID</span>
                <span className="muted small">{template.id}</span>
              </div>
            )}

            <h3>Components</h3>
            <div className="components">
              {template.components?.map((c, i) => (
                <div key={i} className="component">
                  <div className="component-type">{c.type}{c.format ? ` · ${c.format}` : ''}</div>
                  {c.text && <div className="component-text">{c.text}</div>}
                  {c.media_url && <div className="component-text muted small">{c.media_url}</div>}
                  {c.options && (
                    <ul className="component-buttons">
                      {c.options.map((o, j) => <li key={j}>{o}</li>)}
                      <li className="muted">{c.multiple ? 'Several answers allowed' : 'One answer'}</li>
                    </ul>
                  )}
                  {c.buttons && (
                    <ul className="component-buttons">
                      {c.buttons.map((b, j) => (
                        <li key={j}>{b.type}: {b.text}{b.url ? ` → ${b.url}` : ''}{b.phone_number ? ` → ${b.phone_number}` : ''}{b.copy_code ? ` → ${b.copy_code}` : ''}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )) ?? <p className="muted">No component data.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
