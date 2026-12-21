import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppSession, getAppSession, subscribeSession } from './sessionStore';

const Ctx = createContext<{ session: AppSession | null; loading: boolean }>({ session: null, loading: true });

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AppSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    void getAppSession().then((value) => { if (mounted) { setSession(value); setLoading(false); } });
    const unsubscribe = subscribeSession((value) => setSession(value));
    return () => { mounted = false; unsubscribe(); };
  }, []);

  return <Ctx.Provider value={{ session, loading }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
