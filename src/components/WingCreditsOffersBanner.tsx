import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Gift, Sparkles, Users, ChevronRight, Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

interface WingCreditsOffersBannerProps {
  compact?: boolean;
}

export function WingCreditsOffersBanner({ compact = false }: WingCreditsOffersBannerProps) {
  const { user } = useAuth();
  const [openModal, setOpenModal] = useState<"welcome" | "referral" | null>(null);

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
  const totalWelcome = signupBonus + welcomeLocal + welcomeOutstation + welcomePackage;

  const refereeSignup = Number(ws.referral_bonus || 0);
  const refereePackage = Number(ws.package_referral_referee_bonus || 0);
  const totalReferee = signupBonus + refereeSignup + refereePackage;

  const refLocal = Number(ws.referral_local_bonus || 0);
  const refOutstation = Number(ws.referral_outstation_bonus || 0);
  const refPackage = Number(ws.package_referral_referrer_bonus || 0);
  const totalPerReferral = refLocal + refOutstation + refPackage;

  const maxReferrals = Number(ws.max_referrals_per_user || 0);
  const totalMaxReferralEarnings = maxReferrals > 0 ? totalPerReferral * maxReferrals : 0;

  const maxRedeemPct = Number(ws.max_redemption_percentage || 0);
  const maxRedeemCap = Number(ws.max_redemption_cap || 0);
  const minBookingVal = Number(ws.min_booking_value || 0);
  const expiryDays = Number(ws.expiry_days || 0);
  const referralExpiryDays = Number(ws.referral_expiry_days || ws.expiry_days || 0);

  if (totalWelcome <= 0 && totalPerReferral <= 0) return null;

  return (
    <>
      <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${compact ? "mt-5" : "mb-6"}`}>
        {/* Welcome Bonus Card (minimal, entire card clickable for popup) */}
        {totalWelcome > 0 && (
          <div
            role="button"
            tabIndex={0}
            onClick={() => setOpenModal("welcome")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setOpenModal("welcome");
              }
            }}
            className="cursor-pointer relative overflow-hidden rounded-2xl border border-amber-200/70 bg-amber-100/90 dark:bg-amber-950/60 dark:border-white/10 dark:ring-1 dark:ring-white/5 p-4 shadow-md hover:shadow-lg hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between gap-3"
          >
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
                  Wing Credits on signup, first cab rides &amp; package trip
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-1.5">
              <Link
                to={user ? "/profile/wallet" : "/auth"}
                onClick={(e) => e.stopPropagation()}
                className="mx-auto flex items-center justify-center gap-1.5 backdrop-blur-sm rounded-lg px-3 py-2 w-[98%] text-xs font-semibold transition-colors bg-white/60 hover:bg-white/85 dark:bg-white/15 dark:hover:bg-white/25 text-[#005445] dark:text-foreground shadow-xs"
              >
                <span>{user ? "View My Wing Credits" : "Sign Up & Claim Bonus"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
              <span className="mx-auto flex items-center justify-center gap-1 text-[11px] font-medium text-[#005445]/80 dark:text-[#E5F76D]/85">
                <Info className="h-3 w-3" />
                Tap card for breakdown &amp; T&amp;C
              </span>
            </div>
          </div>
        )}

        {/* Refer & Earn Card (minimal, entire card clickable for popup) */}
        {totalPerReferral > 0 && (
          <div
            role="button"
            tabIndex={0}
            onClick={() => setOpenModal("referral")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setOpenModal("referral");
              }
            }}
            className="cursor-pointer relative overflow-hidden rounded-2xl border border-emerald-200/70 bg-emerald-100/90 dark:bg-emerald-950/60 dark:border-white/10 dark:ring-1 dark:ring-white/5 p-4 shadow-md hover:shadow-lg hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between gap-3"
          >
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
                    : "Earn Wing Credits when a referred friend signs up & books"}
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-1.5">
              <Link
                to={user ? "/profile/referral" : "/auth"}
                onClick={(e) => e.stopPropagation()}
                className="mx-auto flex items-center justify-center gap-1.5 backdrop-blur-sm rounded-lg px-3 py-2 w-[98%] text-xs font-semibold transition-colors bg-white/60 hover:bg-white/85 dark:bg-white/15 dark:hover:bg-white/25 text-[#005445] dark:text-foreground shadow-xs"
              >
                <span>Invite Friends &amp; Earn</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
              <span className="mx-auto flex items-center justify-center gap-1 text-[11px] font-medium text-[#005445]/80 dark:text-[#E5F76D]/85">
                <Info className="h-3 w-3" />
                Tap card for breakdown &amp; T&amp;C
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Details & T&C Pop-up (unified Xplorwing popup template) */}
      <Dialog open={openModal !== null} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="sm:max-w-md">
          {openModal === "welcome" && (
            <div className="relative z-10 space-y-4">
              <div className="flex items-center gap-2.5 pr-8">
                <span className="h-10 w-10 rounded-full bg-[#005445] text-[#E5F76D] inline-flex items-center justify-center shadow-md shrink-0">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="text-base">Welcome Bonus</DialogTitle>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E5F76D]/55 border border-[#005445]/10 text-[#005445] text-[11px] font-bold">
                      Up to ₹{totalWelcome.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <DialogDescription className="text-xs mt-0.5">
                    Complete your signup and first bookings to unlock these one-time Wing Credits.
                  </DialogDescription>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {signupBonus > 0 && (
                  <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-3">
                    <p className="text-muted-foreground">Verified Signup</p>
                    <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{signupBonus.toLocaleString("en-IN")}</p>
                  </div>
                )}
                {welcomeLocal > 0 && (
                  <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-3">
                    <p className="text-muted-foreground">First Local/Airport Cab</p>
                    <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{welcomeLocal.toLocaleString("en-IN")}</p>
                  </div>
                )}
                {welcomeOutstation > 0 && (
                  <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-3">
                    <p className="text-muted-foreground">First Outstation Cab</p>
                    <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{welcomeOutstation.toLocaleString("en-IN")}</p>
                  </div>
                )}
                {welcomePackage > 0 && (
                  <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-3">
                    <p className="text-muted-foreground">First Package Trip</p>
                    <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{welcomePackage.toLocaleString("en-IN")}</p>
                  </div>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">T&amp;C:</span>{" "}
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

              <Link
                to={user ? "/profile/wallet" : "/auth"}
                onClick={() => setOpenModal(null)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#005445] via-[#173c29] to-[#23583c] hover:from-[#123021] hover:to-[#2b6b49] text-[#E5F76D] py-2.5 px-4 text-xs font-bold shadow-[0_8px_20px_-4px_rgba(13,35,24,0.45)] transition-all"
              >
                <span>{user ? "View My Wing Credits" : "Sign Up & Claim Bonus"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {openModal === "referral" && (
            <div className="relative z-10 space-y-4">
              <div className="flex items-center gap-2.5 pr-8">
                <span className="h-10 w-10 rounded-full bg-[#005445] text-[#E5F76D] inline-flex items-center justify-center shadow-md shrink-0">
                  <Gift className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="text-base">Refer &amp; Earn</DialogTitle>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E5F76D]/55 border border-[#005445]/10 text-[#005445] text-[11px] font-bold">
                      Up to ₹{totalPerReferral.toLocaleString("en-IN")} / Friend
                    </span>
                  </div>
                  <DialogDescription className="text-xs mt-0.5">
                    {maxReferrals > 0
                      ? `Earn up to ₹${totalMaxReferralEarnings.toLocaleString("en-IN")} total across ${maxReferrals} referrals.`
                      : "Earn Wing Credits each time your referred friend signs up and completes trips."}
                  </DialogDescription>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-[#005445] dark:text-[#E5F76D]">You Earn (up to ₹{totalPerReferral.toLocaleString("en-IN")} / friend)</p>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    {refLocal > 0 && (
                      <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-2.5">
                        <p className="text-[11px] text-muted-foreground">Local Cab</p>
                        <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{refLocal.toLocaleString("en-IN")}</p>
                      </div>
                    )}
                    {refOutstation > 0 && (
                      <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-2.5">
                        <p className="text-[11px] text-muted-foreground">Outstation</p>
                        <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{refOutstation.toLocaleString("en-IN")}</p>
                      </div>
                    )}
                    {refPackage > 0 && (
                      <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-2.5">
                        <p className="text-[11px] text-muted-foreground">Package</p>
                        <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{refPackage.toLocaleString("en-IN")}</p>
                      </div>
                    )}
                  </div>
                </div>

                {totalReferee > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#005445] dark:text-[#E5F76D]">Friend Gets (up to ₹{totalReferee.toLocaleString("en-IN")})</p>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      {signupBonus > 0 && (
                        <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-2.5">
                          <p className="text-[11px] text-muted-foreground">Welcome</p>
                          <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{signupBonus.toLocaleString("en-IN")}</p>
                        </div>
                      )}
                      {refereeSignup > 0 && (
                        <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-2.5">
                          <p className="text-[11px] text-muted-foreground">Referral</p>
                          <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{refereeSignup.toLocaleString("en-IN")}</p>
                        </div>
                      )}
                      {refereePackage > 0 && (
                        <div className="rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 p-2.5">
                          <p className="text-[11px] text-muted-foreground">1st Package</p>
                          <p className="text-sm font-bold text-[#005445] dark:text-[#E5F76D] mt-0.5">₹{refereePackage.toLocaleString("en-IN")}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  <span className="font-semibold text-foreground">T&amp;C:</span>{" "}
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

                <Link
                  to={user ? "/profile/referral" : "/auth"}
                  onClick={() => setOpenModal(null)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#005445] via-[#173c29] to-[#23583c] hover:from-[#123021] hover:to-[#2b6b49] text-[#E5F76D] py-2.5 px-4 text-xs font-bold shadow-[0_8px_20px_-4px_rgba(13,35,24,0.45)] transition-all"
                >
                  <span>Invite Friends &amp; Earn</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
