import { supabase } from '@/lib/supabase';

let lastCode: string | null = null;
let lastExchange: Promise<void> | null = null;

export function exchangeGoogleOAuthCode(code: string): Promise<void> {
  if (lastCode === code && lastExchange) return lastExchange;
  lastCode = code;
  lastExchange = supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
    if (error) throw error;
  });
  return lastExchange;
}