import { deviceInfo } from './device';
import { AppSession, getAppSession, setAppSession } from './sessionStore';

const BASE = (process.env.EXPO_PUBLIC_API_URL ?? 'https://lifeos-backend-gs37.onrender.com').replace(/\/+$/, '');
let healthCheckInFlight: Promise<boolean> | null = null;
let apiReadyUntil = 0;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: any) {
    super(message);
  }
}

let onRevoked: (() => void) | null = null;
let refreshInFlight: Promise<AppSession> | null = null;
/** The Gate registers this so a device that was signed out from another phone drops back to the login screen. */
export const setRevokedHandler = (fn: (() => void) | null) => { onRevoked = fn; };

/** Wake a sleeping host before sending a non-idempotent signup request. */
export function waitForApiReady(timeoutMs = 90_000): Promise<boolean> {
  if (Date.now() < apiReadyUntil) return Promise.resolve(true);
  if (healthCheckInFlight) return healthCheckInFlight;
  healthCheckInFlight = (async () => {
    const deadline = Date.now() + timeoutMs;
    do {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await fetch(`${BASE}/health`, { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal });
        if (response.ok) { apiReadyUntil = Date.now() + 60_000; return true; }
      } catch { /* A sleeping host or a temporary connection failure can recover on the next probe. */ }
      finally { clearTimeout(timer); }
      if (Date.now() + 2_500 >= deadline) break;
      await new Promise((resolve) => setTimeout(resolve, 2_500));
    } while (Date.now() < deadline);
    return false;
  })().finally(() => { healthCheckInFlight = null; });
  return healthCheckInFlight;
}

async function send<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> }, token?: string): Promise<T> {
  const d = await deviceInfo();
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, {
      method: init.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': d.id, 'X-Device-Name': d.name, 'X-Platform': d.platform,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection.');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const code = json?.error?.code ?? (res.status >= 500 ? 'SERVICE_UNAVAILABLE' : 'ERROR');
    if (code === 'SESSION_REVOKED') onRevoked?.();
    throw new ApiError(res.status, code, json?.error?.message ?? 'Request failed', json?.error?.details);
  }
  return json.data as T;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  let session = await getAppSession();
  if (session && (session.expires_at ?? 0) * 1000 < Date.now() + 60_000) {
    try {
      refreshInFlight ??= refreshSession(session);
      session = await refreshInFlight;
    }
    catch { await setAppSession(null); throw new ApiError(401, 'UNAUTHORIZED', 'Please sign in again.'); }
    finally { refreshInFlight = null; }
  }
  return send<T>(path, init, session?.access_token);
}

/** Calls that need no signed-in user: register, OTP, login, password reset. */
export const publicApi = <T>(path: string, body: unknown) => send<T>(`/public/auth${path}`, { method: 'POST', body });

export type AuthSession = Omit<AppSession, 'expires_at'> & { expires_at?: number; expires_in?: number };
function normalizedSession(s: AuthSession): AppSession {
  return { ...s, user: { id: s.user.id, email: s.user.email ?? undefined }, expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + (s.expires_in ?? 3600) };
}
/** Store API-issued auth tokens locally; all Supabase operations stay on the API. */
export async function adoptSession(s: AuthSession) {
  await setAppSession(normalizedSession(s));
}

async function refreshSession(session: AppSession): Promise<AppSession> {
  const refreshed = await send<AuthSession>('/public/auth/refresh', { method: 'POST', body: { refresh_token: session.refresh_token } });
  const next = normalizedSession(refreshed);
  await setAppSession(next);
  return next;
}
