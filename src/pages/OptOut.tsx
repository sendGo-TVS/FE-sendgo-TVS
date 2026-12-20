import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, ApiCallError } from '../api/client';
import logo from '../assets/tvs-sendgo-logo-duo.png';

interface OptOutInfo {
  sender: string;
  phone_number: string; // masked, e.g. "•••• 4567"
  opted_out: boolean;
}

type View = 'loading' | 'ask' | 'done' | 'kept' | 'error';

// Public page (no login) opened from the opt-out link in a campaign message.
// "Yes" adds the recipient's number to the sender's block list.
export default function OptOut() {
  const { token = '' } = useParams();
  const [info, setInfo] = useState<OptOutInfo | null>(null);
  const [view, setView] = useState<View>('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<OptOutInfo>(`/v1/optout/${encodeURIComponent(token)}`)
      .then((r) => {
        setInfo(r);
        setView(r.opted_out ? 'done' : 'ask');
      })
      .catch((err) => {
        setError(err instanceof ApiCallError ? err.message : 'Something went wrong. Please try again later.');
        setView('error');
      });
  }, [token]);

  async function confirm() {
    setBusy(true);
    try {
      await api.post(`/v1/optout/${encodeURIComponent(token)}`, {});
      setView('done');
    } catch (err) {
      setError(err instanceof ApiCallError ? err.message : 'Something went wrong. Please try again later.');
      setView('error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="card optout-card">
        <img src={logo} alt="" className="optout-logo" />

        {view === 'loading' && <p className="muted">Loading…</p>}

        {view === 'ask' && info && (
          <>
            <h1>Stop these messages?</h1>
            <p className="muted">
              You'll no longer receive campaign messages from <strong>{info.sender}</strong> on {info.phone_number}.
            </p>
            <div className="form-actions optout-actions">
              <button className="btn-secondary" onClick={() => setView('kept')} disabled={busy}>No, keep them</button>
              <button className="btn" onClick={confirm} disabled={busy}>{busy ? 'Saving…' : 'Yes, stop'}</button>
            </div>
          </>
        )}

        {view === 'done' && (
          <>
            <h1>You're unsubscribed</h1>
            <p className="muted">
              {info ? <>We won't send you campaign messages from <strong>{info.sender}</strong> any more.</> : 'You won\'t receive these messages any more.'}
            </p>
          </>
        )}

        {view === 'kept' && (
          <>
            <h1>No changes made</h1>
            <p className="muted">You'll keep receiving messages. You can use the link again any time.</p>
          </>
        )}

        {view === 'error' && (
          <>
            <h1>Link not available</h1>
            <p className="note note-bad">{error}</p>
          </>
        )}
      </div>
    </div>
  );
}
