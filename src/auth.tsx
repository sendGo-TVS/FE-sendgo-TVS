import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getToken, setToken } from './api/client';
import type { UserRole } from './api/types';

export interface Session {
  username: string;
  id?: number | string; // matches the backend's user object ({ id, username })
  role?: UserRole;
}

interface AuthValue {
  session: Session | null;
  loading: boolean;
  // Called after POST /v1/auth/login succeeds: stores token + user.
  signIn: (token: string, user: Session) => void;
  signOut: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // On load, if a token exists, restore the session via GET /v1/auth/me.
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .get<{ user: Session }>('/v1/auth/me')
      .then((res) => setSession(res.user))
      .catch(() => {
        setToken(null); // token missing/invalid/expired
        setSession(null);
      })
      .finally(() => setLoading(false));
  }, []);

  function signIn(token: string, user: Session) {
    setToken(token);
    setSession(user);
  }

  function signOut() {
    setToken(null);
    setSession(null);
  }

  return (
    <AuthContext.Provider value={{ session, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
