import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { TimePickerPopover } from "@/components/ui/time-picker";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import {
  CabFareSettings,
  DEFAULT_CAB_FARE_SETTINGS,
  OutstationCabCategory,
  calculateCabPlatformFee,
  calculateOutstationFare,
  fetchCabFareSettings,
  olaRouteDistance,
} from "@/lib/olaMaps";
import {
  AlertCircle,
  BedDouble,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { slugifyTitle } from "@/lib/package-helpers";
import {
  DEFAULT_ORDER_NUMBER_CONFIG,
  OrderNumberConfig,
  fetchOrderNumberConfig,
  formatOrderNumber,
} from "@/lib/orderNumber";
import { uploadImage } from "@/lib/r2-upload";
import {
  computeOrganizerFee,
  DEFAULT_FLOCK_SETTINGS,
  fetchFlockSettings,
  flockDb,
  formatINR,
  isFlockSchemaMissing,
  saveFlockSettings,
  type CreatorRewardMode,
  type FlockMemberRecord,
  type FlockOrganizerLock,
  type FlockOrganizerProfile,
  type FlockPayout,
  type FlockProposal,
  type FlockRecord,
  type FlockSettings,
  type FlockStaySource,
  type FlockTripScope,
  type FlockType,
  type FlockVehicleSource,
  type FlockWingPass,
  type OrganizerFeeMode,
  type TierDropRefundMode,
} from "@/lib/flock";
import {
  computeAutoStayCost,
  computeAutoVehicleCost,
  computeStayNights,
  computeTripDays,
  fetchFlockBackendCatalog,
  PREDEFINED_CAB_SERVICES,
  type FlockBackendCatalog,
} from "@/lib/flockCatalog";

const PUBLIC_PREVIEW_LINKS = [
  { label: "Flocks Hub", path: "/flocks" },
  { label: "Propose Flock", path: "/flocks/propose" },
  { label: "Organizer Portal", path: "/organizer/flocks" },
  { label: "Flock Terms", path: "/flocks/terms" },
];

export default function AdminFlocks() {
  const [settings, setSettings] = useState<FlockSettings>(DEFAULT_FLOCK_SETTINGS);
  const [catalog, setCatalog] = useState<FlockBackendCatalog>({
    cities: [
      { slug: "hyderabad", name: "Hyderabad" },
      { slug: "bangalore", name: "Bangalore" },
    ],
    cars: [],
    fleetVehicles: [],
    stays: [],
  });
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  const [flocks, setFlocks] = useState<FlockRecord[]>([]);
  const [proposals, setProposals] = useState<FlockProposal[]>([]);
  const [wingPasses, setWingPasses] = useState<FlockWingPass[]>([]);
  const [organizers, setOrganizers] = useState<FlockOrganizerProfile[]>([]);
  const [locks, setLocks] = useState<FlockOrganizerLock[]>([]);
  const [members, setMembers] = useState<FlockMemberRecord[]>([]);
  const [payouts, setPayouts] = useState<FlockPayout[]>([]);

  // ── Advanced Create Flock Form State ──
  const [title, setTitle] = useState("");
  const [tripScope, setTripScope] = useState<FlockTripScope>("outstation");
  const [originCity, setOriginCity] = useState("Hyderabad");
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number } | null>({
    lat: 17.385,
    lng: 78.4867,
  });
  const [destination, setDestination] = useState("");
  const [destinationCoords, setDestinationCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [stops, setStops] = useState<Array<{ id: string; text: string; data: LocationData | null }>>([]);
  const [distanceKm, setDistanceKm] = useState<string>("");
  const [cabFareSettings, setCabFareSettings] = useState<CabFareSettings>(DEFAULT_CAB_FARE_SETTINGS);
  const [orderConfig, setOrderConfig] = useState<OrderNumberConfig>(DEFAULT_ORDER_NUMBER_CONFIG);

  useEffect(() => {
    fetchOrderNumberConfig(true).then(setOrderConfig).catch(() => {});
  }, []);
  const [flockType, setFlockType] = useState<FlockType>("small");
  const [departureDate, setDepartureDate] = useState("");
  const [departureTime, setDepartureTime] = useState("06:00 AM");
  const [returnDate, setReturnDate] = useState("");
  const [returnTime, setReturnTime] = useState("09:00 PM");
  const [minMembers, setMinMembers] = useState(3);
  const [maxMembers, setMaxMembers] = useState(8);

  // Vehicle (optional, connected to backend services)
  const [vehicleIncluded, setVehicleIncluded] = useState(true);
  const [vehicleSource, setVehicleSource] = useState<FlockVehicleSource>("predefined_cab");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("outstation-suv");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [vehicleRateMode, setVehicleRateMode] = useState<"outstation_route" | "local_package" | "per_day" | "fixed">("per_day");
  const [vehicleBaseRate, setVehicleBaseRate] = useState<number>(6000);
  const [vehicleType, setVehicleType] = useState("Xplorwing Outstation SUV (Innova Crysta)");
  const [vehicleCost, setVehicleCost] = useState<number>(6000);

  // Stay & Private Room (both optional, connected to stays/hotels/resorts)
  const [stayIncluded, setStayIncluded] = useState(true);
  const [staySource, setStaySource] = useState<FlockStaySource>("stay_listing");
  const [selectedStayKey, setSelectedStayKey] = useState<string>("");
  const [stayListingId, setStayListingId] = useState<string | null>(null);
  const [stayType, setStayType] = useState("Homestay / Boutique Stay");
  const [stayOccupancy, setStayOccupancy] = useState("Shared occupancy (twin/triple)");
  const [stayCost, setStayCost] = useState<number>(0);
  const [privateRoomEnabled, setPrivateRoomEnabled] = useState(false);
  const [privateSupplement, setPrivateSupplement] = useState(1500);

  // Fees, Restrictions, Media, Itinerary
  const [platformFee, setPlatformFee] = useState(1500);
  const [womenOnly, setWomenOnly] = useState(false);
  const [ageBand, setAgeBand] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [description, setDescription] = useState("");
  const [inclusionsText, setInclusionsText] = useState(
    "Verified Xplorwing vehicle & driver\nShared stay accommodation"
  );
  const [exclusionsText, setExclusionsText] = useState(
    "Food & meals\nEntry tickets & activities\nPersonal expenses"
  );
  const [itinerary, setItinerary] = useState<Array<{ day: number; title: string; details: string }>>([]);

  const [linkedProposalId, setLinkedProposalId] = useState<string | null>(null);
  const [linkedCreatorId, setLinkedCreatorId] = useState<string | null>(null);
  const [creatingFlock, setCreatingFlock] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverRef = useRef<HTMLInputElement>(null);

  const [savingSettings, setSavingSettings] = useState(false);
  const [processingDeadlines, setProcessingDeadlines] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, catalogRes] = await Promise.all([
        fetchFlockSettings(),
        fetchFlockBackendCatalog(),
      ]);
      setSettings(settingsRes.settings);
      setCatalog(catalogRes);
      if (catalogRes.cities.length > 0 && !originCity) {
        setOriginCity(catalogRes.cities[0].name);
      }

      if (settingsRes.schemaMissing) {
        setSchemaMissing(true);
        setLoading(false);
        return;
      }

      const [flRes, prRes, wpRes, orgRes, lkRes, memRes, payRes] = await Promise.all([
        flockDb.from<FlockRecord[]>("flocks").select("*").order("created_at", { ascending: false }),
        flockDb.from<FlockProposal[]>("flock_proposals").select("*").order("created_at", { ascending: false }),
        flockDb.from<FlockWingPass[]>("flock_wing_pass").select("*").order("created_at", { ascending: false }),
        flockDb.from<FlockOrganizerProfile[]>("flock_organizers").select("*").order("created_at", { ascending: false }),
        flockDb.from<FlockOrganizerLock[]>("flock_organizer_locks").select("*").order("requested_at", { ascending: false }),
        flockDb.from<FlockMemberRecord[]>("flock_members").select("*").order("created_at", { ascending: false }),
        flockDb.from<FlockPayout[]>("flock_payouts").select("*").order("created_at", { ascending: false }),
      ]);

      if (isFlockSchemaMissing(flRes.error)) {
        setSchemaMissing(true);
        return;
      }

      setSchemaMissing(false);
      setFlocks(flRes.data ?? []);
      setProposals(prRes.data ?? []);
      setWingPasses(wpRes.data ?? []);
      setOrganizers(orgRes.data ?? []);
      setLocks(lkRes.data ?? []);
      setMembers(memRes.data ?? []);
      setPayouts(payRes.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [originCity]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const tripDays = computeTripDays(departureDate, returnDate);
  const stayNights = computeStayNights(departureDate, returnDate);

  useEffect(() => {
    fetchCabFareSettings().then(setCabFareSettings);
  }, []);

  // Automatically calculate road distance via Ola Maps whenever origin, stops & destination coordinates are selected
  useEffect(() => {
    if (!originCoords || !destinationCoords) return;
    let active = true;
    const waypoints =
      tripScope === "outstation"
        ? stops
            .map((s) => s.data)
            .filter((d): d is LocationData => Boolean(d))
            .map((d) => ({ lat: d.lat, lng: d.lng }))
        : [];
    olaRouteDistance(originCoords, destinationCoords, waypoints)
      .then((res) => {
        if (active && res.distanceKm > 0) {
          setDistanceKm(String(Math.round(res.distanceKm)));
        }
      })
      .catch(() => {
        // Admin can still override manually
      });
    return () => {
      active = false;
    };
  }, [originCoords, destinationCoords, stops, tripScope]);

  // Recalculate vehicle cost automatically when tripDays, distanceKm, or rate changes
  useEffect(() => {
    if (!vehicleIncluded) {
      setVehicleCost(0);
      return;
    }

    const numericDist = Number(distanceKm || 0);
    if (vehicleSource === "predefined_cab" && tripScope === "outstation" && numericDist > 0) {
      const categoryMap: Record<string, OutstationCabCategory> = {
        "outstation-sedan": "Sedan",
        "outstation-muv": "MUV",
        "outstation-suv": "SUV",
        "tempo-12": "Tempo Traveller",
        "tempo-17": "Tempo Traveller",
        urbania: "Urbania",
      };
      const cat = categoryMap[selectedPresetId];
      if (cat) {
        const quote = calculateOutstationFare({
          oneWayDistanceKm: numericDist,
          tripType: "round_trip",
          days: tripDays,
          category: cat,
          settings: cabFareSettings,
        });
        setVehicleCost(quote.totalFare);
        return;
      }
    }

    if (vehicleSource !== "custom" && vehicleBaseRate > 0) {
      setVehicleCost(computeAutoVehicleCost(vehicleRateMode, vehicleBaseRate, tripDays));
    }
  }, [
    vehicleIncluded,
    vehicleSource,
    vehicleRateMode,
    vehicleBaseRate,
    tripDays,
    tripScope,
    distanceKm,
    selectedPresetId,
    cabFareSettings,
  ]);

  // Apply scope defaults cleanly
  const handleTripScopeChange = (nextScope: FlockTripScope) => {
    setTripScope(nextScope);
    if (nextScope === "local" || nextScope === "day_trip") {
      setStayIncluded(false);
      setStaySource("none");
      setStayListingId(null);
      setSelectedStayKey("");
      setStayCost(0);
      setPrivateRoomEnabled(false);
      setPrivateSupplement(0);
      if (departureDate) setReturnDate(departureDate);
      setInclusionsText("Verified Xplorwing vehicle & driver");
    } else {
      setStayIncluded(true);
      setStaySource("stay_listing");
      setInclusionsText("Verified Xplorwing vehicle & driver\nShared stay accommodation");
    }
  };

  // Handle Predefined Cab selection
  const handleSelectPredefinedCab = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = PREDEFINED_CAB_SERVICES.find((p) => p.id === presetId);
    if (!preset) return;
    setVehicleSource("predefined_cab");
    setSelectedVehicleId("");
    setVehicleType(preset.vehicleType);
    setVehicleRateMode(preset.rateMode);
    setVehicleBaseRate(preset.baseRate);
    setVehicleCost(computeAutoVehicleCost(preset.rateMode, preset.baseRate, tripDays));
    setMinMembers(preset.suggestedMin);
    setMaxMembers(preset.suggestedMax);
    if (preset.suggestedMax >= 15) setFlockType("led");
    else setFlockType("small");
  };

  // Handle Car Rental DB selection
  const handleSelectCarListing = (carId: string) => {
    setSelectedVehicleId(carId);
    const car = catalog.cars.find((c) => c.id === carId);
    if (!car) return;
    setVehicleSource("car_listing");
    setVehicleType(`${car.title} (${car.vehicle_type || "Car"})`);
    setVehicleRateMode("per_day");
    setVehicleBaseRate(Number(car.price_per_day || 0));
    setVehicleCost(computeAutoVehicleCost("per_day", Number(car.price_per_day || 0), tripDays));
    if (car.seating_capacity && car.seating_capacity >= 3) {
      setMaxMembers(car.seating_capacity);
    }
  };

  // Handle Hub Fleet DB selection
  const handleSelectFleetVehicle = (vehId: string) => {
    setSelectedVehicleId(vehId);
    const v = catalog.fleetVehicles.find((item) => item.id === vehId);
    if (!v) return;
    setVehicleSource("fleet_vehicle");
    const label = [v.vehicle_brand, v.vehicle_model, v.vehicle_type].filter(Boolean).join(" ");
    setVehicleType(`${label} (${v.vehicle_number})`);
    if (v.seating_capacity && v.seating_capacity >= 3) {
      setMaxMembers(v.seating_capacity);
      if (v.seating_capacity >= 15) setFlockType("led");
    }
  };

  // Handle Stay / Hotel / Resort DB selection
  const handleSelectStayListing = (compositeKey: string) => {
    setSelectedStayKey(compositeKey);
    const [src, id] = compositeKey.split(":");
    const listing = catalog.stays.find((s) => s.source === src && s.id === id);
    if (!listing) return;
    setStaySource(listing.source);
    setStayListingId(listing.id);
    setStayType(`${listing.title} (${listing.location})`);
    const autoCost = computeAutoStayCost(
      Number(listing.price_per_night || 0),
      stayNights,
      maxMembers,
      listing.max_guests
    );
    setStayCost(autoCost);
    if (!coverImage && listing.images && listing.images.length > 0) {
      setCoverImage(listing.images[0]);
    }
  };

  const effectiveVehicleCost = vehicleIncluded ? Number(vehicleCost) || 0 : 0;
  const effectiveStayCost = stayIncluded ? Number(stayCost) || 0 : 0;
  const basePoolContribution = effectiveVehicleCost + effectiveStayCost + (Number(platformFee) || 0);
  const calculatedOrganizerCost =
    flockType === "led"
      ? computeOrganizerFee(settings, basePoolContribution, Number(maxMembers))
      : 0;
  const totalPool = basePoolContribution + calculatedOrganizerCost;
  const maxPerPerson = Math.round(totalPool / Math.max(1, Number(minMembers)));
  const minPerPerson = Math.round(totalPool / Math.max(1, Number(maxMembers)));

  const handleCoverUpload = async (file: File) => {
    setUploadingCover(true);
    try {
      const { publicUrl } = await uploadImage(file, "listings");
      setCoverImage(publicUrl);
      toast.success("Cover image uploaded");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingCover(false);
    }
  };

  const copyUrl = async (path: string) => {
    const full = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(full);
      toast.success(`Copied: ${full}`);
    } catch {
      toast.info(full);
    }
  };

  const handleCreateFlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !destination.trim() || !departureDate || !returnDate) {
      toast.error("Please fill all required Flock fields.");
      return;
    }

    setCreatingFlock(true);
    try {
      const depDate = new Date(departureDate);
      const cutoffDate = new Date(depDate);
      cutoffDate.setDate(cutoffDate.getDate() - settings.cutoff_days_before_departure);

      const slug = `${slugifyTitle(title)}-${Date.now().toString(36).slice(-4)}`;
      const inclusionsArr = inclusionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const exclusionsArr = exclusionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const { data: inserted, error } = await flockDb
        .from("flocks")
        .insert({
          slug,
          title: title.trim(),
          trip_scope: tripScope,
          origin_city: originCity.trim(),
          destination: destination.trim(),
          distance_km: distanceKm ? Number(distanceKm) : null,
          flock_type: flockType,
          status: "forming",
          departure_date: departureDate,
          departure_time: departureTime || "06:00",
          return_date: returnDate,
          return_time: returnTime || "21:00",
          cutoff_at: cutoffDate.toISOString(),
          min_members: Number(minMembers),
          max_members: Number(maxMembers),
          age_band_restriction: ageBand.trim() || null,
          women_only: womenOnly,
          vehicle_included: vehicleIncluded,
          vehicle_source: vehicleIncluded ? vehicleSource : "none",
          vehicle_id: vehicleIncluded && selectedVehicleId ? selectedVehicleId : null,
          vehicle_rate_mode: vehicleRateMode,
          vehicle_base_rate: Number(vehicleBaseRate) || 0,
          vehicle_type: vehicleIncluded ? vehicleType.trim() : "Not included (self-arrival)",
          stay_included: stayIncluded,
          stay_source: stayIncluded ? staySource : "none",
          stay_listing_id: stayIncluded ? stayListingId : null,
          stay_type: stayIncluded ? stayType.trim() : "No stay required",
          stay_occupancy: stayIncluded ? stayOccupancy.trim() : "Day / Local trip",
          private_room_enabled: stayIncluded && privateRoomEnabled,
          private_room_supplement:
            stayIncluded && privateRoomEnabled ? Number(privateSupplement) || 0 : 0,
          vehicle_cost: effectiveVehicleCost,
          stay_cost: effectiveStayCost,
          platform_fee: Number(platformFee) || 0,
          organizer_cost: calculatedOrganizerCost,
          per_person_max_price: maxPerPerson,
          current_per_person_price: maxPerPerson,
          inclusions: inclusionsArr,
          exclusions: exclusionsArr,
          itinerary,
          cover_image: coverImage.trim() || null,
          description: description.trim() || null,
          proposal_id: linkedProposalId,
          creator_user_id: linkedCreatorId,
        })
        .select("id")
        .single<{ id: string }>();

      if (error || !inserted) throw new Error(error?.message || "Failed to create Flock");

      if (linkedProposalId) {
        await flockDb
          .from("flock_proposals")
          .update({
            status: "approved",
            created_flock_id: inserted.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", linkedProposalId);
      }

      toast.success("Flock published! Use the Preview link to inspect the live page.");
      setTitle("");
      setDestination("");
      setDescription("");
      setItinerary([]);
      setLinkedProposalId(null);
      setLinkedCreatorId(null);
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not create Flock");
    } finally {
      setCreatingFlock(false);
    }
  };

  const prefillFromProposal = (p: FlockProposal) => {
    setLinkedProposalId(p.id);
    setLinkedCreatorId(p.creator_user_id);
    setTitle(p.title);
    setOriginCity(p.origin_city);
    setDestination(p.destination);
    setDepartureDate(p.departure_date);
    setReturnDate(p.return_date);
    const sameDay = p.departure_date === p.return_date;
    setTripScope(sameDay ? "day_trip" : "outstation");
    setStayIncluded(!sameDay);
    setFlockType(p.flock_type);
    setMinMembers(p.flock_type === "led" ? settings.led_flock_min : settings.small_flock_min);
    setMaxMembers(Math.max(p.preferred_group_size, p.flock_type === "led" ? settings.led_flock_min : settings.small_flock_min));
    setWomenOnly(p.women_only);
    setAgeBand(p.age_band_restriction ?? "");
    setDescription(p.itinerary_idea);
    toast.info("Proposal loaded into the Flock Builder.");
  };

  const handleRejectProposal = async (id: string) => {
    const reason = window.prompt("Rejection note for Creator:");
    if (reason === null) return;
    await flockDb
      .from("flock_proposals")
      .update({
        status: "rejected",
        admin_notes: reason.trim() || "Rejected by Admin",
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);
    toast.success("Proposal rejected");
    void loadAll();
  };

  const handleWingPassDecision = async (userId: string, status: "verified" | "rejected") => {
    const reason = status === "rejected" ? window.prompt("Rejection reason:") ?? "Incomplete ID" : null;
    await flockDb
      .from("flock_wing_pass")
      .update({
        verification_status: status,
        rejection_reason: reason,
        verified_at: status === "verified" ? new Date().toISOString() : null,
      })
      .eq("user_id", userId);
    toast.success(`Wing Pass marked ${status}`);
    void loadAll();
  };

  const handleOrganizerStatus = async (userId: string, status: FlockOrganizerProfile["onboarding_status"]) => {
    await flockDb
      .from("flock_organizers")
      .update({ onboarding_status: status, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    toast.success(`Organizer marked ${status}`);
    void loadAll();
  };

  const handleLockDecision = async (lock: FlockOrganizerLock, approve: boolean) => {
    await flockDb
      .from("flock_organizer_locks")
      .update({
        status: approve ? "approved" : "rejected",
        decided_at: new Date().toISOString(),
      })
      .eq("id", lock.id);

    if (approve) {
      await flockDb
        .from("flocks")
        .update({
          organizer_id: lock.organizer_user_id,
          organizer_lock_status: "locked",
          organizer_locked_at: new Date().toISOString(),
        })
        .eq("id", lock.flock_id);
    }
    toast.success(approve ? "Organizer locked onto Flock" : "Lock rejected");
    void loadAll();
  };

  const handleCompleteFlock = async (flock: FlockRecord) => {
    await flockDb
      .from("flocks")
      .update({ status: "completed", updated_at: new Date().toISOString() })
      .eq("id", flock.id);

    await flockDb.rpc("issue_creator_flock_reward", {
      p_flock_id: flock.id,
      p_stage: "complete",
    });

    if (flock.flock_type === "led" && flock.organizer_id) {
      const paidMembers = members.filter((m) => m.flock_id === flock.id && m.status === "paid");
      const eligible = paidMembers.reduce((sum, m) => sum + Number(m.final_share_amount || m.amount_paid), 0);
      const payoutAmount = computeOrganizerFee(settings, eligible, paidMembers.length);
      const due = new Date();
      due.setDate(due.getDate() + settings.organizer_settlement_days);

      await flockDb.from("flock_payouts").upsert({
        flock_id: flock.id,
        organizer_user_id: flock.organizer_id,
        eligible_trip_contribution: eligible,
        fee_mode: settings.organizer_fee_mode,
        fee_rate_pct: settings.organizer_fee_pct,
        payout_amount: payoutAmount,
        status: "pending",
        settlement_due_at: due.toISOString(),
      });
    }

    toast.success("Flock marked completed! Completion rewards & settlement generated.");
    void loadAll();
  };

  const handleExtendCutoff = async (flock: FlockRecord) => {
    if (flock.cutoff_extended) {
      toast.info("Cutoff was already extended once.");
      return;
    }
    const nextCutoff = new Date(flock.cutoff_at);
    nextCutoff.setDate(nextCutoff.getDate() + 3);
    await flockDb
      .from("flocks")
      .update({ cutoff_at: nextCutoff.toISOString(), cutoff_extended: true })
      .eq("id", flock.id);
    toast.success("Cutoff extended once by 3 days.");
    void loadAll();
  };

  const handleCancelFlock = async (flock: FlockRecord) => {
    if (!window.confirm(`Cancel "${flock.title}" and queue 100% refunds for any paid members?`)) return;
    await flockDb
      .from("flocks")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", flock.id);

    const flockPaid = members.filter((m) => m.flock_id === flock.id && m.status === "paid");
    for (const m of flockPaid) {
      await flockDb
        .from("flock_members")
        .update({
          status: "cancelled",
          cancelled_at: new Date().toISOString(),
          cancellation_reason: "Flock cancelled by Xplorwing Admin",
          cancellation_refund_amount: m.amount_paid,
          cancellation_refund_status: m.amount_paid > 0 ? "pending" : "none",
        })
        .eq("id", m.id);
    }
    toast.success("Flock cancelled and refunds queued.");
    void loadAll();
  };

  const handleRunDeadlines = async () => {
    setProcessingDeadlines(true);
    try {
      const { data, error } = await flockDb.rpc<{
        expired_members: number;
        confirmed_flocks: number;
        cancelled_flocks: number;
      }>("process_flock_deadlines");
      if (error) throw new Error(error.message || "Failed");
      toast.success(
        `Deadlines processed: ${data?.expired_members ?? 0} expired, ${data?.confirmed_flocks ?? 0} confirmed, ${data?.cancelled_flocks ?? 0} cancelled.`
      );
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error processing deadlines");
    } finally {
      setProcessingDeadlines(false);
    }
  };

  const handleProcessRefund = async (memberId: string, refundType: "tier_drop" | "cancellation") => {
    const { data, error } = await supabase.functions.invoke("flock-payment", {
      body: { action: "process-refund", memberId, refundType },
    });
    if (error || !data?.success) {
      toast.error(error?.message || data?.error || "Refund failed");
      return;
    }
    toast.success(`Refund of ${formatINR(data.amount)} processed (${data.method})`);
    void loadAll();
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await saveFlockSettings(settings);
      toast.success("Flock settings saved!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const pendingRefundMembers = members.filter(
    (m) => m.tier_drop_refund_status === "pending" || m.cancellation_refund_status === "pending"
  );

  return (
    <div className="space-y-6">
      {/* Header + Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-[#005445]" /> Flock Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Connected to Vehicles, Car Rentals, Stays, Hotels, Resorts &amp; Service Cities.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/package-bookings">Experience Bookings</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/cab-packages">Cab Packages &amp; Rates</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/gst">GST &amp; Order Prefixes</Link>
          </Button>
          <Button variant="outline" size="sm" onClick={handleRunDeadlines} disabled={processingDeadlines || schemaMissing}>
            {processingDeadlines ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Clock className="h-4 w-4 mr-1.5" />}
            Run 48h &amp; Cutoff Check
          </Button>
          <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Admin Preview URL Bar */}
      <Card className="border-dashed border-[#005445]/40 bg-[#005445]/5">
        <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-bold text-[#005445]">Flock Module URL Previews (Hidden from Public Header)</p>
            <p className="text-muted-foreground">
              Open or copy direct preview URLs while testing before enabling in the public navbar.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PUBLIC_PREVIEW_LINKS.map((item) => (
              <div key={item.path} className="inline-flex items-center rounded-lg border border-border bg-background overflow-hidden">
                <Link
                  to={item.path}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium hover:bg-muted transition-colors"
                >
                  {item.label}
                  <ExternalLink className="h-3 w-3 text-[#005445]" />
                </Link>
                <button
                  type="button"
                  onClick={() => copyUrl(item.path)}
                  className="px-2 py-1.5 border-l border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                  title={`Copy ${item.path}`}
                >
                  <Copy className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {schemaMissing && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Flock Migration Required</AlertTitle>
          <AlertDescription className="text-xs space-y-1">
            <p>
              Run <code className="bg-muted px-1 py-0.5 rounded">supabase/migrations/20261208000000_flock_system.sql</code> and{" "}
              <code className="bg-muted px-1 py-0.5 rounded">supabase/migrations/20261208000001_flock_advanced_backend.sql</code> in Supabase SQL Editor.
            </p>
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="flocks" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="flocks">Flocks Builder ({flocks.length})</TabsTrigger>
          <TabsTrigger value="proposals">Proposals ({proposals.filter((p) => p.status === "submitted").length} new)</TabsTrigger>
          <TabsTrigger value="verification">Wing Pass &amp; Organizers</TabsTrigger>
          <TabsTrigger value="refunds">Refunds &amp; Payouts ({pendingRefundMembers.length})</TabsTrigger>
          <TabsTrigger value="settings">
            <Settings2 className="h-3.5 w-3.5 mr-1.5" /> Flock Settings
          </TabsTrigger>
        </TabsList>

        {/* ── TAB 1: ADVANCED FLOCK BUILDER & LIST ────────────────────────── */}
        <TabsContent value="flocks" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {linkedProposalId ? "Approve Proposal as Live Flock" : "Create New Flock (Backend Connected)"}
              </CardTitle>
              <CardDescription className="text-xs">
                Select predefined Xplorwing cabs/vehicles or stay listings to auto-calculate costs, or toggle stays/private rooms off for local/day trips.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateFlock} className="space-y-6">
                {/* 1. Basics & Trip Scope */}
                <div className="space-y-3">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    1. Trip Scope &amp; Route
                  </Label>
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
                          <SelectItem value="day_trip">Same-Day Excursion</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Flock Title *</Label>
                      <Input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={tripScope === "local" ? "e.g. Shop Foundation Local Visit" : "e.g. Weekend Coorg Escape"}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Distance (km, optional)</Label>
                      <Input
                        type="number"
                        min={0}
                        value={distanceKm}
                        onChange={(e) => setDistanceKm(e.target.value)}
                        placeholder="e.g. 580"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <LocationAutocomplete
                      label="Origin Location *"
                      value={originCity}
                      onQueryChange={setOriginCity}
                      onChange={(loc: LocationData) => {
                        setOriginCity(loc.address);
                        setOriginCoords({ lat: loc.lat, lng: loc.lng });
                      }}
                      showMap={false}
                      placeholder="Search origin city or pickup hub..."
                    />
                    <LocationAutocomplete
                      label="Destination / Venue *"
                      value={destination}
                      onQueryChange={setDestination}
                      onChange={(loc: LocationData) => {
                        setDestination(loc.address);
                        setDestinationCoords({ lat: loc.lat, lng: loc.lng });
                      }}
                      showMap={false}
                      placeholder="e.g. Coorg / Banjara Hills"
                    />
                    <div className="space-y-1">
                      <Label className="text-xs">Flock Format</Label>
                      <Select
                        value={flockType}
                        onValueChange={(v) => {
                          const t = v as FlockType;
                          setFlockType(t);
                          setMinMembers(t === "led" ? settings.led_flock_min : settings.small_flock_min);
                          setMaxMembers(t === "led" ? settings.led_flock_max : settings.small_flock_max);
                        }}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="small">Small Flock (3–8, driver)</SelectItem>
                          <SelectItem value="led">Led Flock (15–25+, organizer)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Min Pax</Label>
                        <Input type="number" min={2} value={minMembers} onChange={(e) => setMinMembers(Number(e.target.value))} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Max Pax</Label>
                        <Input type="number" min={2} value={maxMembers} onChange={(e) => setMaxMembers(Number(e.target.value))} />
                      </div>
                    </div>
                  </div>

                  {tripScope === "outstation" && (
                    <div className="space-y-2 rounded-xl border border-dashed border-[#005445]/25 p-3 bg-muted/20">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#005445]">
                          Outstation Stops In Between ({stops.length}/5)
                        </span>
                        {stops.length < 5 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() =>
                              setStops((prev) => [
                                ...prev,
                                { id: `flock-stop-${Date.now()}-${prev.length}`, text: "", data: null },
                              ])
                            }
                          >
                            <Plus className="h-3 w-3 mr-1" /> Add Stop In Between
                          </Button>
                        )}
                      </div>
                      {stops.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {stops.map((stop, idx) => (
                            <div key={stop.id} className="flex items-end gap-1.5">
                              <div className="flex-1 min-w-0">
                                <LocationAutocomplete
                                  label={`Stop ${idx + 1}`}
                                  value={stop.text}
                                  placeholder={`Stopover location ${idx + 1}...`}
                                  showMap={false}
                                  onQueryChange={(text) =>
                                    setStops((prev) =>
                                      prev.map((s) => (s.id === stop.id ? { ...s, text } : s))
                                    )
                                  }
                                  onChange={(loc: LocationData) =>
                                    setStops((prev) =>
                                      prev.map((s) =>
                                        s.id === stop.id ? { ...s, text: loc.address, data: loc } : s
                                      )
                                    )
                                  }
                                />
                              </div>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-10 w-10 shrink-0 text-muted-foreground hover:text-destructive"
                                onClick={() => setStops((prev) => prev.filter((s) => s.id !== stop.id))}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Departure & Return Date + Time */}
                <div className="space-y-3 pt-3 border-t border-border">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      2. Schedule (Date &amp; Time)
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
                          if (!returnDate || tripScope !== "outstation" || returnDate < val) {
                            setReturnDate(val);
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
                </div>

                {/* 3. Predefined Vehicle & Cab Services (Optional) */}
                <div className="space-y-3 pt-3 border-t border-border rounded-xl p-4 bg-muted/20">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Car className="h-4 w-4 text-[#005445]" />
                      <Label className="text-xs font-bold uppercase tracking-wider">
                        3. Vehicle / Cab Service (Predefined DB &amp; Auto-Pricing)
                      </Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Include Vehicle</span>
                      <Switch checked={vehicleIncluded} onCheckedChange={setVehicleIncluded} />
                    </div>
                  </div>

                  {vehicleIncluded && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                        <div className="space-y-1">
                          <Label className="text-xs">Vehicle Catalog Source</Label>
                          <Select
                            value={vehicleSource}
                            onValueChange={(v) => setVehicleSource(v as FlockVehicleSource)}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="predefined_cab">Predefined Cabs &amp; Travellers</SelectItem>
                              <SelectItem value="car_listing">Car Rentals DB ({catalog.cars.length})</SelectItem>
                              <SelectItem value="fleet_vehicle">Hub Fleet Vehicles DB ({catalog.fleetVehicles.length})</SelectItem>
                              <SelectItem value="custom">Custom Vehicle Rate</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {vehicleSource === "predefined_cab" && (
                          <div className="space-y-1 sm:col-span-2">
                            <Label className="text-xs">Select Predefined Cab / Traveller</Label>
                            <Select value={selectedPresetId} onValueChange={handleSelectPredefinedCab}>
                              <SelectTrigger><SelectValue placeholder="Choose predefined cab..." /></SelectTrigger>
                              <SelectContent>
                                {PREDEFINED_CAB_SERVICES.map((p) => (
                                  <SelectItem key={p.id} value={p.id}>
                                    {p.label} — {p.note}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        {vehicleSource === "car_listing" && (
                          <div className="space-y-1 sm:col-span-2">
                            <Label className="text-xs">Select from Car Rentals Database</Label>
                            <Select value={selectedVehicleId} onValueChange={handleSelectCarListing}>
                              <SelectTrigger>
                                <SelectValue placeholder={catalog.cars.length ? "Select car listing..." : "No active cars in DB"} />
                              </SelectTrigger>
                              <SelectContent>
                                {catalog.cars.map((car) => (
                                  <SelectItem key={car.id} value={car.id}>
                                    {car.title} · {car.location} · {formatINR(car.price_per_day)}/day ({car.seating_capacity || 4} seats)
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        {vehicleSource === "fleet_vehicle" && (
                          <div className="space-y-1 sm:col-span-2">
                            <Label className="text-xs">Select from Hub Fleet Database</Label>
                            <Select value={selectedVehicleId} onValueChange={handleSelectFleetVehicle}>
                              <SelectTrigger>
                                <SelectValue placeholder={catalog.fleetVehicles.length ? "Select fleet vehicle..." : "No fleet vehicles in DB"} />
                              </SelectTrigger>
                              <SelectContent>
                                {catalog.fleetVehicles.map((v) => (
                                  <SelectItem key={v.id} value={v.id}>
                                    {[v.vehicle_brand, v.vehicle_model, v.vehicle_type].filter(Boolean).join(" ")} · {v.vehicle_number} ({v.seating_capacity || "?"} seats)
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs">Vehicle Display Label</Label>
                          <Input value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">
                            Base Rate ({vehicleRateMode === "per_day" ? "₹/day" : "₹ fixed"})
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            value={vehicleBaseRate}
                            onChange={(e) => setVehicleBaseRate(Number(e.target.value))}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Total Vehicle Cost (₹)</Label>
                          <Input
                            type="number"
                            min={0}
                            value={vehicleCost}
                            onChange={(e) => setVehicleCost(Number(e.target.value))}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. Optional Stay & Optional Private Room */}
                <div className="space-y-3 pt-3 border-t border-border rounded-xl p-4 bg-muted/20">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BedDouble className="h-4 w-4 text-[#005445]" />
                      <Label className="text-xs font-bold uppercase tracking-wider">
                        4. Stay &amp; Private Room (Optional — Turn Off for Local / Day Trips)
                      </Label>
                    </div>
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
                  </div>

                  {stayIncluded ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                        <div className="space-y-1">
                          <Label className="text-xs">Stay Source</Label>
                          <Select
                            value={staySource === "custom" ? "custom" : "db"}
                            onValueChange={(v) => {
                              if (v === "custom") {
                                setStaySource("custom");
                                setStayListingId(null);
                                setSelectedStayKey("");
                              } else {
                                setStaySource("stay_listing");
                              }
                            }}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="db">Existing Stays / Hotels / Resorts ({catalog.stays.length})</SelectItem>
                              <SelectItem value="custom">Custom Stay Entry</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {staySource !== "custom" && (
                          <div className="space-y-1 sm:col-span-2">
                            <Label className="text-xs">Pick Stay / Hotel / Resort from Database</Label>
                            <Select value={selectedStayKey} onValueChange={handleSelectStayListing}>
                              <SelectTrigger>
                                <SelectValue placeholder={catalog.stays.length ? "Select property..." : "No active stays in DB"} />
                              </SelectTrigger>
                              <SelectContent>
                                {catalog.stays.map((s) => (
                                  <SelectItem key={`${s.source}:${s.id}`} value={`${s.source}:${s.id}`}>
                                    [{s.source.replace("_listing", "").toUpperCase()}] {s.title} · {s.location} · {formatINR(s.price_per_night)}/night (max {s.max_guests})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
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
                          <Input type="number" min={0} value={stayCost} onChange={(e) => setStayCost(Number(e.target.value))} />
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
                      Stay disabled — ideal for local events (e.g. shop foundation), airport transfers, or 1-day excursions. Private room add-on is automatically hidden.
                    </p>
                  )}
                </div>

                {/* 5. Platform Fee, Restrictions, Cover & Itinerary */}
                <div className="space-y-3 pt-3 border-t border-border">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    5. Fees, Filters, Media &amp; Itinerary
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Xplorwing Platform Fee (₹)</Label>
                      <Input type="number" min={0} value={platformFee} onChange={(e) => setPlatformFee(Number(e.target.value))} />
                      {cabFareSettings.platform_fee_enabled &&
                        cabFareSettings.platform_fees[tripScope === "outstation" ? "outstation" : "local"]?.enabled && (
                        <button
                          type="button"
                          className="text-[11px] font-medium text-[#005445] hover:underline text-left"
                          onClick={() =>
                            setPlatformFee(
                              calculateCabPlatformFee(
                                effectiveVehicleCost + effectiveStayCost,
                                cabFareSettings,
                                tripScope === "outstation" ? "outstation" : "local"
                              )
                            )
                          }
                        >
                          {(() => {
                            const mod = tripScope === "outstation" ? "outstation" : "local";
                            const rule = cabFareSettings.platform_fees[mod];
                            return `Sync from ${mod} Platform Fee rule (${rule.mode === "percent" ? `${rule.value}%` : `₹${rule.value}`})`;
                          })()}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Organizer Cost (Auto)</Label>
                      <Input value={formatINR(calculatedOrganizerCost)} disabled />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Cover Image (Upload / URL)</Label>
                      <div className="flex gap-2">
                        <Input value={coverImage} onChange={(e) => setCoverImage(e.target.value)} placeholder="https://..." />
                        <input
                          ref={coverRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleCoverUpload(f);
                            e.target.value = "";
                          }}
                        />
                        <Button type="button" size="icon" variant="outline" disabled={uploadingCover} onClick={() => coverRef.current?.click()}>
                          {uploadingCover ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div className="flex items-center gap-2">
                      <Checkbox id="adm-women" checked={womenOnly} onCheckedChange={(v) => setWomenOnly(Boolean(v))} />
                      <Label htmlFor="adm-women">Women-Only Flock</Label>
                    </div>
                    <Input
                      value={ageBand}
                      onChange={(e) => setAgeBand(e.target.value)}
                      placeholder="Age band e.g. 25-34 (optional)"
                      className="max-w-[200px] h-8 text-xs"
                    />
                  </div>

                  <Textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Trip summary / event highlights"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Inclusions (one per line)</Label>
                      <Textarea rows={3} value={inclusionsText} onChange={(e) => setInclusionsText(e.target.value)} className="text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Exclusions (one per line)</Label>
                      <Textarea rows={3} value={exclusionsText} onChange={(e) => setExclusionsText(e.target.value)} className="text-xs" />
                    </div>
                  </div>

                  {/* Day-by-Day Itinerary Builder */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">Itinerary Schedule (optional)</Label>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setItinerary((prev) => [
                            ...prev,
                            { day: prev.length + 1, title: "", details: "" },
                          ])
                        }
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> Add Day / Stop
                      </Button>
                    </div>
                    {itinerary.map((item, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start p-2.5 rounded-lg border border-border">
                        <Input
                          className="sm:col-span-3 h-8 text-xs"
                          value={item.title}
                          placeholder={`Day ${item.day} Title`}
                          onChange={(e) =>
                            setItinerary((prev) =>
                              prev.map((d, i) => (i === idx ? { ...d, title: e.target.value } : d))
                            )
                          }
                        />
                        <Input
                          className="sm:col-span-8 h-8 text-xs"
                          value={item.details}
                          placeholder="Schedule, timings, stops..."
                          onChange={(e) =>
                            setItinerary((prev) =>
                              prev.map((d, i) => (i === idx ? { ...d, details: e.target.value } : d))
                            )
                          }
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive"
                          onClick={() => setItinerary((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Pool Summary Bar */}
                <div className="rounded-xl bg-[#005445]/5 border border-[#005445]/25 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-[#005445]">
                      Total Pool: {formatINR(totalPool)}{" "}
                      <span className="font-normal text-muted-foreground">
                        (Vehicle {formatINR(effectiveVehicleCost)} + Stay {formatINR(effectiveStayCost)} + Fee {formatINR(platformFee)}
                        {calculatedOrganizerCost > 0 ? ` + Organizer ${formatINR(calculatedOrganizerCost)}` : ""})
                      </span>
                    </p>
                    <p className="text-muted-foreground">
                      Max Share ({minMembers} pax): <strong>{formatINR(maxPerPerson)}/person</strong> · Full Group ({maxMembers} pax): <strong>{formatINR(minPerPerson)}/person</strong>
                    </p>
                  </div>

                  <Button type="submit" disabled={creatingFlock || schemaMissing} className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90">
                    {creatingFlock ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Plus className="h-4 w-4 mr-1.5" />}
                    Publish Flock
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Existing Flocks List with URL Preview & Copy */}
          <div className="space-y-3">
            {flocks.map((f) => {
              const paidCnt = members.filter((m) => m.flock_id === f.id && m.status === "paid").length;
              const previewPath = `/flocks/${f.id}`;
              return (
                <Card key={f.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm">{f.title}</span>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {formatOrderNumber(
                            {
                              id: f.id,
                              listing_type: "flock",
                              is_flock_booking: true,
                              booking_channel: "marketplace",
                              created_at: f.created_at,
                            },
                            orderConfig
                          )}
                        </Badge>
                        <Badge variant="outline" className="capitalize">{f.status}</Badge>
                        <Badge variant="secondary" className="capitalize">{f.trip_scope || "outstation"}</Badge>
                        <Badge variant="secondary">{f.flock_type === "led" ? "Led" : "Small"}</Badge>
                        {!f.stay_included && <Badge variant="outline">No Stay</Badge>}
                      </div>
                      <p className="text-muted-foreground">
                        {f.origin_city} → {f.destination} · {f.departure_date} ({f.departure_time || "06:00"}) to {f.return_date} ({f.return_time || "21:00"}) · {paidCnt}/{f.max_members} paid · Share {formatINR(f.current_per_person_price)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link to={previewPath} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3.5 w-3.5 mr-1" /> Preview
                        </Link>
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyUrl(previewPath)}>
                        <Copy className="h-3.5 w-3.5 mr-1" /> Copy URL
                      </Button>
                      {!f.cutoff_extended && (f.status === "forming" || f.status === "confirming") && (
                        <Button size="sm" variant="outline" onClick={() => handleExtendCutoff(f)}>
                          Extend Cutoff (+3d)
                        </Button>
                      )}
                      {f.status === "confirmed" && (
                        <Button size="sm" className="bg-[#005445] text-[#E5F76D]" onClick={() => handleCompleteFlock(f)}>
                          Mark Completed
                        </Button>
                      )}
                      {f.status !== "cancelled" && f.status !== "completed" && (
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleCancelFlock(f)}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* ── TAB 2: PROPOSALS ─────────────────────────────────────────────── */}
        <TabsContent value="proposals" className="space-y-3">
          {proposals.length === 0 ? (
            <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No proposals yet.</CardContent></Card>
          ) : (
            proposals.map((p) => (
              <Card key={p.id}>
                <CardContent className="p-4 flex flex-wrap items-start justify-between gap-4 text-xs">
                  <div className="space-y-1 max-w-xl">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{p.title}</span>
                      <Badge variant="outline" className="capitalize">{p.status}</Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {p.origin_city} → {p.destination} · {p.departure_date} to {p.return_date} · Preferred {p.preferred_group_size} ({p.flock_type})
                    </p>
                    <p className="bg-muted/40 p-2 rounded-lg">{p.itinerary_idea}</p>
                  </div>
                  {p.status === "submitted" && (
                    <div className="flex gap-2">
                      <Button size="sm" className="bg-[#005445] text-[#E5F76D]" onClick={() => prefillFromProposal(p)}>
                        Price &amp; Launch Flock
                      </Button>
                      <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleRejectProposal(p.id)}>
                        Reject
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* ── TAB 3: WING PASS & ORGANIZERS ────────────────────────────────── */}
        <TabsContent value="verification" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#005445]" /> Explorer Wing Pass Verifications ({wingPasses.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {wingPasses.map((wp) => (
                <div key={wp.user_id} className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold">{wp.full_name} ({wp.age_band}, {wp.gender})</p>
                    <p className="text-muted-foreground">
                      {wp.phone} · {wp.govt_id_type.toUpperCase()} ****{wp.govt_id_last4} · Emergency: {wp.emergency_contact_name} ({wp.emergency_contact_phone})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">{wp.verification_status}</Badge>
                    {wp.verification_status !== "verified" && (
                      <Button size="sm" className="bg-emerald-700 text-white" onClick={() => handleWingPassDecision(wp.user_id, "verified")}>
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Verify
                      </Button>
                    )}
                    {wp.verification_status !== "rejected" && (
                      <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleWingPassDecision(wp.user_id, "rejected")}>
                        <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Compass className="h-4 w-4 text-[#005445]" /> Freelance Organizers &amp; Lock Requests
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {organizers.map((o) => (
                <div key={o.user_id} className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold">Organizer {o.user_id.slice(0, 8)} · {o.experience_years} yrs exp</p>
                    <p className="text-muted-foreground">{o.specialties || "No specialties"} · {o.reference_details}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">{o.onboarding_status}</Badge>
                    {o.onboarding_status !== "approved" && (
                      <Button size="sm" className="bg-[#005445] text-[#E5F76D]" onClick={() => handleOrganizerStatus(o.user_id, "approved")}>
                        Approve
                      </Button>
                    )}
                    {o.onboarding_status === "approved" && (
                      <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleOrganizerStatus(o.user_id, "suspended")}>
                        Suspend
                      </Button>
                    )}
                  </div>
                </div>
              ))}

              {locks.filter((l) => l.status === "requested").map((lk) => (
                <div key={lk.id} className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span>
                    Lock Request for Flock <strong>{lk.flock_id.slice(0, 8)}</strong> by Organizer <strong>{lk.organizer_user_id.slice(0, 8)}</strong>
                  </span>
                  <div className="flex gap-2">
                    <Button size="sm" className="bg-[#005445] text-[#E5F76D]" onClick={() => handleLockDecision(lk, true)}>
                      Confirm Lock
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleLockDecision(lk, false)}>
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB 4: REFUNDS & PAYOUTS ─────────────────────────────────────── */}
        <TabsContent value="refunds" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pending Explorer Refunds ({pendingRefundMembers.length})</CardTitle>
              <CardDescription className="text-xs">
                Includes tier-drop price differences (when headcount grows) and departure-slab cancellations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {pendingRefundMembers.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">No pending refunds.</p>
              ) : (
                pendingRefundMembers.map((m) => (
                  <div key={m.id} className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold">Member {m.user_id.slice(0, 8)} · Flock {m.flock_id.slice(0, 8)}</p>
                      <p className="text-muted-foreground">
                        Paid {formatINR(m.amount_paid)} ·
                        {m.tier_drop_refund_status === "pending" && ` Tier-drop refund: ${formatINR(m.tier_drop_refund_amount)}`}
                        {m.cancellation_refund_status === "pending" && ` Cancellation refund: ${formatINR(m.cancellation_refund_amount)}`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {m.tier_drop_refund_status === "pending" && (
                        <Button size="sm" onClick={() => handleProcessRefund(m.id, "tier_drop")} className="bg-[#005445] text-[#E5F76D]">
                          Refund Tier Diff ({formatINR(m.tier_drop_refund_amount)})
                        </Button>
                      )}
                      {m.cancellation_refund_status === "pending" && (
                        <Button size="sm" onClick={() => handleProcessRefund(m.id, "cancellation")} className="bg-[#005445] text-[#E5F76D]">
                          Refund Cancellation ({formatINR(m.cancellation_refund_amount)})
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[#005445]" /> Organizer Settlements ({payouts.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {payouts.map((p) => (
                <div key={p.id} className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold">{formatINR(p.payout_amount)} · Organizer {p.organizer_user_id.slice(0, 8)}</p>
                    <p className="text-muted-foreground">
                      Mode: {p.fee_mode} ({p.fee_rate_pct}%) · Due: {p.settlement_due_at ? new Date(p.settlement_due_at).toLocaleDateString() : "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">{p.status}</Badge>
                    {p.status !== "paid" && (
                      <Button
                        size="sm"
                        className="bg-[#005445] text-[#E5F76D]"
                        onClick={async () => {
                          await flockDb
                            .from("flock_payouts")
                            .update({ status: "paid", paid_at: new Date().toISOString() })
                            .eq("id", p.id);
                          toast.success("Settlement marked Paid");
                          void loadAll();
                        }}
                      >
                        Mark Paid
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB 5: FLOCK SETTINGS ────────────────────────────────────────── */}
        <TabsContent value="settings" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Creator Rewards &amp; Tier-Drop Refund Rules</CardTitle>
              <CardDescription className="text-xs">
                Configure Creator confirmation/completion rewards (Wing Credits % vs Discounted Seat %) and how tier-drop differences are returned.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5 max-w-md">
                <Label className="text-xs font-semibold">Tier-Drop Price Difference Mode</Label>
                <Select
                  value={settings.tier_drop_refund_mode}
                  onValueChange={(v) =>
                    setSettings((s) => ({ ...s, tier_drop_refund_mode: v as TierDropRefundMode }))
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="original_payment">Refund to Original Payment Method</SelectItem>
                    <SelectItem value="wing_credits">Credit as Wing Credits</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border space-y-3">
                  <Label className="text-xs font-bold">Creator Reward — On Confirmation</Label>
                  <Select
                    value={settings.creator_confirm_reward_mode}
                    onValueChange={(v) =>
                      setSettings((s) => ({ ...s, creator_confirm_reward_mode: v as CreatorRewardMode }))
                    }
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="wing_credits">Wing Credits (%)</SelectItem>
                      <SelectItem value="discounted_seat">Discounted Seat (%)</SelectItem>
                      <SelectItem value="none">Disabled</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Wing Credits (%)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={settings.creator_confirm_wing_credits_pct}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, creator_confirm_wing_credits_pct: Number(e.target.value) }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Discounted Seat (%)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={settings.creator_confirm_discount_pct}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, creator_confirm_discount_pct: Number(e.target.value) }))
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border space-y-3">
                  <Label className="text-xs font-bold">Creator Reward — On Completion</Label>
                  <Select
                    value={settings.creator_complete_reward_mode}
                    onValueChange={(v) =>
                      setSettings((s) => ({ ...s, creator_complete_reward_mode: v as CreatorRewardMode }))
                    }
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="wing_credits">Additional Wing Credits (%)</SelectItem>
                      <SelectItem value="discounted_seat">Additional Discounted Seat (%)</SelectItem>
                      <SelectItem value="none">Disabled</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Wing Credits (%)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={settings.creator_complete_wing_credits_pct}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, creator_complete_wing_credits_pct: Number(e.target.value) }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Discounted Seat (%)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={settings.creator_complete_discount_pct}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, creator_complete_discount_pct: Number(e.target.value) }))
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Organizer Fee &amp; Lifecycle Slabs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Organizer Fee Structure</Label>
                  <Select
                    value={settings.organizer_fee_mode}
                    onValueChange={(v) =>
                      setSettings((s) => ({ ...s, organizer_fee_mode: v as OrganizerFeeMode }))
                    }
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percentage">Percentage of Eligible Trip Contribution</SelectItem>
                      <SelectItem value="fixed_tier">Fixed Tier Fee by Group Size</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {settings.organizer_fee_mode === "percentage" ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Organizer Share (%)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={settings.organizer_fee_pct}
                      onChange={(e) => setSettings((s) => ({ ...s, organizer_fee_pct: Number(e.target.value) }))}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Small Tier (₹)</Label>
                      <Input
                        type="number"
                        value={settings.organizer_fixed_tier_fees.small}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            organizer_fixed_tier_fees: {
                              ...s.organizer_fixed_tier_fees,
                              small: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Medium (15–21)</Label>
                      <Input
                        type="number"
                        value={settings.organizer_fixed_tier_fees.medium}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            organizer_fixed_tier_fees: {
                              ...s.organizer_fixed_tier_fees,
                              medium: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Large (22+)</Label>
                      <Input
                        type="number"
                        value={settings.organizer_fixed_tier_fees.large}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            organizer_fixed_tier_fees: {
                              ...s.organizer_fixed_tier_fees,
                              large: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Payment Window (hrs)</Label>
                  <Input type="number" value={settings.payment_window_hours} onChange={(e) => setSettings((s) => ({ ...s, payment_window_hours: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Cutoff (days before)</Label>
                  <Input type="number" value={settings.cutoff_days_before_departure} onChange={(e) => setSettings((s) => ({ ...s, cutoff_days_before_departure: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">15+ Days Refund (%)</Label>
                  <Input type="number" value={settings.refund_15_plus_days_pct} onChange={(e) => setSettings((s) => ({ ...s, refund_15_plus_days_pct: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">7–14 Days Refund (%)</Label>
                  <Input type="number" value={settings.refund_7_to_14_days_pct} onChange={(e) => setSettings((s) => ({ ...s, refund_7_to_14_days_pct: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">&lt;7 Days Refund (%)</Label>
                  <Input type="number" value={settings.refund_under_7_days_pct} onChange={(e) => setSettings((s) => ({ ...s, refund_under_7_days_pct: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Max Active Flocks</Label>
                  <Input type="number" value={settings.max_active_flocks_per_explorer} onChange={(e) => setSettings((s) => ({ ...s, max_active_flocks_per_explorer: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Weekly Org Lock Limit</Label>
                  <Input type="number" value={settings.organizer_weekly_lock_limit} onChange={(e) => setSettings((s) => ({ ...s, organizer_weekly_lock_limit: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Withdrawal Penalty (hrs)</Label>
                  <Input type="number" value={settings.organizer_withdrawal_penalty_hours} onChange={(e) => setSettings((s) => ({ ...s, organizer_withdrawal_penalty_hours: Number(e.target.value) }))} />
                </div>
              </div>

              <Button type="button" disabled={savingSettings || schemaMissing} onClick={handleSaveSettings} className="bg-[#005445] text-[#E5F76D]">
                {savingSettings ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
                Save Flock Settings
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
