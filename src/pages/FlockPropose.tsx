import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import FlockCabCircuitBuilder from "@/components/admin/FlockCabCircuitBuilder";
import { type CabItineraryPackage } from "@/lib/cabPackageEstimator";
import { fetchCabPackageCatalog } from "@/lib/cabPackageStorage";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { TimePickerPopover } from "@/components/ui/time-picker";
import {
  AlertCircle,
  ArrowLeft,
  BedDouble,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { WingPassModal } from "@/components/flock/WingPassModal";
import {
  applyGroupPreferenceToInclusions,
  DEFAULT_FLOCK_SETTINGS,
  fetchFlockSettings,
  flockDb,
  formatINR,
  isMenOnlyFlock,
  parseIncludedMiscBreakdown,
  type FlockProposal,
  type FlockRecord,
  type FlockSettings,
  type FlockStaySource,
  type FlockTripScope,
  type FlockType,
  type FlockWingPass,
} from "@/lib/flock";
import {
  computeAutoStayCost,
  computeStayNights,
  computeTripDays,
  fetchFlockBackendCatalog,
  type FlockBackendCatalog,
} from "@/lib/flockCatalog";

function describeReward(mode: string, wcPct: number, discPct: number): string {
  if (mode === "wing_credits") return `${wcPct}% in Wing Credits`;
  if (mode === "discounted_seat") return `${discPct}% discounted seat`;
  return "No reward";
}

const FIXED_ORIGIN_CITY = "Bengaluru, Karnataka";
const FIXED_ORIGIN_COORDS = { lat: 12.9716, lng: 77.5946 };

const INDIA_DESTINATIONS = [
  "Coorg", "Chikmagalur", "Goa", "Gokarna", "Hampi", "Mysuru", "Nandi Hills", "Chikkaballapur",
  "Bengaluru", "Hyderabad", "Araku Valley", "Munnar", "Wayanad", "Alleppey", "Varkala", "Kochi",
  "Ooty", "Kodaikanal", "Yercaud", "Pondicherry", "Manali", "Shimla", "Kasol", "Spiti Valley",
  "Ladakh", "Rishikesh", "Nainital", "Jaipur", "Udaipur", "Jaisalmer", "Jodhpur", "Darjeeling",
  "Gangtok", "Shillong", "Cherrapunji", "Tawang", "Lonavala", "Mahabaleshwar", "Mumbai",
  "Andaman & Nicobar", "Srinagar", "Gulmarg", "Varanasi", "Agra", "Kerala", "Karnataka",
  "Himachal Pradesh", "Rajasthan", "Uttarakhand", "Tamil Nadu", "Telangana", "Andhra Pradesh", "Maharashtra",
];

const PROPOSE_DRAFT_KEY = "xplorwing_propose_flock_draft";

export default function FlockPropose() {
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editFlockId = searchParams.get("editFlockId");

  const [settings, setSettings] = useState<FlockSettings>(DEFAULT_FLOCK_SETTINGS);
  const [catalog, setCatalog] = useState<FlockBackendCatalog>({
    cities: [],
    cars: [],
    fleetVehicles: [],
    stays: [],
  });
  const [wingPass, setWingPass] = useState<FlockWingPass | null>(null);
  const [wingPassOpen, setWingPassOpen] = useState(false);
  const [proposals, setProposals] = useState<FlockProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // ── 4-Step Proposal Wizard State (Mirrors AdminFlocks) ──
  const [builderStep, setBuilderStep] = useState<number>(1);
  const [tripScope, setTripScope] = useState<FlockTripScope>("outstation");
  const [title, setTitle] = useState("");
  const [ageBand, setAgeBand] = useState("");
  const [originCity, setOriginCity] = useState(FIXED_ORIGIN_CITY);
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number } | null>(
    FIXED_ORIGIN_COORDS
  );
  const [destination, setDestination] = useState("");
  const [destSearch, setDestSearch] = useState("");
  const [destDropdownOpen, setDestDropdownOpen] = useState(false);
  const [cabPackages, setCabPackages] = useState<CabItineraryPackage[]>([]);
  const [selectedCabPresetSlug, setSelectedCabPresetSlug] = useState<string>("");
  const [distanceKm, setDistanceKm] = useState<string>("");

  const [flockType, setFlockType] = useState<FlockType>("small");
  const [minMembers, setMinMembers] = useState(3);
  const [maxMembers, setMaxMembers] = useState(7);
  const [groupPreference, setGroupPreference] = useState<"open" | "women" | "men">("open");
  const [womenOnly, setWomenOnly] = useState(false);
  const [flockVisibility, setFlockVisibility] = useState<"public" | "private">("private");
  const [description, setDescription] = useState("");

  // Step 2: Itinerary & Schedule
  const [departureDate, setDepartureDate] = useState("");
  const [departureTime, setDepartureTime] = useState("06:00 AM");
  const [returnDate, setReturnDate] = useState("");
  const [returnTime, setReturnTime] = useState("09:00 PM");
  const [joinCutoffDays, setJoinCutoffDays] = useState("3");
  const [paymentCutoffDays, setPaymentCutoffDays] = useState("2");
  const [vehicleIncluded, setVehicleIncluded] = useState(true);
  const [vehicleType, setVehicleType] = useState("Xplorwing Outstation SUV (Innova Crysta)");
  const [vehicleCost, setVehicleCost] = useState<number>(0);
  const [itinerary, setItinerary] = useState<Array<{ day: number; title: string; details: string }>>([]);

  // Step 3: Stay & Private Room (controlled by Admin Panel's Include Stay setting)
  const [adminStayEnabled, setAdminStayEnabled] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem("xplorwing_flock_include_stay");
      return v === null ? true : v === "true";
    } catch {
      return true;
    }
  });
  const [stayIncluded, setStayIncluded] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem("xplorwing_flock_include_stay");
      return v === null ? true : v === "true";
    } catch {
      return true;
    }
  });
  const [staySource, setStaySource] = useState<FlockStaySource>("stay_listing");
  const [stayCategory, setStayCategory] = useState<"hotel" | "homestay" | "dormitory" | "custom">("homestay");
  const [selectedStayKey, setSelectedStayKey] = useState<string>("");
  const [stayType, setStayType] = useState("Homestay / Boutique Stay");
  const [stayOccupancy, setStayOccupancy] = useState("Shared occupancy (twin/triple)");
  const [stayCost, setStayCost] = useState<number>(0);
  const [privateRoomEnabled, setPrivateRoomEnabled] = useState(false);
  const [privateSupplement, setPrivateSupplement] = useState(1500);
  const [miscEntryTickets, setMiscEntryTickets] = useState<boolean>(() => {
    try {
      return localStorage.getItem("xplorwing_flock_misc_entry_tickets") === "true";
    } catch {
      return false;
    }
  });
  const [miscActivities, setMiscActivities] = useState<boolean>(() => {
    try {
      return localStorage.getItem("xplorwing_flock_misc_activities") === "true";
    } catch {
      return false;
    }
  });
  const [entryTicketsIncluded, setEntryTicketsIncluded] = useState<boolean>(true);
  const [activitiesIncluded, setActivitiesIncluded] = useState<boolean>(true);
  const [entryTicketItems, setEntryTicketItems] = useState<Array<{ id: string; name: string; price: string }>>([]);
  const [activityItems, setActivityItems] = useState<Array<{ id: string; name: string; price: string }>>([]);
  const [existingInclusions, setExistingInclusions] = useState<string[]>([]);

  useEffect(() => {
    const syncAdminStayFlag = () => {
      try {
        const v = localStorage.getItem("xplorwing_flock_include_stay");
        const enabled = v === null ? true : v === "true";
        setAdminStayEnabled(enabled);
        setStayIncluded(enabled);
        const et = localStorage.getItem("xplorwing_flock_misc_entry_tickets") === "true";
        const act = localStorage.getItem("xplorwing_flock_misc_activities") === "true";
        setMiscEntryTickets(et);
        setMiscActivities(act);
        if (!enabled) {
          setStayCost(0);
          setPrivateRoomEnabled(false);
          setPrivateSupplement(0);
          if (!et && !act) {
            setBuilderStep((curr) => (curr === 3 ? 4 : curr));
          }
        }
      } catch {
        // ignore storage errors
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === "xplorwing_flock_include_stay" ||
        e.key === "xplorwing_flock_misc_entry_tickets" ||
        e.key === "xplorwing_flock_misc_activities"
      ) {
        syncAdminStayFlag();
      }
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", syncAdminStayFlag);
    document.addEventListener("visibilitychange", syncAdminStayFlag);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", syncAdminStayFlag);
      document.removeEventListener("visibilitychange", syncAdminStayFlag);
    };
  }, []);

  // Step 4: Preview controls & notes
  const [itineraryViewMode, setItineraryViewMode] = useState<"detailed" | "summary">("detailed");
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({ 0: true });
  const [notes, setNotes] = useState("");

  const saveProposalDraft = useCallback(
    (showToast = false) => {
      if (!showToast && editFlockId) return;
      try {
        const draft = {
          builderStep,
          tripScope,
          title,
          ageBand,
          destination,
          distanceKm,
          flockType,
          minMembers,
          maxMembers,
          groupPreference,
          womenOnly,
          flockVisibility,
          description,
          departureDate,
          departureTime,
          returnDate,
          returnTime,
          vehicleIncluded,
          vehicleType,
          vehicleCost,
          stayIncluded,
          stayType,
          stayOccupancy,
          stayCost,
          privateRoomEnabled,
          privateSupplement,
          itinerary,
          notes,
        };
        localStorage.setItem(PROPOSE_DRAFT_KEY, JSON.stringify(draft));
        if (showToast) toast.success("Draft saved");
      } catch {
        // ignore storage errors
      }
    },
    [
      editFlockId,
      builderStep,
      tripScope,
      title,
      ageBand,
      destination,
      distanceKm,
      flockType,
      minMembers,
      maxMembers,
      groupPreference,
      womenOnly,
      flockVisibility,
      description,
      departureDate,
      departureTime,
      returnDate,
      returnTime,
      vehicleIncluded,
      vehicleType,
      vehicleCost,
      stayIncluded,
      stayType,
      stayOccupancy,
      stayCost,
      privateRoomEnabled,
      privateSupplement,
      itinerary,
      notes,
    ]
  );

  useEffect(() => {
    if (editFlockId) return;
    try {
      const raw = localStorage.getItem(PROPOSE_DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.builderStep) setBuilderStep(d.builderStep);
      if (d.tripScope) setTripScope(d.tripScope);
      if (d.title !== undefined) setTitle(d.title);
      if (d.ageBand !== undefined) setAgeBand(d.ageBand);
      setOriginCity(FIXED_ORIGIN_CITY);
      setOriginCoords(FIXED_ORIGIN_COORDS);
      if (d.destination !== undefined) setDestination(d.destination);
      if (d.distanceKm !== undefined) setDistanceKm(d.distanceKm);
      if (d.flockType) setFlockType(d.flockType);
      if (d.minMembers !== undefined) setMinMembers(d.minMembers);
      if (d.maxMembers !== undefined) setMaxMembers(d.maxMembers);
      if (d.groupPreference) setGroupPreference(d.groupPreference);
      if (d.womenOnly !== undefined) setWomenOnly(d.womenOnly);
      if (d.flockVisibility) setFlockVisibility(d.flockVisibility);
      if (d.description !== undefined) setDescription(d.description);
      if (d.departureDate !== undefined) setDepartureDate(d.departureDate);
      if (d.departureTime !== undefined) setDepartureTime(d.departureTime);
      if (d.returnDate !== undefined) setReturnDate(d.returnDate);
      if (d.returnTime !== undefined) setReturnTime(d.returnTime);
      if (d.vehicleIncluded !== undefined) setVehicleIncluded(d.vehicleIncluded);
      if (d.vehicleType !== undefined) setVehicleType(d.vehicleType);
      if (d.vehicleCost !== undefined) setVehicleCost(d.vehicleCost);
      if (d.stayIncluded !== undefined) setStayIncluded(d.stayIncluded);
      if (d.stayType !== undefined) setStayType(d.stayType);
      if (d.stayOccupancy !== undefined) setStayOccupancy(d.stayOccupancy);
      if (d.stayCost !== undefined) setStayCost(d.stayCost);
      if (d.privateRoomEnabled !== undefined) setPrivateRoomEnabled(d.privateRoomEnabled);
      if (d.privateSupplement !== undefined) setPrivateSupplement(d.privateSupplement);
      if (Array.isArray(d.itinerary)) setItinerary(d.itinerary);
      if (d.notes !== undefined) setNotes(d.notes);
    } catch {
      // ignore invalid draft
    }
  }, [editFlockId]);

  useEffect(() => {
    saveProposalDraft(false);
  }, [saveProposalDraft]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, catalogRes] = await Promise.all([
        fetchFlockSettings(),
        fetchFlockBackendCatalog(),
      ]);
      setSettings(settingsRes.settings);
      setCatalog(catalogRes);
      fetchCabPackageCatalog(false)
        .then((res) => setCabPackages(res.packages || []))
        .catch(() => {});

      if (user?.id) {
        const [{ data: wpData }, { data: propData }] = await Promise.all([
          flockDb
            .from<FlockWingPass>("flock_wing_pass")
            .select("*")
            .eq("user_id", user.id)
            .maybeSingle<FlockWingPass>(),
          flockDb
            .from<FlockProposal[]>("flock_proposals")
            .select("*")
            .eq("creator_user_id", user.id)
            .order("created_at", { ascending: false }),
        ]);
        setWingPass(wpData ?? null);
        setProposals(propData ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!editFlockId || !user?.id) return;
    flockDb
      .from<FlockRecord>("flocks")
      .select("*")
      .eq("id", editFlockId)
      .maybeSingle<FlockRecord>()
      .then(({ data }) => {
        if (!data || data.creator_user_id !== user.id) return;
        const resolvedType: FlockType = data.flock_type || "small";
        const clampedMax =
          resolvedType === "led"
            ? Math.max(15, data.max_members || 15)
            : Math.min(7, Math.max(3, data.max_members || 7));
        const rawInclusions = Array.isArray(data.inclusions) ? data.inclusions : [];
        const parsedMisc = parseIncludedMiscBreakdown(rawInclusions);
        const baseInclusions = rawInclusions.filter(
          (line) =>
            !/^(Entry Ticket|Activity):/i.test(line.trim()) &&
            !/^men[-\s]+only(\s+group|\s+trip)?$/i.test(line.trim())
        );

        setTitle(data.title || "");
        setTripScope(data.trip_scope || "outstation");
        setOriginCity(FIXED_ORIGIN_CITY);
        setOriginCoords(FIXED_ORIGIN_COORDS);
        setDestination(data.destination || "");
        setDistanceKm(data.distance_km ? String(data.distance_km) : "");
        setFlockType(resolvedType);
        setMinMembers(data.min_members || (resolvedType === "led" ? 15 : 3));
        setMaxMembers(clampedMax);
        setDepartureDate(data.departure_date || "");
        setDepartureTime(data.departure_time || "06:00 AM");
        setReturnDate(data.return_date || "");
        setReturnTime(data.return_time || "09:00 PM");
        setAgeBand(data.age_band_restriction || "");
        setWomenOnly(Boolean(data.women_only));
        setGroupPreference(data.women_only ? "women" : isMenOnlyFlock(data) ? "men" : "open");
        setFlockVisibility(data.visibility === "public" ? "public" : "private");
        setDescription(data.description || "");
        setVehicleIncluded(data.vehicle_included !== false);
        setVehicleType(data.vehicle_type || "Xplorwing Cab");
        setVehicleCost(Number(data.vehicle_cost) || 0);
        setStayIncluded(data.stay_included !== false);
        setStayType(data.stay_type || "Homestay / Boutique Stay");
        setStayOccupancy(data.stay_occupancy || "Shared occupancy (twin/triple)");
        setStayCost(Number(data.stay_cost) || 0);
        setPrivateRoomEnabled(Boolean(data.private_room_enabled));
        setPrivateSupplement(Number(data.private_room_supplement) || 0);
        setExistingInclusions(baseInclusions);
        setEntryTicketItems(
          parsedMisc.entryTickets.map((t, idx) => ({
            id: `et-${data.id}-${idx}`,
            name: t.name,
            price: t.price > 0 ? String(t.price) : "",
          }))
        );
        setEntryTicketsIncluded(true);
        setActivityItems(
          parsedMisc.activities.map((a, idx) => ({
            id: `act-${data.id}-${idx}`,
            name: a.name,
            price: a.price > 0 ? String(a.price) : "",
          }))
        );
        setActivitiesIncluded(true);
        setItinerary(Array.isArray(data.itinerary) ? data.itinerary : []);
        setBuilderStep(1);
      });
  }, [editFlockId, user?.id]);

  const tripDays = computeTripDays(departureDate, returnDate);
  const stayNights = computeStayNights(departureDate, returnDate);
  const effectiveVehicleCost = vehicleIncluded ? Number(vehicleCost) || 0 : 0;
  const effectiveStayCost = adminStayEnabled && stayIncluded ? Number(stayCost) || 0 : 0;
  const effectiveEntryTicketsCost = miscEntryTickets && entryTicketsIncluded
    ? entryTicketItems.reduce((sum, item) => sum + (Number(item.price) || 0), 0)
    : 0;
  const effectiveActivitiesCost = miscActivities && activitiesIncluded
    ? activityItems.reduce((sum, item) => sum + (Number(item.price) || 0), 0)
    : 0;
  const effectiveMiscCost = effectiveEntryTicketsCost + effectiveActivitiesCost;

  const handleTripScopeChange = (nextScope: FlockTripScope) => {
    setTripScope(nextScope);
    if (nextScope === "local" || nextScope === "day_trip") {
      setStayIncluded(false);
      setStaySource("none");
      setSelectedStayKey("");
      setStayCost(0);
      setPrivateRoomEnabled(false);
      setPrivateSupplement(0);
      if (departureDate) setReturnDate(departureDate);
    } else {
      setStayIncluded(true);
      setStaySource("stay_listing");
    }
  };

  const handleSelectCabPreset = (slug: string) => {
    if (slug === "__none__") {
      setSelectedCabPresetSlug("__none__");
      setTitle("");
      setDestination("");
      setDescription("");
      setItinerary([]);
      toast.info("Preset selection cleared");
      return;
    }
    const chosen = cabPackages.find((p) => p.slug === slug);
    if (!chosen) return;
    const durDays = Math.max(1, Number(chosen.duration_days) || 1);
    const defaultDep = new Date();
    defaultDep.setDate(defaultDep.getDate() + 4);
    const depIso = `${defaultDep.getFullYear()}-${String(defaultDep.getMonth() + 1).padStart(2, "0")}-${String(defaultDep.getDate()).padStart(2, "0")}`;
    const defaultRet = new Date(defaultDep);
    defaultRet.setDate(defaultRet.getDate() + Math.max(0, durDays - 1));
    const retIso = `${defaultRet.getFullYear()}-${String(defaultRet.getMonth() + 1).padStart(2, "0")}-${String(defaultRet.getDate()).padStart(2, "0")}`;

    setSelectedCabPresetSlug(chosen.slug);
    setTitle(chosen.name);
    const scope: FlockTripScope = durDays <= 1 ? "day_trip" : "outstation";
    handleTripScopeChange(scope);
    const cities = Array.from(
      new Set(
        (chosen.stops || [])
          .map((s) => s.destination?.city?.trim())
          .filter((c): c is string => Boolean(c))
      )
    );
    if (cities.length > 0) {
      setDestination(cities.join(", "));
    }
    const generatedSummary = `${chosen.name} (${durDays}D/${Math.max(0, durDays - 1)}N)${cities.length > 0 ? ` covering ${cities.join(", ")}` : ""}.`;
    const descSource = (chosen.description || "").trim() || generatedSummary;
    setDescription(descSource.slice(0, 200));
    if (chosen.image_url) {
      setCoverImage(chosen.image_url);
    }

    setDepartureDate(depIso);
    setReturnDate(retIso);
    toast.success(`Loaded "${chosen.name}" (${durDays}D/${Math.max(0, durDays - 1)}N) into Basic Info & Circuit`);
  };

  const handleSelectStayListing = (compositeKey: string) => {
    setSelectedStayKey(compositeKey);
    const [src, id] = compositeKey.split(":");
    const listing = catalog.stays.find((s) => s.source === src && s.id === id);
    if (!listing) return;
    setStaySource(listing.source);
    setStayType(`${listing.title} (${listing.location})`);
    const autoCost = computeAutoStayCost(
      Number(listing.price_per_night || 0),
      stayNights,
      maxMembers,
      listing.max_guests
    );
    setStayCost(autoCost);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in first");
      return;
    }
    if (!wingPass || wingPass.verification_status !== "verified") {
      toast.error("Complete Wing Pass verification first");
      setWingPassOpen(true);
      return;
    }
    if (!title.trim() || !destination.trim()) {
      toast.error("Please fill in Troop Title and Destination in Basic Info");
      setBuilderStep(1);
      return;
    }
    if (!departureDate || !returnDate) {
      toast.error("Please select departure and return dates in Itinerary");
      setBuilderStep(2);
      return;
    }
    if (returnDate < departureDate) {
      toast.error("Return date must be on or after departure date");
      setBuilderStep(2);
      return;
    }

    const itinerarySummary =
      itinerary.length > 0
        ? itinerary.map((d) => `Day ${d.day} (${d.title}):\n${d.details}`).join("\n\n")
        : "";
    const miscSummaryLines = [
      ...(miscEntryTickets && entryTicketsIncluded
        ? entryTicketItems
            .filter((x) => x.name.trim())
            .map((x) => `Entry Ticket: ${x.name.trim()} (₹${Number(x.price) || 0})`)
        : []),
      ...(miscActivities && activitiesIncluded
        ? activityItems
            .filter((x) => x.name.trim())
            .map((x) => `Activity: ${x.name.trim()} (₹${Number(x.price) || 0})`)
        : []),
    ];
    const compiledIdea = [
      description.trim(),
      itinerarySummary,
      `Cab: ${vehicleIncluded ? vehicleType : "Self-arrival"} · Stay: ${stayIncluded ? stayType : "None"}`,
      ...(groupPreference === "men" ? ["Group Preference: Men-only"] : []),
      ...miscSummaryLines,
      `Pricing: Vehicle ₹${effectiveVehicleCost} · Stay ₹${effectiveStayCost}${effectiveMiscCost > 0 ? ` · Misc ₹${effectiveMiscCost}` : ""}${distanceKm ? ` · Distance ${distanceKm} km` : ""}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    setSubmitting(true);
    try {
      if (editFlockId) {
        const totalPool = effectiveVehicleCost + effectiveStayCost + effectiveMiscCost;
        const maxPer = Math.round(totalPool / Math.max(1, Number(minMembers)));
        const nextInclusions = applyGroupPreferenceToInclusions(
          [...existingInclusions, ...miscSummaryLines],
          groupPreference
        );
        const updatePayload: Record<string, unknown> = {
          title: title.trim(),
          trip_scope: tripScope,
          origin_city: originCity.trim(),
          destination: destination.trim(),
          distance_km: distanceKm ? Number(distanceKm) : null,
          flock_type: Number(maxMembers) >= 15 ? "led" : flockType,
          departure_date: departureDate,
          departure_time: departureTime || "06:00 AM",
          return_date: returnDate,
          return_time: returnTime || "09:00 PM",
          join_cutoff_days_before: Math.max(1, Number(joinCutoffDays) || 3),
          payment_cutoff_days_before: Math.max(1, Number(paymentCutoffDays) || 2),
          min_members: Number(minMembers),
          max_members: Number(maxMembers),
          age_band_restriction: ageBand.trim() || null,
          women_only: womenOnly,
          visibility: flockVisibility,
          vehicle_included: vehicleIncluded,
          vehicle_type: vehicleIncluded ? vehicleType : "Not included (self-arrival)",
          vehicle_cost: effectiveVehicleCost,
          stay_included: stayIncluded,
          stay_type: stayIncluded ? stayType : "No stay required",
          stay_occupancy: stayIncluded ? stayOccupancy : "Day / Local trip",
          stay_cost: effectiveStayCost,
          private_room_enabled: stayIncluded && privateRoomEnabled,
          private_room_supplement:
            stayIncluded && privateRoomEnabled ? Number(privateSupplement) || 0 : 0,
          per_person_max_price: maxPer,
          current_per_person_price: maxPer,
          inclusions: nextInclusions,
          itinerary,
          description: description.trim() || null,
          updated_at: new Date().toISOString(),
        };
        let { error: updErr } = await flockDb
          .from("flocks")
          .update(updatePayload)
          .eq("id", editFlockId)
          .eq("creator_user_id", user.id);
        if (updErr && updErr.message?.toLowerCase().includes("visibility")) {
          const { visibility: _omit, ...fallbackPayload } = updatePayload;
          const retry = await flockDb
            .from("flocks")
            .update(fallbackPayload)
            .eq("id", editFlockId)
            .eq("creator_user_id", user.id);
          updErr = retry.error;
        }
        if (updErr) throw new Error(updErr.message || "Could not update troop");
        toast.success("Troop updated!");
        navigate(`/troops/${editFlockId}`);
        return;
      }

      const proposalPayload: Record<string, unknown> = {
        creator_user_id: user.id,
        title: title.trim(),
        origin_city: originCity.trim(),
        destination: destination.trim(),
        departure_date: departureDate,
        return_date: returnDate,
        preferred_group_size: Number(maxMembers) || 6,
        flock_type: Number(maxMembers) >= 15 ? "led" : flockType,
        women_only: womenOnly,
        visibility: flockVisibility,
        age_band_restriction: ageBand.trim() || null,
        itinerary_idea: compiledIdea,
        notes: notes.trim() || null,
        status: "submitted",
      };
      let { error } = await flockDb.from("flock_proposals").insert(proposalPayload);
      if (error && error.message?.toLowerCase().includes("visibility")) {
        const { visibility: _omit, ...fallbackProposal } = proposalPayload;
        const retry = await flockDb.from("flock_proposals").insert(fallbackProposal);
        error = retry.error;
      }

      if (error) throw new Error(error.message || "Could not submit proposal");

      toast.success(
        `Proposal submitted! Xplorwing reviews proposals within ${settings.proposal_review_sla_days} working days.`
      );
      localStorage.removeItem(PROPOSE_DRAFT_KEY);
      setTitle("");
      setDestination("");
      setDescription("");
      setDepartureDate("");
      setReturnDate("");
      setItinerary([]);
      setNotes("");
      setFlockVisibility("private");
      setBuilderStep(1);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1 container mx-auto max-w-6xl px-4 py-8 space-y-6">
        <Link
          to="/troops"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Wing Troops
        </Link>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Propose Your Own Wing Troop</h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Build your circuit, select dates, cab &amp; stay preferences, and preview the per-person breakdown. Xplorwing reviews proposals within {settings.proposal_review_sla_days} working days and launches them.
          </p>
        </div>

        {/* Reward Summary Banner */}
        <Alert className="border-[#005445]/30 bg-[#005445]/5">
          <Sparkles className="h-4 w-4 text-[#005445]" />
          <AlertTitle className="text-sm font-bold text-[#005445]">Creator Rewards</AlertTitle>
          <AlertDescription className="text-xs space-y-1">
            <p>
              • <strong>On Troop Confirmation:</strong>{" "}
              {describeReward(
                settings.creator_confirm_reward_mode,
                settings.creator_confirm_wing_credits_pct,
                settings.creator_confirm_discount_pct
              )}
            </p>
            <p>
              • <strong>On Trip Completion:</strong> Additional{" "}
              {describeReward(
                settings.creator_complete_reward_mode,
                settings.creator_complete_wing_credits_pct,
                settings.creator_complete_discount_pct
              )}
            </p>
            <p className="text-muted-foreground">
              Note: Creators never collect money or quote prices. Proposals for 15+ members open only after an organizer is assigned.
            </p>
          </AlertDescription>
        </Alert>

        {!user ? (
          <Card>
            <CardContent className="py-10 text-center space-y-3">
              <p className="text-sm text-muted-foreground">Sign in with your verified explorer account to propose a Troop.</p>
              <Button asChild className="bg-[#005445] text-[#E5F76D]">
                <Link to="/auth">Sign In</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">
                      {editFlockId ? `Edit Troop: ${title || "Troop"}` : "New Troop Proposal"}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {wingPass?.verification_status === "verified"
                        ? "Your Wing Pass is verified. Plan your trip in 4 steps below."
                        : "Wing Pass verification is required before proposing."}
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => saveProposalDraft(true)}
                  >
                    <Save className="h-3.5 w-3.5 mr-1.5" /> Save as Draft
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3">
                  {((adminStayEnabled || miscEntryTickets || miscActivities)
                    ? [
                        { step: 1, label: "1. Basic Info" },
                        { step: 2, label: "2. Itinerary" },
                        { step: 3, label: "3. Stay & Misc" },
                        { step: 4, label: "4. Preview" },
                      ]
                    : [
                        { step: 1, label: "1. Basic Info" },
                        { step: 2, label: "2. Itinerary" },
                        { step: 4, label: "3. Preview" },
                      ]
                  ).map((s) => (
                    <button
                      key={s.step}
                      type="button"
                      onClick={() => setBuilderStep(s.step)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                        builderStep === s.step
                          ? "bg-[#005445] text-[#E5F76D] border-[#005445]"
                          : builderStep > s.step
                          ? "bg-emerald-50 text-[#005445] border-emerald-200"
                          : "bg-muted/40 text-muted-foreground border-border"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </CardHeader>

              <CardContent>
                {wingPass?.verification_status !== "verified" && (
                  <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-950">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>
                        Wing Pass status: <strong>{wingPass?.verification_status ?? "Not started"}</strong>
                      </span>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={() => setWingPassOpen(true)}>
                      {wingPass ? "Update" : "Verify Now"}
                    </Button>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-6">
                  {/* ── STEP 1: BASIC INFO ── */}
                  <div className={builderStep === 1 ? "space-y-3" : "hidden"}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        1. Trip Scope &amp; Route
                      </Label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#005445]">Cab Circuit Preset:</span>
                        <Select
                          value={selectedCabPresetSlug || "__none__"}
                          onValueChange={handleSelectCabPreset}
                        >
                          <SelectTrigger className="h-8 w-64 sm:w-80 text-xs font-semibold rounded-full border-[#005445]/25">
                            <SelectValue placeholder="No Selection" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">No Selection</SelectItem>
                            {cabPackages.map((p) => (
                              <SelectItem key={p.id} value={p.slug}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Trip Scope *</Label>
                        <Select
                          value={tripScope}
                          onValueChange={(v) => handleTripScopeChange(v as FlockTripScope)}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="outstation">Outstation Trip (Multi-day)</SelectItem>
                            <SelectItem value="local">Local City Trip (e.g. Shop Foundation / Tour)</SelectItem>
                            <SelectItem value="day_trip">One Day Trip</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-xs">Troop Title *</Label>
                        <Input
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder={tripScope === "local" ? "e.g. Shop Foundation Local Visit" : "e.g. Weekend Coorg Escape"}
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Age Group</Label>
                        <Select
                          value={ageBand || "all"}
                          onValueChange={(v) => setAgeBand(v === "all" ? "" : v)}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Open to All</SelectItem>
                            <SelectItem value="18-24">18–24</SelectItem>
                            <SelectItem value="25-34">25–34</SelectItem>
                            <SelectItem value="35-44">35–44</SelectItem>
                            <SelectItem value="45+">45+</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
                      <div className="space-y-1">
                        <Label className="text-xs">Origin Location *</Label>
                        <Input
                          value="Bengaluru"
                          readOnly
                          disabled
                          className="bg-muted/50 cursor-not-allowed font-semibold"
                        />
                      </div>
                      <div className="space-y-1 relative">
                        <Label className="text-xs">Destination / Venue *</Label>
                        <div className="w-full h-[76px] rounded-md border border-input bg-background p-1.5 flex flex-col justify-between overflow-hidden focus-within:ring-2 focus-within:ring-ring">
                          <div className="flex flex-wrap gap-1 max-h-10 overflow-y-auto">
                            {destination
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .map((place) => (
                                <span
                                  key={place}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#005445]/10 text-[#005445] text-[11px] font-medium"
                                >
                                  {place}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = destination
                                        .split(",")
                                        .map((s) => s.trim())
                                        .filter((s) => s && s !== place)
                                        .join(", ");
                                      setDestination(next);
                                    }}
                                    className="hover:text-destructive"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </span>
                              ))}
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={destSearch}
                              onFocus={() => setDestDropdownOpen(true)}
                              onClick={() => setDestDropdownOpen(true)}
                              onBlur={() => setTimeout(() => setDestDropdownOpen(false), 180)}
                              onChange={(e) => {
                                setDestSearch(e.target.value);
                                setDestDropdownOpen(true);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && destSearch.trim()) {
                                  e.preventDefault();
                                  const match = INDIA_DESTINATIONS.find((d) =>
                                    d.toLowerCase().includes(destSearch.trim().toLowerCase())
                                  );
                                  const val = match || destSearch.trim();
                                  const current = destination
                                    ? destination.split(",").map((s) => s.trim()).filter(Boolean)
                                    : [];
                                  if (!current.some((c) => c.toLowerCase() === val.toLowerCase())) {
                                    setDestination([...current, val].join(", "));
                                  }
                                  setDestSearch("");
                                }
                              }}
                              placeholder={destination ? "Add more..." : "Search India places..."}
                              className="flex-1 min-w-[80px] text-xs bg-transparent outline-none px-1 py-0.5"
                            />
                            <button
                              type="button"
                              aria-label="Toggle destinations list"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setDestDropdownOpen((prev) => !prev);
                              }}
                              className="px-1.5 py-0.5 text-muted-foreground hover:text-foreground text-xs shrink-0"
                            >
                              ▾
                            </button>
                          </div>
                        </div>
                        {destDropdownOpen && (
                          <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-48 overflow-y-auto rounded-md border bg-popover p-1 shadow-md">
                            {INDIA_DESTINATIONS.filter(
                              (d) =>
                                (!destSearch.trim() ||
                                  d.toLowerCase().includes(destSearch.trim().toLowerCase())) &&
                                !destination
                                  .split(",")
                                  .map((s) => s.trim().toLowerCase())
                                  .includes(d.toLowerCase())
                            )
                              .slice(0, 15)
                              .map((place) => (
                                <button
                                  key={place}
                                  type="button"
                                  className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-muted flex items-center justify-between"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    const current = destination
                                      ? destination.split(",").map((s) => s.trim()).filter(Boolean)
                                      : [];
                                    setDestination([...current, place].join(", "));
                                    setDestSearch("");
                                  }}
                                >
                                  <span>{place}</span>
                                  <Plus className="h-3 w-3 text-[#005445]" />
                                </button>
                              ))}
                            {destSearch.trim() &&
                              !INDIA_DESTINATIONS.some(
                                (d) => d.toLowerCase() === destSearch.trim().toLowerCase()
                              ) && (
                                <button
                                  type="button"
                                  className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-muted text-[#005445] font-medium"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    const val = destSearch.trim();
                                    const current = destination
                                      ? destination.split(",").map((s) => s.trim()).filter(Boolean)
                                      : [];
                                    if (!current.some((c) => c.toLowerCase() === val.toLowerCase())) {
                                      setDestination([...current, val].join(", "));
                                    }
                                    setDestSearch("");
                                  }}
                                >
                                  Add &ldquo;{destSearch.trim()}&rdquo;
                                </button>
                              )}
                          </div>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Troop Size</Label>
                        <Select
                          value={flockType}
                          onValueChange={(v) => {
                            const t = v as FlockType;
                            setFlockType(t);
                            setMinMembers(t === "led" ? Math.max(15, settings.led_flock_min || 15) : settings.small_flock_min);
                            setMaxMembers(
                              t === "led"
                                ? Math.max(15, settings.led_flock_max || 25)
                                : Math.min(7, Math.max(3, settings.small_flock_max || 7))
                            );
                          }}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="small">Small Group (3-7, Driver Only)</SelectItem>
                            <SelectItem value="led">Large Group (15-25+, Organizer)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs">Min Pax</Label>
                          <Input
                            type="number"
                            min={2}
                            value={minMembers}
                            readOnly
                            disabled
                            className="bg-muted/50 cursor-not-allowed"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Max Pax</Label>
                          <Select
                            value={String(
                              flockType === "small"
                                ? Math.min(7, Math.max(3, maxMembers))
                                : Math.max(15, maxMembers)
                            )}
                            onValueChange={(v) => setMaxMembers(Number(v))}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent className="max-h-56 overflow-y-auto">
                              {(flockType === "small"
                                ? [3, 4, 5, 6, 7]
                                : Array.from({ length: 16 }, (_, i) => i + 15)
                              ).map((n) => (
                                <SelectItem key={n} value={String(n)}>
                                  {n}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Duration</Label>
                        <Select
                          value={String(Math.max(1, Math.min(7, tripDays || 1)))}
                          onValueChange={(v) => {
                            const d = Math.max(1, Number(v) || 1);
                            handleTripScopeChange(d <= 1 ? "day_trip" : "outstation");
                            const baseStr = departureDate || (() => {
                              const dt = new Date();
                              dt.setDate(dt.getDate() + 4);
                              return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
                            })();
                            const ret = new Date(`${baseStr}T00:00:00`);
                            ret.setDate(ret.getDate() + (d - 1));
                            const retStr = `${ret.getFullYear()}-${String(ret.getMonth() + 1).padStart(2, "0")}-${String(ret.getDate()).padStart(2, "0")}`;
                            if (!departureDate) setDepartureDate(baseStr);
                            setReturnDate(retStr);
                          }}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">1 Day (Same Day)</SelectItem>
                            <SelectItem value="2">2 Days / 1 Night</SelectItem>
                            <SelectItem value="3">3 Days / 2 Nights</SelectItem>
                            <SelectItem value="4">4 Days / 3 Nights</SelectItem>
                            <SelectItem value="5">5 Days / 4 Nights</SelectItem>
                            <SelectItem value="6">6 Days / 5 Nights</SelectItem>
                            <SelectItem value="7">7 Days / 6 Nights</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Group Preference</Label>
                        <Select
                          value={groupPreference}
                          onValueChange={(v) => {
                            const pref = v as "open" | "women" | "men";
                            setGroupPreference(pref);
                            setWomenOnly(pref === "women");
                          }}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="open">Open to All</SelectItem>
                            <SelectItem value="women">Women Only</SelectItem>
                            <SelectItem value="men">Men Only</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Visibility</Label>
                        <Select
                          value={flockVisibility}
                          onValueChange={(v) => setFlockVisibility(v as "public" | "private")}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="public">Public (Visible on Discover)</SelectItem>
                            <SelectItem value="private">Private (Invite &amp; Members Only)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs">Description (150–200 chars)</Label>
                        <span className="text-[11px] text-muted-foreground">{description.length}/200</span>
                      </div>
                      <Textarea
                        rows={2}
                        minLength={150}
                        maxLength={200}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Short overview of this troop trip (150–200 characters)..."
                      />
                    </div>
                  </div>

                  {/* ── STEP 2: ITINERARY & CAB CIRCUIT ── */}
                  <div className={builderStep === 2 ? "space-y-3 pt-3 border-t border-border" : "hidden"}>
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        2. Itinerary (Date &amp; Time)
                      </Label>
                      {departureDate && returnDate && (
                        <Badge variant="secondary" className="text-[11px]">
                          Duration: {tripDays} day(s){stayIncluded ? ` · ${stayNights} night(s)` : " · No overnight stay"}
                        </Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Departure Date *</Label>
                        <DatePickerPopover
                          value={departureDate}
                          onChange={(val) => {
                            setDepartureDate(val);
                            if (tripScope !== "outstation") {
                              setReturnDate(val);
                            } else if (returnDate && returnDate < val) {
                              setReturnDate("");
                            }
                          }}
                          minDate={new Date()}
                          placeholder="Select departure"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Departure Time *</Label>
                        <TimePickerPopover
                          value={departureTime}
                          onChange={setDepartureTime}
                          placeholder="Select time"
                          className="h-10 rounded-xl border-[#e2e8f0] dark:border-border bg-white dark:bg-card px-3.5 py-2 text-sm hover:border-[#005445]/50 focus-visible:ring-[#005445]/30"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Return Date *</Label>
                        <DatePickerPopover
                          value={returnDate}
                          onChange={setReturnDate}
                          minDate={departureDate ? new Date(`${departureDate}T00:00:00`) : new Date()}
                          placeholder="Select return"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Return Time *</Label>
                        <TimePickerPopover
                          value={returnTime}
                          onChange={setReturnTime}
                          placeholder="Select time"
                          className="h-10 rounded-xl border-[#e2e8f0] dark:border-border bg-white dark:bg-card px-3.5 py-2 text-sm hover:border-[#005445]/50 focus-visible:ring-[#005445]/30"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <Label className="text-xs">Joining Cutoff (days before journey)</Label>
                        <Input
                          type="number"
                          min={1}
                          max={30}
                          value={joinCutoffDays}
                          onChange={(e) => setJoinCutoffDays(e.target.value)}
                          placeholder="3"
                        />
                        <p className="text-[10.5px] text-muted-foreground">Default: 3 days before departure</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Payment Cutoff (days before journey)</Label>
                        <Input
                          type="number"
                          min={1}
                          max={30}
                          value={paymentCutoffDays}
                          onChange={(e) => setPaymentCutoffDays(e.target.value)}
                          placeholder="2"
                        />
                        <p className="text-[10.5px] text-muted-foreground">Default: 2 days before departure</p>
                      </div>
                    </div>

                    <FlockCabCircuitBuilder
                      isActiveStep={builderStep === 2}
                      presetSlug={selectedCabPresetSlug}
                      flockTitle={title}
                      flockDescription={description}
                      originCity={originCity}
                      originCoords={originCoords}
                      destination={destination}
                      departureDate={departureDate}
                      departureTime={departureTime}
                      returnDate={returnDate}
                      returnTime={returnTime}
                      minMembers={minMembers}
                      maxMembers={maxMembers}
                      onSync={(patch, showToast) => {
                        if (
                          patch.originCity !== undefined &&
                          /bengaluru|bangalore/i.test(patch.originCity)
                        ) {
                          setOriginCity(patch.originCity);
                          if (patch.originCoords !== undefined) {
                            setOriginCoords(patch.originCoords);
                          }
                        }
                        if (patch.destination !== undefined) setDestination(patch.destination);
                        if (patch.distanceKm !== undefined) setDistanceKm(String(patch.distanceKm));
                        if (patch.departureDate !== undefined) setDepartureDate(patch.departureDate);
                        if (patch.departureTime !== undefined) setDepartureTime(patch.departureTime);
                        if (patch.returnDate !== undefined) setReturnDate(patch.returnDate);
                        if (patch.returnTime !== undefined) setReturnTime(patch.returnTime);
                        if (patch.maxMembers !== undefined) {
                          setMaxMembers(
                            flockType === "small"
                              ? Math.min(7, Math.max(minMembers, patch.maxMembers))
                              : Math.max(minMembers, patch.maxMembers)
                          );
                        }
                        if (patch.vehicleCost !== undefined) {
                          setVehicleIncluded(true);
                          setVehicleCost(patch.vehicleCost);
                        }
                        if (patch.vehicleType !== undefined) setVehicleType(patch.vehicleType);
                        if (patch.itinerary && patch.itinerary.length > 0) setItinerary(patch.itinerary);
                        if (showToast) toast.success("Circuit, Ola Maps route & cab fare synced!");
                      }}
                    />
                  </div>

                  {/* ── STEP 3: STAY & MISCELLANEOUS ── */}
                  {(adminStayEnabled || miscEntryTickets || miscActivities) && (
                  <div
                    className={
                      builderStep === 3
                        ? "space-y-4 pt-3 border-t border-border rounded-xl p-4 bg-muted/20"
                        : "hidden"
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BedDouble className="h-4 w-4 text-[#005445]" />
                        <Label className="text-xs font-bold uppercase tracking-wider">
                          3. Stay &amp; Miscellaneous
                        </Label>
                      </div>
                      {adminStayEnabled && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">Include Stay</span>
                          <Switch
                            checked={stayIncluded}
                            onCheckedChange={(checked) => {
                              setStayIncluded(checked);
                              if (!checked) {
                                setStayCost(0);
                                setPrivateRoomEnabled(false);
                                setPrivateSupplement(0);
                              }
                            }}
                          />
                        </div>
                      )}
                    </div>

                    {adminStayEnabled && stayIncluded ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
                          <div className="space-y-1">
                            <Label className="text-xs">Stay Type / Source</Label>
                            <Select
                              value={stayCategory}
                              onValueChange={(v) => {
                                const cat = v as "hotel" | "homestay" | "dormitory" | "custom";
                                setStayCategory(cat);
                                setSelectedStayKey("");
                                if (cat === "custom") {
                                  setStaySource("custom");
                                } else if (cat === "hotel") {
                                  setStaySource("hotel_listing");
                                  setStayType("Hotel");
                                  setStayOccupancy("Twin / Double sharing");
                                } else if (cat === "dormitory") {
                                  setStaySource("stay_listing");
                                  setStayType("Dormitory / Hostel");
                                  setStayOccupancy("Shared dormitory beds");
                                } else {
                                  setStaySource("stay_listing");
                                  setStayType("Homestay / Boutique Stay");
                                  setStayOccupancy("Shared occupancy (twin/triple)");
                                }
                              }}
                            >
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="hotel">Hotel</SelectItem>
                                <SelectItem value="homestay">Homestay</SelectItem>
                                <SelectItem value="dormitory">Dormitory</SelectItem>
                                <SelectItem value="custom">Custom Stay</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {stayCategory !== "custom" && (() => {
                            const catFiltered = catalog.stays.filter((s) => {
                              const hay = `${s.source} ${s.title}`.toLowerCase();
                              if (stayCategory === "hotel") return hay.includes("hotel") || hay.includes("resort");
                              if (stayCategory === "dormitory") return hay.includes("dorm") || hay.includes("hostel") || hay.includes("bunk");
                              return hay.includes("stay") || hay.includes("home") || hay.includes("cottage") || hay.includes("villa");
                            });
                            const options = catFiltered.length > 0 ? catFiltered : catalog.stays;
                            return (
                              <div className="space-y-1 sm:col-span-2">
                                <Label className="text-xs">
                                  Pick {stayCategory === "hotel" ? "Hotel" : stayCategory === "dormitory" ? "Dormitory" : "Homestay"} from Database ({options.length})
                                </Label>
                                <Select value={selectedStayKey} onValueChange={handleSelectStayListing}>
                                  <SelectTrigger>
                                    <SelectValue
                                      placeholder={
                                        options.length ? "Select property..." : "No active stays in DB"
                                      }
                                    />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {options.map((s) => (
                                      <SelectItem key={`${s.source}:${s.id}`} value={`${s.source}:${s.id}`}>
                                        [{s.source.replace("_listing", "").toUpperCase()}] {s.title} · {s.location} ·{" "}
                                        {formatINR(s.price_per_night)}/night (max {s.max_guests})
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            );
                          })()}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
                          <div className="space-y-1">
                            <Label className="text-xs">Stay Display Name</Label>
                            <Input value={stayType} onChange={(e) => setStayType(e.target.value)} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Occupancy Note</Label>
                            <Input value={stayOccupancy} onChange={(e) => setStayOccupancy(e.target.value)} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Total Stay Cost (₹)</Label>
                            <Input
                              type="number"
                              min={0}
                              value={stayCost}
                              onChange={(e) => setStayCost(Number(e.target.value))}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60">
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={privateRoomEnabled}
                              onCheckedChange={setPrivateRoomEnabled}
                            />
                            <Label className="text-xs font-medium">
                              Offer Optional Private Room Upgrade
                            </Label>
                          </div>
                          {privateRoomEnabled && (
                            <div className="flex items-center gap-2">
                              <Label className="text-xs text-muted-foreground">Supplement (₹):</Label>
                              <Input
                                type="number"
                                min={0}
                                value={privateSupplement}
                                onChange={(e) => setPrivateSupplement(Number(e.target.value))}
                                className="w-28 h-8 text-xs"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Stay disabled — ideal for local events, airport transfers, or 1-day excursions. Private room add-on is automatically hidden.
                      </p>
                    )}

                    {/* Miscellaneous: Entry Tickets & Activities */}
                    {(miscEntryTickets || miscActivities) ? (
                      <div className="space-y-4 pt-3 border-t border-border/60">
                        {miscEntryTickets && (
                          <div className="space-y-2.5 rounded-xl border border-border bg-background p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <Switch
                                    checked={entryTicketsIncluded}
                                    onCheckedChange={setEntryTicketsIncluded}
                                  />
                                  <Label className="text-xs font-bold text-[#005445]">Miscellaneous — Entry Tickets</Label>
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                  Add monument/park/activity entry ticket names and their prices.
                                </p>
                              </div>
                              {entryTicketsIncluded && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs"
                                  onClick={() =>
                                    setEntryTicketItems((prev) => [
                                      ...prev,
                                      { id: `et-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: "", price: "" },
                                    ])
                                  }
                                >
                                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Entry Ticket
                                </Button>
                              )}
                            </div>
                            {!entryTicketsIncluded ? (
                              <p className="text-xs text-muted-foreground italic">Entry Tickets toggled off for this trip.</p>
                            ) : entryTicketItems.length === 0 ? (
                              <p className="text-xs text-muted-foreground italic">No entry tickets added yet.</p>
                            ) : (
                              <div className="space-y-2">
                                {entryTicketItems.map((item) => (
                                  <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                                    <Input
                                      className="col-span-7 h-9 text-xs"
                                      placeholder="Entry ticket for (e.g. Mysuru Palace / Zoo)"
                                      value={item.name}
                                      onChange={(e) =>
                                        setEntryTicketItems((prev) =>
                                          prev.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x))
                                        )
                                      }
                                    />
                                    <Input
                                      type="text"
                                      inputMode="numeric"
                                      className="col-span-4 h-9 text-xs"
                                      placeholder="Enter your ticket price"
                                      value={item.price}
                                      onChange={(e) => {
                                        const digits = e.target.value.replace(/[^0-9]/g, "");
                                        setEntryTicketItems((prev) =>
                                          prev.map((x) => (x.id === item.id ? { ...x, price: digits } : x))
                                        );
                                      }}
                                    />
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="col-span-1 h-8 w-8 text-destructive"
                                      onClick={() =>
                                        setEntryTicketItems((prev) => prev.filter((x) => x.id !== item.id))
                                      }
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                ))}
                                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                                  <span className="text-[11px] text-muted-foreground mr-1">
                                    Total: <strong className="text-foreground">{formatINR(effectiveEntryTicketsCost)}</strong>
                                  </span>
                                  {Array.from(
                                    { length: Math.max(1, Number(maxMembers) - Number(minMembers) + 1) },
                                    (_, i) => Number(minMembers) + i
                                  ).map((n) => (
                                    <span
                                      key={n}
                                      className="px-2 py-0.5 rounded-full bg-[#005445]/10 text-[#005445] text-[10px] font-semibold"
                                    >
                                      {n} pax: {formatINR(Math.round(effectiveEntryTicketsCost / n))}/pax
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {miscActivities && (
                          <div className="space-y-2.5 rounded-xl border border-border bg-background p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <Switch
                                    checked={activitiesIncluded}
                                    onCheckedChange={setActivitiesIncluded}
                                  />
                                  <Label className="text-xs font-bold text-[#005445]">Miscellaneous — Activities</Label>
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                  Add included activity names (e.g. Kayaking, Jeep Safari) and their prices.
                                </p>
                              </div>
                              {activitiesIncluded && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs"
                                  onClick={() =>
                                    setActivityItems((prev) => [
                                      ...prev,
                                      { id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: "", price: "" },
                                    ])
                                  }
                                >
                                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Activity
                                </Button>
                              )}
                            </div>
                            {!activitiesIncluded ? (
                              <p className="text-xs text-muted-foreground italic">Activities toggled off for this trip.</p>
                            ) : activityItems.length === 0 ? (
                              <p className="text-xs text-muted-foreground italic">No activities added yet.</p>
                            ) : (
                              <div className="space-y-2">
                                {activityItems.map((item) => (
                                  <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                                    <Input
                                      className="col-span-7 h-9 text-xs"
                                      placeholder="Activity name (e.g. Kayaking / Jeep Safari)"
                                      value={item.name}
                                      onChange={(e) =>
                                        setActivityItems((prev) =>
                                          prev.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x))
                                        )
                                      }
                                    />
                                    <Input
                                      type="text"
                                      inputMode="numeric"
                                      className="col-span-4 h-9 text-xs"
                                      placeholder="Enter your activity price"
                                      value={item.price}
                                      onChange={(e) => {
                                        const digits = e.target.value.replace(/[^0-9]/g, "");
                                        setActivityItems((prev) =>
                                          prev.map((x) => (x.id === item.id ? { ...x, price: digits } : x))
                                        );
                                      }}
                                    />
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="col-span-1 h-8 w-8 text-destructive"
                                      onClick={() =>
                                        setActivityItems((prev) => prev.filter((x) => x.id !== item.id))
                                      }
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                ))}
                                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                                  <span className="text-[11px] text-muted-foreground mr-1">
                                    Total: <strong className="text-foreground">{formatINR(effectiveActivitiesCost)}</strong>
                                  </span>
                                  {Array.from(
                                    { length: Math.max(1, Number(maxMembers) - Number(minMembers) + 1) },
                                    (_, i) => Number(minMembers) + i
                                  ).map((n) => (
                                    <span
                                      key={n}
                                      className="px-2 py-0.5 rounded-full bg-[#005445]/10 text-[#005445] text-[10px] font-semibold"
                                    >
                                      {n} pax: {formatINR(Math.round(effectiveActivitiesCost / n))}/pax
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground pt-2 border-t border-border/60">
                        Miscellaneous options (Entry Tickets &amp; Activities) can be enabled in Troop Settings.
                      </p>
                    )}
                  </div>
                  )}

                  {/* ── STEP 4: PREVIEW ── */}
                  <div className={builderStep === 4 ? "space-y-4 pt-3 border-t border-border" : "hidden"}>
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      4. Preview &amp; Submit Proposal
                    </Label>

                    <div className="rounded-2xl border border-[#005445]/25 bg-card p-4 sm:p-5 space-y-5 text-xs">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-[#005445]">
                            {title.trim() || "Untitled Troop"}
                          </h3>
                          <Badge variant="outline" className="capitalize">
                            {tripScope.replace("_", " ")}
                          </Badge>
                          {womenOnly && <Badge className="bg-pink-600 text-white">Women Only</Badge>}
                          {groupPreference === "men" && <Badge className="bg-blue-600 text-white">Men Only</Badge>}
                        </div>
                        <p className="text-muted-foreground">
                          {originCity || "Bengaluru"} → {destination || "Destination"} · {departureDate || "—"} to{" "}
                          {returnDate || "—"} · {minMembers}–{maxMembers} members (
                          {flockType === "led" ? "Large Group" : "Small Group"})
                          {distanceKm ? ` · ${distanceKm} km` : ""}
                        </p>
                      </div>

                      {/* Basic Info Card */}
                      <div className="rounded-xl border p-4 space-y-4 bg-background">
                        <h4 className="text-sm font-bold text-[#005445]">Basic Info</h4>
                        <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
                          {description.trim() || "No description provided yet."}
                        </p>
                        <div className="border-t pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <span className="text-muted-foreground block">Route</span>
                            <span className="font-semibold">
                              {originCity || "Bengaluru"} → {destination || "Destination"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Troop Size &amp; Pax</span>
                            <span className="font-semibold">
                              {flockType === "led" ? "Large Group" : "Small Group"} ({minMembers}–{maxMembers} pax)
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Member Requirements</span>
                            <span className="font-semibold">
                              {groupPreference === "women"
                                ? "Women Only"
                                : groupPreference === "men"
                                ? "Men Only"
                                : "Open to All"}{" "}
                              · Age: {ageBand.trim() || "Any"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Visibility &amp; Transport</span>
                            <span className="font-semibold">
                              {flockVisibility === "private"
                                ? "Private (Invite & Members Only)"
                                : "Public (Visible on Discover)"}{" "}
                              · {tripDays}D{stayIncluded ? ` / ${stayNights}N` : ""} ·{" "}
                              {vehicleIncluded ? vehicleType : "Self-arrival"}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Itinerary Section */}
                      {(() => {
                        const shortOrigin = originCity.split(",")[0]?.trim() || "Bengaluru";
                        const shortDest = destination.split(",")[0]?.trim() || "Destination";
                        const previewDays =
                          itinerary.length > 0
                            ? itinerary.map((d) => {
                                const lines = (d.details || "")
                                  .split("\n")
                                  .map((l) => l.trim())
                                  .filter(Boolean);
                                return {
                                  day: d.day,
                                  title: d.title?.trim() || `${shortOrigin} → ${shortDest}`,
                                  steps:
                                    lines.length > 0
                                      ? lines.map((l, i) => {
                                          const sepIdx = l.indexOf(" | ");
                                          if (sepIdx !== -1) {
                                            return {
                                              time: l.slice(0, sepIdx).trim(),
                                              activity: l.slice(sepIdx + 3).trim(),
                                            };
                                          }
                                          return {
                                            time: i === 0 ? departureTime || "06:00 AM" : "Stop",
                                            activity: l,
                                          };
                                        })
                                      : [
                                          {
                                            time: departureTime || "06:00 AM",
                                            activity: `${shortOrigin} → ${shortDest}`,
                                          },
                                        ],
                                };
                              })
                            : Array.from({ length: Math.max(1, tripDays) }, (_, idx) => ({
                                day: idx + 1,
                                title:
                                  idx === 0
                                    ? `${shortOrigin} → ${shortDest}`
                                    : idx === tripDays - 1
                                    ? `${shortDest} → ${shortOrigin}`
                                    : `${shortDest} Sightseeing`,
                                steps:
                                  idx === 0
                                    ? [
                                        {
                                          time: departureTime || "06:00 AM",
                                          activity: `Pickup Point: ${shortOrigin}`,
                                        },
                                        {
                                          time: returnTime || "09:00 PM",
                                          activity: `Reach ${shortDest}`,
                                        },
                                      ]
                                    : idx === tripDays - 1
                                    ? [
                                        {
                                          time: returnTime || "09:00 PM",
                                          activity: `Drop at ${shortOrigin} (Circuit Closed)`,
                                        },
                                      ]
                                    : [{ time: "09:00 AM", activity: `${shortDest} sightseeing` }],
                              }));
                        const allExp = previewDays.every((_, i) => !!expandedDays[i]);

                        return (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-base font-bold text-[#005445]">Itinerary</h4>
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-full text-xs"
                                  onClick={() => {
                                    const next: Record<number, boolean> = {};
                                    previewDays.forEach((_, idx) => {
                                      next[idx] = !allExp;
                                    });
                                    setExpandedDays(next);
                                  }}
                                >
                                  {allExp ? "Collapse all" : "Expand all"}
                                </Button>
                                <div className="inline-flex rounded-full border p-0.5 bg-muted/40">
                                  <button
                                    type="button"
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
                                      itineraryViewMode === "detailed"
                                        ? "bg-[#005445] text-[#E5F76D]"
                                        : "text-muted-foreground"
                                    }`}
                                    onClick={() => setItineraryViewMode("detailed")}
                                  >
                                    Detailed
                                  </button>
                                  <button
                                    type="button"
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
                                      itineraryViewMode === "summary"
                                        ? "bg-[#005445] text-[#E5F76D]"
                                        : "text-muted-foreground"
                                    }`}
                                    onClick={() => setItineraryViewMode("summary")}
                                  >
                                    Summary
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="space-y-2">
                              {previewDays.map((d, idx) => {
                                const isOpen = !!expandedDays[idx];
                                return (
                                  <div key={d.day} className="rounded-xl border bg-background">
                                    <button
                                      type="button"
                                      className="w-full px-3.5 py-2.5 flex items-center justify-between text-left"
                                      onClick={() =>
                                        setExpandedDays((prev) => ({ ...prev, [idx]: !prev[idx] }))
                                      }
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <span className="px-2 py-0.5 rounded-full bg-[#005445] text-[#E5F76D] text-[10px] font-bold">
                                          DAY {d.day}
                                        </span>
                                        <span className="font-semibold text-sm text-[#005445]">{d.title}</span>
                                      </div>
                                      <span className="text-muted-foreground text-xs">
                                        {isOpen ? "▲" : "▼"}
                                      </span>
                                    </button>
                                    {isOpen && itineraryViewMode === "detailed" && (
                                      <div className="px-4 pb-4 pt-3 border-t">
                                        <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-emerald-200">
                                          {d.steps.map((step, sIdx) => (
                                            <div key={sIdx} className="relative flex items-start gap-3">
                                              <span className="absolute -left-6 top-1 h-3.5 w-3.5 rounded-full border-2 border-[#005445] bg-[#E5F76D]" />
                                              <span className="shrink-0 px-2 py-0.5 rounded bg-emerald-50 text-[#005445] font-mono font-semibold text-[11px] border border-emerald-200">
                                                {step.time}
                                              </span>
                                              <span className="pt-0.5 text-xs text-foreground">
                                                {step.activity}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Stay Details Card (only shown when Admin enables Stay) */}
                      {adminStayEnabled && (
                      <div className="rounded-xl border p-4 space-y-3 bg-background">
                        <h4 className="text-sm font-bold text-[#005445]">Stay Details</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <span className="text-muted-foreground block">Stay Included</span>
                            <span className="font-semibold">
                              {stayIncluded
                                ? `Yes (${stayNights} night${stayNights === 1 ? "" : "s"})`
                                : "No (Day / Local Trip)"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Property / Stay Type</span>
                            <span className="font-semibold">{stayIncluded ? stayType : "N/A"}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Occupancy</span>
                            <span className="font-semibold">{stayIncluded ? stayOccupancy : "N/A"}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Private Room</span>
                            <span className="font-semibold">
                              {stayIncluded && privateRoomEnabled
                                ? `Yes (+${formatINR(privateSupplement)})`
                                : "No"}
                            </span>
                          </div>
                        </div>
                      </div>
                      )}

                      {/* Budget Breakdown Card */}
                      <div className="rounded-xl border bg-background p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-bold text-[#005445] text-sm">
                            Budget Breakdown (Per-Person by Group Size)
                          </h4>
                          <span className="text-[11px] text-muted-foreground">
                            Scales as members join ({minMembers} to {maxMembers} pax)
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-2 text-[11px] font-semibold text-muted-foreground border-b pb-1.5">
                          <span>Component</span>
                          <span className="text-right">Total Cost</span>
                          <span className="text-right">At {minMembers} Pax</span>
                          <span className="text-right">At {maxMembers} Pax</span>
                        </div>
                        {vehicleIncluded && (
                          <div className="grid grid-cols-4 gap-2 text-xs">
                            <span className="font-medium">Cab / Vehicle</span>
                            <span className="text-right font-semibold">
                              {formatINR(effectiveVehicleCost)}
                            </span>
                            <span className="text-right">
                              {formatINR(Math.round(effectiveVehicleCost / Math.max(1, minMembers)))}/pax
                            </span>
                            <span className="text-right text-emerald-700 font-semibold">
                              {formatINR(Math.round(effectiveVehicleCost / Math.max(1, maxMembers)))}/pax
                            </span>
                          </div>
                        )}
                        {adminStayEnabled && stayIncluded && (
                          <div className="grid grid-cols-4 gap-2 text-xs">
                            <span className="font-medium">Stay</span>
                            <span className="text-right font-semibold">
                              {formatINR(effectiveStayCost)}
                            </span>
                            <span className="text-right">
                              {formatINR(Math.round(effectiveStayCost / Math.max(1, minMembers)))}/pax
                            </span>
                            <span className="text-right text-emerald-700 font-semibold">
                              {formatINR(Math.round(effectiveStayCost / Math.max(1, maxMembers)))}/pax
                            </span>
                          </div>
                        )}
                        {miscEntryTickets && effectiveEntryTicketsCost > 0 && (
                          <div className="grid grid-cols-4 gap-2 text-xs">
                            <span className="font-medium truncate">
                              Entry Tickets ({entryTicketItems.filter((x) => x.name.trim()).map((x) => x.name.trim()).join(", ") || "Misc"})
                            </span>
                            <span className="text-right font-semibold">{formatINR(effectiveEntryTicketsCost)}</span>
                            <span className="text-right">{formatINR(Math.round(effectiveEntryTicketsCost / Math.max(1, minMembers)))}/pax</span>
                            <span className="text-right text-emerald-700 font-semibold">{formatINR(Math.round(effectiveEntryTicketsCost / Math.max(1, maxMembers)))}/pax</span>
                          </div>
                        )}
                        {miscActivities && effectiveActivitiesCost > 0 && (
                          <div className="grid grid-cols-4 gap-2 text-xs">
                            <span className="font-medium truncate">
                              Activities ({activityItems.filter((x) => x.name.trim()).map((x) => x.name.trim()).join(", ") || "Misc"})
                            </span>
                            <span className="text-right font-semibold">{formatINR(effectiveActivitiesCost)}</span>
                            <span className="text-right">{formatINR(Math.round(effectiveActivitiesCost / Math.max(1, minMembers)))}/pax</span>
                            <span className="text-right text-emerald-700 font-semibold">{formatINR(Math.round(effectiveActivitiesCost / Math.max(1, maxMembers)))}/pax</span>
                          </div>
                        )}
                        <div className="grid grid-cols-4 gap-2 text-xs font-extrabold text-[#005445] border-t pt-2">
                          <span>Total Pool</span>
                          <span className="text-right">
                            {formatINR(effectiveVehicleCost + effectiveStayCost + effectiveMiscCost)}
                          </span>
                          <span className="text-right">
                            {formatINR(
                              Math.round(
                                (effectiveVehicleCost + effectiveStayCost + effectiveMiscCost) / Math.max(1, minMembers)
                              )
                            )}
                            /pax
                          </span>
                          <span className="text-right">
                            {formatINR(
                              Math.round(
                                (effectiveVehicleCost + effectiveStayCost + effectiveMiscCost) / Math.max(1, maxMembers)
                              )
                            )}
                            /pax
                          </span>
                        </div>
                        <div className="pt-2 border-t border-border/60 space-y-1.5">
                          <span className="text-[11px] font-semibold text-muted-foreground block">
                            Equal Split by Joined Group Size (Total Pool ÷ Members)
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {Array.from(
                              { length: Math.max(1, Number(maxMembers) - Number(minMembers) + 1) },
                              (_, i) => Number(minMembers) + i
                            ).map((n) => (
                              <div
                                key={n}
                                className="rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-[11px]"
                              >
                                <span className="text-muted-foreground">{n} Members: </span>
                                <strong className="text-[#005445]">
                                  {formatINR(Math.round((effectiveVehicleCost + effectiveStayCost + effectiveMiscCost) / n))}/pax
                                </strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Dynamic Pricing Note Box */}
                      <div className="rounded-xl border border-[#005445]/25 bg-[#005445]/5 p-3.5 flex items-start gap-2.5 text-xs">
                        <AlertCircle className="h-4 w-4 text-[#005445] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold text-[#005445]">Note: </span>
                          <span className="text-muted-foreground">
                            As the number of persons increases in this troop, the per-person price changes dynamically — more members joining lowers the cost per person.
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs">Notes for Xplorwing Team (optional)</Label>
                        <Input
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Preferred stay style, pace, or special requests"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Step Navigation */}
                  <div className="flex flex-wrap items-center justify-end gap-4 pt-2">
                    <div className="flex items-center gap-2">
                      {builderStep > 1 && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            setBuilderStep((s) =>
                              !adminStayEnabled && s === 4 ? 2 : Math.max(1, s - 1)
                            )
                          }
                        >
                          Previous
                        </Button>
                      )}
                      {builderStep < 4 ? (
                        <Button
                          key="next-step-btn"
                          type="button"
                          className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                          onClick={() =>
                            setBuilderStep((s) =>
                              !adminStayEnabled && s === 2 ? 4 : Math.min(4, s + 1)
                            )
                          }
                        >
                          Next Step
                        </Button>
                      ) : (
                        <Button
                          key="submit-flock-btn"
                          type="button"
                          disabled={submitting}
                          onClick={(e) => void handleSubmit(e)}
                          className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                        >
                          {submitting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                          {editFlockId ? "Save Troop Changes" : "Submit Troop Proposal"}
                        </Button>
                      )}
                    </div>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* User's Submitted Proposals */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">My Proposals ({proposals.length})</CardTitle>
                <CardDescription className="text-xs">
                  Track Xplorwing review &amp; pricing approval status.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin mx-auto" />
                ) : proposals.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    No proposals submitted yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {proposals.map((p) => (
                      <div key={p.id} className="p-3 rounded-xl border border-border space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold">{p.title}</span>
                          <Badge variant="outline" className="capitalize shrink-0">
                            {p.status.replace("_", " ")}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground">
                          {p.origin_city} → {p.destination} · {p.departure_date}
                        </p>
                        {p.admin_notes && (
                          <p className="text-[11px] bg-muted p-2 rounded-md">{p.admin_notes}</p>
                        )}
                        {p.created_flock_id && (
                          <Button asChild size="sm" variant="link" className="h-auto p-0 text-[#005445]">
                            <Link to={`/troops/${p.created_flock_id}`}>Open Live Troop →</Link>
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      <Footer />

      {user && (
        <WingPassModal
          open={wingPassOpen}
          onOpenChange={setWingPassOpen}
          userId={user.id}
          existingPass={wingPass}
          defaultName={profile?.full_name || ""}
          defaultPhone={profile?.phone || ""}
          onSubmitted={(saved) => setWingPass(saved)}
        />
      )}
    </div>
  );
}
