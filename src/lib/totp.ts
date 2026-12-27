import * as OTPAuth from 'otpauth';
import { supabase } from '@/integrations/supabase/client';
import { encryptField, decryptField } from './crypto';
import { toast } from 'sonner';

/**
 * Generate a new TOTP secret and provisioning URI for a given user email.
 * Note: Secret should be 20 bytes (160 bits) minimum for good security.
 */
export function generateTOTP(email: string, issuer: string = 'Xplorwing') {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer,
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });

  return {
    secret: secret.base32,
    uri: totp.toString(),
  };
}

/**
 * Verify a 6-digit TOTP code against a base32 secret.
 */
export function verifyTOTP(secretBase32: string, token: string): boolean {
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });

  const delta = totp.validate({ token, window: 1 });
  return delta !== null;
}

/**
 * Generate 10 random 8-character recovery codes (hex).
 */
export function generateRecoveryCodes(): string[] {
  const codes = [];
  for (let i = 0; i < 10; i++) {
    // Generate an 8-character hex string
    const array = new Uint8Array(4);
    crypto.getRandomValues(array);
    const code = Array.from(array).map((b) => b.toString(16).padStart(2, '0')).join('');
    codes.push(code);
  }
  return codes;
}

/**
 * Save 2FA settings to the user's profile securely.
 * Encrypts the secret and recovery codes before storing.
 */
export async function enable2FA(userId: string, secretPlaintext: string, recoveryCodes: string[]) {
  try {
    const encryptedSecret = await encryptField(secretPlaintext);
    const encryptedCodes = await encryptField(JSON.stringify(recoveryCodes));

    const { error } = await supabase
      .from('profiles')
      .update({
        two_factor_enabled: true,
        two_factor_secret_encrypted: encryptedSecret,
        recovery_codes_encrypted: encryptedCodes,
        two_factor_enabled_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) throw error;
    
    // Log audit event securely using the RPC
    await supabase.rpc('log_audit_event', {
      p_user_id: userId,
      p_actor_id: userId,
      p_action: '2fa_enabled',
      p_entity_type: 'user',
      p_entity_id: userId,
      p_ip_address: 'client',
      p_metadata: { method: 'totp' }
    });

    return true;
  } catch (err) {
    console.error('Error enabling 2FA:', err);
    toast.error('Failed to save 2FA configuration securely.');
    return false;
  }
}

/**
 * Disable 2FA for the user.
 */
export async function disable2FA(userId: string) {
  try {
    const { error } = await supabase
      .from('profiles')
      .update({
        two_factor_enabled: false,
        two_factor_secret_encrypted: null,
        recovery_codes_encrypted: null,
        two_factor_enabled_at: null,
        otp_failed_attempts: 0,
        otp_locked_until: null,
      })
      .eq('id', userId);

    if (error) throw error;

    // Log audit event via RPC
    try {
      await supabase.rpc('log_audit_event', {
        p_user_id: userId,
        p_actor_id: userId,
        p_action: '2fa_disabled',
        p_entity_type: 'user',
        p_entity_id: userId,
        p_ip_address: 'client',
        p_metadata: { method: 'totp' }
      });
    } catch {
      // ignore audit failure
    }

    return true;
  } catch (err) {
    console.error('Error disabling 2FA:', err);
    toast.error('Failed to disable 2FA.');
    return false;
  }
}

/**
 * Check if user is locked out due to too many failed OTP attempts.
 */
export async function checkOTPLockout(userId: string): Promise<{ locked: boolean, remainingAttempts: number, lockedUntil: Date | null }> {
  const { data, error } = await supabase
    .from('profiles')
    .select('otp_failed_attempts, otp_locked_until')
    .eq('id', userId)
    .single();

  if (error || !data) return { locked: false, remainingAttempts: 5, lockedUntil: null };

  const failedAttempts = data.otp_failed_attempts || 0;
  const lockedUntil = data.otp_locked_until ? new Date(data.otp_locked_until) : null;

  if (lockedUntil && lockedUntil > new Date()) {
    return { locked: true, remainingAttempts: 0, lockedUntil };
  }

  return { locked: false, remainingAttempts: Math.max(0, 5 - failedAttempts), lockedUntil: null };
}

/**
 * Record a failed OTP attempt and possibly lock out.
 */
export async function recordFailedOTP(userId: string): Promise<{ locked: boolean, remainingAttempts: number }> {
  const { data } = await supabase
    .from('profiles')
    .select('otp_failed_attempts')
    .eq('id', userId)
    .single();

  const currentFailures = (data?.otp_failed_attempts || 0) + 1;
  const updates: any = { otp_failed_attempts: currentFailures };

  let locked = false;
  if (currentFailures >= 5) {
    // Lock for 15 minutes
    const lockTime = new Date();
    lockTime.setMinutes(lockTime.getMinutes() + 15);
    updates.otp_locked_until = lockTime.toISOString();
    locked = true;
  }

  await supabase.from('profiles').update(updates).eq('id', userId);
  
  try {
    await supabase.rpc('log_audit_event', {
      p_user_id: userId,
      p_actor_id: userId,
      p_action: '2fa_failed_attempt',
      p_entity_type: 'user',
      p_entity_id: userId,
      p_ip_address: 'client',
      p_metadata: { attempt_number: currentFailures, locked_out: locked }
    });
  } catch {
    // ignore audit failure
  }

  return { locked, remainingAttempts: Math.max(0, 5 - currentFailures) };
}

/**
 * Reset failed attempts on successful login.
 */
export async function resetOTPAttempts(userId: string) {
  await supabase.from('profiles').update({
    otp_failed_attempts: 0,
    otp_locked_until: null
  }).eq('id', userId);
  
  try {
    await supabase.rpc('log_audit_event', {
      p_user_id: userId,
      p_actor_id: userId,
      p_action: '2fa_successful_verification',
      p_entity_type: 'user',
      p_entity_id: userId,
      p_ip_address: 'client',
      p_metadata: { method: 'totp' }
    });
  } catch {
    // ignore audit failure
  }
}

const ADMIN_2FA_STORAGE_PREFIX = 'xplorwing_admin_2fa_verified_';
const ADMIN_2FA_OTP_SENT_PREFIX = 'xplorwing_admin_otp_last_sent_';

export function mark2FAVerifiedForSession(userId: string) {
  try {
    localStorage.setItem(`${ADMIN_2FA_STORAGE_PREFIX}${userId}`, String(Date.now()));
    sessionStorage.removeItem(`${ADMIN_2FA_OTP_SENT_PREFIX}${userId}`);
  } catch {
    // ignore storage errors
  }
}

export function is2FAVerifiedForSession(userId: string, timeoutHours = 24): boolean {
  try {
    const raw = localStorage.getItem(`${ADMIN_2FA_STORAGE_PREFIX}${userId}`);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    const maxAgeMs = Math.max(1, timeoutHours) * 60 * 60 * 1000;
    if (Date.now() - ts >= maxAgeMs) {
      localStorage.removeItem(`${ADMIN_2FA_STORAGE_PREFIX}${userId}`);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function clear2FAVerifiedForSession(userId?: string) {
  try {
    if (userId) {
      localStorage.removeItem(`${ADMIN_2FA_STORAGE_PREFIX}${userId}`);
      sessionStorage.removeItem(`${ADMIN_2FA_OTP_SENT_PREFIX}${userId}`);
      return;
    }
    const localKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(ADMIN_2FA_STORAGE_PREFIX)) {
        localKeys.push(k);
      }
    }
    localKeys.forEach((k) => localStorage.removeItem(k));

    const sessionKeys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(ADMIN_2FA_OTP_SENT_PREFIX)) {
        sessionKeys.push(k);
      }
    }
    sessionKeys.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

export function canAutoSend2FAEmailOtp(userId: string, cooldownMs = 60000): boolean {
  try {
    const key = `${ADMIN_2FA_OTP_SENT_PREFIX}${userId}`;
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const ts = Number(raw);
      if (Number.isFinite(ts) && Date.now() - ts < cooldownMs) {
        return false;
      }
    }
    sessionStorage.setItem(key, String(Date.now()));
    return true;
  } catch {
    return true;
  }
}

export async function verifyUserTOTPOrRecovery(params: {
  userId: string;
  code: string;
  isRecoveryMode?: boolean;
  cachedSecret?: string | null;
}): Promise<{ ok: boolean; error?: string; lockedUntil?: Date | null }> {
  const { userId, code, isRecoveryMode = false, cachedSecret } = params;
  const trimmedCode = code.trim();
  if (!trimmedCode) {
    return { ok: false, error: 'Please enter a verification code.' };
  }

  const lockout = await checkOTPLockout(userId);
  if (lockout.locked && lockout.lockedUntil) {
    return {
      ok: false,
      lockedUntil: lockout.lockedUntil,
      error: `Too many failed attempts. Try again at ${lockout.lockedUntil.toLocaleTimeString()}.`,
    };
  }

  if (isRecoveryMode) {
    const { data, error } = await supabase
      .from('profiles')
      .select('recovery_codes_encrypted')
      .eq('id', userId)
      .single();

    if (error || !data?.recovery_codes_encrypted) {
      return { ok: false, error: 'No recovery codes found for this account.' };
    }

    const decrypted = await decryptField(data.recovery_codes_encrypted, {
      table: 'profiles',
      column: 'recovery_codes_encrypted',
      recordId: userId,
    });
    const codes: string[] = JSON.parse(decrypted);
    const normalizedInput = trimmedCode.toLowerCase();
    const matched = codes.find((c) => c.toLowerCase() === normalizedInput);

    if (matched) {
      const remaining = codes.filter((c) => c !== matched);
      const newEncrypted = await encryptField(JSON.stringify(remaining));
      await supabase
        .from('profiles')
        .update({ recovery_codes_encrypted: newEncrypted })
        .eq('id', userId);
      await resetOTPAttempts(userId);
      mark2FAVerifiedForSession(userId);
      return { ok: true };
    }

    const fail = await recordFailedOTP(userId);
    return {
      ok: false,
      error: `Recovery code incorrect. ${fail.remainingAttempts} attempts remaining.`,
    };
  }

  // Normal 6-digit TOTP verification
  let secretToUse = cachedSecret || '';
  if (!secretToUse) {
    const { data, error } = await supabase
      .from('profiles')
      .select('two_factor_secret_encrypted')
      .eq('id', userId)
      .single();

    if (error || !data?.two_factor_secret_encrypted) {
      return { ok: false, error: '2FA configuration not found. Please contact support.' };
    }

    secretToUse = await decryptField(data.two_factor_secret_encrypted, {
      table: 'profiles',
      column: 'two_factor_secret_encrypted',
      recordId: userId,
    });
  }

  const isValid = verifyTOTP(secretToUse, trimmedCode.replace(/\s+/g, ''));
  if (isValid) {
    await resetOTPAttempts(userId);
    mark2FAVerifiedForSession(userId);
    return { ok: true };
  }

  const fail = await recordFailedOTP(userId);
  return {
    ok: false,
    error: `Verification code incorrect. ${fail.remainingAttempts} attempts remaining.`,
  };
}
