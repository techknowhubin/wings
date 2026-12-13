export type PackageVehicleCategory = "Sedan" | "SUV" | "Premium SUV";
export type FareChargeType = "per_km" | "fixed" | "per_day" | "per_night" | "percentage";
export type CabPackageCategory = "nearby_100km" | "popular_outstation" | "multi_destination";

export interface CabDestination {
  id: string;
  name: string;
  slug: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  category: string;
  image_url?: string | null;
  best_time_to_visit?: string | null;
  opening_timings?: string | null;
  highlights?: string | null;
  is_active: boolean;
}

export interface CabPackageStop {
  id: string;
  package_id: string;
  destination_id: string;
  stop_sequence: number;
  suggested_halt_hours: number;
  is_optional: boolean;
  destination?: CabDestination;
}

export interface CabItineraryPackage {
  id: string;
  name: string;
  slug: string;
  starting_location: string;
  starting_lat: number;
  starting_lng: number;
  category: CabPackageCategory;
  description: string;
  duration_days: number;
  duration_nights: number;
  duration_label: string;
  image_url?: string | null;
  is_featured: boolean;
  display_order: number;
  is_active: boolean;
  stops: CabPackageStop[];
  approx_distance_km?: number;
  highlights?: string[] | null;
  inclusions?: string[] | null;
  exclusions?: string[] | null;
  terms_conditions?: string | null;
}

export interface CabPackageFareComponent {
  id: string;
  component_key: string;
  component_name: string;
  charge_type: FareChargeType;
  amount: number;
  vehicle_category: "all" | PackageVehicleCategory;
  is_enabled: boolean;
  is_core?: boolean;
  effective_date?: string | null;
  notes?: string | null;
  sort_order: number;
}

export interface CabRouteDistanceOverride {
  id: string;
  origin_destination_id?: string | null;
  destination_id?: string | null;
  origin_key: string;
  destination_key: string;
  manual_distance_km: number;
  distance_source: "manual" | "ola_maps";
  updated_at?: string;
}

export interface VehicleOptionMeta {
  category: PackageVehicleCategory;
  modelName: string;
  displayName: string;
  seats: number;
  componentKey: string;
  tagline: string;
}

export const PACKAGE_VEHICLES: VehicleOptionMeta[] = [
  {
    category: "Sedan",
    modelName: "Dzire",
    displayName: "Sedan – Dzire",
    seats: 4,
    componentKey: "sedan_per_km",
    tagline: "Comfortable AC Sedan",
  },
  {
    category: "SUV",
    modelName: "Ertiga",
    displayName: "SUV – Ertiga",
    seats: 6,
    componentKey: "suv_per_km",
    tagline: "Spacious 6-Seater MUV/SUV",
  },
  {
    category: "Premium SUV",
    modelName: "Innova",
    displayName: "Premium SUV – Innova",
    seats: 7,
    componentKey: "premium_suv_per_km",
    tagline: "Executive 7-Seater Crysta",
  },
];

export const DEFAULT_FARE_COMPONENTS: CabPackageFareComponent[] = [
  {
    id: "fc-sedan-km",
    component_key: "sedan_per_km",
    component_name: "Sedan (Dzire) Per KM Rate",
    charge_type: "per_km",
    amount: 12,
    vehicle_category: "Sedan",
    is_enabled: true,
    is_core: true,
    notes: "Base per-KM rate for 4-seater Sedan",
    sort_order: 10,
  },
  {
    id: "fc-suv-km",
    component_key: "suv_per_km",
    component_name: "SUV (Ertiga) Per KM Rate",
    charge_type: "per_km",
    amount: 16,
    vehicle_category: "SUV",
    is_enabled: true,
    is_core: true,
    notes: "Base per-KM rate for 6-seater SUV",
    sort_order: 20,
  },
  {
    id: "fc-premium-suv-km",
    component_key: "premium_suv_per_km",
    component_name: "Premium SUV (Innova) Per KM Rate",
    charge_type: "per_km",
    amount: 22,
    vehicle_category: "Premium SUV",
    is_enabled: true,
    is_core: true,
    notes: "Base per-KM rate for 7-seater Premium SUV",
    sort_order: 30,
  },
  {
    id: "fc-min-km-day",
    component_key: "min_km_per_day",
    component_name: "Minimum Billable KM Per Day",
    charge_type: "fixed",
    amount: 300,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Minimum billable kilometres per day (standard outstation cab minimum)",
    sort_order: 35,
  },
  {
    id: "fc-max-km-day",
    component_key: "max_included_km_per_day",
    component_name: "Max Driver Limit KM Per Day",
    charge_type: "fixed",
    amount: 350,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Maximum km a driver can drive per day (+50 km buffer = 400 km/day limit)",
    sort_order: 40,
  },
  {
    id: "fc-extra-km",
    component_key: "extra_km_rate",
    component_name: "Extra KM Charge",
    charge_type: "per_km",
    amount: 12,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Applied per KM beyond (Included KM/Day × Days)",
    sort_order: 50,
  },
  {
    id: "fc-toll-parking",
    component_key: "toll_parking_per_km",
    component_name: "Tolls & Parking Inclusion Factor",
    charge_type: "per_km",
    amount: 1.8,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Included toll & parking allowance per KM",
    sort_order: 60,
  },
  {
    id: "fc-driver-allowance",
    component_key: "driver_allowance",
    component_name: "Driver Allowance",
    charge_type: "per_day",
    amount: 400,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Daily chauffeur allowance",
    sort_order: 70,
  },
  {
    id: "fc-night-halt",
    component_key: "night_halt",
    component_name: "Night Halt Charges",
    charge_type: "per_night",
    amount: 300,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Overnight chauffeur halt per night",
    sort_order: 80,
  },
  {
    id: "fc-early-morning",
    component_key: "early_morning_charge",
    component_name: "Early Morning Driver Charge (6 AM–8 AM)",
    charge_type: "fixed",
    amount: 150,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Driver allowance for pickups between 6:00 AM and 8:00 AM",
    sort_order: 81,
  },
  {
    id: "fc-evening-charge",
    component_key: "evening_night_charge",
    component_name: "Evening Driver Charge (6 PM–9 PM)",
    charge_type: "fixed",
    amount: 150,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Driver allowance for pickups between 6:00 PM and 9:00 PM",
    sort_order: 82,
  },
  {
    id: "fc-late-night",
    component_key: "late_night_charge",
    component_name: "Night Pickup Driver Charge (9 PM–6 AM)",
    charge_type: "fixed",
    amount: 300,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Driver allowance for pickups between 9:00 PM and 6:00 AM",
    sort_order: 83,
  },
  {
    id: "fc-free-halt-hrs",
    component_key: "free_halt_hours_per_stop",
    component_name: "Free Halt Hours Per Place",
    charge_type: "fixed",
    amount: 2,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Free sightseeing halt hours included per itinerary place",
    sort_order: 85,
  },
  {
    id: "fc-extra-halt-rate",
    component_key: "extra_halt_hour_rate",
    component_name: "Extra Halt Charge Per Hour",
    charge_type: "fixed",
    amount: 150,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Hourly waiting charge beyond free halt hours per place",
    sort_order: 88,
  },
  {
    id: "fc-platform-fee",
    component_key: "platform_fee",
    component_name: "Platform Fee",
    charge_type: "fixed",
    amount: 0,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Configurable platform convenience fee",
    sort_order: 90,
  },
  {
    id: "fc-gst",
    component_key: "gst_percentage",
    component_name: "GST",
    charge_type: "percentage",
    amount: 5,
    vehicle_category: "all",
    is_enabled: true,
    is_core: true,
    notes: "Goods & Services Tax percentage",
    sort_order: 100,
  },
];

export interface CustomLineItem {
  key: string;
  name: string;
  amount: number;
}

export interface CabPackageFareInput {
  totalDistanceKm: number;
  days: number;
  nights?: number;
  travellers: number;
  stopsCount?: number;
  totalHaltHours?: number;
  pickupTime?: string;
  vehicleCategory: PackageVehicleCategory;
  fareComponents: CabPackageFareComponent[];
}

export interface CabPackageFareBreakdown {
  vehicleCategory: PackageVehicleCategory;
  vehicleModel: string;
  seatingCapacity: number;
  vehiclesRequired: number;
  perKmRate: number;
  extraKmRate: number;
  maxIncludedKmPerDay: number;
  dailyDriverBufferKm: number;
  maxAllowedKmPerDay: number;
  maxAllowedDistanceKm: number;
  minRequiredDays: number;
  minKmPerDay: number;
  minimumDistanceKm: number;
  billableBaseKm: number;
  totalDistanceKm: number;
  includedDistanceKm: number;
  extraDistanceKm: number;
  days: number;
  nights: number;
  travellers: number;
  freeHaltHoursPerStop: number;
  freeHaltHoursTotal: number;
  totalHaltHours: number;
  extraHaltHours: number;
  extraHaltHourRate: number;
  extraHaltCharges: number;
  vehicleCharges: number;
  driverAllowance: number;
  nightHalt: number;
  pickupTimeCharge: number;
  pickupTimeChargeLabel?: string;
  tollsAndParkingIncluded: number;
  extraKmCharges: number;
  customComponents: CustomLineItem[];
  customComponentsTotal: number;
  subtotalBeforeFees: number;
  platformFee: number;
  gstPercentage: number;
  gstAmount: number;
  totalFare: number;
  perPersonFare: number;
  recommendExtraDay: boolean;
}

const CORE_KEYS = new Set([
  "sedan_per_km",
  "suv_per_km",
  "premium_suv_per_km",
  "min_km_per_day",
  "max_included_km_per_day",
  "extra_km_rate",
  "toll_parking_per_km",
  "driver_allowance",
  "night_halt",
  "early_morning_charge",
  "evening_night_charge",
  "late_night_charge",
  "free_halt_hours_per_stop",
  "extra_halt_hour_rate",
  "platform_fee",
  "gst_percentage",
]);

function findEnabledComponent(
  components: CabPackageFareComponent[],
  key: string
): CabPackageFareComponent | undefined {
  return components.find((c) => c.component_key === key && c.is_enabled);
}

function computeComponentAmount(
  comp: CabPackageFareComponent,
  ctx: {
    distanceKm: number;
    days: number;
    nights: number;
    vehicles: number;
    baseAmountForPct: number;
  }
): number {
  const amt = Math.max(0, Number(comp.amount) || 0);
  if (!comp.is_enabled || amt <= 0) return 0;
  switch (comp.charge_type) {
    case "per_km":
      return Math.round(amt * ctx.distanceKm) * ctx.vehicles;
    case "per_day":
      return Math.round(amt * ctx.days) * ctx.vehicles;
    case "per_night":
      return Math.round(amt * ctx.nights) * ctx.vehicles;
    case "percentage":
      return Math.round((ctx.baseAmountForPct * amt) / 100);
    case "fixed":
    default:
      return Math.round(amt);
  }
}

function resolveTimeWindowAllowance(
  timeStr: string | undefined,
  components: CabPackageFareComponent[],
  vehiclesRequired: number,
  prefix: "Pickup" | "Return"
): { charge: number; label?: string } {
  const parsedHour = timeStr ? Number(timeStr.split(":")[0]) : Number.NaN;
  if (Number.isNaN(parsedHour)) return { charge: 0 };
  if (parsedHour >= 6 && parsedHour < 8) {
    const comp = findEnabledComponent(components, "early_morning_charge");
    return {
      charge: comp ? Math.max(0, Math.round(Number(comp.amount) || 0)) * vehiclesRequired : 0,
      label: `Early Morning ${prefix} (6 AM–8 AM)`,
    };
  }
  if (parsedHour >= 18 && parsedHour < 21) {
    const comp = findEnabledComponent(components, "evening_night_charge");
    return {
      charge: comp ? Math.max(0, Math.round(Number(comp.amount) || 0)) * vehiclesRequired : 0,
      label: `Evening ${prefix} (6 PM–9 PM)`,
    };
  }
  if (parsedHour >= 21 || parsedHour < 6) {
    const comp = findEnabledComponent(components, "late_night_charge");
    return {
      charge: comp ? Math.max(0, Math.round(Number(comp.amount) || 0)) * vehiclesRequired : 0,
      label: `Night ${prefix} (9 PM–6 AM)`,
    };
  }
  return { charge: 0 };
}

export function calculateCabPackageFare(
  input: CabPackageFareInput
): CabPackageFareBreakdown {
  const components =
    input.fareComponents && input.fareComponents.length > 0
      ? input.fareComponents
      : DEFAULT_FARE_COMPONENTS;

  const vehicleMeta =
    PACKAGE_VEHICLES.find((v) => v.category === input.vehicleCategory) ??
    PACKAGE_VEHICLES[0];

  const days = Math.max(1, Math.round(Number(input.days) || 1));
  const nights =
    typeof input.nights === "number"
      ? Math.max(0, Math.round(input.nights))
      : Math.max(0, days - 1);
  const travellers = Math.max(1, Math.round(Number(input.travellers) || 1));
  const totalDistanceKm = Math.max(0, Math.round((Number(input.totalDistanceKm) || 0) * 10) / 10);
  const vehiclesRequired = Math.max(1, Math.ceil(travellers / vehicleMeta.seats));

  const perKmComp = findEnabledComponent(components, vehicleMeta.componentKey);
  const perKmRate = perKmComp ? Math.max(0, Number(perKmComp.amount) || 0) : 0;

  const minKmComp = findEnabledComponent(components, "min_km_per_day");
  const minKmPerDay = minKmComp ? Math.max(0, Number(minKmComp.amount) || 0) : 0;
  const minimumDistanceKm = Math.round(minKmPerDay * days);

  const maxKmComp = findEnabledComponent(components, "max_included_km_per_day");
  const maxIncludedKmPerDay = maxKmComp ? Math.max(0, Number(maxKmComp.amount) || 0) : 0;
  const dailyDriverBufferKm = maxIncludedKmPerDay > 0 ? 50 : 0;
  const maxAllowedKmPerDay = maxIncludedKmPerDay > 0 ? maxIncludedKmPerDay + dailyDriverBufferKm : 0;
  const maxAllowedDistanceKm = maxAllowedKmPerDay > 0 ? maxAllowedKmPerDay * days : totalDistanceKm;
  const minRequiredDays =
    maxAllowedKmPerDay > 0 && totalDistanceKm > 0
      ? Math.max(1, Math.ceil(totalDistanceKm / maxAllowedKmPerDay))
      : 1;
  // 350 km/day (+50 km buffer = 400 km/day) is the driver's daily driving limit, NOT the included billing km.
  // Included distance is the greater of minimum distance per day (minKmPerDay * days) and total trip distance.
  const effectiveBaseKm = Math.max(totalDistanceKm, minimumDistanceKm);
  const includedDistanceKm = effectiveBaseKm;

  const extraKmRateComp = findEnabledComponent(components, "extra_km_rate");
  const extraKmRate = extraKmRateComp ? Math.max(0, Number(extraKmRateComp.amount) || 0) : 0;

  const extraDistanceKm = 0;
  const baseBilledKm = effectiveBaseKm;
  const vehicleCharges = Math.round(baseBilledKm * perKmRate) * vehiclesRequired;
  const extraKmCharges = 0;

  const driverComp = findEnabledComponent(components, "driver_allowance");
  const driverAllowance = driverComp
    ? computeComponentAmount(driverComp, {
        distanceKm: totalDistanceKm,
        days,
        nights,
        vehicles: vehiclesRequired,
        baseAmountForPct: vehicleCharges,
      })
    : 0;

  const nightComp = findEnabledComponent(components, "night_halt");
  const nightHalt = nightComp
    ? computeComponentAmount(nightComp, {
        distanceKm: totalDistanceKm,
        days,
        nights,
        vehicles: vehiclesRequired,
        baseAmountForPct: vehicleCharges,
      })
    : 0;

  const tollComp = findEnabledComponent(components, "toll_parking_per_km");
  const tollsAndParkingIncluded = tollComp
    ? computeComponentAmount(tollComp, {
        distanceKm: totalDistanceKm,
        days,
        nights,
        vehicles: vehiclesRequired,
        baseAmountForPct: vehicleCharges,
      })
    : 0;

  const freeHaltComp = findEnabledComponent(components, "free_halt_hours_per_stop");
  const freeHaltHoursPerStop = freeHaltComp ? Math.max(0, Number(freeHaltComp.amount) || 0) : 0;
  const stopsCount = Math.max(0, Number(input.stopsCount ?? 0) || 0);
  const freeHaltHoursTotal = Math.round(freeHaltHoursPerStop * stopsCount * 10) / 10;
  const totalHaltHours =
    typeof input.totalHaltHours === "number"
      ? Math.max(0, Math.round(input.totalHaltHours * 10) / 10)
      : freeHaltHoursTotal;
  const extraHaltHours =
    stopsCount > 0 ? Math.max(0, Math.ceil(totalHaltHours - freeHaltHoursTotal)) : 0;
  const extraHaltRateComp =
    components.find(
      (c) =>
        c.component_key === "extra_halt_hour_rate" &&
        c.is_enabled &&
        c.vehicle_category === input.vehicleCategory
    ) || findEnabledComponent(components, "extra_halt_hour_rate");
  const baseExtraHaltRate = extraHaltRateComp ? Math.max(0, Number(extraHaltRateComp.amount) || 0) : 0;
  // Scale extra-hour waiting rate by vehicle tier to match Outstation (Sedan ₹150, MUV ₹200, SUV ₹250)
  const tierMultiplier =
    extraHaltRateComp?.vehicle_category === input.vehicleCategory
      ? 1
      : input.vehicleCategory === "Premium SUV"
      ? 250 / 150
      : input.vehicleCategory === "SUV"
      ? 200 / 150
      : 1;
  const extraHaltHourRate = Math.round(baseExtraHaltRate * tierMultiplier);
  const extraHaltCharges = Math.round(extraHaltHours * extraHaltHourRate) * vehiclesRequired;

  // Pickup time-window driver effort charges (6 AM-8 AM, 6 PM-9 PM, 9 PM-6 AM) — applied once on pickupTime (matching Outstation)
  const { charge: pickupTimeCharge, label: pickupTimeChargeLabel } =
    resolveTimeWindowAllowance(input.pickupTime, components, vehiclesRequired, "Pickup");

  // Custom admin-added components
  const customComponents: CustomLineItem[] = [];
  let customComponentsTotal = 0;
  const baseForCustomPct =
    vehicleCharges +
    driverAllowance +
    nightHalt +
    pickupTimeCharge +
    tollsAndParkingIncluded +
    extraKmCharges +
    extraHaltCharges;

  for (const comp of components) {
    if (!comp.is_enabled || CORE_KEYS.has(comp.component_key)) continue;
    if (comp.vehicle_category !== "all" && comp.vehicle_category !== input.vehicleCategory) continue;
    const amt = computeComponentAmount(comp, {
      distanceKm: totalDistanceKm,
      days,
      nights,
      vehicles: vehiclesRequired,
      baseAmountForPct: baseForCustomPct,
    });
    if (amt > 0) {
      customComponents.push({
        key: comp.component_key,
        name: comp.component_name,
        amount: amt,
      });
      customComponentsTotal += amt;
    }
  }

  const subtotalBeforeFees =
    vehicleCharges +
    driverAllowance +
    nightHalt +
    pickupTimeCharge +
    tollsAndParkingIncluded +
    extraKmCharges +
    extraHaltCharges +
    customComponentsTotal;

  const platformFeeComp = findEnabledComponent(components, "platform_fee");
  const platformFee = platformFeeComp
    ? computeComponentAmount(platformFeeComp, {
        distanceKm: totalDistanceKm,
        days,
        nights,
        vehicles: vehiclesRequired,
        baseAmountForPct: subtotalBeforeFees,
      })
    : 0;

  const gstComp = findEnabledComponent(components, "gst_percentage");
  const gstPercentage = gstComp ? Math.max(0, Number(gstComp.amount) || 0) : 0;
  const gstAmount = gstComp
    ? Math.round(((subtotalBeforeFees + platformFee) * gstPercentage) / 100)
    : 0;

  const totalFare = Math.max(0, subtotalBeforeFees + platformFee + gstAmount);
  const perPersonFare = Math.round(totalFare / travellers);

  return {
    vehicleCategory: input.vehicleCategory,
    vehicleModel: vehicleMeta.modelName,
    seatingCapacity: vehicleMeta.seats,
    vehiclesRequired,
    perKmRate,
    extraKmRate,
    maxIncludedKmPerDay,
    dailyDriverBufferKm,
    maxAllowedKmPerDay,
    maxAllowedDistanceKm: Math.round(maxAllowedDistanceKm),
    minRequiredDays,
    minKmPerDay,
    minimumDistanceKm,
    billableBaseKm: Math.round(baseBilledKm),
    totalDistanceKm,
    includedDistanceKm: Math.round(includedDistanceKm),
    extraDistanceKm,
    days,
    nights,
    travellers,
    freeHaltHoursPerStop,
    freeHaltHoursTotal,
    totalHaltHours,
    extraHaltHours,
    extraHaltHourRate,
    extraHaltCharges,
    vehicleCharges,
    driverAllowance,
    nightHalt,
    pickupTimeCharge,
    pickupTimeChargeLabel,
    tollsAndParkingIncluded,
    extraKmCharges,
    customComponents,
    customComponentsTotal,
    subtotalBeforeFees,
    platformFee,
    gstPercentage,
    gstAmount,
    totalFare,
    perPersonFare,
    recommendExtraDay: maxAllowedDistanceKm > 0 && totalDistanceKm > maxAllowedDistanceKm,
  };
}

export function formatDurationLabel(days: number, nights?: number): string {
  const d = Math.max(1, Math.round(days));
  const n = typeof nights === "number" ? Math.max(0, Math.round(nights)) : Math.max(0, d - 1);
  if (d === 1 && n === 0) return "1 Day";
  return `${d}D/${n}N`;
}

export function generateWhatsAppPackageQuote(params: {
  routeNames: string[];
  days: number;
  nights: number;
  breakdown: CabPackageFareBreakdown;
}): string {
  const { routeNames, days, nights, breakdown } = params;
  const routeLine = routeNames.join(" → ");
  const durationStr = formatDurationLabel(days, nights);
  const vehicleStr =
    breakdown.vehiclesRequired > 1
      ? `${breakdown.vehiclesRequired} × ${breakdown.vehicleModel} (${breakdown.vehicleCategory})`
      : `${breakdown.vehicleModel} (${breakdown.vehicleCategory})`;

  return [
    `*XPLORWING CAB PACKAGE*`,
    ``,
    routeLine,
    ``,
    `${durationStr} · ${vehicleStr} · ${breakdown.travellers} ${
      breakdown.travellers === 1 ? "Traveller" : "Travellers"
    }`,
    ``,
    `Distance: ${breakdown.totalDistanceKm.toLocaleString("en-IN")} KM`,
    `Distance Included: ${breakdown.includedDistanceKm.toLocaleString("en-IN")} KM`,
    ``,
    `*Total Fare: ₹${breakdown.totalFare.toLocaleString("en-IN")}*`,
    `Per Person: ₹${breakdown.perPersonFare.toLocaleString("en-IN")}`,
    ``,
    `Includes cab, driver allowance${nights > 0 ? " and night halt" : ""}.`,
    ``,
    `Tolls, Parking & State Permits: ₹${breakdown.tollsAndParkingIncluded.toLocaleString(
      "en-IN"
    )} included. Any excess is payable by the customer at actuals.`,
  ].join("\n");
}

export const DEFAULT_PACKAGE_INCLUSIONS = [
  "Private AC cab with experienced South India route chauffeur",
  "Flexible Any-Day, Any-Time departure — choose your own pickup date & slot",
  "2 hours of free sightseeing halt time at every itinerary stop",
  "Driver allowance & night halt charges (for multi-day circuits)",
  "Included toll, parking & state permit allowance up to the quoted limit",
  "24/7 Xplorwing trip support & live route assistance",
];

export const DEFAULT_PACKAGE_EXCLUSIONS = [
  "Entry tickets, monument/safari passes, boating, or camera fees",
  "Meals, accommodation, and personal expenses",
  "Toll, parking, or state permit charges beyond the included allowance",
  "Extra kilometres or extra waiting hours beyond the package allowance",
];

export const DEFAULT_PACKAGE_TERMS =
  "• Flexible Departure: This is an on-demand private cab circuit — book for any date and pickup time without fixed batch schedules.\n" +
  "• Circuit Routing: Stops are arranged in a logical on-the-way circuit to minimize backtracking. You may add, remove, or reorder stops anytime before checkout.\n" +
  "• Sightseeing Halt Time: Up to 2 hours of waiting/sightseeing is included free per stop; additional waiting is billed at the configured hourly halt rate.\n" +
  "• Distance & Extra Days: Each booked day includes up to 350 KM. Additional distance is billed at the configured extra KM rate.\n" +
  "• Tolls, Parking & State Permits: Tolls, parking, and state permits are included up to the capped amount shown in the fare summary; any excess is payable directly at actuals.\n" +
  "• Cancellation: Free rescheduling up to 24 hours before pickup. Standard cancellation policy applies within 24 hours of departure.";

function sqDistKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * 111;
  const dLng = (lng2 - lng1) * 111 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.sqrt(dLat * dLat + dLng * dLng);
}

/**
 * Arranges itinerary stops into an optimal geographical circuit ("connecting the dots")
 * starting from pickup (startLat, startLng) and optionally returning to pickup,
 * using nearest-neighbor ordering followed by 2-opt circuit refinement.
 */
export function optimizeCircuitStops<
  T extends {
    haltHours?: number;
    suggested_halt_hours?: number;
    bestTimeToVisit?: string | null;
    openingTimings?: string | null;
    city?: string | null;
    destination?: {
      city?: string | null;
      latitude: number;
      longitude: number;
      best_time_to_visit?: string | null;
      opening_timings?: string | null;
    } | null;
  }
>(
  startLat: number,
  startLng: number,
  stops: T[],
  returnToStart = true,
  options?: { pickupTime?: string }
): T[] {
  if (stops.length < 2) return stops;
  const valid = stops.filter(
    (s) => s.destination && Number.isFinite(s.destination.latitude) && Number.isFinite(s.destination.longitude)
  );
  const invalid = stops.filter((s) => !valid.includes(s));
  if (valid.length < 2) return stops;

  const pickupParts = (options?.pickupTime || "06:00").split(":");
  const startMinOfDay =
    (Number(pickupParts[0]) || 6) * 60 + (Number(pickupParts[1]) || 0);

  // Step 1: Group stops into city / geographic clusters (<= 35 km radius) so
  // stops in the same city are ALWAYS visited contiguously (no Mysore -> Coorg -> Mysore zig-zag).
  interface StopCluster {
    key: string;
    stops: T[];
    lat: number;
    lng: number;
  }
  const clusters: StopCluster[] = [];
  for (const s of valid) {
    const cityKey = (s.destination?.city || s.city || "").trim().toLowerCase();
    let target = cityKey
      ? clusters.find((c) => c.key === `city:${cityKey}`)
      : undefined;
    if (!target) {
      target = clusters.find(
        (c) => sqDistKm(c.lat, c.lng, s.destination!.latitude, s.destination!.longitude) <= 35
      );
    }
    if (target) {
      target.stops.push(s);
      const n = target.stops.length;
      target.lat = (target.lat * (n - 1) + s.destination!.latitude) / n;
      target.lng = (target.lng * (n - 1) + s.destination!.longitude) / n;
    } else {
      clusters.push({
        key: cityKey ? `city:${cityKey}` : `geo:${clusters.length}`,
        stops: [s],
        lat: s.destination!.latitude,
        lng: s.destination!.longitude,
      });
    }
  }

  // Step 2: Order city clusters via nearest-neighbor + 2-opt round-trip distance
  const remainingClusters = [...clusters];
  const orderedClusters: StopCluster[] = [];
  let cLat = startLat;
  let cLng = startLng;
  while (remainingClusters.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remainingClusters.length; i++) {
      const d = sqDistKm(cLat, cLng, remainingClusters[i].lat, remainingClusters[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [picked] = remainingClusters.splice(bestIdx, 1);
    orderedClusters.push(picked);
    cLat = picked.lat;
    cLng = picked.lng;
  }

  const clusterLoopCost = (seq: StopCluster[]) => {
    let dist = 0;
    let pLat = startLat;
    let pLng = startLng;
    for (const cl of seq) {
      dist += sqDistKm(pLat, pLng, cl.lat, cl.lng);
      pLat = cl.lat;
      pLng = cl.lng;
    }
    if (returnToStart) dist += sqDistKm(pLat, pLng, startLat, startLng);
    return dist;
  };

  let cImproved = true;
  let bestClusterSeq = orderedClusters;
  let bestClusterCost = clusterLoopCost(bestClusterSeq);
  while (cImproved && bestClusterSeq.length > 2) {
    cImproved = false;
    for (let i = 0; i < bestClusterSeq.length - 1; i++) {
      for (let k = i + 1; k < bestClusterSeq.length; k++) {
        const cand = [
          ...bestClusterSeq.slice(0, i),
          ...bestClusterSeq.slice(i, k + 1).reverse(),
          ...bestClusterSeq.slice(k + 1),
        ];
        const cost = clusterLoopCost(cand);
        if (cost + 0.05 < bestClusterCost) {
          bestClusterCost = cost;
          bestClusterSeq = cand;
          cImproved = true;
        }
      }
    }
  }

  // Step 3: Within each city cluster, optimize stop order for local distance + best-time windows
  const optimizeClusterStops = (
    clusterStops: T[],
    entryLat: number,
    entryLng: number,
    exitLat: number,
    exitLng: number,
    initialCursorMins: number
  ): { sorted: T[]; endLat: number; endLng: number; endCursorMins: number } => {
    if (clusterStops.length <= 1) {
      const only = clusterStops[0];
      const d = only
        ? sqDistKm(entryLat, entryLng, only.destination!.latitude, only.destination!.longitude)
        : 0;
      const haltHrs = only ? Number(only.haltHours ?? only.suggested_halt_hours ?? 2) || 2 : 0;
      return {
        sorted: clusterStops,
        endLat: only ? only.destination!.latitude : entryLat,
        endLng: only ? only.destination!.longitude : entryLng,
        endCursorMins: initialCursorMins + d * 1.33 + haltHrs * 60,
      };
    }

    const rem = [...clusterStops];
    const nn: T[] = [];
    let curLat = entryLat;
    let curLng = entryLng;
    while (rem.length > 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < rem.length; i++) {
        const d = sqDistKm(curLat, curLng, rem[i].destination!.latitude, rem[i].destination!.longitude);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const [p] = rem.splice(bestIdx, 1);
      nn.push(p);
      curLat = p.destination!.latitude;
      curLng = p.destination!.longitude;
    }

    const localCost = (seq: T[]) => {
      let totalDist = 0;
      let timePenalty = 0;
      let cursorMins = initialCursorMins;
      let prevLat = entryLat;
      let prevLng = entryLng;

      for (const stop of seq) {
        const d = sqDistKm(prevLat, prevLng, stop.destination!.latitude, stop.destination!.longitude);
        totalDist += d;
        cursorMins += d * 1.33;
        // Simulate overnight rest if crossing 8:30 PM so multi-day alignment stays daytime-realistic
        let minOfDay = ((Math.round(cursorMins) % 1440) + 1440) % 1440;
        if (minOfDay >= 20 * 60 + 30 || minOfDay < 5 * 60) {
          const advance = minOfDay >= 20 * 60 + 30 ? 24 * 60 - minOfDay + 8 * 60 : 8 * 60 - minOfDay;
          cursorMins += advance;
          minOfDay = 8 * 60;
        }
        const haltHrs = Number(stop.haltHours ?? stop.suggested_halt_hours ?? 2) || 2;
        const depMin = Math.min(1440, minOfDay + haltHrs * 60);

        const bestWin = parseTimeWindowMinutes(
          stop.destination?.best_time_to_visit ?? stop.bestTimeToVisit
        );
        if (bestWin) {
          const overlaps = minOfDay < bestWin.endMin && depMin > bestWin.startMin;
          if (!overlaps) {
            const gap =
              minOfDay >= bestWin.endMin ? minOfDay - bestWin.endMin : bestWin.startMin - depMin;
            timePenalty += 35 + gap * 0.12;
          }
        }

        const openWin = parseTimeWindowMinutes(
          stop.destination?.opening_timings ?? stop.openingTimings
        );
        if (openWin) {
          const openOverlaps = minOfDay < openWin.endMin && depMin > openWin.startMin;
          if (!openOverlaps) {
            timePenalty += 60;
          }
        }

        cursorMins += haltHrs * 60;
        prevLat = stop.destination!.latitude;
        prevLng = stop.destination!.longitude;
      }

      totalDist += sqDistKm(prevLat, prevLng, exitLat, exitLng);
      return totalDist + timePenalty;
    };

    let improved = true;
    let bestSeq = nn;
    let bestCost = localCost(bestSeq);
    while (improved) {
      improved = false;
      for (let i = 0; i < bestSeq.length - 1; i++) {
        for (let k = i + 1; k < bestSeq.length; k++) {
          const candidate = [
            ...bestSeq.slice(0, i),
            ...bestSeq.slice(i, k + 1).reverse(),
            ...bestSeq.slice(k + 1),
          ];
          const c = localCost(candidate);
          if (c + 0.05 < bestCost) {
            bestCost = c;
            bestSeq = candidate;
            improved = true;
          }
        }
      }
    }

    let endCursor = initialCursorMins;
    let pLat = entryLat;
    let pLng = entryLng;
    for (const s of bestSeq) {
      const d = sqDistKm(pLat, pLng, s.destination!.latitude, s.destination!.longitude);
      const haltHrs = Number(s.haltHours ?? s.suggested_halt_hours ?? 2) || 2;
      endCursor += d * 1.33 + haltHrs * 60;
      pLat = s.destination!.latitude;
      pLng = s.destination!.longitude;
    }

    return {
      sorted: bestSeq,
      endLat: bestSeq[bestSeq.length - 1].destination!.latitude,
      endLng: bestSeq[bestSeq.length - 1].destination!.longitude,
      endCursorMins: endCursor,
    };
  };

  const finalOrdered: T[] = [];
  let entryLat = startLat;
  let entryLng = startLng;
  let cursorMins = startMinOfDay;
  for (let idx = 0; idx < bestClusterSeq.length; idx++) {
    const cl = bestClusterSeq[idx];
    const nextCl = bestClusterSeq[idx + 1];
    const exitLat = nextCl ? nextCl.lat : returnToStart ? startLat : cl.lat;
    const exitLng = nextCl ? nextCl.lng : returnToStart ? startLng : cl.lng;
    const res = optimizeClusterStops(cl.stops, entryLat, entryLng, exitLat, exitLng, cursorMins);
    finalOrdered.push(...res.sorted);
    entryLat = res.endLat;
    entryLng = res.endLng;
    cursorMins = res.endCursorMins;
  }

  return [...finalOrdered, ...invalid];
}

export interface TimeWindowMinutes {
  startMin: number;
  endMin: number;
}

function parseClockToken(raw: string, fallbackMeridiem?: string): number | null {
  const m = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let hh = Number(m[1]);
  const mm = Number(m[2] || "0");
  const mer = (m[3] || fallbackMeridiem || "").toLowerCase();
  if (Number.isNaN(hh) || Number.isNaN(mm) || mm < 0 || mm > 59) return null;
  if (mer === "pm" && hh < 12) hh += 12;
  if (mer === "am" && hh === 12) hh = 0;
  if (hh < 0 || hh > 24) return null;
  return hh * 60 + mm;
}

/**
 * Parses a Best Time / Opening Hours string into a [startMin, endMin] minute-of-day window.
 */
export function parseTimeWindowMinutes(text?: string | null): TimeWindowMinutes | null {
  if (!text) return null;
  const clean = text.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();

  if (lower.includes("24 hour") || lower.includes("all day") || lower.includes("anytime")) {
    return { startMin: 0, endMin: 24 * 60 };
  }

  // Match explicit clock ranges like "5:30 AM – 8:30 AM", "6 AM - 6 PM", "16:00 - 19:00"
  const rangeMatch = clean.match(
    /(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:-|–|—|to)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i
  );
  if (rangeMatch) {
    const endMer = rangeMatch[2].match(/(am|pm)/i)?.[1];
    const startMin = parseClockToken(rangeMatch[1], endMer);
    const endMin = parseClockToken(rangeMatch[2]);
    if (startMin !== null && endMin !== null && endMin > startMin) {
      return { startMin, endMin };
    }
  }

  if (lower.includes("early morning") || lower.includes("sunrise")) {
    return { startMin: 5 * 60, endMin: 9 * 60 };
  }
  if (lower.includes("morning")) {
    return { startMin: 7 * 60, endMin: 12 * 60 };
  }
  if (lower.includes("afternoon")) {
    return { startMin: 12 * 60, endMin: 16 * 60 };
  }
  if (lower.includes("evening") || lower.includes("sunset")) {
    return { startMin: 16 * 60, endMin: 19 * 60 + 30 };
  }
  if (lower.includes("night")) {
    return { startMin: 19 * 60, endMin: 22 * 60 };
  }
  return null;
}

export function evaluateStopTiming(params: {
  arrivalDt: Date;
  departureDt: Date;
  bestTimeToVisit?: string | null;
  openingTimings?: string | null;
}): { match: "ideal" | "mismatch" | "neutral"; bestWindow: TimeWindowMinutes | null } {
  const arrMin = params.arrivalDt.getHours() * 60 + params.arrivalDt.getMinutes();
  const depMinRaw = params.departureDt.getHours() * 60 + params.departureDt.getMinutes();
  const depMin =
    params.departureDt.toDateString() === params.arrivalDt.toDateString()
      ? depMinRaw
      : 24 * 60;

  const openWindow = parseTimeWindowMinutes(params.openingTimings);
  if (openWindow && (depMin <= openWindow.startMin || arrMin >= openWindow.endMin)) {
    return { match: "mismatch", bestWindow: openWindow };
  }

  const bestWindow = parseTimeWindowMinutes(params.bestTimeToVisit);
  if (!bestWindow) return { match: "neutral", bestWindow: null };

  const overlaps = arrMin < bestWindow.endMin && depMin > bestWindow.startMin;
  return { match: overlaps ? "ideal" : "mismatch", bestWindow };
}
