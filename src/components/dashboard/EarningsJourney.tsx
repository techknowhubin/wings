import { CheckCircle2, Clock, Lock, Sparkles, Gift, Users, CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type MilestoneStatus = "completed" | "in_progress" | "locked";

export interface JourneyMilestone {
  id: string;
  name: string;
  rewardText: string;
  status: MilestoneStatus;
  trigger: string;
  statusNote?: string;
}

function StatusBadge({ status }: { status: MilestoneStatus }) {
  if (status === "completed") {
    return (
      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/15 text-[10px] font-semibold gap-1">
        <CheckCircle2 className="h-3 w-3" />
        Completed
      </Badge>
    );
  }
  if (status === "in_progress") {
    return (
      <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25 hover:bg-amber-500/15 text-[10px] font-semibold gap-1">
        <Clock className="h-3 w-3" />
        In progress
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-muted-foreground border-border/70 text-[10px] font-medium gap-1">
      <Lock className="h-3 w-3" />
      Locked
    </Badge>
  );
}

function MilestoneIcon({ status }: { status: MilestoneStatus }) {
  if (status === "completed") {
    return (
      <div className="h-7 w-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
        <CheckCircle2 className="h-4 w-4" />
      </div>
    );
  }
  if (status === "in_progress") {
    return (
      <div className="h-7 w-7 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
        <Clock className="h-4 w-4" />
      </div>
    );
  }
  return (
    <div className="h-7 w-7 rounded-full bg-muted text-muted-foreground border border-border flex items-center justify-center shrink-0">
      <Lock className="h-3.5 w-3.5" />
    </div>
  );
}

function MilestoneTimeline({ milestones }: { milestones: JourneyMilestone[] }) {
  return (
    <div className="relative space-y-3">
      {milestones.map((m, idx) => {
        const isLast = idx === milestones.length - 1;
        return (
          <div key={m.id} className="relative flex gap-3">
            {/* Vertical connector line */}
            {!isLast && (
              <div
                className={`absolute left-[13px] top-7 bottom-[-12px] w-0.5 ${
                  m.status === "completed" ? "bg-emerald-500/40" : "bg-border"
                }`}
              />
            )}
            <MilestoneIcon status={m.status} />
            <div
              className={`flex-1 rounded-xl border p-3 transition-colors ${
                m.status === "completed"
                  ? "border-emerald-500/25 bg-emerald-500/5"
                  : m.status === "in_progress"
                    ? "border-amber-500/30 bg-amber-500/5"
                    : "border-border/70 bg-background/60"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground">{m.name}</span>
                  <StatusBadge status={m.status} />
                </div>
                <span
                  className={`text-sm font-bold ${
                    m.status === "completed"
                      ? "text-emerald-700 dark:text-emerald-300"
                      : m.status === "in_progress"
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-foreground/80"
                  }`}
                >
                  {m.rewardText}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">{m.trigger}</p>
              {m.statusNote && (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 mt-1">
                  {m.statusNote}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RedemptionNote({ ws }: { ws: any }) {
  const maxPct = Number(ws?.max_redemption_percentage || 0);
  const maxCap = Number(ws?.max_redemption_cap || 0);
  const minBooking = Number(ws?.min_booking_value || 0);
  if (maxPct <= 0 && maxCap <= 0 && minBooking <= 0) return null;

  return (
    <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
      <span className="font-semibold text-foreground">Redemption limits:</span>{" "}
      {[
        maxPct > 0
          ? `Up to ${maxPct}% of base fare${maxCap > 0 ? ` (max ₹${maxCap.toLocaleString("en-IN")} per booking)` : ""}`
          : null,
        minBooking > 0 ? `Min booking ₹${minBooking.toLocaleString("en-IN")}` : null,
        "Credits are released on trip completion and reversed if cancelled.",
      ]
        .filter(Boolean)
        .join(" • ")}
    </p>
  );
}

function getDaysLeft(transactions: any[], allowedTypes: string[], fallbackDays: number): string {
  const now = Date.now();
  const futureDates = transactions
    .filter((t) => allowedTypes.includes(t.type) && Number(t.amount) > 0 && t.expiry_date)
    .map((t) => new Date(t.expiry_date).getTime())
    .filter((ms) => ms > now);

  if (futureDates.length > 0) {
    const earliest = Math.min(...futureDates);
    const days = Math.max(1, Math.ceil((earliest - now) / (1000 * 60 * 60 * 24)));
    return `${days} day${days === 1 ? "" : "s"} left`;
  }
  return fallbackDays > 0 ? `${fallbackDays} days validity` : "No expiry";
}

interface WelcomeJourneyProps {
  walletSettings: any;
  transactions: any[];
  activeBookings: {
    hasActiveLocal: boolean;
    hasActiveOutstation: boolean;
    hasActivePackage: boolean;
  };
}

export function WelcomeJourney({
  walletSettings,
  transactions,
  activeBookings,
}: WelcomeJourneyProps) {
  const ws = walletSettings || {};
  const signupBonus = Number(ws.signup_bonus || 0);
  const localBonus = Number(ws.welcome_local_bonus || 0);
  const outstationBonus = Number(ws.welcome_outstation_bonus || 0);
  const packageBonus = Number(ws.welcome_package_bonus || 0);
  const expiryDays = Number(ws.expiry_days || 0);

  const hasTx = (type: string) =>
    transactions.some((t) => t.type === type && Number(t.amount) > 0 && t.status === "completed");

  // Milestone 1: Always starts at a completed milestone so user never begins from zero
  const signupDone = hasTx("signup_bonus") || true;
  const localDone = hasTx("welcome_local_booking");
  const outstationDone = hasTx("welcome_outstation_booking");
  const packageDone = hasTx("welcome_package_booking");

  const milestones: JourneyMilestone[] = [
    {
      id: "welcome-signup",
      name: "Joined and verified",
      rewardText: signupBonus > 0 ? `₹${signupBonus.toLocaleString("en-IN")}` : "Completed",
      status: signupDone ? "completed" : "locked",
      trigger: "Credited immediately on verified signup.",
    },
    ...(localBonus > 0
      ? [
          {
            id: "welcome-local",
            name: "First local or airport booking",
            rewardText: `₹${localBonus.toLocaleString("en-IN")}`,
            status: localDone
              ? ("completed" as const)
              : activeBookings.hasActiveLocal
                ? ("in_progress" as const)
                : ("locked" as const),
            trigger: "Credited when your first local or airport cab trip is completed.",
            statusNote:
              !localDone && activeBookings.hasActiveLocal
                ? `₹${localBonus.toLocaleString("en-IN")} pending — waiting for your trip to complete`
                : undefined,
          },
        ]
      : []),
    ...(outstationBonus > 0
      ? [
          {
            id: "welcome-outstation",
            name: "First outstation booking",
            rewardText: `₹${outstationBonus.toLocaleString("en-IN")}`,
            status: outstationDone
              ? ("completed" as const)
              : activeBookings.hasActiveOutstation
                ? ("in_progress" as const)
                : ("locked" as const),
            trigger: "Credited when your first outstation cab trip is completed.",
            statusNote:
              !outstationDone && activeBookings.hasActiveOutstation
                ? `₹${outstationBonus.toLocaleString("en-IN")} pending — waiting for your trip to complete`
                : undefined,
          },
        ]
      : []),
    ...(packageBonus > 0
      ? [
          {
            id: "welcome-package",
            name: "First package trip",
            rewardText: `₹${packageBonus.toLocaleString("en-IN")}`,
            status: packageDone
              ? ("completed" as const)
              : activeBookings.hasActivePackage
                ? ("in_progress" as const)
                : ("locked" as const),
            trigger: "Credited when your first tour package trip is completed.",
            statusNote:
              !packageDone && activeBookings.hasActivePackage
                ? `₹${packageBonus.toLocaleString("en-IN")} pending — waiting for your trip to complete`
                : undefined,
          },
        ]
      : []),
  ];

  const totalEarned =
    (hasTx("signup_bonus") ? signupBonus : 0) +
    (localDone ? localBonus : 0) +
    (outstationDone ? outstationBonus : 0) +
    (packageDone ? packageBonus : 0);

  const totalPossible = signupBonus + localBonus + outstationBonus + packageBonus;
  const totalAvailable = Math.max(0, totalPossible - totalEarned);

  const expiryLabel = getDaysLeft(
    transactions,
    ["signup_bonus", "welcome_local_booking", "welcome_outstation_booking", "welcome_package_booking"],
    expiryDays
  );

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary-text" />
            Welcome Earnings Journey
          </h2>
          <p className="text-xs text-muted-foreground">
            Your step-by-step roadmap to unlock all new-user Wing Credits
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <div className="rounded-lg bg-background/80 border border-border/60 px-2.5 py-1.5">
            <span className="text-muted-foreground">Earned: </span>
            <strong className="text-emerald-700 dark:text-emerald-300">
              ₹{totalEarned.toLocaleString("en-IN")}
            </strong>
          </div>
          <div className="rounded-lg bg-background/80 border border-border/60 px-2.5 py-1.5">
            <span className="text-muted-foreground">Still available: </span>
            <strong className="text-foreground">₹{totalAvailable.toLocaleString("en-IN")}</strong>
          </div>
          <div className="rounded-lg bg-background/80 border border-border/60 px-2.5 py-1.5 inline-flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5 text-primary-text" />
            <strong className="text-foreground">{expiryLabel}</strong>
          </div>
        </div>
      </div>

      <MilestoneTimeline milestones={milestones} />
      <RedemptionNote ws={ws} />
    </div>
  );
}

interface ReferralJourneyProps {
  walletSettings: any;
  referrals: any[];
  transactions: any[];
}

export function ReferralJourney({
  walletSettings,
  referrals,
  transactions,
}: ReferralJourneyProps) {
  const ws = walletSettings || {};
  const refSignupBonus = Number(ws.referral_bonus || 0);
  const refLocal = Number(ws.referral_local_bonus || 0);
  const refOutstation = Number(ws.referral_outstation_bonus || 0);
  const refPkg = Number(ws.package_referral_referrer_bonus || 0);
  const refPkgFriend = Number(ws.package_referral_referee_bonus || 0);
  const refExpiryDays = Number(ws.referral_expiry_days || ws.expiry_days || 0);
  const maxReferrals = Number(ws.max_referrals_per_user || 0);

  const referralTxTypes = [
    "referral_reward",
    "referral_local_booking",
    "referral_outstation_booking",
    "package_referral_referrer",
  ];

  const totalEarnedAcrossFriends = transactions
    .filter((t) => referralTxTypes.includes(t.type) && Number(t.amount) > 0 && t.status === "completed")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const friendsJoined = referrals.length;
  const friendsBooked = referrals.filter((r) =>
    transactions.some(
      (t) =>
        Number(t.amount) > 0 &&
        t.status === "completed" &&
        (t.idempotency_key === `ref_local:${r.id}` ||
          t.idempotency_key === `ref_outstation:${r.id}` ||
          t.reference_id === r.id) &&
        ["referral_local_booking", "referral_outstation_booking", "package_referral_referrer"].includes(t.type)
    )
  ).length;

  const expiryLabel = getDaysLeft(transactions, referralTxTypes, refExpiryDays);

  const buildMilestonesForFriend = (ref: any | null): JourneyMilestone[] => {
    const invitedDone = Boolean(ref);
    const joinedDone = Boolean(ref && ref.status === "completed");
    const localDone = Boolean(
      ref &&
        transactions.some(
          (t) =>
            t.type === "referral_local_booking" &&
            Number(t.amount) > 0 &&
            t.status === "completed" &&
            (t.idempotency_key === `ref_local:${ref.id}` || t.reference_id === ref.id)
        )
    );
    const outstationDone = Boolean(
      ref &&
        transactions.some(
          (t) =>
            t.type === "referral_outstation_booking" &&
            Number(t.amount) > 0 &&
            t.status === "completed" &&
            (t.idempotency_key === `ref_outstation:${ref.id}` || t.reference_id === ref.id)
        )
    );
    const pkgDone = Boolean(
      ref &&
        transactions.some(
          (t) =>
            t.type === "package_referral_referrer" &&
            Number(t.amount) > 0 &&
            t.status === "completed" &&
            t.reference_id === ref.id
        )
    );

    return [
      {
        id: `ref-invite-${ref?.id || "sample"}`,
        name: "Friend invited",
        rewardText: "Starts journey",
        status: invitedDone ? "completed" : "in_progress",
        trigger: invitedDone
          ? "Your friend used your referral link."
          : "Share your referral link below to start earning.",
      },
      {
        id: `ref-joined-${ref?.id || "sample"}`,
        name: "Friend joined and verified",
        rewardText: refSignupBonus > 0 ? `Friend gets ₹${refSignupBonus.toLocaleString("en-IN")}` : "Verified",
        status: joinedDone ? "completed" : invitedDone ? "in_progress" : "locked",
        trigger: "Milestone completes when your friend verifies their account.",
      },
      ...(refLocal > 0
        ? [
            {
              id: `ref-local-${ref?.id || "sample"}`,
              name: "Friend's first local or airport booking",
              rewardText: `You earn ₹${refLocal.toLocaleString("en-IN")}`,
              status: localDone ? ("completed" as const) : ("locked" as const),
              trigger: "Credited to you when your friend's first local or airport cab trip completes.",
            },
          ]
        : []),
      ...(refOutstation > 0
        ? [
            {
              id: `ref-out-${ref?.id || "sample"}`,
              name: "Friend's first outstation booking",
              rewardText: `You earn ₹${refOutstation.toLocaleString("en-IN")}`,
              status: outstationDone ? ("completed" as const) : ("locked" as const),
              trigger: "Credited to you when your friend's first outstation cab trip completes.",
            },
          ]
        : []),
      ...(refPkg > 0 || refPkgFriend > 0
        ? [
            {
              id: `ref-pkg-${ref?.id || "sample"}`,
              name: "Friend's first package trip",
              rewardText: `You ₹${refPkg.toLocaleString("en-IN")} • Friend ₹${refPkgFriend.toLocaleString("en-IN")}`,
              status: pkgDone ? ("completed" as const) : ("locked" as const),
              trigger: "Credited to both you and your friend when their first package trip completes.",
            },
          ]
        : []),
    ];
  };

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <Gift className="h-4 w-4 text-primary-text" />
            Referral Earnings Journey
          </h2>
          <p className="text-xs text-muted-foreground">
            Track rewards unlocked as each invited friend joins and completes trips
            {maxReferrals > 0 ? ` (up to ${maxReferrals} referrals)` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <div className="rounded-lg bg-background/80 border border-border/60 px-2.5 py-1.5">
            <span className="text-muted-foreground">Earned: </span>
            <strong className="text-emerald-700 dark:text-emerald-300">
              ₹{totalEarnedAcrossFriends.toLocaleString("en-IN")}
            </strong>
          </div>
          <div className="rounded-lg bg-background/80 border border-border/60 px-2.5 py-1.5 inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-primary-text" />
            <strong>{friendsJoined}</strong>
            <span className="text-muted-foreground">joined</span>
            <span className="text-muted-foreground">•</span>
            <strong>{friendsBooked}</strong>
            <span className="text-muted-foreground">booked</span>
          </div>
          <div className="rounded-lg bg-background/80 border border-border/60 px-2.5 py-1.5 inline-flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5 text-primary-text" />
            <strong className="text-foreground">{expiryLabel}</strong>
          </div>
        </div>
      </div>

      {referrals.length === 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Preview journey (your first invited friend will appear here):
          </p>
          <MilestoneTimeline milestones={buildMilestonesForFriend(null)} />
        </div>
      ) : (
        <div className="space-y-4">
          {referrals.map((ref, idx) => (
            <div key={ref.id} className="rounded-xl border border-border/70 bg-background/50 p-3.5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  Friend #{idx + 1}
                </span>
                <span className="text-muted-foreground">
                  Joined {new Date(ref.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              </div>
              <MilestoneTimeline milestones={buildMilestonesForFriend(ref)} />
            </div>
          ))}
        </div>
      )}

      <RedemptionNote ws={ws} />
    </div>
  );
}
