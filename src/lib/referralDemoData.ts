export type DemoServiceCategory =
  | "Airport Cabs"
  | "Local Cabs"
  | "Outstation Cabs"
  | "Cab Packages";

export interface DemoTransaction {
  id: string;
  customerLabel: string;
  category: DemoServiceCategory;
  routeOrPackage: string;
  fareValue?: number;
  wingCreditsUsed?: number;
  bookingAmount: number;
  commissionEarned: number;
  status: "paid" | "approved" | "pending";
  dateLabel: string;
}

export interface CategoryPotentialConfig {
  id: "airport" | "local" | "outstation" | "packages";
  label: string;
  subtitle: string;
  monthlyScans: number;
  conversionPct: number;
  avgTicketInr: number;
  commissionPct: number;
}

export interface ReferralDemoState {
  hubName: string;
  partnerCode: string;
  channel: string;
  commissionRate: number;
  cookieDays: number;
  scans: number;
  signups: number;
  bookings: number;
  revenue: number;
  pendingCommission: number;
  paidCommission: number;
  transactions: DemoTransaction[];
  potentialCategories: CategoryPotentialConfig[];
}

const DEMO_STATE_KEY = "wings_referral_demo_state_v4";
const DEMO_PARTNER_IDS_KEY = "wings_referral_demo_partner_ids_v1";

export const POTENTIAL_PRESETS: Record<
  "hsr_hub" | "airport_lounge" | "cafe_court",
  { label: string; description: string; categories: CategoryPotentialConfig[] }
> = {
  hsr_hub: {
    label: "HSR High-Street Hub",
    description: "Balanced urban hub with strong Airport, Outstation & Cab Package demand",
    categories: [
      {
        id: "airport",
        label: "Airport Cabs (Airport Wing)",
        subtitle: "BLR Airport pickups & drops from HSR / South Bengaluru",
        monthlyScans: 650,
        conversionPct: 12,
        avgTicketInr: 1350,
        commissionPct: 3,
      },
      {
        id: "local",
        label: "Local Cabs",
        subtitle: "4hr / 8hr / 12hr city hourly rentals & meetings",
        monthlyScans: 420,
        conversionPct: 10,
        avgTicketInr: 2200,
        commissionPct: 2.5,
      },
      {
        id: "outstation",
        label: "Outstation Cabs",
        subtitle: "Weekend one-way & round-trip intercity rides",
        monthlyScans: 320,
        conversionPct: 8,
        avgTicketInr: 6500,
        commissionPct: 3,
      },
      {
        id: "packages",
        label: "Cab Packages",
        subtitle: "Curated 1D–3D South India sightseeing circuits",
        monthlyScans: 240,
        conversionPct: 7,
        avgTicketInr: 8500,
        commissionPct: 3.5,
      },
    ],
  },
  airport_lounge: {
    label: "Airport Lounge / Hotel Desk",
    description: "High-intent travellers booking Airport transfers & multi-day circuits",
    categories: [
      {
        id: "airport",
        label: "Airport Cabs (Airport Wing)",
        subtitle: "Arrival & departure terminal transfers",
        monthlyScans: 1400,
        conversionPct: 15,
        avgTicketInr: 1450,
        commissionPct: 3.5,
      },
      {
        id: "local",
        label: "Local Cabs",
        subtitle: "Business & city day-use rentals",
        monthlyScans: 500,
        conversionPct: 11,
        avgTicketInr: 2400,
        commissionPct: 3,
      },
      {
        id: "outstation",
        label: "Outstation Cabs",
        subtitle: "Direct airport-to-Mysuru / Coorg / Tirupati rides",
        monthlyScans: 380,
        conversionPct: 9,
        avgTicketInr: 7200,
        commissionPct: 3,
      },
      {
        id: "packages",
        label: "Cab Packages",
        subtitle: "Multi-day South India curated itineraries",
        monthlyScans: 300,
        conversionPct: 8,
        avgTicketInr: 10500,
        commissionPct: 4,
      },
    ],
  },
  cafe_court: {
    label: "Cafe / Food Court",
    description: "Casual dining & weekend hangout footfall",
    categories: [
      {
        id: "airport",
        label: "Airport Cabs (Airport Wing)",
        subtitle: "QR table tent airport ride bookings",
        monthlyScans: 320,
        conversionPct: 9,
        avgTicketInr: 1300,
        commissionPct: 2.5,
      },
      {
        id: "local",
        label: "Local Cabs",
        subtitle: "Short city & shopping rentals",
        monthlyScans: 280,
        conversionPct: 8,
        avgTicketInr: 1950,
        commissionPct: 2.5,
      },
      {
        id: "outstation",
        label: "Outstation Cabs",
        subtitle: "Group weekend getaways",
        monthlyScans: 180,
        conversionPct: 6,
        avgTicketInr: 5800,
        commissionPct: 2.5,
      },
      {
        id: "packages",
        label: "Cab Packages",
        subtitle: "Nandi Hills, Mysuru & Coorg day/weekend packages",
        monthlyScans: 160,
        conversionPct: 6,
        avgTicketInr: 7500,
        commissionPct: 3,
      },
    ],
  },
};

export const DEFAULT_REFERRAL_DEMO_STATE: ReferralDemoState = {
  hubName: "HSR Layout Hub",
  partnerCode: "XW-HSR-DEMO",
  channel: "Offline Hub",
  commissionRate: 3,
  cookieDays: 30,
  scans: 1630,
  signups: 342,
  bookings: 129,
  revenue: 584600,
  pendingCommission: 5011,
  paidCommission: 11692,
  transactions: [
    {
      id: "demo-tx-1",
      customerLabel: "Arjun M.",
      category: "Airport Cabs",
      routeOrPackage: "HSR Sector 2 → Kempegowda Airport (T2)",
      fareValue: 1500,
      wingCreditsUsed: 120,
      bookingAmount: 1380,
      commissionEarned: 39.43,
      status: "paid",
      dateLabel: "Today, 10:15 AM",
    },
    {
      id: "demo-tx-2",
      customerLabel: "Sneha R.",
      category: "Cab Packages",
      routeOrPackage: "Mysuru & Brindavan 2D/1N Circuit (SUV)",
      fareValue: 10000,
      wingCreditsUsed: 600,
      bookingAmount: 9400,
      commissionEarned: 268.57,
      status: "approved",
      dateLabel: "Yesterday",
    },
    {
      id: "demo-tx-3",
      customerLabel: "Karthik V.",
      category: "Outstation Cabs",
      routeOrPackage: "Bengaluru → Coorg Round Trip (Sedan)",
      fareValue: 7800,
      wingCreditsUsed: 600,
      bookingAmount: 7200,
      commissionEarned: 205.71,
      status: "paid",
      dateLabel: "2 days ago",
    },
    {
      id: "demo-tx-4",
      customerLabel: "Divya K.",
      category: "Local Cabs",
      routeOrPackage: "8 Hr / 80 KM City Rental (Sedan)",
      fareValue: 2500,
      wingCreditsUsed: 150,
      bookingAmount: 2350,
      commissionEarned: 67.14,
      status: "pending",
      dateLabel: "3 days ago",
    },
  ],
  potentialCategories: POTENTIAL_PRESETS.hsr_hub.categories,
};

export function loadReferralDemoState(): ReferralDemoState {
  try {
    const raw = localStorage.getItem(DEMO_STATE_KEY);
    if (!raw) return DEFAULT_REFERRAL_DEMO_STATE;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_REFERRAL_DEMO_STATE,
      ...parsed,
      transactions: Array.isArray(parsed?.transactions)
        ? parsed.transactions
        : DEFAULT_REFERRAL_DEMO_STATE.transactions,
      potentialCategories: Array.isArray(parsed?.potentialCategories)
        ? parsed.potentialCategories
        : DEFAULT_REFERRAL_DEMO_STATE.potentialCategories,
    };
  } catch {
    return DEFAULT_REFERRAL_DEMO_STATE;
  }
}

export const REFERRAL_DEMO_UPDATED_EVENT = "wings:referral-demo-updated";

export function saveReferralDemoState(state: ReferralDemoState) {
  try {
    localStorage.setItem(DEMO_STATE_KEY, JSON.stringify(state));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(REFERRAL_DEMO_UPDATED_EVENT, { detail: state }));
    }
  } catch {
    /* ignore storage errors */
  }
}

export function resetReferralDemoState(): ReferralDemoState {
  saveReferralDemoState(DEFAULT_REFERRAL_DEMO_STATE);
  return DEFAULT_REFERRAL_DEMO_STATE;
}

export function loadDemoPartnerIds(): string[] {
  try {
    const raw = localStorage.getItem(DEMO_PARTNER_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDemoPartnerIds(ids: string[]) {
  try {
    localStorage.setItem(DEMO_PARTNER_IDS_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

export function isPartnerMarkedDemo(partner: any, customDemoIds: string[]): boolean {
  if (!partner) return false;
  if (customDemoIds.includes(partner.id)) return true;
  const name = String(partner.business_name || "").toLowerCase();
  const code = String(partner.referral_id || partner.qr_tracking_id || "").toLowerCase();
  return name.includes("hsr") || name.includes("demo") || code.includes("demo");
}
