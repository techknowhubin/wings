import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Gift, Sparkles, Users, Wallet, ChevronRight } from "lucide-react";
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
    staleTime: 2 * 60 * 1000,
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
  const totalReferee = refereeSignup + refereePackage;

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

  if (totalWelcome <= 0 && totalPerReferral <= 0) return null;

  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${compact ? "mt-5" : "mb-6"}`}>
      {/* Welcome Bonus Card */}
      {totalWelcome > 0 && (
        <div className="relative overflow-hidden rounded-2xl border border-[#005445]/10 bg-white/55 dark:bg-card/50 backdrop-blur-md p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#005445] dark:text-[#E5F76D]">
                <span className="h-7 w-7 rounded-full bg-[#005445] text-[#E5F76D] inline-flex items-center justify-center">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                Welcome Bonus
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#E5F76D]/60 border border-[#005445]/10 text-[#005445] text-[10px] font-bold">
                New Users
              </span>
            </div>

            <div>
              <p className="text-xl sm:text-2xl font-black uppercase tracking-tight text-[#005445] dark:text-[#E5F76D] leading-none">
                EARN UP TO ₹{totalWelcome.toLocaleString("en-IN")}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Total Wing Credits on signup, first cab rides &amp; package trip
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {signupBonus > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-[#005445]/[0.06] dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  Signup: ₹{signupBonus.toLocaleString("en-IN")}
                </span>
              )}
              {welcomeCabTotal > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-[#005445]/[0.06] dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  Cab Rides: ₹{welcomeCabTotal.toLocaleString("en-IN")}
                </span>
              )}
              {welcomePackage > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-[#005445]/[0.06] dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  Package Trip: ₹{welcomePackage.toLocaleString("en-IN")}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Wallet className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D]" />
              Redeem up to {maxRedeemPct}%
              {maxRedeemCap > 0 ? ` (₹${maxRedeemCap.toLocaleString("en-IN")} cap)` : ""}
              {minBookingVal > 0 ? ` • Min ₹${minBookingVal.toLocaleString("en-IN")}` : ""}
            </span>
            <Link
              to={user ? "/profile/wallet" : "/auth"}
              className="inline-flex items-center gap-0.5 font-bold text-[#005445] dark:text-[#E5F76D] hover:underline shrink-0"
            >
              {user ? "View Wallet" : "Sign Up"} <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Referral Program Card */}
      {totalPerReferral > 0 && (
        <div className="relative overflow-hidden rounded-2xl border border-[#005445]/10 bg-white/55 dark:bg-card/50 backdrop-blur-md p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#005445] dark:text-[#E5F76D]">
                <span className="h-7 w-7 rounded-full bg-[#005445] text-[#E5F76D] inline-flex items-center justify-center">
                  <Gift className="h-3.5 w-3.5" />
                </span>
                Refer &amp; Earn
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#005445] text-[#E5F76D] text-[10px] font-bold inline-flex items-center gap-1">
                <Users className="h-3 w-3" />
                {maxReferrals > 0
                  ? `Up to ₹${totalMaxReferralEarnings.toLocaleString("en-IN")} / user`
                  : `₹${totalPerReferral.toLocaleString("en-IN")} / friend`}
              </span>
            </div>

            <div>
              <p className="text-xl sm:text-2xl font-black uppercase tracking-tight text-[#005445] dark:text-[#E5F76D] leading-none">
                EARN ₹{totalPerReferral.toLocaleString("en-IN")} PER FRIEND
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {maxReferrals > 0
                  ? `Up to ₹${totalMaxReferralEarnings.toLocaleString("en-IN")} total referral earnings (${maxReferrals} referrals max)`
                  : "Earn Wing Credits every time a referred friend books a cab or package"}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {refCabTotal > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-[#005445]/[0.06] dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  Friend's Cabs: +₹{refCabTotal.toLocaleString("en-IN")}
                </span>
              )}
              {refPackage > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-[#005445]/[0.06] dark:bg-white/10 text-[11px] font-semibold text-foreground">
                  Friend's Package: +₹{refPackage.toLocaleString("en-IN")}
                </span>
              )}
              {totalReferee > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-[#E5F76D]/45 text-[11px] font-semibold text-[#005445]">
                  Friend Gets: ₹{totalReferee.toLocaleString("en-IN")}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
            <span>
              {refLocal > 0 && refOutstation > 0
                ? `Local ₹${refLocal} + Outstation ₹${refOutstation}`
                : "Instant Wing Credits on trip completion"}
            </span>
            <Link
              to={user ? "/profile/referral" : "/auth"}
              className="inline-flex items-center gap-0.5 font-bold text-[#005445] dark:text-[#E5F76D] hover:underline shrink-0"
            >
              Invite Friends <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
