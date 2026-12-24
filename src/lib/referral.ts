const STORAGE_KEY = 'xplorwing_referral_code';
const STORAGE_EXP_KEY = 'xplorwing_referral_exp';
const VISITOR_TOKEN_KEY = 'xplorwing_visitor_token';
const USER_REF_KEY = 'xplorwing_user_ref';
const COOKIE_DAYS = 30;
const COOKIE_MAX_AGE = COOKIE_DAYS * 24 * 60 * 60; // 30 days in seconds

export interface PartnerTypeConfig {
  type: string;
  label: string;
  channel: 'offline' | 'online';
  prefix: string;
  defaultRate: number;
}

export const PARTNER_TYPES: PartnerTypeConfig[] = [
  { type: 'food_court',      label: 'Food Court / Food Park',        channel: 'offline', prefix: 'FOOD', defaultRate: 2.5 },
  { type: 'restaurant',      label: 'Cafe / Restaurant / Chai Point',channel: 'offline', prefix: 'CAFE', defaultRate: 2.5 },
  { type: 'public_spot',     label: 'Public Spots',                  channel: 'offline', prefix: 'SPOT', defaultRate: 2.0 },
  { type: 'cowork_space',    label: 'Co-Work Spaces',                channel: 'offline', prefix: 'COWK', defaultRate: 2.5 },
  { type: 'hub',             label: 'Hub Partner',                   channel: 'offline', prefix: 'HUB',  defaultRate: 2.5 },
  { type: 'franchise',       label: 'Franchise',                     channel: 'offline', prefix: 'FRAN', defaultRate: 3.0 },
  { type: 'content_creator', label: 'Content Creator / Influencer',  channel: 'online',  prefix: 'CRTR', defaultRate: 3.0 },
];

export const PARTNER_TYPE_MAP: Record<string, PartnerTypeConfig> = Object.fromEntries(
  PARTNER_TYPES.map((p) => [p.type, p])
);

const PARTNER_CODE_REGEX = /^(HUB|FOOD|CAFE|SPOT|COWK|CRTR|FRAN)-[A-Z0-9]{6,10}$/;

export function isPartnerReferralCode(code: string): boolean {
  return PARTNER_CODE_REGEX.test(code.trim().toUpperCase());
}

export function isUserReferralCode(code: string): boolean {
  return /^WING[A-Z0-9]{6,}$/.test(code.trim().toUpperCase());
}

export function getOrCreateVisitorToken(): string {
  try {
    const existing = localStorage.getItem(VISITOR_TOKEN_KEY);
    if (existing && existing.length >= 12) return existing;
  } catch { /* ignore */ }

  const match = typeof document !== 'undefined'
    ? document.cookie.match(new RegExp(`(?:^|; )${VISITOR_TOKEN_KEY}=([^;]+)`))
    : null;
  if (match?.[1]) return decodeURIComponent(match[1]);

  const token =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `v_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;

  try {
    localStorage.setItem(VISITOR_TOKEN_KEY, token);
    document.cookie = `${VISITOR_TOKEN_KEY}=${encodeURIComponent(token)}; max-age=${365 * 24 * 60 * 60}; path=/; SameSite=Lax`;
  } catch { /* ignore */ }

  return token;
}

export function captureReferral(code: string, ttlDays = COOKIE_DAYS): void {
  if (!code || typeof code !== 'string') return;
  const clean = code.trim().toUpperCase();

  // Partner referral (last-touch within 30 days)
  if (isPartnerReferralCode(clean)) {
    const maxAge = Math.max(1, ttlDays) * 24 * 60 * 60;
    const expiresAt = Date.now() + maxAge * 1000;
    try {
      localStorage.setItem(STORAGE_KEY, clean);
      localStorage.setItem(STORAGE_EXP_KEY, String(expiresAt));
      document.cookie = `${STORAGE_KEY}=${encodeURIComponent(clean)}; max-age=${maxAge}; path=/; SameSite=Lax`;
    } catch { /* storage blocked — silently ignore */ }
    return;
  }

  // User-to-user WING referral (WINGXXXXXX)
  if (isUserReferralCode(clean)) {
    try {
      localStorage.setItem(USER_REF_KEY, clean);
      document.cookie = `${USER_REF_KEY}=${encodeURIComponent(clean)}; max-age=${COOKIE_MAX_AGE}; path=/; SameSite=Lax`;
    } catch { /* storage blocked — silently ignore */ }
  }
}

export function getReferralCode(): string | null {
  try {
    const expRaw = localStorage.getItem(STORAGE_EXP_KEY);
    if (expRaw && Number(expRaw) > 0 && Date.now() > Number(expRaw)) {
      clearReferral();
      return null;
    }
    const ls = localStorage.getItem(STORAGE_KEY);
    if (ls) return ls;
  } catch { /* ignore */ }
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${STORAGE_KEY}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function getUserReferralCode(): string | null {
  try {
    const ls = localStorage.getItem(USER_REF_KEY);
    if (ls) return ls;
  } catch { /* ignore */ }
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${USER_REF_KEY}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function clearReferral(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_EXP_KEY);
  } catch { /* ignore */ }
  if (typeof document !== 'undefined') {
    document.cookie = `${STORAGE_KEY}=; max-age=0; path=/`;
  }
}

export function clearUserReferral(): void {
  try { localStorage.removeItem(USER_REF_KEY); } catch { /* ignore */ }
  if (typeof document !== 'undefined') {
    document.cookie = `${USER_REF_KEY}=; max-age=0; path=/`;
  }
}

export function generatePartnerCode(partnerType = 'hub'): string {
  const prefix = PARTNER_TYPE_MAP[partnerType]?.prefix ?? 'HUB';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const suffix = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${prefix}-${suffix}`;
}

export function generateHubReferralId(): string {
  return generatePartnerCode('hub');
}

export function buildReferralLink(referralId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://xplorwing.com';
  return `${origin}?ref=${referralId}`;
}
