import { FormEvent, useState } from 'react';
import type { Tag } from '../../api/types';

interface AddTagNumbersFormProps {
  tag: Tag | null;
  onAddNumbers: (phoneNumbers: string[]) => Promise<void>;
  busy: boolean;
}

export default function AddTagNumbersForm({ tag, onAddNumbers, busy }: AddTagNumbersFormProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!tag) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    // Split by newlines, commas, or spaces
    const rawTokens = text.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean);
    if (rawTokens.length === 0) {
      setError('Please enter at least one phone number.');
      return;
    }

    try {
      await onAddNumbers(rawTokens);
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <form className="add-numbers-card" onSubmit={handleSubmit}>
      <h3>Add Numbers to "{tag.tag}"</h3>
      <p className="muted small">
        Enter Sri Lankan mobile numbers (+947… or 947…), one per line or comma-separated.
      </p>

      <textarea
        className="add-field"
        rows={4}
        placeholder={"94771234567\n94712345678"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={busy}
      />

      {error && <div className="callout callout-bad small">{error}</div>}

      <div className="add-numbers-actions">
        <span className="muted small">
          Only +947… and 947… numbers allowed. Duplicate numbers in this tag are rejected.
        </span>
        <button type="submit" className="btn" disabled={busy || !text.trim()}>
          {busy ? 'Adding Numbers…' : '+ Add to Tag'}
        </button>
      </div>
    </form>
  );
}

