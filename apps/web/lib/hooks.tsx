'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, hasSession } from './api';

/** Redirects to /login when signed out. Returns true once a session exists. */
export function useRequireSession() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (hasSession()) setReady(true); else router.replace('/login');
    const onStorage = () => { if (!hasSession()) router.replace('/login'); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [router]);
  return ready;
}

export function useApi<T>(path: string, enabled = true) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    setLoading(true);
    api<T>(path).then((d) => { setData(d); setError(null); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [path]);
  useEffect(() => { if (enabled) load(); }, [enabled, load]);
  return { data, error, loading, reload: load };
}
