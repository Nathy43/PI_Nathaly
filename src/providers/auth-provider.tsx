import { createContext, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

type AuthContextValue = { session: Session | null; loading: boolean };
const AuthContext = createContext<AuthContextValue>({ session: null, loading: true });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let receivedAuthEvent = false;
    const loadingFallback = setTimeout(() => {
      if (mounted) setLoading(false);
    }, 5000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        receivedAuthEvent = true;
        clearTimeout(loadingFallback);
        setSession(nextSession);
        setLoading(false);
      }
    });

    supabase.auth.getSession()
      .then(({ data }) => {
        if (!mounted) return;
        clearTimeout(loadingFallback);
        if (!receivedAuthEvent) setSession(data.session);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        clearTimeout(loadingFallback);
        setLoading(false);
      });

    return () => {
      mounted = false;
      clearTimeout(loadingFallback);
      subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={{ session, loading }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
