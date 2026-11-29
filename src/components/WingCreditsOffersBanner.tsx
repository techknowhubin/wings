import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Gift, Sparkles, Users, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface WingCreditsOffersBannerProps {
  compact?: boolean;
}

export function WingCreditsOffersBanner({ compact = false }: WingCreditsOffersBannerProps) {
  const { user } = useAuth();

  const { data: ws } = useQuery({
    queryKey: ["wallet-settings-global"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wallet_settings")
        .select("*")
        .maybeSingle();
      if (error && error.code !== "PGRST116") throw error;
      return data as any;
    },
    staleTime: 0,
  });

  if (!ws || !ws.program_enabled) return null;

  const signupBonus = Number(ws.signup_bonus || 0);
  const welcomeLocal = Number(ws.welcome_local_bonus || 0);
  const welcomeOutstation = Number(ws.welcome_outstation_bonus || 0);
  const welcomePackage = Number(ws.welcome_package_bonus || 0);
  const welcomeCabTotal = welcomeLocal + welcomeOutstation;
  const totalWelcome = signupBonus + welcomeCabTotal + welcomePackage;

  const refereeSignup = Number(ws.referral_bonus || 0);
  const refereePackage = Number(ws.package_referral_referee_bonus || 0);
  const totalReferee = signupBonus + refereeSignup + refereePackage;

  const refLocal = Number(ws.referral_local_bonus || 0);
  const refOutstation = Number(ws.referral_outstation_bonus || 0);
  const refPackage = Number(ws.package_referral_referrer_bonus || 0);
  const refCabTotal = refLocal + refOutstation;
  const totalPerReferral = refCabTotal + refPackage;

  const maxReferrals = Number(ws.max_referrals_per_user || 0);
  const totalMaxReferralEarnings = maxReferrals > 0 ? totalPerReferral * maxReferrals : 0;

  const maxRedeemPct = Number(ws.max_redemption_percentage || 0);
  const maxRedeemCap = Number(ws.max_redemption_cap || 0);
  const minBookingVal = Number(ws.min_booking_value || 0);
  const expiryDays = Number(ws.expiry_days || 0);
  const referralExpiryDays = Number(ws.referral_expiry_days || ws.expiry_days || 0);

  if (totalWelcome <= 0 && totalPerReferral <= 0) return null;

  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${compact ? "mt-5" : "mb-6"}`}>
      {/* Welcome Bonus Card */}
      {totalWelcome > 0 && (
        <div className="relative overflow-hidden rounded-2xl border border-amber-200/70 bg-amber-100/90 dark:bg-amber-950/60 dark:border-white/10 dark:ring-1 dark:ring-white/5 p-4 shadow-md hover:shadow-lg hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between gap-3">
          {/* Subtle decorative corner circles matching offer & service cards */}
          <div className="pointer-events-none absolute -right-6 -bottom-6 h-24 w-24 rounded-full bg-white/35 dark:bg-white/5" />
          <div className="pointer-events-none absolute -right-2 -top-8 h-20 w-20 rounded-full bg-white/25 dark:bg-white/5" />

          <div className="relative z-10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#005445] dark:text-[#E5F76D]">
                <span className="h-7 w-7 rounded-full bg-[#005445] text-[#E5F76D] inline-flex items-center justify-center shadow-sm">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                Welcome Bonus
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#E5F76D]/60 border border-[#005445]/10 text-[#005445] text-[10px] font-bold">
                New Users
              </span>
            </div>

            <div>
              <p className="text-xl sm:text-2xl font-black uppercase tracking-tight text-[#005445] dark:text-[#E5F76D] leading-none">
                EARN UP TO ₹{totalWelcome.toLocaleString("en-IN")}
              </p>
              <p className="text-xs text-foreground/75 mt-1">
                Total Wing Credits on signup, first cab rides &amp; package trip
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {signupBonus > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-white/55 dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  Signup: ₹{signupBonus.toLocaleString("en-IN")}
                </span>
              )}
              {welcomeLocal > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-white/55 dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  First Local/Airport: ₹{welcomeLocal.toLocaleString("en-IN")}
                </span>
              )}
              {welcomeOutstation > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-white/55 dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  First Outstation: ₹{welcomeOutstation.toLocaleString("en-IN")}
                </span>
              )}
              {welcomePackage > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-white/55 dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  Package Trip: ₹{welcomePackage.toLocaleString("en-IN")}
                </span>
              )}
            </div>
          </div>

          <div className="relative z-10 space-y-2">
            <Link
              to={user ? "/profile/wallet" : "/auth"}
              className="mx-auto flex items-center justify-center gap-1.5 backdrop-blur-sm rounded-lg px-3 py-2 w-[98%] text-xs font-semibold transition-colors bg-white/60 hover:bg-white/85 dark:bg-white/15 dark:hover:bg-white/25 text-[#005445] dark:text-foreground shadow-xs"
            >
              <span>{user ? "View My Wing Credits" : "Sign Up & Claim Bonus"}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
            <p className="text-[10.5px] leading-relaxed text-foreground/65 px-0.5">
              <span className="font-semibold text-foreground/75">T&amp;C:</span>{" "}
              {[
                maxRedeemPct > 0
                  ? `Max Redemption: ${maxRedeemPct}%${maxRedeemCap > 0 ? ` (up to ₹${maxRedeemCap.toLocaleString("en-IN")})` : ""}`
                  : null,
                minBookingVal > 0 ? `Min Booking: ₹${minBookingVal.toLocaleString("en-IN")}` : null,
                expiryDays > 0 ? `Welcome Credit Expiry: ${expiryDays} days` : null,
                "One-time for new users",
              ]
                .filter(Boolean)
                .join(" • ")}
            </p>
          </div>
        </div>
      )}

      {/* Referral Program Card */}
      {totalPerReferral > 0 && (
        <div className="relative overflow-hidden rounded-2xl border border-emerald-200/70 bg-emerald-100/90 dark:bg-emerald-950/60 dark:border-white/10 dark:ring-1 dark:ring-white/5 p-4 shadow-md hover:shadow-lg hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between gap-3">
          {/* Subtle decorative corner circles matching offer & service cards */}
          <div className="pointer-events-none absolute -right-6 -bottom-6 h-24 w-24 rounded-full bg-white/35 dark:bg-white/5" />
          <div className="pointer-events-none absolute -right-2 -top-8 h-20 w-20 rounded-full bg-white/25 dark:bg-white/5" />

          <div className="relative z-10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#005445] dark:text-[#E5F76D]">
                <span className="h-7 w-7 rounded-full bg-[#005445] text-[#E5F76D] inline-flex items-center justify-center shadow-sm">
                  <Gift className="h-3.5 w-3.5" />
                </span>
                Refer &amp; Earn
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#005445] text-[#E5F76D] text-[10px] font-bold inline-flex items-center gap-1">
                <Users className="h-3 w-3" />
                {maxReferrals > 0
                  ? `Max ${maxReferrals} Referrals`
                  : `₹${totalPerReferral.toLocaleString("en-IN")} / friend`}
              </span>
            </div>

            <div>
              <p className="text-xl sm:text-2xl font-black uppercase tracking-tight text-[#005445] dark:text-[#E5F76D] leading-none">
                EARN UP TO ₹{totalPerReferral.toLocaleString("en-IN")} PER FRIEND
              </p>
              <p className="text-xs text-foreground/75 mt-1">
                {maxReferrals > 0
                  ? `Earn up to ₹${totalMaxReferralEarnings.toLocaleString("en-IN")} total across ${maxReferrals} referrals`
                  : "Earn Wing Credits when a referred friend signs up & books a cab or package"}
              </p>
            </div>

            <div className="space-y-1.5 pt-0.5">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10.5px] font-bold text-[#005445] dark:text-[#E5F76D] mr-0.5">
                  You Earn:
                </span>
                {refLocal > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white/55 dark:bg-white/10 text-[10.5px] font-semibold text-foreground">
                    Local Cab: ₹{refLocal.toLocaleString("en-IN")}
                  </span>
                )}
                {refOutstation > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white/55 dark:bg-white/10 text-[10.5px] font-semibold text-foreground">
                    Outstation: ₹{refOutstation.toLocaleString("en-IN")}
                  </span>
                )}
                {refPackage > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white/55 dark:bg-white/10 text-[10.5px] font-semibold text-foreground">
                    Package: ₹{refPackage.toLocaleString("en-IN")}
                  </span>
                )}
              </div>

              {totalReferee > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10.5px] font-bold text-[#005445] dark:text-[#E5F76D] mr-0.5">
                    Friend Gets (₹{totalReferee.toLocaleString("en-IN")}):
                  </span>
                  {signupBonus > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[#E5F76D]/65 text-[10.5px] font-semibold text-[#005445]">
                      Welcome: ₹{signupBonus.toLocaleString("en-IN")}
                    </span>
                  )}
                  {refereeSignup > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[#E5F76D]/65 text-[10.5px] font-semibold text-[#005445]">
                      Referral: ₹{refereeSignup.toLocaleString("en-IN")}
                    </span>
                  )}
                  {refereePackage > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[#E5F76D]/65 text-[10.5px] font-semibold text-[#005445]">
                      1st Package: ₹{refereePackage.toLocaleString("en-IN")}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="relative z-10 space-y-2">
            <Link
              to={user ? "/profile/referral" : "/auth"}
              className="mx-auto flex items-center justify-center gap-1.5 backdrop-blur-sm rounded-lg px-3 py-2 w-[98%] text-xs font-semibold transition-colors bg-white/60 hover:bg-white/85 dark:bg-white/15 dark:hover:bg-white/25 text-[#005445] dark:text-foreground shadow-xs"
            >
              <span>Invite Friends &amp; Earn</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
            <p className="text-[10.5px] leading-relaxed text-foreground/65 px-0.5">
              <span className="font-semibold text-foreground/75">T&amp;C:</span>{" "}
              {[
                maxRedeemPct > 0
                  ? `Max Redemption: ${maxRedeemPct}%${maxRedeemCap > 0 ? ` (up to ₹${maxRedeemCap.toLocaleString("en-IN")})` : ""}`
                  : null,
                minBookingVal > 0 ? `Min Booking: ₹${minBookingVal.toLocaleString("en-IN")}` : null,
                referralExpiryDays > 0 ? `Referral Credit Expiry: ${referralExpiryDays} days` : null,
                maxReferrals > 0 ? `Max ${maxReferrals} referrals per user` : "Unlimited referrals",
              ]
                .filter(Boolean)
                .join(" • ")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
