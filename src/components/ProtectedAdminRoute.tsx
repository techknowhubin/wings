import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useListings';
import { useRole } from '@/hooks/useRole';
import { supabase } from '@/integrations/supabase/client';
import {
  canAutoSend2FAEmailOtp,
  checkOTPLockout,
  is2FAVerifiedForSession,
  mark2FAVerifiedForSession,
  recordFailedOTP,
  resetOTPAttempts,
} from '@/lib/totp';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Shield, Mail, LogOut, Loader2, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

interface ProtectedAdminRouteProps {
  children: React.ReactNode;
}

export function ProtectedAdminRoute({ children }: ProtectedAdminRouteProps) {
  const { user, loading: authLoading, signOut } = useAuth();
  const { data: isAdminUser, isLoading: roleLoading } = useIsAdmin(user?.id);
  const { dashboard: fallbackDashboard, isLoading: roleInfoLoading } = useRole();

  const [tfaChecking, setTfaChecking] = useState(true);
  const [tfaRequired, setTfaRequired] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const autoSentRef = useRef(false);

  const sendAdminEmailOtp = useCallback(async (targetEmail: string) => {
    if (!targetEmail) {
      setVerifyError('No email address is configured for this admin account.');
      return;
    }
    setSendingOtp(true);
    setVerifyError(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: { shouldCreateUser: false },
      });
      if (error) throw error;
      setOtpSent(true);
      setResendCooldown(30);
      toast.success(`6-digit OTP sent to ${targetEmail}`);
    } catch (err: any) {
      setVerifyError(err?.message || 'Failed to send verification OTP.');
    } finally {
      setSendingOtp(false);
    }
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    let cancelled = false;
    const checkAdminTFA = async () => {
      if (!user?.id || !isAdminUser) {
        if (!cancelled) setTfaChecking(false);
        return;
      }
      setTfaChecking(true);
      try {
        const [{ data: profile }, { data: settingsRow }] = await Promise.all([
          supabase
            .from('profiles')
            .select('two_factor_enabled, email')
            .eq('id', user.id)
            .maybeSingle(),
          supabase
            .from('platform_settings')
            .select('force_2fa_roles, session_timeout_hours')
            .limit(1)
            .maybeSingle(),
        ]);

        if (cancelled) return;

        const timeoutHours = Number(settingsRow?.session_timeout_hours) || 24;
        const forceRoles = Array.isArray(settingsRow?.force_2fa_roles) ? settingsRow.force_2fa_roles : [];
        const adminForced = forceRoles.includes('admin');
        const profile2FA = !!profile?.two_factor_enabled;

        let resolvedEmail = user.email || profile?.email || '';
        if (resolvedEmail && resolvedEmail.startsWith('gcm_')) {
          const { safeDecrypt } = await import('@/lib/crypto');
          resolvedEmail = await safeDecrypt(resolvedEmail, {
            table: 'profiles',
            column: 'email',
            recordId: user.id,
          });
          if (resolvedEmail === '[decryption failed]') resolvedEmail = '';
        }
        setAdminEmail(resolvedEmail);

        if ((profile2FA || adminForced) && !is2FAVerifiedForSession(user.id, timeoutHours)) {
          setTfaRequired(true);
          if (resolvedEmail && !autoSentRef.current && canAutoSend2FAEmailOtp(user.id)) {
            autoSentRef.current = true;
            sendAdminEmailOtp(resolvedEmail);
          } else if (resolvedEmail) {
            setOtpSent(true);
          }
        } else {
          setTfaRequired(false);
        }
      } catch (err) {
        console.error('Admin TFA check failed:', err);
        if (!cancelled) setTfaRequired(false);
      } finally {
        if (!cancelled) setTfaChecking(false);
      }
    };

    if (!authLoading && !roleLoading && !roleInfoLoading) {
      checkAdminTFA();
    }
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.email, isAdminUser, authLoading, roleLoading, roleInfoLoading, sendAdminEmailOtp]);

  const handleVerifyEmailTFA = async (codeOverride?: string) => {
    if (!user?.id || !adminEmail) return;
    const target = (codeOverride ?? otpCode).trim();
    if (target.length !== 6) return;

    setVerifying(true);
    setVerifyError(null);
    try {
      const lockout = await checkOTPLockout(user.id);
      if (lockout.locked && lockout.lockedUntil) {
        setVerifyError(`Too many failed attempts. Try again at ${lockout.lockedUntil.toLocaleTimeString()}.`);
        return;
      }

      const { error } = await supabase.auth.verifyOtp({
        email: adminEmail,
        token: target,
        type: 'email',
      });

      if (error) {
        const fail = await recordFailedOTP(user.id);
        setVerifyError(`${error.message || 'Invalid OTP.'} (${fail.remainingAttempts} attempts remaining)`);
        setOtpCode('');
        return;
      }

      await resetOTPAttempts(user.id);
      // Ensure profile flag stays synced when force_2fa_roles triggers first verification
      await supabase
        .from('profiles')
        .update({ two_factor_enabled: true })
        .eq('id', user.id);

      mark2FAVerifiedForSession(user.id);
      setTfaRequired(false);
      toast.success('Admin Email OTP verified');
    } catch (err: any) {
      setVerifyError(err?.message || 'Verification failed');
      setOtpCode('');
    } finally {
      setVerifying(false);
    }
  };

  if (authLoading) return <AdminLoadingScreen />;

  if (!user) {
    localStorage.setItem('intended_url', window.location.pathname + window.location.search);
    return <Navigate to="/auth" replace />;
  }

  if (roleLoading || roleInfoLoading || (isAdminUser && tfaChecking)) return <AdminLoadingScreen />;

  if (!isAdminUser) {
    return <Navigate to={fallbackDashboard} replace />;
  }

  if (tfaRequired) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md border-border shadow-lg">
          <CardHeader className="text-center space-y-2">
            <div className="mx-auto h-12 w-12 rounded-full bg-[#005445]/10 flex items-center justify-center">
              <Mail className="h-6 w-6 text-[#005445]" />
            </div>
            <CardTitle className="text-xl">Admin Email Two-Factor Verification</CardTitle>
            <CardDescription>
              {otpSent && adminEmail
                ? `Enter the 6-digit OTP mailed to ${adminEmail}.`
                : `Send a 6-digit verification OTP to ${adminEmail || 'your admin email'} to unlock the admin panel.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {verifyError && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{verifyError}</span>
              </div>
            )}

            <div className="flex flex-col items-center gap-4">
              <InputOTP
                maxLength={6}
                value={otpCode}
                onChange={(val) => {
                  setOtpCode(val);
                  setVerifyError(null);
                  if (val.length === 6) {
                    handleVerifyEmailTFA(val);
                  }
                }}
                disabled={verifying || !adminEmail}
              >
                <InputOTPGroup className="gap-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <InputOTPSlot key={i} index={i} className="w-10 h-12 text-lg rounded-lg border" />
                  ))}
                </InputOTPGroup>
              </InputOTP>

              <Button
                className="w-full bg-[#005445] hover:bg-[#005445]/90 text-white"
                disabled={verifying || otpCode.length < 6 || !adminEmail}
                onClick={() => handleVerifyEmailTFA()}
              >
                {verifying ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Shield className="h-4 w-4 mr-2" />}
                Verify OTP &amp; Unlock Admin
              </Button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
              <button
                type="button"
                disabled={sendingOtp || resendCooldown > 0 || !adminEmail}
                onClick={() => sendAdminEmailOtp(adminEmail)}
                className="inline-flex items-center gap-1.5 text-[#005445] font-medium hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${sendingOtp ? 'animate-spin' : ''}`} />
                {resendCooldown > 0
                  ? `Resend OTP in ${resendCooldown}s`
                  : otpSent
                    ? 'Resend Email OTP'
                    : 'Send Email OTP'}
              </button>
              <button
                type="button"
                onClick={() => signOut()}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-destructive"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}

function AdminLoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4 text-muted-foreground">
        <Shield className="h-10 w-10 animate-pulse text-primary-text" />
        <div className="space-y-2 w-48">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
        <p className="text-xs font-medium tracking-widest uppercase">
          Verifying access…
        </p>
      </div>
    </div>
  );
}
