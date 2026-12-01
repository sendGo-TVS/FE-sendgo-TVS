import { FormEvent, useState } from 'react';
import { api, ApiCallError } from '../api/client';
import { useAuth, type Session } from '../auth';
import { useToast } from '../components/Toast';
import logo from '../assets/tvs-sendgo-logo-duo.png';

interface LoginResponse {
  token: string;
  user: Session;
}

// Real auth: sign-in verifies the password via POST /v1/auth/login and returns
// a JWT. "Create account" registers via POST /v1/users, then logs in.
export default function Login() {
  const { signIn } = useAuth();
  const toast = useToast();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [form, setForm] = useState({ username: '', password: '' });
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      // Registering first, if needed, then authenticate for the token.
      if (mode === 'signup') {
        await api.post('/v1/users', form);
      }
      const res = await api.post<LoginResponse>('/v1/auth/login', form);
      signIn(res.token, res.user);
      toast.success(`Welcome, ${res.user.username}!`);
    } catch (err) {
      if (err instanceof ApiCallError && err.status === 401) {
        toast.error('Username or password is wrong.');
      } else {
        toast.error(err instanceof ApiCallError ? err.message : String(err));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      {/* Decorative animated atoms */}
      <div className="auth-bg" aria-hidden="true">
        <span className="atom atom-green a1" />
        <span className="atom atom-orange a2" />
        <span className="atom atom-green a3" />
        <span className="atom atom-orange a4" />
        <span className="atom atom-green a5" />
        <span className="atom atom-orange a6" />
        <span className="atom atom-orange a7" />
        <span className="atom atom-green a8" />
      </div>

      <div className="auth-shell">
        {/* Left: form */}
        <form className="auth-form" onSubmit={onSubmit}>
          <div className="auth-brand-sm">
            SendGo
          </div>
          <h1>{mode === 'signin' ? 'Welcome back' : 'Create account'}</h1>
          <p className="muted">{mode === 'signin' ? 'Sign in to continue' : 'Set up a new account'}</p>

          <label>
            Username
            <input value={form.username} onChange={set('username')} required autoFocus />
          </label>
          <label>
            Password
            <input type="password" value={form.password} onChange={set('password')} required />
          </label>

          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>

          <p className="auth-switch">
            {mode === 'signin' ? "Don't have an account?" : 'Already have one?'}{' '}
            <button
              type="button"
              className="link"
              onClick={() => setMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
            >
              {mode === 'signin' ? 'Create account' : 'Sign in'}
            </button>
          </p>
        </form>

        {/* Right: brand panel */}
        <aside className="auth-brand">
          <img className="auth-brand-logo" src={logo} alt="TVS SendGo" />
        </aside>
      </div>
    </div>
  );
}
