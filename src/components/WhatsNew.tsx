import { useEffect, useState } from 'react';
import data from '../data/whatsNew.json';

// Release notes live in src/data/whatsNew.json — edit that to change the popup.
// Bump its "version" to re-show the popup once after a new release.
const KEY = `wa.whatsnew.${data.version}`;

// A "What's new" popup shown once ever (per browser) until dismissed. Backed by
// localStorage keyed by the notes version, so it won't reappear after the user
// closes it; a new version re-triggers it once.
export default function WhatsNew() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setOpen(true);
    } catch {
      /* storage unavailable — just skip */
    }
  }, []);

  function close() {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* ignore */
    }
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div className="modal-overlay" onClick={close}>
      <div className="modal whatsnew" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={close} aria-label="Close">×</button>
        <div className="whatsnew-head">
          <span className="whatsnew-badge">What's new</span>
          <h2>{data.title}</h2>
        </div>
        <ul className="whatsnew-list">
          {data.notes.map((n) => (
            <li key={n.title}>
              <span className="whatsnew-emoji">{n.emoji}</span>
              <div>
                <strong>{n.title}</strong>
                <div className="muted small">{n.text}</div>
              </div>
            </li>
          ))}
        </ul>
        <button className="btn" onClick={close}>Got it</button>
      </div>
    </div>
  );
}
