/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const rawUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL) ||
  '';
const rawAnonKey =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY) ||
  '';

export const supabaseUrl = String(rawUrl).trim();
export const supabaseAnonKey = String(rawAnonKey).trim();

export const isSupabaseConfigured = (): boolean => {
  return (
    Boolean(supabaseUrl) &&
    Boolean(supabaseAnonKey) &&
    /^https?:\/\//i.test(supabaseUrl) &&
    supabaseUrl !== 'https://your-project.supabase.co' &&
    supabaseUrl !== 'https://placeholder-project.supabase.co' &&
    supabaseAnonKey !== 'your-anon-key' &&
    supabaseAnonKey !== 'placeholder-anon-key'
  );
};

// Fallback dummy URL and key to prevent createClient from throwing during build/SSR if env vars are unset
const clientUrl = isSupabaseConfigured() ? supabaseUrl : 'https://placeholder-project.supabase.co';
const clientKey = isSupabaseConfigured() ? supabaseAnonKey : 'placeholder-anon-key';

export const supabase = createClient(clientUrl, clientKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export interface FreshSessionStatus {
  active: boolean;
  refreshed: boolean;
  expiredPermanently: boolean;
}

export function isJwtExpiredError(err: any): boolean {
  if (!err) return false;
  const code = String(err?.code || '').toUpperCase();
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || err?.details || err?.hint || err || '');
  return (
    code === 'PGRST303' ||
    status === 401 ||
    /jwt expired|token.*expired|invalid.*jwt/i.test(msg)
  );
}

let inFlightSessionRefresh: Promise<FreshSessionStatus> | null = null;

/**
 * Ensures the current Supabase Auth session has a non-expired JWT access token
 * before firing RLS-protected PostgREST queries. Concurrent calls share a single
 * refresh request to avoid refresh-token rotation race conditions.
 */
export async function ensureFreshSupabaseSession(
  forceRefresh: boolean = false
): Promise<FreshSessionStatus> {
  if (!isSupabaseConfigured()) {
    return { active: false, refreshed: false, expiredPermanently: false };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { active: false, refreshed: false, expiredPermanently: false };
  }

  if (inFlightSessionRefresh) {
    return inFlightSessionRefresh;
  }

  const runCheck = async (): Promise<FreshSessionStatus> => {
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session) {
        return { active: false, refreshed: false, expiredPermanently: false };
      }

      const expiresAtMs = (session.expires_at ?? 0) * 1000;
      const needsRefresh =
        forceRefresh || !expiresAtMs || expiresAtMs - Date.now() < 60_000;

      if (!needsRefresh) {
        return { active: true, refreshed: false, expiredPermanently: false };
      }

      const { data: refreshedData, error: refreshError } =
        await supabase.auth.refreshSession();

      if (refreshError || !refreshedData?.session) {
        const errMsg = String(refreshError?.message || '');
        const isPermanentExpiry =
          /refresh_token|invalid refresh token|already used|session_not_found|session.*not found|invalid_grant/i.test(
            errMsg
          );

        if (isPermanentExpiry) {
          console.warn(
            '[Supabase Auth] Session expired and could not be renewed; clearing stale local session.'
          );
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          return { active: false, refreshed: false, expiredPermanently: true };
        }

        console.warn('[Supabase Auth] Token refresh notice:', errMsg || 'Unknown refresh issue');
        return { active: false, refreshed: false, expiredPermanently: false };
      }

      return { active: true, refreshed: true, expiredPermanently: false };
    } catch (err: any) {
      console.warn('[Supabase Auth] Session check notice:', err?.message || err);
      return { active: false, refreshed: false, expiredPermanently: false };
    }
  };

  inFlightSessionRefresh = runCheck().finally(() => {
    inFlightSessionRefresh = null;
  });

  return inFlightSessionRefresh;
}

