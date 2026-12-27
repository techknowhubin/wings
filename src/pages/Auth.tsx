import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, User, PhoneCall, Gift, MessageSquare, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { z } from "zod";
import heroXplorwing from "@/assets/hero-xplorwing.jpg";
import { DynamicLogo } from "@/components/DynamicLogo";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { supabase } from "@/integrations/supabase/client";
import { useRateLimit } from "@/hooks/useRateLimit";
import { executeRoleBasedRedirect } from "@/lib/auth-routing";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PasswordStrengthMeter } from "@/components/PasswordStrengthMeter";
import { getUserReferralCode, clearUserReferral, getOrCreateVisitorToken } from "@/lib/referral";
import { recordUserConsent } from "@/lib/dpdp";
import { updateProfile } from "@/lib/supabase-helpers";

/* ─── validation ─── */
const passwordRules = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const signupSchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  mobileNumber: z.string().regex(/^[0-9]{10}$/, "Mobile number must be 10 digits"),
  password: z.string().min(8, "Password must be at least 8 characters").regex(passwordRules, "Password must include uppercase, lowercase, number, and special character"),
  confirmPassword: z.string().min(8, "Confirm password is required"),
  role: z.enum(['user','host','admin']),
}).superRefine((values, ctx) => {
  if (values.password !== values.confirmPassword) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['confirmPassword'],
      message: 'Passwords do not match',
    });
  }
});
const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

/* ─── inline styles to keep auth page self-contained ─── */
const styles = `
  * {
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
  }
  .auth-bg {
    position: fixed; inset: 0;
    background-size: cover; background-position: center;
    will-change: transform;
  }
  .auth-card {
    background: rgba(255,255,255,0.27);
    backdrop-filter: blur(16px) saturate(1.4);
    -webkit-backdrop-filter: blur(16px) saturate(1.4);
    border: 1px solid rgba(255,255,255,0.25);
    border-radius: 2rem;
    box-shadow:
      0 0 0 1px rgba(255,255,255,0.1),
      0 20px 60px -10px rgba(0,0,0,0.18),
      0 0 120px -40px rgba(0,0,0,0.08);
  }
  .auth-input {
    height: 2.4rem;
    width: 100%;
    padding: 0 0.875rem 0 2.5rem;
    border-radius: 9999px;
    border: 1.5px solid rgba(0,0,0,0.08);
    background: rgba(255,255,255,0.72);
    color: #064E3B;
    font-weight: 600;
    font-size: 0.875rem;
    outline: none;
    transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
  }
  .auth-input::placeholder {
    color: rgba(6, 78, 59, 0.65);
    font-weight: 500;
  }
  .auth-input:focus {
    border-color: rgba(0,0,0,0.18);
    background: rgba(255,255,255,0.85);
    box-shadow: 0 0 0 3px rgba(0,0,0,0.04);
  }
  .auth-input.wa-input {
    padding-left: 5.25rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: #064E3B;
  }
  .auth-input.wa-input::placeholder {
    color: rgba(6, 78, 59, 0.65);
    font-weight: 500;
  }
  .auth-input.wa-input:focus {
    box-shadow: 0 0 0 3px rgba(37,211,102,0.12);
  }
  .auth-btn {
    width: 100%;
    height: 2.55rem;
    border-radius: 9999px;
    font-weight: 700;
    font-size: 0.875rem;
    border: none;
    cursor: pointer;
    transition: transform 0.15s ease, background 0.2s ease, box-shadow 0.2s ease;
    will-change: transform;
  }
  .auth-btn:active { transform: scale(0.98); }
  .auth-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .auth-btn-primary {
    background: #e5f76e;
    color: #115f10;
    box-shadow: 0 4px 14px rgba(0,0,0,0.12);
  }
  .auth-btn-primary:hover:not(:disabled) { background: #d4e65d; }
  .social-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 2.4rem;
    border-radius: 9999px;
    border: 1.5px solid rgba(0,0,0,0.08);
    background: #ffffff;
    cursor: pointer;
    transition: background 0.2s ease, border-color 0.2s ease, transform 0.12s ease;
    will-change: transform;
  }
  .social-btn:hover { background: #f5f5f5; border-color: rgba(0,0,0,0.14); }
  .social-btn:active { transform: scale(0.96); }
  /* smooth fade-in for view transitions without overflow clipping */
  @keyframes authViewFade {
    from { opacity: 0; transform: translateY(4px) scale(0.99); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .auth-view-fade {
    animation: authViewFade 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  .divider-line {
    flex: 1;
    height: 1px;
    background: repeating-linear-gradient(
      to right,
      rgba(0,0,0,0.1) 0px,
      rgba(0,0,0,0.1) 4px,
      transparent 4px,
      transparent 8px
    );
  }
  /* page load animation */
  @keyframes authCardIn {
    from { opacity: 0; transform: translateY(20px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .auth-card-animate {
    animation: authCardIn 0.5s cubic-bezier(0.16,1,0.3,1) forwards;
  }
  /* countdown ring */
  .countdown-ring {
    width: 44px; height: 44px;
  }
  .countdown-ring circle {
    fill: none;
    stroke-width: 3;
    stroke-linecap: round;
    transform: rotate(-90deg);
    transform-origin: 50% 50%;
  }
`;

// Email check phases:
// 'enter'   → neutral entry: email field + Continue button
// 'checking'→ loading while RPC runs
// 'login'   → account found: show password form
// 'signup'  → account not found: show full registration form
type EmailPhase = 'enter' | 'checking' | 'login' | 'signup';

const Auth = () => {
  const [loading, setLoading] = useState(false);
  const { signUp, signIn, signOut, resendEmail, signInWithProvider, signInWithOtp, verifyOtp, user, getUserRole, checkEmailRegistered, checkPhoneRegistered } = useAuth();
  const { toast } = useToast();
  const { checkLimit } = useRateLimit();
  const navigate = useNavigate();
  const location = useLocation();
  // Guard: only route once per login event, ignore subsequent flickers
  const hasRoutedRef = useRef(false);
  // Guard: block auto-routing while the post-OTP name/email form or referral popup is open
  const inWaCustomFlowRef = useRef(false);

  // 2FA State
  const [checking2FA, setChecking2FA] = useState(false);
  const [requires2FA, setRequires2FA] = useState(false);
  const [twoFAVerified, setTwoFAVerified] = useState(false);
  const [twoFAUserId, setTwoFAUserId] = useState<string | null>(null);
  const [twoFASecret, setTwoFASecret] = useState<string | null>(null);
  const [twoFAMethod, setTwoFAMethod] = useState<"totp" | "email">("totp");
  const [twoFAEmail, setTwoFAEmail] = useState<string>("");
  const [twoFACode, setTwoFACode] = useState("");
  const [twoFARecoveryMode, setTwoFARecoveryMode] = useState(false);
  const [twoFARecoveryCode, setTwoFARecoveryCode] = useState("");

  const isHostSignupPath = location.pathname === "/host/signup";
  const isHostSigninPath = location.pathname === "/host/signin";

  // View state
  const [authMethod, setAuthMethod] = useState<"whatsapp" | "email">("whatsapp");

  // WhatsApp state
  const [waNumber, setWaNumber] = useState("");
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [otpValue, setOtpValue] = useState("");
  const [countdown, setCountdown] = useState(60);

  const [searchParams] = useSearchParams();
  const targetRole = (isHostSignupPath || isHostSigninPath) ? "host" : searchParams.get("role");

  // Email phase — host paths skip the check step entirely
  const initialEmailPhase: EmailPhase = isHostSignupPath ? 'signup' : isHostSigninPath ? 'login' : 'enter';
  const [emailPhase, setEmailPhase] = useState<EmailPhase>(initialEmailPhase);
  const [emailVerifiedExists, setEmailVerifiedExists] = useState<boolean | null>(null);

  // Derived compat helpers (used in existing logic below)
  const isLoginMode = emailPhase === 'login';
  const setIsLoginMode = (v: boolean) => setEmailPhase(v ? 'login' : 'signup');

  const [rememberMe, setRememberMe] = useState(() => localStorage.getItem("remember_me") !== "false");
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState(() =>
    localStorage.getItem("remember_me") !== "false" ? (localStorage.getItem("remembered_email") || "") : ""
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [verificationPending, setVerificationPending] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [confirmationSuccess, setConfirmationSuccess] = useState(false);
  const [successCountdown, setSuccessCountdown] = useState(5);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [roleConfirmed, setRoleConfirmed] = useState(false);
  const showRoleSelection = false;

  // WhatsApp fallback modal
  const [showWaModal, setShowWaModal] = useState(false);
  // WhatsApp registration check state
  const [waAccountExists, setWaAccountExists] = useState<boolean | null>(null);

  const [selectedRole, setSelectedRole] = useState<'user' | 'host'>(
    targetRole === 'host' ? 'host' : 'user'
  );

  const [referralCode, setReferralCode] = useState("");
  const [referralError, setReferralError] = useState("");

  // WhatsApp post-OTP name/email step
  const [showWaPostOtp, setShowWaPostOtp] = useState(false);
  const [waPostOtpName, setWaPostOtpName] = useState("");
  const [waPostOtpEmail, setWaPostOtpEmail] = useState("");
  const [waPostOtpLoading, setWaPostOtpLoading] = useState(false);
  const [waPostOtpErrors, setWaPostOtpErrors] = useState<{ name?: string; email?: string }>({});
  const [pendingNewUserRole, setPendingNewUserRole] = useState<string | null>(null);

  // Google post-signup name/phone step
  const [showGooglePostSignup, setShowGooglePostSignup] = useState(false);
  const [googlePostName, setGooglePostName] = useState("");
  const [googlePostPhone, setGooglePostPhone] = useState("");
  const [googlePostEmail, setGooglePostEmail] = useState("");
  const [googlePostLoading, setGooglePostLoading] = useState(false);
  const [googlePostErrors, setGooglePostErrors] = useState<{ name?: string; phone?: string }>({});

  // DPDP Act 2023 explicit, unticked consent state
  const [dpdpCoreConsent, setDpdpCoreConsent] = useState(false);
  const [dpdpMarketingConsent, setDpdpMarketingConsent] = useState(false);
  const [dpdpConsentError, setDpdpConsentError] = useState("");
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [showReferralInput, setShowReferralInput] = useState(false);

  // Email OTP / Magic Link state
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpValue, setEmailOtpValue] = useState("");
  const [emailOtpCountdown, setEmailOtpCountdown] = useState(0);

  // Referral popup
  const [showReferralPopup, setShowReferralPopup] = useState(false);
  const [referralPopupType, setReferralPopupType] = useState<"referred" | "ask">("ask");
  const [referrerName, setReferrerName] = useState("");
  const [manualRefCode, setManualRefCode] = useState("");
  const [manualRefError, setManualRefError] = useState("");
  const [applyingRef, setApplyingRef] = useState(false);
  const [pendingNavigatePath, setPendingNavigatePath] = useState("");
  const [refCountdown, setRefCountdown] = useState(5);

  useEffect(() => {
    setSelectedRole(targetRole === 'host' ? 'host' : 'user');
  }, [targetRole]);

  // Auto-fill referral code from ?ref= URL param
  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) {
      const clean = ref.trim().toUpperCase();
      if (/^WING[A-Z0-9]{6,}$/.test(clean)) {
        setReferralCode(clean);
      }
    }
  }, []);

  // Set initial phase based on path
  useEffect(() => {
    if (isHostSigninPath) {
      setEmailPhase('login');
    } else if (isHostSignupPath) {
      setEmailPhase('signup');
    }
  }, [isHostSigninPath, isHostSignupPath]);

  // Reset role confirmation, signup step, and email phase when path changes
  useEffect(() => {
    setRoleConfirmed(false);
    setSignupStep(1);
    if (!isHostSignupPath && !isHostSigninPath) {
      setEmailPhase('enter');
    }
  }, [location.pathname]);

  useEffect(() => {
    setSignupStep(1);
  }, [emailPhase]);

  // Show account-deleted message if admin deleted this account
  useEffect(() => {
    const msg = localStorage.getItem('account_deleted_msg');
    if (msg) {
      localStorage.removeItem('account_deleted_msg');
      toast({ variant: "destructive", title: "Account Removed", description: msg });
    }
  }, []);

  /* ─── routing ─── */
  const handleSuccessRoleRouting = async (currentUser = user) => {
    setLoading(true);
    await executeRoleBasedRedirect(currentUser, navigate, targetRole);
    setLoading(false);
  };

  useEffect(() => {
    // The OAuth popup also loads /auth. We must do nothing there — the popup closes
    // automatically via AuthContext. All auth decisions (including the new-user check)
    // must run only in the main window, not the popup.
    if (typeof window !== 'undefined' && window.opener && window.opener !== window) return;

    // 1. Check for OAuth error or email confirmation link in URL (hash or query)
    const hash = location.hash;
    const search = location.search;

    const searchParamsObj = new URLSearchParams(search);
    const hashParamsObj = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const urlError = searchParamsObj.get('error_description') || hashParamsObj.get('error_description') || searchParamsObj.get('error') || hashParamsObj.get('error');
    if (urlError) {
      window.history.replaceState({}, document.title, location.pathname);
      toast({
        variant: "destructive",
        title: "Authentication Failed",
        description: decodeURIComponent(urlError.replace(/\+/g, ' ')),
      });
      setLoading(false);
      return;
    }

    const hasEmailConfirmParams =
      hash.includes("type=signup") ||
      hash.includes("type=recovery") ||
      hash.includes("type=invite") ||
      search.includes("type=signup") ||
      search.includes("type=recovery") ||
      search.includes("type=invite");

    if (hasEmailConfirmParams && !confirmationSuccess) {
      console.log("[Auth] Email confirmation detected in URL:", { hash: hash.substring(0, 20) + "...", search });
      window.history.replaceState({}, document.title, location.pathname);
      setConfirmationSuccess(true);
      setVerificationPending(false);
      setSuccessCountdown(5);
      return;
    }

    // BLOCK standard routing if we are in the middle of an email confirmation flow
    if (confirmationSuccess || hasEmailConfirmParams) return;

    // Clean up OAuth callback params (?code=... or #access_token=...) once session is established
    if (user && (hash.includes("access_token") || search.includes("code="))) {
      window.history.replaceState({}, document.title, location.pathname);
    }

    // 2. Standard session handling
    if (!user) {
      hasRoutedRef.current = false;
      return;
    }

    // Don't auto-route while the post-OTP name/email step or referral popup is active
    if (inWaCustomFlowRef.current) return;

    // Only route once — ignore subsequent re-renders during auth initialization
    if (hasRoutedRef.current) return;
    if (verificationPending && !user) return;

    hasRoutedRef.current = true;

    const handleGoogleLoginCheck = async () => {
      // Call the edge function (service-role key → bypasses RLS, checks user_roles):
      try {
        const { data: { session: currentSession } } = await supabase.auth.getSession();
        if (currentSession?.access_token) {
          const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://uhtwkajqpuazxpnbaojx.supabase.co";
          const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVodHdrYWpxcHVhenhwbmJhb2p4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjE2NzY1NTcsImV4cCI6MjA3NzI1MjU1N30.RPdeJk13uqnFssQXUyA0acsf53xgceR-59VLzoB7Wfg";
          const resp = await fetch(`${supabaseUrl}/functions/v1/delete-unregistered-user`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${currentSession.access_token}`,
              apikey: anonKey,
            },
          });

          if (resp.status === 200) {
            await signOut();
            hasRoutedRef.current = false;
            toast({
              variant: "destructive",
              title: "No account found",
              description: "No account found for this Google email. Please sign up first.",
            });
            return;
          }
        }
      } catch {
        // Network/fetch error — fail open, don't block the user.
      }

      handleSuccessRoleRouting(user);
    };

    const runAuthFlow = async () => {
      if (!twoFAVerified && !requires2FA && !checking2FA) {
        setChecking2FA(true);
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('two_factor_enabled, two_factor_secret_encrypted')
            .eq('id', user.id)
            .maybeSingle();

          if (profile?.two_factor_enabled) {
            const { is2FAVerifiedForSession, canAutoSend2FAEmailOtp } = await import('@/lib/totp');
            if (is2FAVerifiedForSession(user.id)) {
              setTwoFAVerified(true);
              setChecking2FA(false);
            } else {
              setRequires2FA(true);
              setTwoFAUserId(user.id);
              setChecking2FA(false);

              if (profile.two_factor_secret_encrypted) {
                setTwoFAMethod("totp");
                import('@/lib/crypto').then(({ decryptField }) => {
                  decryptField(profile.two_factor_secret_encrypted, {
                    table: 'profiles',
                    column: 'two_factor_secret_encrypted',
                    recordId: user.id
                  }).then(setTwoFASecret).catch(console.error);
                });
              } else {
                // Email OTP 2FA (used by Admin accounts)
                setTwoFAMethod("email");
                const targetEmail = user.email || "";
                setTwoFAEmail(targetEmail);
                if (targetEmail && canAutoSend2FAEmailOtp(user.id)) {
                  supabase.auth.signInWithOtp({
                    email: targetEmail,
                    options: { shouldCreateUser: false },
                  }).then(({ error }) => {
                    if (!error) {
                      toast({ title: "2FA OTP Sent", description: `Enter the 6-digit code sent to ${targetEmail}.` });
                    }
                  });
                }
              }
              return; // HALT ROUTING
            }
          }
        } catch (err) {
          console.error("Failed to check 2FA", err);
        }
        setChecking2FA(false);
      }

      if (requires2FA && !twoFAVerified) return;

      const googleMode = localStorage.getItem("google_auth_mode");
      if (googleMode === "login") {
        localStorage.removeItem("google_auth_mode");
        await handleGoogleLoginCheck();
      } else {
        localStorage.removeItem("google_auth_mode");

        // Prevent reusing an existing Traveller (or non-host) Google account on /host/signup
        if (isHostSignupPath) {
          const { data: existingRoles } = await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', user.id);
          const hasHostRole = existingRoles?.some((r) => r.role === 'host');
          const hasOtherRole = existingRoles?.some((r) => r.role !== 'host');
          if (hasOtherRole && !hasHostRole) {
            await signOut();
            hasRoutedRef.current = false;
            toast({
              variant: "destructive",
              title: "Gmail already registered as a Traveller",
              description: "This Google account is already used for a Traveller profile. Please use a different email or Gmail to register as a Host.",
            });
            return;
          }
        }

        if (googleMode === "signup" || googleMode === "auto") {
          // Google signup/auto — collect name & phone only if profile is incomplete
          const { data: profileData } = await supabase
            .from('profiles')
            .select('full_name, phone')
            .eq('id', user.id)
            .maybeSingle();

          if (!profileData?.full_name || !profileData?.phone) {
            inWaCustomFlowRef.current = true;
            setGooglePostEmail(user.email || '');
            const savedRole = localStorage.getItem("pending_role") || 'user';
            setPendingNewUserRole(savedRole);
            setShowGooglePostSignup(true);
            return;
          }
        } else if (user.email?.endsWith('@wa.xplorwing.com')) {
          // WhatsApp user — show name/email form if profile is incomplete
          const { data: profileData } = await supabase
            .from('profiles')
            .select('full_name')
            .eq('id', user.id)
            .maybeSingle();

          if (!profileData?.full_name) {
            inWaCustomFlowRef.current = true;
            const savedRole = localStorage.getItem("pending_role") || 'user';
            setPendingNewUserRole(savedRole);
            setShowWaPostOtp(true);
            return;
          }
        }

        handleSuccessRoleRouting(user);
      }
    };

    runAuthFlow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, verificationPending, confirmationSuccess, location.hash, location.search, location.pathname, twoFAVerified]);

  /* ─── Success Countdown ─── */
  useEffect(() => {
    if (!confirmationSuccess || successCountdown <= 0) {
      if (confirmationSuccess && successCountdown <= 0) {
        setConfirmationSuccess(false);
        const checkAndRoute = async () => {
          let activeUser = user;
          if (!activeUser) {
            const { data: { session } } = await supabase.auth.getSession();
            activeUser = session?.user || null;
          }
          handleSuccessRoleRouting(activeUser);
        };
        checkAndRoute();
      }
      return;
    }
    const id = setInterval(() => setSuccessCountdown((c) => c - 1), 1000);
    return () => clearInterval(id);
  }, [confirmationSuccess, successCountdown, navigate, user]);

  /* ─── countdown ─── */
  useEffect(() => {
    if (!isOtpSent || countdown <= 0) return;
    const id = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [countdown, isOtpSent]);

  useEffect(() => {
    if (!emailOtpSent || emailOtpCountdown <= 0) return;
    const id = setTimeout(() => setEmailOtpCountdown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [emailOtpCountdown, emailOtpSent]);

  /* ─── WhatsApp handlers ─── */
  const handleSendWaOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (targetRole) {
      localStorage.setItem("pending_role", targetRole);
    } else {
      localStorage.setItem("pending_role", selectedRole);
    }
    if (waNumber.replace(/\D/g, "").length !== 10) {
      toast({ variant: "destructive", title: "Invalid Number", description: "Please enter a valid 10-digit number." });
      return;
    }
    setLoading(true);

    // Check if this phone number is registered via SECURITY DEFINER RPC (bypasses profiles RLS)
    const formattedPhone = `+91${waNumber}`;
    const phoneCheck = await checkPhoneRegistered(formattedPhone);
    if (phoneCheck.checked) {
      setWaAccountExists(phoneCheck.exists);
      if (isHostSignupPath && phoneCheck.exists) {
        setLoading(false);
        toast({
          variant: "destructive",
          title: "Mobile number already registered",
          description: "This WhatsApp number is already linked to an existing account. Duplicate accounts are not allowed — please sign in or use a different number for your Host account.",
        });
        return;
      }
      if ((isHostSigninPath || emailPhase === "login") && !phoneCheck.exists) {
        setLoading(false);
        toast({
          variant: "destructive",
          title: "No account found",
          description: isHostSigninPath
            ? "No account found with this WhatsApp number. Please sign up via Partner With Us first."
            : "No account found with this WhatsApp number. Please create an account first.",
        });
        return;
      }
    }

    const { error, accountExists } = await signInWithOtp(formattedPhone);
    setLoading(false);
    if (error) {
      toast({ variant: "destructive", title: "Failed to send OTP", description: error.message });
    } else {
      if (typeof accountExists === "boolean") {
        setWaAccountExists(accountExists);
      }
      setIsOtpSent(true);
      setCountdown(30);
      setOtpValue("");
      toast({
        title: "OTP Sent",
        description:
          accountExists === true || (phoneCheck.checked && phoneCheck.exists)
            ? "Account found! Enter the WhatsApp OTP to sign in."
            : "Check your WhatsApp for the verification code.",
      });
    }
  };

  const handleContinueRoleSelection = () => {
    if (!selectedRole) {
      toast({ variant: "destructive", title: "Role selection required", description: "Please choose Traveller or Host to continue." });
      return;
    }

    setRoleConfirmed(true);
    if (selectedRole === 'host') {
      navigate('/host/signup');
    }
  };

  const handleVerifyWaOtp = async (value: string) => {
    if (value.length !== 6) return;
    setLoading(true);
    const { data, error } = await verifyOtp(`+91${waNumber}`, value);
    if (error) {
      setLoading(false);
      toast({ variant: "destructive", title: "Verification Failed", description: error.message });
    } else {
      setLoading(false);
      toast({ title: "Success!", description: "WhatsApp number verified." });
      if (showWaModal) {
        setShowWaModal(false);
      }
      // For new users, set the flag immediately to pre-empt the routing useEffect.
      // runAuthFlow also has a fallback check by email domain for reliability.
      if ((data as any)?.is_new_user) {
        const savedRole = localStorage.getItem("pending_role");
        if (targetRole === 'host' || savedRole === 'host') {
          localStorage.removeItem("pending_role");
          setPendingNewUserRole('host');
        } else {
          setPendingNewUserRole('user');
        }
        inWaCustomFlowRef.current = true;
        setShowWaPostOtp(true);
      }
      if ((data as any)?.is_new_user && (data as any)?.user?.id) {
        (supabase as any).rpc('bind_partner_attribution_to_user', {
          p_visitor_token: getOrCreateVisitorToken(),
          p_user_id: (data as any).user.id,
          p_is_new_signup: true,
        }).then(() => {}).catch(() => {});
      }
      if (isHostSignupPath && !(data as any)?.is_new_user && (data as any)?.user?.id) {
        const { data: existingRoles } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', (data as any).user.id);
        const hasHostRole = existingRoles?.some((r) => r.role === 'host');
        const hasOtherRole = existingRoles?.some((r) => r.role !== 'host');
        if (hasOtherRole && !hasHostRole) {
          await signOut();
          hasRoutedRef.current = false;
          toast({
            variant: "destructive",
            title: "Number already registered as a Traveller",
            description: "This WhatsApp number is already used for a Traveller account. Please use a different number to sign up as a Host.",
          });
          return;
        }
      }
      // Returning users are routed by the useEffect watching `user` state
    }
  };

  const handleResendEmail = async () => {
    if (resendCountdown > 0) return;
    setLoading(true);
    const { error } = await resendEmail(email);
    setLoading(false);
    if (error) {
      toast({ variant: "destructive", title: "Resend Failed", description: error.message });
    } else {
      toast({ title: "Email Sent", description: "Verification link has been resent to your email." });
      setResendCountdown(60);
    }
  };

  /* ─── resend countdown ─── */
  useEffect(() => {
    if (resendCountdown <= 0) return;
    const id = setInterval(() => setResendCountdown((c) => c - 1), 1000);
    return () => clearInterval(id);
  }, [resendCountdown]);

  /* ─── referral popup helper ─── */
  const openReferralPopupThenNavigate = async (navPath: string) => {
    setPendingNavigatePath(navPath);
    const code = getUserReferralCode();
    if (code) {
      // Fetch referrer name
      try {
        const { data } = await supabase
          .from('profiles')
          .select('full_name, display_name')
          .eq('referral_code', code)
          .maybeSingle();
        if (data) {
          setReferrerName(data.display_name || data.full_name || 'a friend');
          setReferralPopupType('referred');
          setShowReferralPopup(true);
          return;
        }
      } catch { /* ignore */ }
    }
    // No referral — show "Have a Referral Code?" popup
    setReferralPopupType('ask');
    setShowReferralPopup(true);
  };

  const handleReferralPopupDone = () => {
    inWaCustomFlowRef.current = false; // allow routing again
    setShowReferralPopup(false);
    clearUserReferral();
    if (pendingNavigatePath) navigate(pendingNavigatePath);
  };

  // Auto-advance referral popup after 5 seconds
  useEffect(() => {
    if (!showReferralPopup) { setRefCountdown(5); return; }
    setRefCountdown(5);
    const id = setInterval(() => {
      setRefCountdown(prev => {
        if (prev <= 1) { clearInterval(id); handleReferralPopupDone(); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showReferralPopup]);

  const handleApplyManualRef = async () => {
    const code = manualRefCode.trim().toUpperCase();
    if (!code) return;
    setApplyingRef(true);
    setManualRefError('');
    try {
      // Validate: check if the referral code exists
      const { data: referrerData } = await supabase
        .from('profiles')
        .select('id, full_name, display_name')
        .eq('referral_code', code)
        .maybeSingle();

      if (!referrerData) {
        setManualRefError('Referral code not found. Please check and try again.');
        setApplyingRef(false);
        return;
      }

      // Apply the referral bonus
      const currentUser = user ?? (await supabase.auth.getUser()).data.user;
      if (currentUser) {
        await supabase.rpc('apply_pending_referral', { p_user_id: currentUser.id, p_referral_code: code });
      }

      // Switch to success view ("Referred by [Name]")
      setReferrerName(referrerData.display_name || referrerData.full_name || 'a friend');
      setReferralPopupType('referred');
    } catch {
      setManualRefError('Something went wrong. Please try again.');
    }
    setApplyingRef(false);
  };

  /* ─── compact rectangular role selector for Create Account ─── */
  const renderRoleBoxes = (darkBg = false) => {
    if (isHostSignupPath || isHostSigninPath) return null;
    return (
      <div className="space-y-1.5">
        <p className={`text-[11px] font-bold uppercase tracking-wider ${darkBg ? 'text-white/90' : 'text-gray-600'}`}>
          Select Account Type
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedRole('user')}
            className={`rounded-xl border-2 px-3 py-2.5 text-left transition-all ${
              selectedRole === 'user'
                ? 'border-[#115f10] bg-[#e5f76e] text-[#064E3B] shadow-sm'
                : darkBg
                  ? 'border-white/30 bg-white/80 text-gray-800 hover:bg-white'
                  : 'border-gray-200 bg-gray-50 text-gray-700 hover:border-gray-300'
            }`}
          >
            <p className="text-xs font-extrabold leading-tight">User / Traveller</p>
            <p className="text-[10px] opacity-80 mt-0.5 leading-tight">Book cabs &amp; trips</p>
          </button>
          <button
            type="button"
            onClick={() => setSelectedRole('host')}
            className={`rounded-xl border-2 px-3 py-2.5 text-left transition-all ${
              selectedRole === 'host'
                ? 'border-[#115f10] bg-[#e5f76e] text-[#064E3B] shadow-sm'
                : darkBg
                  ? 'border-white/30 bg-white/80 text-gray-800 hover:bg-white'
                  : 'border-gray-200 bg-gray-50 text-gray-700 hover:border-gray-300'
            }`}
          >
            <p className="text-xs font-extrabold leading-tight">Host / Partner</p>
            <p className="text-[10px] opacity-80 mt-0.5 leading-tight">List stays &amp; vehicles</p>
          </button>
        </div>
      </div>
    );
  };

  const renderDpdpConsentNotice = (darkBg = false) => (
    <div className={`rounded-xl border p-3 space-y-2 text-[11px] leading-snug ${
      darkBg
        ? 'border-white/25 bg-black/20 text-white/95'
        : 'border-gray-200 bg-gray-50 text-gray-700'
    }`}>
      <p className="font-bold text-[11px]">
        DPDP Act Consent Notice
      </p>
      <p className="opacity-85 text-[10px]">
        We collect your name, email &amp; phone solely for account setup, booking fulfillment, OTP security, and host communication. You can download your data, withdraw consent, or delete your account anytime.{" "}
        <Link to="/privacy" className={`underline font-semibold ${darkBg ? 'text-[#e5f76e]' : 'text-[#064E3B]'}`}>
          Privacy Policy
        </Link>
      </p>
      <label className="flex items-start gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={dpdpCoreConsent}
          onChange={(e) => { setDpdpCoreConsent(e.target.checked); if (e.target.checked) setDpdpConsentError(""); }}
          className="mt-0.5 h-3.5 w-3.5 rounded border-gray-300 accent-[#115f10] shrink-0"
        />
        <span>
          I consent to Xplorwing processing my personal data for account &amp; booking services. <span className="text-red-400">*</span>
        </span>
      </label>
      <label className="flex items-start gap-2 cursor-pointer opacity-90">
        <input
          type="checkbox"
          checked={dpdpMarketingConsent}
          onChange={(e) => setDpdpMarketingConsent(e.target.checked)}
          className="mt-0.5 h-3.5 w-3.5 rounded border-gray-300 accent-[#115f10] shrink-0"
        />
        <span>
          (Optional) Send me travel updates and offers.
        </span>
      </label>
      {dpdpConsentError && (
        <p className="text-[11px] font-semibold text-red-400">{dpdpConsentError}</p>
      )}
    </div>
  );

  /* ─── WhatsApp post-OTP submit ─── */
  const handleWaPostOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { name?: string; email?: string } = {};
    if (!waPostOtpName.trim() || waPostOtpName.trim().length < 2) errors.name = 'Full name is required (min 2 characters)';
    if (!waPostOtpEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(waPostOtpEmail.trim())) errors.email = 'Valid email address is required';
    if (!dpdpCoreConsent) {
      setDpdpConsentError('Please confirm your DPDP data consent to continue.');
      return;
    }
    if (Object.keys(errors).length) { setWaPostOtpErrors(errors); return; }
    setWaPostOtpLoading(true);

    const emailCheck = await checkEmailRegistered(waPostOtpEmail.trim());
    if (emailCheck.checked && emailCheck.exists) {
      setWaPostOtpLoading(false);
      setWaPostOtpErrors({ email: 'This email is already registered to another account. Please use a different email.' });
      return;
    }

    const chosenRole = isHostSignupPath ? 'host' : (pendingNewUserRole === 'host' || selectedRole === 'host' ? 'host' : 'user');
    localStorage.setItem('pending_role', chosenRole);

    const currentUser = user ?? (await supabase.auth.getUser()).data.user;
    if (currentUser) {
      try {
        await updateProfile(currentUser.id, { full_name: waPostOtpName.trim() });
      } catch (err) {
        console.error('[WA post-OTP] name save failed:', err);
      }
      try {
        await updateProfile(currentUser.id, { email: waPostOtpEmail.trim() });
      } catch (err) {
        console.error('[WA post-OTP] email save failed:', err);
      }
      try {
        await supabase.from('user_roles').upsert(
          { user_id: currentUser.id, role: chosenRole },
          { onConflict: 'user_id' }
        );
      } catch { /* best-effort role sync */ }
      try {
        await supabase.auth.updateUser({
          data: { full_name: waPostOtpName.trim(), email: waPostOtpEmail.trim(), role: chosenRole },
        });
      } catch { /* best-effort metadata update */ }
      await recordUserConsent({
        userId: currentUser.id,
        purpose: "core_service",
        granted: true,
        source: "signup_whatsapp",
      });
      if (dpdpMarketingConsent) {
        await recordUserConsent({
          userId: currentUser.id,
          purpose: "marketing_newsletter",
          granted: true,
          source: "signup_whatsapp",
        });
      }
    }
    setWaPostOtpLoading(false);
    setShowWaPostOtp(false);
    const navPath = chosenRole === 'host' ? '/host/onboarding' : '/onboarding/user';
    await openReferralPopupThenNavigate(navPath);
  };

  /* ─── Google post-signup: collect name & phone ─── */
  const handleGooglePostSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { name?: string; phone?: string } = {};
    if (!googlePostName.trim() || googlePostName.trim().length < 2)
      errors.name = "Full name must be at least 2 characters";
    if (!/^[0-9]{10}$/.test(googlePostPhone.trim()))
      errors.phone = "Enter a valid 10-digit mobile number";
    if (!dpdpCoreConsent) {
      setDpdpConsentError("Please confirm your DPDP data consent to continue.");
      return;
    }
    if (Object.keys(errors).length) { setGooglePostErrors(errors); return; }
    setGooglePostErrors({});
    setGooglePostLoading(true);

    const phoneCheck = await checkPhoneRegistered(`+91${googlePostPhone.trim()}`);
    if (phoneCheck.checked && phoneCheck.exists) {
      setGooglePostLoading(false);
      setGooglePostErrors({ phone: "This mobile number is already registered to another account." });
      return;
    }

    const chosenRole = isHostSignupPath ? 'host' : (pendingNewUserRole === 'host' || selectedRole === 'host' ? 'host' : 'user');
    localStorage.setItem('pending_role', chosenRole);

    try {
      await updateProfile(user!.id, {
        full_name: googlePostName.trim(),
        phone: googlePostPhone.trim(),
      });
      await supabase.from('user_roles').upsert(
        { user_id: user!.id, role: chosenRole },
        { onConflict: 'user_id' }
      );
      await supabase.auth.updateUser({ data: { role: chosenRole } }).catch(() => {});
      await recordUserConsent({
        userId: user!.id,
        purpose: "core_service",
        granted: true,
        source: "signup_google",
      });
      if (dpdpMarketingConsent) {
        await recordUserConsent({
          userId: user!.id,
          purpose: "marketing_newsletter",
          granted: true,
          source: "signup_google",
        });
      }
    } catch (err) {
      console.error('[Google post-signup] profile update failed:', err);
    }
    setGooglePostLoading(false);
    setShowGooglePostSignup(false);
    const navPath = chosenRole === 'host' ? '/host/onboarding' : '/onboarding/user';
    await openReferralPopupThenNavigate(navPath);
  };

  /* ─── Google ─── */
  const handleGoogleSignIn = async () => {
    if (targetRole) {
      localStorage.setItem("pending_role", targetRole);
    } else {
      localStorage.setItem("pending_role", selectedRole);
    }
    localStorage.setItem("remember_me", rememberMe ? "true" : "false");
    localStorage.setItem(
      "google_auth_mode",
      emailPhase === "login" ? "login" : emailPhase === "signup" ? "signup" : "auto"
    );
    setLoading(true);
    const roleToAssign = targetRole === 'host' ? 'host' : selectedRole;
    const { error } = await signInWithProvider("google", roleToAssign);
    setLoading(false);
    if (error) {
      // If the email is already registered via email/password, guide user
      const isConflict = error.message?.toLowerCase().includes("already registered") ||
        error.message?.toLowerCase().includes("already exists");
      if (isConflict) {
        toast({
          variant: "destructive",
          title: "Account exists with this email",
          description: "You already have an account with this email. Sign in with email & password instead, then link Google from Settings.",
        });
        setAuthMethod("email");
        setIsLoginMode(true);
      } else {
        toast({ variant: "destructive", title: "Google Auth Failed", description: error.message });
      }
    }
  };

  /* ─── Email OTP / Magic Link handlers ─── */
  const handleSendEmailOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setFormErrors({});
    const trimmed = email.trim();
    if (!trimmed) {
      setFormErrors({ email: 'Please enter your email address.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setFormErrors({ email: 'Please enter a valid email address.' });
      return;
    }
    if (targetRole) {
      localStorage.setItem("pending_role", targetRole);
    } else {
      localStorage.setItem("pending_role", selectedRole);
    }
    setLoading(true);

    if (isHostSigninPath) {
      const { exists, checked } = await checkEmailRegistered(trimmed);
      if (checked && !exists) {
        setLoading(false);
        toast({
          variant: "destructive",
          title: "No account found",
          description: "No host account found with this email. Please sign up via Partner With Us first.",
        });
        return;
      }
    }

    const { error } = await supabase.auth.signInWithOtp({
      email: trimmed,
      options: {
        emailRedirectTo: `${window.location.origin}/auth`,
        shouldCreateUser: !isHostSigninPath,
      },
    });
    setLoading(false);
    if (error) {
      toast({ variant: "destructive", title: "Failed to send OTP", description: error.message });
    } else {
      setEmailOtpSent(true);
      setEmailOtpCountdown(30);
      setEmailOtpValue("");
      toast({ title: "OTP & Magic Link Sent", description: `Check ${trimmed} for your 6-digit code or sign-in link.` });
    }
  };

  const handleVerifyEmailOtp = async (code: string) => {
    if (code.length !== 6) return;
    setLoading(true);
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code,
      type: "email",
    });
    setLoading(false);
    if (error) {
      toast({ variant: "destructive", title: "Verification Failed", description: error.message });
    } else {
      if (data?.user?.id) {
        const { mark2FAVerifiedForSession } = await import('@/lib/totp');
        mark2FAVerifiedForSession(data.user.id);
        setTwoFAVerified(true);
      }
      toast({ title: "Verified!", description: "Signed in successfully." });
    }
  };

  /* ─── Email check: enter phase ─── */
  const handleEmailContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});
    const trimmed = email.trim();
    if (!trimmed) {
      setFormErrors({ email: 'Please enter your email address.' });
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setFormErrors({ email: 'Please enter a valid email address.' });
      return;
    }
    setEmailPhase('checking');
    const { exists, checked } = await checkEmailRegistered(trimmed);

    if (!checked) {
      // RPC unavailable — fall back neutrally without claiming the account was found
      setEmailVerifiedExists(null);
      setEmailPhase('login');
      return;
    }

    if (exists) {
      setEmailVerifiedExists(true);
      setEmailPhase('login');
      toast({ title: "Account found", description: "Welcome back! Please enter your password." });
    } else {
      setEmailVerifiedExists(false);
      setEmailPhase('signup');
      toast({ title: "New here?", description: "No account found — let's create one for you." });
    }
  };

  /* ─── Email auth: login / signup ─── */
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});
    try {
      if (targetRole) {
        localStorage.setItem("pending_role", targetRole);
      } else {
        localStorage.setItem("pending_role", selectedRole);
      }
      localStorage.setItem("remember_me", rememberMe ? "true" : "false");
      if (rememberMe && email.trim()) {
        localStorage.setItem("remembered_email", email.trim());
      } else {
        localStorage.removeItem("remembered_email");
      }
    } catch { /* ignore storage quota errors for preference keys */ }
    setLoading(true);

    if (isLoginMode) {
      try {
        const cleanEmail = email.trim();
        loginSchema.parse({ email: cleanEmail, password });

        const limitRes = await checkLimit('login', cleanEmail);
        if (!limitRes.allowed) {
          toast({
            variant: "destructive",
            title: "Too many login attempts",
            description: limitRes.message || "Rate limit exceeded. Please wait.",
          });
          setLoading(false);
          return;
        }

        const { error } = await signIn(cleanEmail, password);
        if (error) throw error;
        toast({ title: "Welcome back!", description: "Signed in successfully." });
      } catch (err: any) {
        if (err instanceof z.ZodError) {
          toast({ variant: "destructive", title: "Validation Error", description: err.errors[0].message });
        } else {
          const msg: string = err.message ?? '';
          const msgL = msg.toLowerCase();

          // Supabase returns "Invalid login credentials" for BOTH wrong password and
          // unknown email — treat it as wrong credentials, never redirect to signup.
          const isWrongCredentials =
            msgL.includes('invalid login') ||
            msgL.includes('invalid credentials');

          const isUnverified =
            msg === 'email_not_verified' ||
            msgL.includes('email not confirmed') ||
            msgL.includes('email_not_confirmed');

          if (isWrongCredentials) {
            toast({
              variant: "destructive",
              title: "Incorrect password",
              description: "The password you entered is incorrect. Please try again or reset your password.",
            });
          } else if (isUnverified) {
            toast({
              variant: "destructive",
              title: "Email not confirmed",
              description: "Please check your inbox and click the verification link before signing in.",
            });
          } else {
            toast({ variant: "destructive", title: "Sign in failed", description: msg });
          }
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (showRoleSelection) {
      setLoading(false);
      toast({ variant: "destructive", title: "Role selection required", description: "Please choose Traveller or Host before creating your account." });
      return;
    }

    try {
      const parsed = signupSchema.parse({
        fullName,
        email,
        mobileNumber,
        password,
        confirmPassword,
        role: targetRole === 'host' ? 'host' : selectedRole,
      });

      const limitRes = await checkLimit('registration');
      if (!limitRes.allowed) {
        toast({
          variant: "destructive",
          title: "Too many registration attempts",
          description: limitRes.message || "Rate limit exceeded. Please wait.",
        });
        setLoading(false);
        return;
      }

      // Validate and store referral code if provided
      const trimmedRef = referralCode.trim().toUpperCase();
      if (trimmedRef) {
        if (!/^WING[A-Z0-9]{6,}$/.test(trimmedRef)) {
          setReferralError("Invalid referral code format");
          setLoading(false);
          return;
        }
        const { data: refProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('referral_code', trimmedRef)
          .maybeSingle();
        if (!refProfile) {
          setReferralError("Referral code not found");
          setLoading(false);
          return;
        }
        const { captureReferral } = await import('@/lib/referral');
        captureReferral(trimmedRef);
      }

      const [emailCheck, phoneCheck] = await Promise.all([
        checkEmailRegistered(parsed.email),
        checkPhoneRegistered(parsed.mobileNumber),
      ]);

      if (emailCheck.checked && emailCheck.exists) {
        toast({
          variant: "destructive",
          title: "Account already exists",
          description: isHostSignupPath
            ? "This email is already registered on Xplorwing. Duplicate accounts are not allowed — please sign in or use a different email for a Host account."
            : "An account with this email already exists. Please sign in with your password.",
        });
        if (!isHostSignupPath) {
          setIsLoginMode(true);
        }
        setLoading(false);
        return;
      }

      if (phoneCheck.checked && phoneCheck.exists) {
        setFormErrors((prev) => ({
          ...prev,
          mobileNumber: "This mobile number is already linked to an existing account.",
        }));
        toast({
          variant: "destructive",
          title: "Mobile number already registered",
          description: isHostSignupPath
            ? "This mobile number is already registered on Xplorwing. Please use a different mobile number for your Host account."
            : "An account with this number already exists. Please sign in with WhatsApp or your registered email.",
        });
        setLoading(false);
        return;
      }

      if (!dpdpCoreConsent) {
        setDpdpConsentError("Please confirm your DPDP data consent to create an account.");
        setLoading(false);
        return;
      }

      const { data, error } = await signUp(parsed.email, parsed.password, parsed.fullName, parsed.mobileNumber, parsed.role);
      if (error) throw error;

      const userExists = data?.user && data.user.identities && data.user.identities.length === 0;
      if (userExists) {
        throw new Error("User already exists with this email");
      }

      if (data?.user?.id) {
        (supabase as any).rpc('bind_partner_attribution_to_user', {
          p_visitor_token: getOrCreateVisitorToken(),
          p_user_id: data.user.id,
          p_is_new_signup: true,
        }).then(() => {}).catch(() => {});
        recordUserConsent({
          userId: data.user.id,
          purpose: "core_service",
          granted: true,
          source: "signup_email",
        });
        if (dpdpMarketingConsent) {
          recordUserConsent({
            userId: data.user.id,
            purpose: "marketing_newsletter",
            granted: true,
            source: "signup_email",
          });
        }
      }

      // Clear WING referral code now that it's been passed to signup metadata
      const { clearUserReferral } = await import('@/lib/referral');
      clearUserReferral();

      if (data.session) {
        toast({ title: "Account Created!", description: "Welcome to Xplorwing." });
      } else {
        setVerificationPending(true);
        toast({ title: "Verify your email", description: "A confirmation link has been sent to your email address." });
      }
    } catch (err: any) {
      const zodError = err instanceof z.ZodError ? err.errors[0] : null;
      if (zodError) {
        const path = zodError.path?.[0] as string | undefined;
        if (path) {
          setFormErrors((prev) => ({ ...prev, [path]: zodError.message }));
        }
        toast({ variant: "destructive", title: "Validation Error", description: zodError.message });
      } else {
        const msg: string = err.message || "Something went wrong";
        const msgL = msg.toLowerCase();
        const isEmailSendFail =
          msgL.includes('error sending confirmation email') ||
          msgL.includes('email sending') ||
          msgL.includes('failed to send') ||
          msgL.includes('smtp');
        const isConflict = msgL.includes("already registered") ||
          msgL.includes("already exists") ||
          msgL.includes("user already");
        if (isEmailSendFail) {
          // Account was created but confirmation email couldn't be sent (SMTP issue).
          // Show a helpful message so the user knows to contact support.
          setVerificationPending(true);
          toast({
            variant: "destructive",
            title: "Email delivery issue",
            description: "Your account was created but the confirmation email couldn't be sent. Please contact support or try resending from the login page.",
          });
        } else if (isConflict) {
          toast({
            variant: "destructive",
            title: "User already exists",
            description: "An account with this email already exists. Sign in instead.",
          });
          setIsLoginMode(true);
        } else {
          toast({ variant: "destructive", title: "Signup Failed", description: msg });
        }
      }
    } finally {
      setLoading(false);
    }
  };

  /* ─── 2FA Handlers ─── */
  const submit2FA = async (e: React.FormEvent, codeOverride?: string) => {
    e.preventDefault();
    if (!twoFAUserId) return;
    setLoading(true);

    try {
      if (twoFAMethod === "email") {
        const { checkOTPLockout, recordFailedOTP, resetOTPAttempts, mark2FAVerifiedForSession } = await import('@/lib/totp');
        const lockout = await checkOTPLockout(twoFAUserId);
        if (lockout.locked && lockout.lockedUntil) {
          toast({ variant: "destructive", title: "Account Locked", description: `Too many failed attempts. Try again at ${lockout.lockedUntil.toLocaleTimeString()}` });
          return;
        }
        const targetCode = (codeOverride || twoFACode).trim();
        const { error } = await supabase.auth.verifyOtp({
          email: twoFAEmail,
          token: targetCode,
          type: 'email',
        });
        if (error) {
          const fail = await recordFailedOTP(twoFAUserId);
          toast({ variant: "destructive", title: "Invalid Code", description: `${error.message || 'Verification code incorrect.'} (${fail.remainingAttempts} attempts remaining)` });
          setTwoFACode("");
        } else {
          await resetOTPAttempts(twoFAUserId);
          mark2FAVerifiedForSession(twoFAUserId);
          hasRoutedRef.current = false;
          setTwoFAVerified(true);
        }
        return;
      }

      const { verifyUserTOTPOrRecovery } = await import('@/lib/totp');
      const targetCode = codeOverride || (twoFARecoveryMode ? twoFARecoveryCode : twoFACode);
      const result = await verifyUserTOTPOrRecovery({
        userId: twoFAUserId,
        code: targetCode,
        isRecoveryMode: twoFARecoveryMode,
        cachedSecret: twoFASecret,
      });

      if (result.ok) {
        hasRoutedRef.current = false;
        setTwoFAVerified(true);
        if (twoFARecoveryMode) {
          toast({ title: "Verification Success", description: "Recovery code accepted." });
        }
      } else {
        toast({
          variant: "destructive",
          title: result.lockedUntil ? "Account Locked" : "Invalid Code",
          description: result.error || "Verification code incorrect.",
        });
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "Verification Failed", description: err.message });
    } finally {
      setLoading(false);
    }
  };

  /* ─── helpers ─── */
  const countdownPercent = countdown / 60;
  const circumference = 2 * Math.PI * 18;

  /* ─── shared fallback buttons when OTP is not received ─── */
  const renderOtpFallbacks = (currentMode: 'whatsapp' | 'email') => (
    <div className="pt-2 space-y-2.5">
      <div className="flex items-center gap-3">
        <div className="divider-line" />
        <span className="text-[10px] uppercase tracking-[0.15em] font-bold text-[#fafafa]/90 whitespace-nowrap select-none">
          Or sign in with
        </span>
        <div className="divider-line" />
      </div>
      {currentMode === 'whatsapp' ? (
        <button
          type="button"
          onClick={() => {
            setAuthMethod("email");
            setIsOtpSent(false);
            setOtpValue("");
          }}
          className="social-btn w-full gap-2.5 px-4 text-xs font-semibold text-gray-800"
        >
          <Mail className="h-4 w-4 text-[#064E3B] shrink-0" />
          <span>Continue with Email</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setAuthMethod("whatsapp");
            setEmailOtpSent(false);
            setEmailOtpValue("");
          }}
          className="social-btn w-full gap-2.5 px-4 text-xs font-semibold text-gray-800"
        >
          <MessageSquare className="h-4 w-4 text-[#25D366] shrink-0" />
          <span>Continue with WhatsApp</span>
        </button>
      )}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading}
        className="social-btn w-full gap-2.5 px-4 text-xs font-semibold text-gray-800"
      >
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
          <path fill="#EA4335" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
          <path fill="#4285F4" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        <span>Continue with Google</span>
      </button>
    </div>
  );

  /* ─── shared WhatsApp form (used in card + modal) ─── */
  const renderWhatsAppInput = (autoFocusInput = true) => (
    <>
      {!isOtpSent ? (
        <form onSubmit={handleSendWaOtp} className="space-y-3">
          <div>
            <label className="block text-[10px] font-bold tracking-wider uppercase text-[#115f10]/85 mb-1 pl-1">
              Mobile Number
            </label>
            <div className="relative flex items-center">
              <div className="absolute left-3.5 flex items-center gap-1.5 pointer-events-none z-10">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 28 20"
                  className="w-[18px] h-[13px] shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.12)]"
                  aria-label="India"
                >
                  <path
                    d="M1 3.2 C6.5 1.2, 11.5 5.2, 17 3.2 C20.8 1.8, 24.2 2.2, 27 3.2 L27 7.9 C24.2 6.9, 20.8 6.5, 17 7.9 C11.5 9.9, 6.5 5.9, 1 7.9 Z"
                    fill="#FF9933"
                  />
                  <path
                    d="M1 7.9 C6.5 5.9, 11.5 9.9, 17 7.9 C20.8 6.5, 24.2 6.9, 27 7.9 L27 12.6 C24.2 11.6, 20.8 11.2, 17 12.6 C11.5 14.6, 6.5 10.6, 1 12.6 Z"
                    fill="#FFFFFF"
                  />
                  <path
                    d="M1 12.6 C6.5 10.6, 11.5 14.6, 17 12.6 C20.8 11.2, 24.2 11.6, 27 12.6 L27 17.3 C24.2 16.3, 20.8 15.9, 17 17.3 C11.5 19.3, 6.5 15.3, 1 17.3 Z"
                    fill="#138808"
                  />
                  <circle cx="14" cy="10.25" r="2.05" fill="none" stroke="#000080" strokeWidth="0.5" />
                  <circle cx="14" cy="10.25" r="0.45" fill="#000080" />
                </svg>
                <span className="text-[0.875rem] font-bold text-[#064E3B] pr-1.5 border-r border-[#064E3B]/25">+91</span>
              </div>
              <input
                type="tel"
                value={waNumber}
                onChange={(e) => setWaNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit WhatsApp number"
                className="auth-input wa-input"
                autoFocus={autoFocusInput && typeof window !== 'undefined' && window.innerWidth >= 640}
              />
            </div>
          </div>
          {waAccountExists === true && (
            <p className="text-[11px] text-[#064E3B] text-center bg-emerald-50 p-2 rounded-md font-medium">
              Account found! Enter the OTP sent to your WhatsApp to sign in.
            </p>
          )}
          {waAccountExists === false && (
            <p className="text-[11px] text-green-700 text-center bg-green-50 p-2 rounded-md">
              New number! You'll be asked to set up your profile next.
            </p>
          )}
          <button
            type="submit"
            disabled={loading || waNumber.length < 10}
            className="auth-btn auth-btn-primary flex items-center justify-center gap-2"
            onClick={() => setWaAccountExists(null)}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sending OTP…</span>
              </>
            ) : (
              "Get Started"
            )}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="text-center text-xs text-[#fafafa]/90 font-medium">
            Enter the 6-digit code sent to <span className="text-[#e5f76e] font-bold">+91 {waNumber}</span>
          </p>
          <div className="flex justify-center">
            <InputOTP
              maxLength={6}
              inputMode="numeric"
              autoFocus
              value={otpValue}
              onChange={(val) => { setOtpValue(val); if (val.length === 6) handleVerifyWaOtp(val); }}
              disabled={loading}
            >
              <InputOTPGroup className="gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot
                    key={i}
                    index={i}
                    className="w-9 h-10 sm:w-10 sm:h-11 text-base font-bold text-[#064E3B] rounded-xl border border-white/60 bg-white/85 focus-within:border-[#e5f76e] focus-within:ring-2 focus-within:ring-[#e5f76e]/50"
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          {loading && (
            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#e5f76e]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Verifying OTP…</span>
            </div>
          )}
          <div className="flex items-center justify-center gap-3 pt-0.5">
            {countdown > 0 ? (
              <div className="flex items-center gap-1.5">
                <svg className="w-7 h-7" viewBox="0 0 44 44">
                  <circle cx="22" cy="22" r="18" fill="none" strokeWidth="3.5" stroke="rgba(255,255,255,0.25)" />
                  <circle
                    cx="22" cy="22" r="18"
                    fill="none"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="#e5f76e"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - countdown / 30)}
                    style={{ transition: "stroke-dashoffset 1s linear", transform: "rotate(-90deg)", transformOrigin: "center" }}
                  />
                </svg>
                <span className="text-xs text-[#e5f76e] font-bold tabular-nums">{countdown}s</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleSendWaOtp()}
                disabled={loading}
                className="text-xs font-bold text-[#e5f76e] hover:underline underline-offset-4"
              >
                Resend OTP
              </button>
            )}
            <span className="text-white/40">|</span>
            <button
              type="button"
              onClick={() => { setIsOtpSent(false); setOtpValue(""); }}
              className="text-xs text-[#e5f76e] hover:opacity-80 font-medium transition-opacity"
            >
              Change number
            </button>
          </div>
          {renderOtpFallbacks('whatsapp')}
        </div>
      )}
    </>
  );

  /* ─── render ─── */
  return (
    <>
      <style>{styles}</style>

      <div className="min-h-[100dvh] w-full relative flex items-start sm:items-center justify-center px-4 py-6 sm:p-6 overflow-y-auto overflow-x-hidden">
        {/* Background */}
        <div className="auth-bg" style={{ backgroundImage: `url(${heroXplorwing})` }}>
          <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-transparent to-black/10" />
        </div>

        {/* Card */}
        <div className="relative z-10 w-full max-w-[390px] min-h-[580px] sm:min-h-[575px] flex flex-col justify-between auth-card auth-card-animate p-5 sm:p-6 my-auto">
          <div>
          {/* Logo */}
          <div className="flex justify-center mb-3 sm:mb-4">
            <Link to="/" className="transition-transform hover:scale-105 active:scale-95">
              <DynamicLogo lightHeightClass="h-7 sm:h-8" />
            </Link>
          </div>

          {/* Header */}
          <div key={requires2FA && !twoFAVerified ? '2fa-hdr' : `${authMethod}-${isOtpSent}-${emailOtpSent}-${emailPhase}`} className="text-center mb-3.5 sm:mb-4 auth-view-fade">
            <h1 className="text-[1.2rem] sm:text-[1.35rem] font-extrabold text-[#115f10] tracking-tight leading-tight">
              {requires2FA && !twoFAVerified ? "Two-Factor Authentication"
                : authMethod === "whatsapp"
                ? (isOtpSent ? "Enter verification code" : "Sign in with WhatsApp")
                : emailOtpSent ? "Enter email verification code"
                : emailPhase === 'enter' || emailPhase === 'checking' ? "Sign in with Email"
                : emailPhase === 'login' ? "Welcome back!"
                : "Create your account"
              }
            </h1>
            <p className="text-[#115f10] mt-1 text-[12px] leading-relaxed max-w-[260px] mx-auto min-h-[2rem]">
              {requires2FA && !twoFAVerified ? "Protecting your account with an extra layer of security"
                : authMethod === "whatsapp"
                ? (isOtpSent
                  ? "A 6-digit code was sent to your WhatsApp."
                  : "Enter your WhatsApp number to continue.")
                : emailOtpSent
                  ? "Enter the 6-digit code or click the link in your email."
                : emailPhase === 'enter' || emailPhase === 'checking'
                  ? "Enter your email address to continue."
                  : emailPhase === 'login'
                    ? (emailVerifiedExists === true
                        ? "Your account was found. Please enter your password."
                        : "Enter your password to sign in to your account.")
                    : "No account found — let's set one up for you."
              }
            </p>
          </div>

          {/* Segmented Pill Switch: WhatsApp (Left, Default) ↔ Email (Right) */}
          {(!requires2FA || twoFAVerified) && !verificationPending && !confirmationSuccess && !(authMethod === "email" && emailPhase === "signup") && !(authMethod === "whatsapp" && isOtpSent) && !(authMethod === "email" && emailOtpSent) && (
            <div className="relative grid grid-cols-2 max-w-[250px] mx-auto rounded-full p-1 bg-white/45 border border-white/60 backdrop-blur-md mb-3.5">
              <div
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[#e5f76e] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: authMethod === "email" ? "translateX(100%)" : "translateX(0%)",
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setAuthMethod("whatsapp");
                  setIsOtpSent(false);
                  setOtpValue("");
                  setWaAccountExists(null);
                }}
                className={`relative z-10 flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs transition-colors duration-200 ${
                  authMethod === "whatsapp"
                    ? "font-bold text-[#115f10]"
                    : "font-medium text-[#064E3B]/75 hover:text-[#064E3B]"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod("email");
                  setIsOtpSent(false);
                }}
                className={`relative z-10 flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs transition-colors duration-200 ${
                  authMethod === "email"
                    ? "font-bold text-[#115f10]"
                    : "font-medium text-[#064E3B]/75 hover:text-[#064E3B]"
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email</span>
              </button>
            </div>
          )}

          {/* Main form area — centered in card for balanced visual spacing */}
          <div className="relative overflow-visible my-auto py-2">
            {requires2FA && !twoFAVerified ? (
            <div key="2fa" className="auth-view-fade">
              <div className="space-y-6">
                <form onSubmit={submit2FA} className="space-y-4">
                  {twoFARecoveryMode ? (
                    <div className="space-y-3">
                      <div className="relative">
                        <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-gray-400" />
                        <input
                          type="text"
                          value={twoFARecoveryCode}
                          onChange={(e) => setTwoFARecoveryCode(e.target.value)}
                          className="auth-input font-mono tracking-wider text-center"
                          style={{ paddingLeft: "3rem" }}
                          placeholder="Recovery Code"
                          maxLength={8}
                          required
                          autoFocus
                        />
                      </div>
                      <button type="submit" disabled={loading || !twoFARecoveryCode} className="auth-btn auth-btn-primary w-full">
                        {loading ? "Verifying…" : "Verify Recovery Code"}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex justify-center mb-4">
                        <InputOTP
                          maxLength={6}
                          value={twoFACode}
                          onChange={(val) => { 
                            setTwoFACode(val); 
                            if (val.length === 6) submit2FA({ preventDefault: () => {} } as React.FormEvent, val); 
                          }}
                          disabled={loading || (twoFAMethod === "totp" && !twoFASecret)}
                        >
                          <InputOTPGroup className="gap-2">
                            {[0, 1, 2, 3, 4, 5].map((i) => (
                              <InputOTPSlot key={i} index={i} className="w-11 h-[3.25rem] text-lg rounded-xl border-[1.5px] border-gray-200/80 bg-white/50 focus-within:border-gray-400" />
                            ))}
                          </InputOTPGroup>
                        </InputOTP>
                      </div>
                      <button type="submit" disabled={loading || twoFACode.length !== 6 || (twoFAMethod === "totp" && !twoFASecret)} className="auth-btn auth-btn-primary w-full">
                        {loading ? "Verifying…" : "Verify Code"}
                      </button>
                    </div>
                  )}
                </form>
                <div className="text-center pt-2">
                  {twoFAMethod === "email" ? (
                    <button
                      type="button"
                      disabled={loading || !twoFAEmail}
                      onClick={async () => {
                        setLoading(true);
                        const { error } = await supabase.auth.signInWithOtp({
                          email: twoFAEmail,
                          options: { shouldCreateUser: false },
                        });
                        setLoading(false);
                        if (error) {
                          toast({ variant: "destructive", title: "Failed to resend", description: error.message });
                        } else {
                          toast({ title: "OTP Resent", description: `Check ${twoFAEmail} for your 6-digit code.` });
                        }
                      }}
                      className="text-xs font-semibold text-[#115f10] hover:opacity-80 transition-opacity"
                    >
                      Resend Email OTP to {twoFAEmail}
                    </button>
                  ) : (
                    <button 
                      onClick={() => { setTwoFARecoveryMode(!twoFARecoveryMode); setTwoFACode(''); setTwoFARecoveryCode(''); }} 
                      className="text-xs font-semibold text-[#115f10] hover:opacity-80 transition-opacity"
                    >
                      {twoFARecoveryMode ? "Use Authenticator App instead" : "Lost access? Use a recovery code"}
                    </button>
                  )}
                </div>
              </div>
            </div>
            ) : authMethod === "whatsapp" ? (
            <div key="whatsapp" className="auth-view-fade">
              {renderWhatsAppInput()}
            </div>
            ) : (
            <div key="email" className="auth-view-fade">
              {confirmationSuccess ? (
                <div className="flex flex-col items-center py-6 text-center space-y-5">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center animate-bounce">
                    <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl font-bold text-gray-900">Signup Successful!</h3>
                    <p className="text-sm text-gray-500">
                      Your email has been verified. Redirecting to your dashboard...
                    </p>
                  </div>
                  
                  <div className="flex flex-col items-center gap-4 w-full pt-2">
                    <div className="text-xs font-medium text-gray-400">
                      Redirecting to dashboard in <span className="text-[#115f10] font-bold text-base">{successCountdown}s</span>
                    </div>
                    
                    <div className="w-full h-1 bg-gray-100 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-[#115f10] transition-all duration-1000 ease-linear"
                        style={{ width: `${(successCountdown / 5) * 100}%` }}
                      />
                    </div>

                    <button
                      onClick={async () => {
                        setConfirmationSuccess(false);
                        let activeUser = user;
                        if (!activeUser) {
                          const { data: { session } } = await supabase.auth.getSession();
                          activeUser = session?.user || null;
                        }
                        handleSuccessRoleRouting(activeUser);
                      }}
                      className="text-xs font-bold text-[#115f10] hover:underline underline-offset-4"
                    >
                      Go to dashboard now
                    </button>
                  </div>
                </div>
              ) : verificationPending ? (
                <div className="flex flex-col items-center py-6 text-center space-y-4">
                  <div className="w-16 h-16 bg-[#115f10]/15 rounded-full flex items-center justify-center">
                    <Mail className="w-8 h-8 text-[#115f10]" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-bold text-[#064E3B]">Check your email</h3>
                    <p className="text-xs text-[#064E3B]/80 max-w-[220px] leading-relaxed">
                      We've sent a verification link to
                    </p>
                    <p className="text-sm font-bold text-[#064E3B] break-all">{email}</p>
                  </div>
                  <div className="pt-2 flex flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={handleResendEmail}
                      disabled={loading || resendCountdown > 0}
                      className="text-xs font-bold text-[#115f10] hover:underline underline-offset-4 disabled:opacity-50 disabled:no-underline"
                    >
                      {resendCountdown > 0 ? `Resend mail in ${resendCountdown}s` : "Resend mail"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerificationPending(false)}
                      className="text-[10px] text-[#064E3B]/60 font-medium hover:text-[#064E3B] transition-colors"
                    >
                      Use a different email
                    </button>
                  </div>
                </div>
              ) : showRoleSelection ? (
                <div className="space-y-5 py-4">
                  <div className="text-center mb-6">
                    <p className="text-[1.5rem] font-extrabold text-[#064E3B] tracking-tight leading-tight">Choose your role</p>
                    <p className="text-[#064E3B] mt-1.5 text-[13px] leading-relaxed max-w-[260px] mx-auto">Your role determines the experience we will tailor for you.</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 px-0.5 pb-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectedRole('user')}
                      className={`rounded-3xl border-2 p-5 text-left transition-all ${selectedRole === 'user' ? 'border-[#115f10] bg-[#fafde2] shadow-md' : 'border-gray-200 bg-white hover:border-gray-300'}`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className={`text-sm font-extrabold ${selectedRole === 'user' ? 'text-[#064E3B]' : 'text-gray-900'}`}>Traveller</p>
                          <p className={`text-xs mt-2 ${selectedRole === 'user' ? 'text-gray-800 font-medium' : 'text-gray-600'}`}>Book stays, bikes, cars and experiences with confidence.</p>
                        </div>
                        <div className="rounded-full bg-[#064E3B] p-2 text-white">
                          <User className="w-4 h-4" />
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRole('host')}
                      className={`rounded-3xl border-2 p-5 text-left transition-all ${selectedRole === 'host' ? 'border-[#115f10] bg-[#fafde2] shadow-md' : 'border-gray-200 bg-white hover:border-gray-300'}`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className={`text-sm font-extrabold ${selectedRole === 'host' ? 'text-[#064E3B]' : 'text-gray-900'}`}>Host</p>
                          <p className={`text-xs mt-2 ${selectedRole === 'host' ? 'text-gray-800 font-medium' : 'text-gray-600'}`}>List your space or vehicle and welcome travellers.</p>
                        </div>
                        <div className="rounded-full bg-[#115f10] p-2 text-white">
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 001 1m-6 0h6" /></svg>
                        </div>
                      </div>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleContinueRoleSelection}
                    disabled={loading}
                    className="auth-btn auth-btn-primary"
                  >
                    Continue to create account
                  </button>
                </div>
              ) : emailOtpSent ? (
                /* ── EMAIL OTP / MAGIC LINK VERIFICATION ── */
                <div className="space-y-4">
                  <p className="text-center text-xs text-[#fafafa]/90 font-medium">
                    Enter the 6-digit code sent to <span className="text-[#e5f76e] font-bold">{email}</span>
                  </p>
                  <div className="flex justify-center">
                    <InputOTP
                      maxLength={6}
                      inputMode="numeric"
                      autoFocus
                      value={emailOtpValue}
                      onChange={(val) => { setEmailOtpValue(val); if (val.length === 6) handleVerifyEmailOtp(val); }}
                      disabled={loading}
                    >
                      <InputOTPGroup className="gap-1.5">
                        {[0, 1, 2, 3, 4, 5].map((i) => (
                          <InputOTPSlot
                            key={i}
                            index={i}
                            className="w-9 h-10 sm:w-10 sm:h-11 text-base font-bold text-[#064E3B] rounded-xl border border-white/60 bg-white/85 focus-within:border-[#e5f76e] focus-within:ring-2 focus-within:ring-[#e5f76e]/50"
                          />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                  {loading && (
                    <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#e5f76e]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Verifying OTP…</span>
                    </div>
                  )}
                  <div className="flex items-center justify-center gap-3 pt-0.5">
                    {emailOtpCountdown > 0 ? (
                      <div className="flex items-center gap-1.5">
                        <svg className="w-7 h-7" viewBox="0 0 44 44">
                          <circle cx="22" cy="22" r="18" fill="none" strokeWidth="3.5" stroke="rgba(255,255,255,0.25)" />
                          <circle
                            cx="22" cy="22" r="18"
                            fill="none"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            stroke="#e5f76e"
                            strokeDasharray={circumference}
                            strokeDashoffset={circumference * (1 - emailOtpCountdown / 30)}
                            style={{ transition: "stroke-dashoffset 1s linear", transform: "rotate(-90deg)", transformOrigin: "center" }}
                          />
                        </svg>
                        <span className="text-xs text-[#e5f76e] font-bold tabular-nums">{emailOtpCountdown}s</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSendEmailOtp()}
                        disabled={loading}
                        className="text-xs font-bold text-[#e5f76e] hover:underline underline-offset-4"
                      >
                        Resend OTP
                      </button>
                    )}
                    <span className="text-white/40">|</span>
                    <button
                      type="button"
                      onClick={() => { setEmailOtpSent(false); setEmailOtpValue(""); }}
                      className="text-xs text-[#e5f76e] hover:opacity-80 font-medium transition-opacity"
                    >
                      Change email
                    </button>
                  </div>
                  {renderOtpFallbacks('email')}
                </div>
              ) : emailPhase === 'enter' || emailPhase === 'checking' ? (
                /* ── PHASE 1: email entry (Password flow primary) ── */
                <form onSubmit={handleEmailContinue} className="space-y-3">
                  <div>
                    <label htmlFor="auth-email" className="block text-[10px] font-bold tracking-wider uppercase text-[#115f10]/85 mb-1 pl-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[16px] w-[16px] text-[#064E3B]/70" />
                      <input
                        id="auth-email"
                        name="email"
                        type="email"
                        autoComplete="username"
                        value={email}
                        onChange={(e) => { setEmail(e.target.value); setFormErrors({}); }}
                        className="auth-input"
                        placeholder="Your email address"
                        required
                      />
                    </div>
                  </div>
                  {formErrors.email && <p className="text-[11px] text-red-500">{formErrors.email}</p>}
                  <button
                    type="submit"
                    disabled={loading || emailPhase === 'checking' || !email.trim()}
                    className="auth-btn auth-btn-primary flex items-center justify-center gap-2"
                  >
                    {loading || emailPhase === 'checking' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Checking…</span>
                      </>
                    ) : (
                      "Get Started"
                    )}
                  </button>
                  <p className="text-center">
                    <button
                      type="button"
                      onClick={(e) => handleSendEmailOtp(e as unknown as React.FormEvent)}
                      className="text-[11px] font-semibold text-[#fafafa]/90 hover:text-[#e5f76e] underline underline-offset-2 transition-colors"
                    >
                      Prefer signing in with Email OTP?
                    </button>
                  </p>
                </form>
              ) : emailPhase === 'login' ? (
                /* ── PHASE 2: login — account exists ── */
                <form onSubmit={handleEmailAuth} className="flex flex-col space-y-3">
                  {/* Hidden username input so browsers/password managers associate & autofill the saved password */}
                  <input
                    type="email"
                    name="email"
                    autoComplete="username"
                    value={email}
                    readOnly
                    tabIndex={-1}
                    aria-hidden="true"
                    className="sr-only"
                  />
                  {/* Email field: editable on /host/signin or if empty, otherwise locked with Change */}
                  {isHostSigninPath || !email.trim() ? (
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#064E3B]/70" />
                      <input
                        type="email"
                        name="email"
                        autoComplete="username"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="auth-input"
                        placeholder="Email address"
                        required
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[9999px] border border-gray-200/60 bg-white/40 text-sm">
                      <Mail className="h-[16px] w-[16px] text-green-700 shrink-0" />
                      <span className="flex-1 text-gray-800 truncate">{email}</span>
                      <button
                        type="button"
                        onClick={() => { setEmailPhase('enter'); setPassword(''); setFormErrors({}); }}
                        className="text-[10px] font-bold text-[#115f10] hover:opacity-70 shrink-0"
                      >
                        Change
                      </button>
                    </div>
                  )}
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-gray-400" />
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="auth-input"
                      style={{ paddingRight: "2.75rem" }}
                      placeholder="Password"
                      autoFocus
                      required
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors">
                      {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                    </button>
                  </div>
                  {formErrors.password && <p className="text-[11px] text-red-500">{formErrors.password}</p>}
                  <div className="flex justify-between items-center">
                    <label className="flex items-center gap-2 text-[11px] font-bold text-[#115f10] cursor-pointer hover:opacity-80 transition-opacity">
                      <div className="relative flex items-center justify-center w-4 h-4 rounded-full border-[1.5px] border-[#115f10] bg-transparent">
                        <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="appearance-none absolute inset-0 w-full h-full cursor-pointer rounded-full peer" />
                        <svg viewBox="0 0 14 14" className="w-2.5 h-2.5 text-[#115f10] fill-current opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none"><path d="M5.5 10.5L2 7l1.4-1.4 2.1 2.1 5.1-5.1L12 4z" /></svg>
                      </div>
                      Remember me
                    </label>
                    <Link to="/forgot-password" className="text-[11px] font-bold text-[#115f10] hover:opacity-80 transition-opacity">Forgot password?</Link>
                  </div>
                  <button type="submit" disabled={loading} className="auth-btn auth-btn-primary">
                    {loading ? "Signing in…" : "Sign In"}
                  </button>
                  {!isHostSigninPath && (
                    <p className="text-center mt-auto pt-1">
                      <button type="button" onClick={() => { setEmailPhase('signup'); setPassword(''); setRoleConfirmed(false); }} className="text-[11px] text-[#fafafa] font-semibold hover:opacity-80 transition-opacity">
                        Not your account? <span className="font-extrabold underline underline-offset-4 decoration-1">Create new one</span>
                      </button>
                    </p>
                  )}
                </form>
              ) : (
                /* ── PHASE 3: signup — compact 2-step progressive flow ── */
                <form onSubmit={handleEmailAuth} className="flex flex-col space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-white/85 px-0.5">
                    <span>{signupStep === 1 ? "Step 1 of 2 · Account Details" : "Step 2 of 2 · Security & Consent"}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (signupStep === 2) {
                          setSignupStep(1);
                          setFormErrors({});
                          setDpdpConsentError("");
                        } else if (isHostSignupPath) {
                          setAuthMethod("whatsapp");
                          setFormErrors({});
                        } else {
                          setEmailPhase("enter");
                          setFormErrors({});
                        }
                      }}
                      className="text-[#e5f76e] font-bold hover:underline"
                    >
                      ← Back
                    </button>
                  </div>

                  {signupStep === 1 ? (
                    <div key="signup-step-1" className="auth-view-fade space-y-3">
                      {renderRoleBoxes(true)}
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#064E3B]/70" />
                        <input type="text" value={fullName} onChange={(e) => { setFullName(e.target.value); setFormErrors((p) => ({ ...p, fullName: "" })); }} className="auth-input" placeholder="Full Name" required />
                      </div>
                      {formErrors.fullName && <p className="text-[11px] text-red-500">{formErrors.fullName}</p>}

                      {/* Email: editable on /host/signup or if empty, otherwise locked with Change */}
                      {isHostSignupPath || !email.trim() ? (
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#064E3B]/70" />
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => { setEmail(e.target.value); setFormErrors((p) => ({ ...p, email: "" })); }}
                            className="auth-input"
                            placeholder="Email address"
                            required
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[9999px] border border-gray-200/60 bg-white/70 text-sm">
                          <Mail className="h-[16px] w-[16px] text-[#064E3B] shrink-0" />
                          <span className="flex-1 text-[#064E3B] font-semibold truncate">{email}</span>
                          <button type="button" onClick={() => { setEmailPhase('enter'); setPassword(''); setFullName(''); setFormErrors({}); }} className="text-[10px] font-bold text-[#115f10] hover:opacity-70 shrink-0">Change</button>
                        </div>
                      )}
                      {formErrors.email && <p className="text-[11px] text-red-500">{formErrors.email}</p>}

                      <div className="relative flex items-center">
                        <div className="absolute left-3.5 flex items-center gap-1.5 pointer-events-none z-10">
                          <PhoneCall className="h-[18px] w-[18px] text-[#064E3B]/70" />
                          <span className="text-xs font-bold text-[#064E3B] pr-1.5 border-r border-[#064E3B]/25">+91</span>
                        </div>
                        <input
                          type="tel"
                          value={mobileNumber}
                          onChange={(e) => { setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10)); setFormErrors((p) => ({ ...p, mobileNumber: "" })); }}
                          className="auth-input"
                          style={{ paddingLeft: '5.75rem' }}
                          placeholder="10-digit mobile number"
                          maxLength={10}
                          required
                        />
                      </div>
                      {formErrors.mobileNumber && <p className="text-[11px] text-red-500">{formErrors.mobileNumber}</p>}
                      {mobileNumber.length > 0 && mobileNumber.length < 10 && !formErrors.mobileNumber && (
                        <p className="text-[10px] text-amber-200">{10 - mobileNumber.length} more digits needed</p>
                      )}

                      {showReferralInput || referralCode ? (
                        <div className="space-y-1">
                          <div className="relative">
                            <Gift className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#064E3B]/70" />
                            <input
                              type="text"
                              value={referralCode}
                              onChange={(e) => { setReferralCode(e.target.value.toUpperCase()); setReferralError(""); }}
                              className="auth-input"
                              style={{ paddingLeft: '3rem' }}
                              placeholder="Referral Code (Optional)"
                              maxLength={20}
                              autoComplete="off"
                            />
                          </div>
                          {referralError && <p className="text-[11px] text-red-500">{referralError}</p>}
                          {referralCode && !referralError && /^WING[A-Z0-9]{6,}$/.test(referralCode) && (
                            <p className="text-[11px] text-green-300">✓ Referral code applied</p>
                          )}
                        </div>
                      ) : (
                        <div className="text-right">
                          <button
                            type="button"
                            onClick={() => setShowReferralInput(true)}
                            className="text-[11px] font-semibold text-[#e5f76e] hover:underline underline-offset-2"
                          >
                            + Have a referral code?
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={loading}
                        onClick={async () => {
                          const errs: Record<string, string> = {};
                          if (!fullName.trim() || fullName.trim().length < 2) errs.fullName = "Full name must be at least 2 characters";
                          if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = "Invalid email address";
                          if (!/^[0-9]{10}$/.test(mobileNumber.trim())) errs.mobileNumber = "Enter a valid 10-digit mobile number";
                          if (Object.keys(errs).length) { setFormErrors(errs); return; }
                          setFormErrors({});
                          setLoading(true);
                          const [emailCheck, phoneCheck] = await Promise.all([
                            checkEmailRegistered(email.trim()),
                            checkPhoneRegistered(mobileNumber.trim()),
                          ]);
                          setLoading(false);
                          if (emailCheck.checked && emailCheck.exists) {
                            toast({
                              variant: "destructive",
                              title: "Account already exists",
                              description: isHostSignupPath
                                ? "This email is already registered on Xplorwing. Please sign in or use a different email."
                                : "An account with this email already exists. Please sign in with your password.",
                            });
                            if (!isHostSignupPath) setIsLoginMode(true);
                            return;
                          }
                          if (phoneCheck.checked && phoneCheck.exists) {
                            setFormErrors({ mobileNumber: "This mobile number is already linked to an existing account." });
                            return;
                          }
                          setSignupStep(2);
                        }}
                        className="auth-btn auth-btn-primary"
                      >
                        {loading ? "Checking…" : "Continue"}
                      </button>
                    </div>
                  ) : (
                    <div key="signup-step-2" className="auth-view-fade space-y-3">
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#064E3B]/70" />
                        <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} className="auth-input" style={{ paddingRight: "2.75rem" }} placeholder="Password" required autoFocus />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#064E3B]/70 hover:text-[#064E3B] transition-colors">
                          {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                        </button>
                      </div>
                      {formErrors.password && <p className="text-[11px] text-red-500">{formErrors.password}</p>}
                      <PasswordStrengthMeter password={password} confirmPassword={confirmPassword} onDark />
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#064E3B]/70" />
                        <input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="auth-input" style={{ paddingRight: "2.75rem" }} placeholder="Confirm Password" required />
                      </div>
                      {formErrors.confirmPassword && <p className="text-[11px] text-red-500">{formErrors.confirmPassword}</p>}
                      {renderDpdpConsentNotice(true)}
                      <button type="submit" disabled={loading} className="auth-btn auth-btn-primary">
                        {loading ? "Creating account…" : "Create Account"}
                      </button>
                    </div>
                  )}

                  {!isHostSignupPath && (
                    <p className="text-center mt-auto pt-1">
                      <button type="button" onClick={() => { setEmailPhase('login'); setFullName(''); setPassword(''); setConfirmPassword(''); setRoleConfirmed(false); }} className="text-[11px] text-[#fafafa] font-semibold hover:opacity-80 transition-opacity">
                        Already have an account? <span className="font-extrabold underline underline-offset-4 decoration-1">Sign in</span>
                      </button>
                    </p>
                  )}
                </form>
              )}
            </div>
            )}
          </div>
          </div>

          <div className="pt-2">
          {!showRoleSelection && !verificationPending && !confirmationSuccess && emailPhase !== 'checking' && !(authMethod === "email" && emailPhase === "signup") && !(authMethod === "whatsapp" && isOtpSent) && !(authMethod === "email" && emailOtpSent) && (
            <>
              {/* Divider */}
              <div className="flex items-center gap-3 mb-3.5 mt-1">
                <div className="divider-line" />
                <span className="text-[10px] uppercase tracking-[0.15em] font-bold text-[#fafafa] whitespace-nowrap select-none">
                  {isHostSigninPath || emailPhase === 'login'
                    ? "Or sign in with"
                    : isHostSignupPath
                      ? "Or sign up with"
                      : "Or sign in / sign up with"}
                </span>
                <div className="divider-line" />
              </div>

              {/* Remaining options below */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="social-btn w-full gap-2 px-4 text-xs font-semibold text-gray-800"
                title="Continue with Google"
              >
                <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24">
                  <path fill="#EA4335" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#4285F4" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span>Continue with Google</span>
              </button>

              {/* Traveller / Host switcher */}
              <div className="mt-3.5 text-center text-[11px] text-[#fafafa]/95 font-medium">
                {isHostSignupPath || isHostSigninPath ? (
                  <>
                    Looking to book as a Traveller?{" "}
                    <Link to="/auth" className="underline underline-offset-2 font-bold text-[#e5f76e] hover:opacity-85">
                      Traveller Sign In
                    </Link>
                  </>
                ) : (
                  <>
                    Are you a Host or Service Provider?{" "}
                    <Link to="/host/signin" className="underline underline-offset-2 font-bold text-[#e5f76e] hover:opacity-85">
                      Host Sign In
                    </Link>
                    {" · "}
                    <Link to="/host/signup" className="underline underline-offset-2 font-bold text-[#e5f76e] hover:opacity-85">
                      Partner With Us
                    </Link>
                  </>
                )}
              </div>

              {/* Footer */}
              <p className="text-center mt-3 text-[10px] text-[#fafafa] leading-relaxed font-medium">
                By continuing, you agree to our{" "}
                <Link to="/terms" className="underline underline-offset-2 hover:opacity-80 font-bold">Terms</Link>
                {" & "}
                <Link to="/privacy" className="underline underline-offset-2 hover:opacity-80 font-bold">Privacy Policy</Link>
              </p>
            </>
          )}
          {requires2FA && !twoFAVerified && (
            <div className="text-center mt-6">
              <button onClick={() => { signOut(); setRequires2FA(false); setTwoFAVerified(false); }} className="text-xs text-gray-400 hover:text-gray-700 font-semibold transition-colors">
                Cancel and sign out
              </button>
            </div>
          )}
          </div>
        </div>
      </div>

      {/* WhatsApp Fallback Modal */}
      <Dialog open={showWaModal} onOpenChange={(open) => { if (open) setShowWaModal(true); }}>
        <DialogContent className="max-w-[400px] border-none bg-white/92 backdrop-blur-[40px] rounded-[2rem] p-8 sm:p-9 shadow-2xl [&>button]:hidden">
          <DialogHeader>
            <div className="mx-auto w-14 h-14 bg-[#25D366]/10 text-[#25D366] rounded-full flex items-center justify-center mb-5">
              <PhoneCall className="w-7 h-7" />
            </div>
            <DialogTitle className="text-xl font-extrabold text-center text-gray-900">Verify WhatsApp</DialogTitle>
            <DialogDescription className="text-center text-gray-500 text-[13px] leading-relaxed pt-1">
              Verify your number for booking updates and host communication.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-6">{renderWhatsAppInput()}</div>
        </DialogContent>
      </Dialog>

      {/* WhatsApp Post-OTP: Collect Name & Email */}
      <Dialog open={showWaPostOtp} onOpenChange={() => {}}>
        <DialogContent className="max-w-[420px] border-none bg-white/95 backdrop-blur-[40px] rounded-[2rem] p-8 shadow-2xl [&>button]:hidden">
          <DialogHeader>
            <div className="mx-auto w-14 h-14 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-4">
              <User className="w-7 h-7" />
            </div>
            <DialogTitle className="text-xl font-extrabold text-center text-gray-900">Complete Your Profile</DialogTitle>
            <DialogDescription className="text-center text-gray-500 text-[13px] leading-relaxed pt-1">
              Just a couple more details to set up your account.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleWaPostOtpSubmit} className="mt-5 space-y-4">
            {renderRoleBoxes(false)}
            <div>
              <label className="text-xs font-semibold text-gray-600 block mb-1">Full Name <span className="text-red-500">*</span></label>
              <input
                type="text"
                value={waPostOtpName}
                onChange={e => { setWaPostOtpName(e.target.value); setWaPostOtpErrors(p => ({ ...p, name: undefined })); }}
                placeholder="Enter your full name"
                className="auth-input"
                autoFocus
              />
              {waPostOtpErrors.name && <p className="text-xs text-red-500 mt-1">{waPostOtpErrors.name}</p>}
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 block mb-1">Email Address <span className="text-red-500">*</span></label>
              <input
                type="email"
                value={waPostOtpEmail}
                onChange={e => { setWaPostOtpEmail(e.target.value); setWaPostOtpErrors(p => ({ ...p, email: undefined })); }}
                placeholder="Enter your email"
                className="auth-input"
              />
              {waPostOtpErrors.email && <p className="text-xs text-red-500 mt-1">{waPostOtpErrors.email}</p>}
            </div>
            {renderDpdpConsentNotice(false)}
            <button type="submit" disabled={waPostOtpLoading} className="auth-btn auth-btn-primary mt-2">
              {waPostOtpLoading ? "Saving…" : "Continue"}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Google Post-Signup: Collect Name & Phone */}
      <Dialog open={showGooglePostSignup} onOpenChange={() => {}}>
        <DialogContent className="max-w-[420px] border-none bg-white/95 backdrop-blur-[40px] rounded-[2rem] p-8 shadow-2xl [&>button]:hidden">
          <DialogHeader>
            <div className="mx-auto w-14 h-14 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-4">
              <User className="w-7 h-7" />
            </div>
            <DialogTitle className="text-xl font-extrabold text-center text-gray-900">Almost there!</DialogTitle>
            <DialogDescription className="text-center text-gray-500 text-[13px] leading-relaxed pt-1">
              Complete your profile to start exploring.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGooglePostSignupSubmit} className="mt-5 space-y-4">
            {renderRoleBoxes(false)}
            <div className="space-y-1">
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Full Name *"
                  value={googlePostName}
                  onChange={e => { setGooglePostName(e.target.value); setGooglePostErrors(p => ({ ...p, name: undefined })); }}
                  className="auth-input"
                />
              </div>
              {googlePostErrors.name && <p className="text-xs text-red-500 pl-1">{googlePostErrors.name}</p>}
            </div>
            <div className="space-y-1">
              <div className="relative">
                <PhoneCall className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <input
                  type="tel"
                  placeholder="Mobile Number * (10 digits)"
                  value={googlePostPhone}
                  onChange={e => { setGooglePostPhone(e.target.value.replace(/\D/g, '').slice(0, 10)); setGooglePostErrors(p => ({ ...p, phone: undefined })); }}
                  className="auth-input"
                />
              </div>
              {googlePostErrors.phone && <p className="text-xs text-red-500 pl-1">{googlePostErrors.phone}</p>}
            </div>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                type="email"
                value={googlePostEmail}
                readOnly
                className="auth-input opacity-60 cursor-default"
              />
            </div>
            {renderDpdpConsentNotice(false)}
            <button type="submit" disabled={googlePostLoading} className="auth-btn auth-btn-primary mt-2">
              {googlePostLoading ? "Saving…" : "Continue"}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Referral Popup */}
      <Dialog open={showReferralPopup} onOpenChange={() => {}}>
        <DialogContent className="max-w-[400px] border-none bg-white/95 backdrop-blur-[40px] rounded-[2rem] p-8 shadow-2xl [&>button]:hidden">
          {referralPopupType === 'referred' ? (
            <>
              <DialogHeader>
                <div className="mx-auto w-14 h-14 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mb-4">
                  <Gift className="w-7 h-7" />
                </div>
                <DialogTitle className="text-xl font-extrabold text-center text-gray-900">Welcome!</DialogTitle>
                <DialogDescription className="text-center text-gray-700 text-[14px] leading-relaxed pt-2">
                  Referred by <strong className="text-gray-900">{referrerName}</strong>
                </DialogDescription>
              </DialogHeader>
              <button onClick={handleReferralPopupDone} className="auth-btn auth-btn-primary mt-6">
                Get Started ({refCountdown}s)
              </button>
            </>
          ) : (
            <>
              <DialogHeader>
                <div className="mx-auto w-14 h-14 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mb-4">
                  <Gift className="w-7 h-7" />
                </div>
                <DialogTitle className="text-xl font-extrabold text-center text-gray-900">Have a Referral Code?</DialogTitle>
                <DialogDescription className="text-center text-gray-500 text-[13px] leading-relaxed pt-1">
                  You can enter a referral code now to receive applicable benefits.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-5 space-y-3">
                <input
                  type="text"
                  value={manualRefCode}
                  onChange={e => { setManualRefCode(e.target.value.toUpperCase()); setManualRefError(''); setRefCountdown(5); }}
                  placeholder="Enter referral code (e.g. WING123456)"
                  className="auth-input"
                />
                {manualRefError && <p className="text-xs text-red-500">{manualRefError}</p>}
                <button onClick={handleApplyManualRef} disabled={applyingRef || !manualRefCode.trim()} className="auth-btn auth-btn-primary">
                  {applyingRef ? "Applying…" : "Apply Referral Code"}
                </button>
                <button onClick={handleReferralPopupDone} className="w-full text-sm text-gray-400 hover:text-gray-600 font-medium py-2 transition-colors">
                  Skip ({refCountdown}s)
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default Auth;
