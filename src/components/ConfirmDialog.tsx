import { useEffect, useState, type ReactNode } from 'react';

interface Props {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  // 'danger' = red button, for deleting or removing things.
  tone?: 'danger' | 'default';
  // When set, the confirm button stays disabled until this exact text is typed.
  requireText?: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}

// "Are you sure?" popup. Shows a spinner while onConfirm runs and closes when it
// finishes; an error from onConfirm is shown in the popup instead.
export default function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'default',
  requireText,
  onConfirm,
  onClose,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const ready = !requireText || typed.trim() === requireText;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay confirm-overlay" onClick={() => !busy && onClose()}>
      <div className="modal confirm-dialog" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className={`confirm-icon${tone === 'danger' ? ' danger' : ''}`} aria-hidden="true">
          {tone === 'danger' ? '!' : '?'}
        </div>
        <h2>{title}</h2>
        <div className="confirm-message">{message}</div>

        {requireText && (
          <label className="confirm-type">
            Type <strong>{requireText}</strong> to confirm
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus disabled={busy} />
          </label>
        )}

        {error && <p className="note note-bad">{error}</p>}

        <div className="confirm-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy} autoFocus={!requireText}>
            Cancel
          </button>
          <button
            type="button"
            className={tone === 'danger' ? 'btn-danger' : 'btn'}
            onClick={confirm}
            disabled={busy || !ready}
          >
            {busy ? <><span className="spinner" /> Working…</> : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
