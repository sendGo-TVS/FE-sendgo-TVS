import type { TemplateButton } from '../api/types';

// The parts of a template message we can render in a WhatsApp bubble.
export interface BubbleParts {
  headerText?: string;
  headerMedia?: string; // e.g. "IMAGE" when the header is media, not text
  body?: string;
  footer?: string;
  buttons?: TemplateButton[];
  poll?: { options: string[]; multiple?: boolean };
}

// Replace {{1}}, {{2}}… with sample tokens so the bubble reads naturally.
export function fillPlaceholders(text: string): string {
  return text.replace(/\{\{\s*(\d+)\s*\}\}/g, (_m, n) => `sample${n}`);
}

// Renders a template as a WhatsApp message bubble inside a phone mockup.
export default function TemplateBubble({ parts }: { parts: BubbleParts }) {
  const { headerText, headerMedia, body, footer, buttons = [], poll } = parts;
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="phone">
      <div className="phone-statusbar">
        <span>{time}</span>
        <span>📶 🔋</span>
      </div>
      <div className="phone-topbar">
        <span className="phone-back">‹</span>
        <span className="phone-avatar">🟢</span>
        <span className="phone-title">Business</span>
      </div>
      <div className="phone-chat">
        <div className="bubble">
          {headerMedia && <div className="bubble-media">{headerMedia} attachment</div>}
          {headerText && <div className="bubble-header">{fillPlaceholders(headerText)}</div>}
          {body ? (
            <div className="bubble-body">{fillPlaceholders(body)}</div>
          ) : (
            <div className="bubble-body bubble-placeholder">Your message preview…</div>
          )}
          {poll && (
            <div className="bubble-poll">
              <div className="muted small">{poll.multiple ? 'Select one or more' : 'Select one'}</div>
              {poll.options.map((o, i) => (
                <div key={i} className="bubble-poll-option">
                  <span className={`bubble-poll-mark${poll.multiple ? ' square' : ''}`} />
                  {o || <span className="bubble-placeholder">Option {i + 1}</span>}
                </div>
              ))}
            </div>
          )}
          {footer && <div className="bubble-footer">{footer}</div>}
          <div className="bubble-time">{time}</div>
        </div>

        {buttons.length > 0 && (
          <div className="bubble-buttons">
            {buttons.map((b, i) => (
              <button key={i} className="bubble-btn" type="button">
                {b.type === 'URL' ? '🔗 ' : b.type === 'PHONE_NUMBER' ? '📞 ' : b.type === 'COPY_CODE' ? '📋 ' : '↩︎ '}
                {b.text}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
