import { secureSessionStorage } from './secureSessionStorage';

const STORAGE_KEY = 'mylifeos-api-session';
export type AppSession = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: { id: string; email?: string };
};

let current: AppSession | null = null;
let loaded = false;
const listeners = new Set<(session: AppSession | null) => void>();

export async function getAppSession() {
  if (!loaded) {
    const raw = await secureSessionStorage.getItem(STORAGE_KEY);
    try { current = raw ? JSON.parse(raw) as AppSession : null; } catch { current = null; }
    loaded = true;
  }
  return current;
}

export async function setAppSession(session: AppSession | null) {
  current = session;
  loaded = true;
  if (session) await secureSessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else await secureSessionStorage.removeItem(STORAGE_KEY);
  for (const listener of listeners) listener(current);
}

export async function clearAppSession() { await setAppSession(null); }
export function subscribeSession(listener: (session: AppSession | null) => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
