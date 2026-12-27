import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";
import { DEFAULT_FLOCK_SETTINGS, fetchFlockSettings, type FlockSettings } from "@/lib/flock";

export default function FlockTerms() {
  const [s, setS] = useState<FlockSettings>(DEFAULT_FLOCK_SETTINGS);

  useEffect(() => {
    fetchFlockSettings().then((res) => setS(res.settings));
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1 container mx-auto max-w-4xl px-4 py-8 space-y-6">
        <Link
          to="/troops"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Wing Troops
        </Link>

        <div className="space-y-2">
          <Badge className="bg-[#E5F76D] text-[#005445]">Draft v0.1 · Live Rules</Badge>
          <h1 className="text-3xl font-black tracking-tight">Troop Terms and Conditions</h1>
          <p className="text-sm text-muted-foreground">
            A Wing Troop is a small group of travelers who join one trip and split its vehicle and stay cost equally. Xplorwing handles pricing, payments, cabs, and stays.
          </p>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Overview &amp; Formats</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-2">
              <p>• <strong>Small Troop:</strong> {s.small_flock_min} to {s.small_flock_max} members, travels with a driver, no organizer.</p>
              <p>• <strong>Led Troop:</strong> {s.led_flock_min} to {s.led_flock_max}+ members, led by one dedicated freelance trip organizer.</p>
              <p>• <strong>Included:</strong> Xplorwing outstation cab / tempo traveller / Urbania matched to group size + shared stay.</p>
              <p>• <strong>Excluded:</strong> Food, entry tickets, activities, and personal expenses unless stated on the Troop page.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Part A: Explorers &amp; Creators</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-3">
              <div>
                <p className="font-semibold text-foreground">A1. Joining &amp; Wing Pass</p>
                <p>Explorers must be 18+, complete Wing Pass verification (government ID, phone OTP, photo, age band, emergency contact), respect age-band &amp; women-only rules, and hold at most {s.max_active_flocks_per_explorer} active Troops with no overlapping dates.</p>
              </div>
              <div>
                <p className="font-semibold text-foreground">A2. Equal Split &amp; Price Guarantee</p>
                <p>Total cost (vehicle + stay + Xplorwing platform fee + organizer cost for Led Troops) is split equally. The price shown when you join is the maximum you will pay. If more explorers confirm, the difference is handled via {s.tier_drop_refund_mode === "original_payment" ? "refund to your original payment method" : "Wing Credits"}. Private room supplements are priced separately.</p>
              </div>
              <div>
                <p className="font-semibold text-foreground">A3. Payment Window &amp; Confirmation</p>
                <p>Joining is free until minimum headcount is reached, opening a {s.payment_window_hours}-hour payment window. Unpaid seats release to the waitlist. Trips lock on reaching max members or at the cutoff ({s.cutoff_days_before_departure} days before departure), unlocking the moderated Troop group chat.</p>
              </div>
              <div>
                <p className="font-semibold text-foreground">A4. Cancellation &amp; Refunds</p>
                <p>15+ days before departure: {s.refund_15_plus_days_pct}% refund · 7–14 days: {s.refund_7_to_14_days_pct}% refund · &lt;7 days or no-show: {s.refund_under_7_days_pct}% refund. Waitlist seat replacements receive 100% less gateway charges. Refunds process within {s.refund_processing_days} working days.</p>
              </div>
              <div>
                <p className="font-semibold text-foreground">A5. Creating Your Own Troop</p>
                <p>Proposals are reviewed within {s.proposal_review_sla_days} working days. Creators never collect money or quote prices. Rewards follow active Admin policy (Confirmation: {s.creator_confirm_reward_mode === "wing_credits" ? `${s.creator_confirm_wing_credits_pct}% Wing Credits` : `${s.creator_confirm_discount_pct}% discounted seat`}; Completion: {s.creator_complete_reward_mode === "wing_credits" ? `${s.creator_complete_wing_credits_pct}% Wing Credits` : `${s.creator_complete_discount_pct}% discounted seat`}).</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Part B: Freelance Trip Organizers</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-2">
              <p>• Independent freelancers with 1+ year tourism experience, Wing Pass verification, reference check, onboarding/training, and signed agreement.</p>
              <p>• Maximum {s.organizer_weekly_lock_limit} Troop locks per week with no overlapping travel dates.</p>
              <p>• Prohibited from collecting cash, changing approved pricing/refunds, bypassing the platform, sharing member data, or leading under the influence.</p>
              <p>• Post-trip report due within {s.post_trip_report_hours} hours; withdrawal within {s.organizer_withdrawal_penalty_hours} hours of departure carries a penalty.</p>
              <p>• Compensation ({s.organizer_fee_mode === "percentage" ? `${s.organizer_fee_pct}% of eligible trip contribution` : "fixed tier fee by group size"} + free organizer seat built into cost sheet) settles within {s.organizer_settlement_days} days of completion.</p>
            </CardContent>
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  );
}
