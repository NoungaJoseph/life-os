const BASE = (process.env.NEXT_PUBLIC_API_URL ?? 'https://lifeos-backend-gs37.onrender.com').replace(/\/+$/, '');
const SESSION_KEY = 'mylifeos-api-session';

export class ApiError extends Error { constructor(public status: number, message: string, public code = 'ERROR') { super(message); } }
export type AuthSession = { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; user: { id: string; email: string | null } };

function readSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as AuthSession | null; } catch { return null; }
}
export function hasSession() { return Boolean(readSession()?.access_token); }
export async function getValidAccessToken() {
  const session = readSession();
  if (!session) throw new ApiError(401, 'Please sign in again.', 'UNAUTHORIZED');
  if ((session.expires_at ?? 0) * 1000 >= Date.now() + 60_000) return session.access_token;
  const next = await request<AuthSession>('/public/auth/refresh', { method: 'POST', body: { refresh_token: session.refresh_token } });
  adoptSession(next);
  return next.access_token;
}
export function clearSession() { if (typeof window !== 'undefined') localStorage.removeItem(SESSION_KEY); }
export function adoptSession(session: AuthSession) {
  if (typeof window === 'undefined') throw new ApiError(500, 'Please try again later.', 'INTERNAL_ERROR');
  localStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, expires_at: session.expires_at ?? Math.floor(Date.now() / 1000) + (session.expires_in ?? 3600) }));
}

async function request<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, { method: init.method ?? 'GET', headers: { 'Content-Type': 'application/json', ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  } catch { throw new ApiError(0, 'No internet connection. Check your Wi-Fi or mobile data and try again.', 'NETWORK'); }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new ApiError(res.status, json?.error?.message ?? 'Please try again later.', json?.error?.code ?? (res.status >= 500 ? 'SERVICE_UNAVAILABLE' : 'ERROR'));
  return json.data as T;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const session = readSession();
  if (!session) throw new ApiError(401, 'Please sign in again.', 'UNAUTHORIZED');
  if ((session.expires_at ?? 0) * 1000 < Date.now() + 60_000) {
    try {
      const next = await request<AuthSession>('/public/auth/refresh', { method: 'POST', body: { refresh_token: session.refresh_token } });
      adoptSession(next);
      return request<T>(path, init, next.access_token);
    } catch (error) { clearSession(); throw error; }
  }
  return request<T>(path, init, session.access_token);
}

export const publicApi = <T>(path: string, body: unknown) => request<T>(`/public/auth${path}`, { method: 'POST', body });
export async function signOut() {
  const session = readSession();
  clearSession();
  if (session) void publicApi('/logout', { access_token: session.access_token }).catch(() => undefined);
}
