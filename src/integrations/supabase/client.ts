import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL             = (import.meta.env.VITE_SUPABASE_URL             ?? "").trim() || "https://uhtwkajqpuazxpnbaojx.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim() || "sb_publishable_kX4YhhekZFFrnYiSO0UEwg_u4CLPOJW";

/** False when URL/key missing — UI should gate before relying on Supabase. */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

const resolvedUrl = SUPABASE_URL;
const resolvedKey = SUPABASE_PUBLISHABLE_KEY;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

const memoryStorage = new Map<string, string>();

const PROTECTED_KEYS = new Set([
  'remember_me',
  'remembered_email',
  'pending_role',
  'xplorwing_referral_code',
  'xplorwing_referral_exp',
  'xplorwing_visitor_token',
  'xplorwing_user_ref',
]);

function evictBloatedLocalStorageCaches() {
  if (typeof window === 'undefined') return;
  try {
    const candidates: Array<{ key: string; len: number }> = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (k.startsWith('sb-') || PROTECTED_KEYS.has(k)) continue;
      const v = window.localStorage.getItem(k) ?? '';
      candidates.push({ key: k, len: v.length });
    }
    // Remove largest non-auth cache entries first (base64 images, catalog caches, etc.)
    candidates.sort((a, b) => b.len - a.len);
    for (const item of candidates) {
      if (item.len > 4096 || candidates.length > 10) {
        window.localStorage.removeItem(item.key);
      }
    }
  } catch { /* ignore */ }
}

const customStorage = {
  getItem: (key: string) => {
    if (typeof window === 'undefined') return memoryStorage.get(key) ?? null;
    try {
      if (window.localStorage.getItem('remember_me') === 'false') {
        return window.sessionStorage.getItem(key) ?? memoryStorage.get(key) ?? null;
      }
      return (
        window.localStorage.getItem(key) ??
        window.sessionStorage.getItem(key) ??
        memoryStorage.get(key) ??
        null
      );
    } catch {
      return memoryStorage.get(key) ?? null;
    }
  },
  setItem: (key: string, value: string) => {
    memoryStorage.set(key, value);
    if (typeof window === 'undefined') return;
    const useSession = (() => {
      try {
        return window.localStorage.getItem('remember_me') === 'false';
      } catch {
        return false;
      }
    })();

    if (useSession) {
      try {
        window.sessionStorage.setItem(key, value);
        return;
      } catch { /* fallback to memoryStorage already set */ }
      return;
    }

    try {
      window.localStorage.setItem(key, value);
    } catch {
      // QuotaExceededError on mobile: evict large non-auth caches and retry
      evictBloatedLocalStorageCaches();
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Still full (or private mode): fall back to sessionStorage / memoryStorage
        try {
          window.sessionStorage.setItem(key, value);
        } catch { /* memoryStorage already holds the token */ }
      }
    }
  },
  removeItem: (key: string) => {
    memoryStorage.delete(key);
    if (typeof window !== 'undefined') {
      try { window.localStorage.removeItem(key); } catch { /* ignore */ }
      try { window.sessionStorage.removeItem(key); } catch { /* ignore */ }
    }
  }
};

export const supabase = createClient<Database>(resolvedUrl, resolvedKey, {
  auth: {
    storage: customStorage,
    persistSession: true,
    autoRefreshToken: true,
  }
});