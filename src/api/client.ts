// Thin fetch wrapper around the WhatsApp test API.
// Base URL comes from VITE_API_BASE_URL; if empty, requests are relative and
// the Vite dev proxy forwards /v1 -> http://localhost:3000 (see vite.config.ts).

export const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const TOKEN_KEY = 'wa.token';

// JWT used for Authorization: Bearer on every request. Kept in localStorage so
// it survives reloads (see GET /v1/auth/me to restore the session).
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export interface ApiError {
  code: number;
  message: string;
  details?: string;
}

export class ApiCallError extends Error {
  status: number;
  details?: string;
  constructor(error: ApiError) {
    super(error.message);
    this.status = error.code;
    this.details = error.details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = (body as { error?: ApiError }).error;
    throw new ApiCallError(err ?? { code: res.status, message: res.statusText });
  }
  return body as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(data) }),
  put: <T>(path: string, data: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(data) }),
  patch: <T>(path: string, data: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(data) }),
  del: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: 'DELETE', body: data ? JSON.stringify(data) : undefined }),
};
