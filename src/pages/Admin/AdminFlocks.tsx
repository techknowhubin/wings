import { useCallback, useEffect, useRef, useState } from "react";
import FlockCabCircuitBuilder from "@/components/admin/FlockCabCircuitBuilder";
import {
  DEFAULT_FARE_COMPONENTS,
  calculateCabPackageFare,
  type CabDestination,
  type CabItineraryPackage,
  type PackageVehicleCategory,
} from "@/lib/cabPackageEstimator";
import { fetchCabPackageCatalog } from "@/lib/cabPackageStorage";
import { Link, useSearchParams } from "react-router-dom";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Eye,
  MessageSquare,
  Pencil,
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
  applyGroupPreferenceToInclusions,
  buildFlockTermsMetadata,
  computeDynamicPriceRange,
  computeOrganizerFee,
  DEFAULT_FLOCK_SETTINGS,
  fetchFlockSettings,
  flockDb,
  formatINR,
  generateBulkDepartureBundles,
  isFlockSchemaMissing,
  isMenOnlyFlock,
  parseDeparturesBackup,
  parseIncludedMiscBreakdown,
  parseVehicleTiers,
  saveFlockSettings,
  serializeDeparturesBackup,
  type CreatorRewardMode,
  type FlockDeparture,
  type FlockDepartureBookingStatus,
  type FlockDepartureStatus,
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
  type VehicleTierCosts,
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

const FIXED_ORIGIN_CITY = "Bengaluru, Karnataka";
const FIXED_ORIGIN_COORDS = { lat: 12.9716, lng: 77.5946 };

interface LegacyProposalDay {
  day?: number;
  title?: string;
  steps?: Array<{ time: string; activity: string; self_sponsored?: boolean }>;
  timeline?: Array<{ time: string; activity: string; self_sponsored?: boolean }>;
}

type ProposalWithLegacyDays = FlockProposal & {
  itinerary_days?: LegacyProposalDay[];
  transport_preference?: string | null;
  accommodation_preference?: string | null;
  member_requirements?: string | null;
  visibility_join_mode?: string | null;
};

const PUBLIC_PREVIEW_LINKS = [
  { label: "Wing Troops Hub", path: "/troops" },
  { label: "Propose Troop", path: "/troops/propose" },
  { label: "Organizer Portal", path: "/organizer/troops" },
  { label: "Troop Terms", path: "/troops/terms" },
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<string>(() => searchParams.get("tab") || "flocks");

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [searchParams, activeTab]);

  const [loading, setLoading] = useState(true);

  const [flocks, setFlocks] = useState<FlockRecord[]>([]);
  const [globalIncludeStay, setGlobalIncludeStay] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem("xplorwing_flock_include_stay");
      return v === null ? true : v === "true";
    } catch {
      return true;
    }
  });
  const [globalMiscEntryTickets, setGlobalMiscEntryTickets] = useState<boolean>(() => {
    try {
      return localStorage.getItem("xplorwing_flock_misc_entry_tickets") === "true";
    } catch {
      return false;
    }
  });
  const [globalMiscActivities, setGlobalMiscActivities] = useState<boolean>(() => {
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
  const [savingMiscKind, setSavingMiscKind] = useState<"tickets" | "activities" | null>(null);
  const [proposals, setProposals] = useState<FlockProposal[]>([]);
  const [wingPasses, setWingPasses] = useState<FlockWingPass[]>([]);
  const [organizers, setOrganizers] = useState<FlockOrganizerProfile[]>([]);
  const [locks, setLocks] = useState<FlockOrganizerLock[]>([]);
  const [members, setMembers] = useState<FlockMemberRecord[]>([]);
  const [payouts, setPayouts] = useState<FlockPayout[]>([]);
  const [departures, setDepartures] = useState<FlockDeparture[]>([]);
  const [departureFlockFilter, setDepartureFlockFilter] = useState<string>("all");
  const [showAddDeparture, setShowAddDeparture] = useState(false);
  const [savingDeparture, setSavingDeparture] = useState(false);
  const [newDepFlockId, setNewDepFlockId] = useState("");
  const [newDepDate, setNewDepDate] = useState("");
  const [newDepBulkDates, setNewDepBulkDates] = useState<string[]>([]);
  const [newDepReturnDate, setNewDepReturnDate] = useState("");
  const [newDepMaxCap, setNewDepMaxCap] = useState(12);
  const [newDepJoined, setNewDepJoined] = useState(0);
  const [newDepPricing, setNewDepPricing] = useState(0);
  const [newDepVehicle, setNewDepVehicle] = useState("1 × Dzire (Sedan)");
  const [newDepStatus, setNewDepStatus] = useState<FlockDepartureStatus>("Open");
  const [newDepBookingStatus, setNewDepBookingStatus] = useState<FlockDepartureBookingStatus>("open");
  // Step 2: Bulk Add & Scheduled Departures (Tag-1 & Tag-2)
  const [bulkTripMode, setBulkTripMode] = useState<"one_day" | "multi_day">("one_day");
  const [bulkWeekday, setBulkWeekday] = useState<string>("Sunday");
  const [bulkMultiWeekdays, setBulkMultiWeekdays] = useState<number[]>([6, 0]);
  const [bulkFromDate, setBulkFromDate] = useState<string>("");
  const [bulkToDate, setBulkToDate] = useState<string>("");
  const [bulkSeatsPerDate, setBulkSeatsPerDate] = useState<string>("7");
  const [quickDepDate, setQuickDepDate] = useState<string>("");
  const [quickDepReturnDate, setQuickDepReturnDate] = useState<string>("");
  const [quickDepSeats, setQuickDepSeats] = useState<string>("7");
  const [scheduledDeps, setScheduledDeps] = useState<
    Array<{
      id: string;
      date: string;
      returnDate?: string;
      seats: number;
      booked: number;
      status: "Open" | "Sold out" | "Scheduled" | "Cancelled";
    }>
  >([]);
  const [selectedDepIds, setSelectedDepIds] = useState<string[]>([]);
  const [loadingDepartures, setLoadingDepartures] = useState(false);
  const [savingDepartures, setSavingDepartures] = useState(false);

  // ── Advanced Create Troop Form State ──
  const [title, setTitle] = useState("");
  const [tripScope, setTripScope] = useState<FlockTripScope>("outstation");
  const [originCity, setOriginCity] = useState(FIXED_ORIGIN_CITY);
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number } | null>(
    FIXED_ORIGIN_COORDS
  );
  const [destination, setDestination] = useState("");
  const [destinationCoords, setDestinationCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [stops, setStops] = useState<Array<{ id: string; text: string; data: LocationData | null }>>([]);
  const [distanceKm, setDistanceKm] = useState<string>("");
  const [cabFareSettings, setCabFareSettings] = useState<CabFareSettings>(DEFAULT_CAB_FARE_SETTINGS);
  const [orderConfig, setOrderConfig] = useState<OrderNumberConfig>(DEFAULT_ORDER_NUMBER_CONFIG);

  useEffect(() => {
    fetchOrderNumberConfig(true).then(setOrderConfig).catch(() => { });
  }, []);
  const [flockType, setFlockType] = useState<FlockType>("small");
  const [departureDate, setDepartureDate] = useState("");
  const [departureTime, setDepartureTime] = useState("06:00 AM");
  const [returnDate, setReturnDate] = useState("");
  const [returnTime, setReturnTime] = useState("09:00 PM");
  const [minMembers, setMinMembers] = useState(3);
  const [maxMembers, setMaxMembers] = useState(7);

  // Vehicle (optional, connected to backend services)
  const [vehicleIncluded, setVehicleIncluded] = useState(true);
  const [vehicleSource, setVehicleSource] = useState<FlockVehicleSource>("predefined_cab");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("outstation-suv");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [vehicleRateMode, setVehicleRateMode] = useState<"outstation_route" | "local_package" | "per_day" | "fixed">("per_day");
  const [vehicleBaseRate, setVehicleBaseRate] = useState<number>(6000);
  const [vehicleType, setVehicleType] = useState("Xplorwing Outstation SUV (Innova Crysta)");
  const [vehicleCost, setVehicleCost] = useState<number>(6000);
  const [vehicleTierCosts, setVehicleTierCosts] = useState<VehicleTierCosts | null>(null);

  // Stay & Private Room (both optional, connected to stays/hotels/resorts)
  const [stayIncluded, setStayIncluded] = useState(true);
  const [staySource, setStaySource] = useState<FlockStaySource>("stay_listing");
  const [stayCategory, setStayCategory] = useState<"hotel" | "homestay" | "dormitory" | "custom">("homestay");
  const [selectedStayKey, setSelectedStayKey] = useState<string>("");
  const [stayListingId, setStayListingId] = useState<string | null>(null);
  const [stayType, setStayType] = useState("Homestay / Boutique Stay");
  const [stayOccupancy, setStayOccupancy] = useState("Shared occupancy (twin/triple)");
  const [stayCost, setStayCost] = useState<number>(0);
  const [privateRoomEnabled, setPrivateRoomEnabled] = useState(false);
  const [privateSupplement, setPrivateSupplement] = useState(1500);

  // Fees, Restrictions, Media, Itinerary (platform fee is already covered in Cab / Vehicle)
  const [platformFee] = useState(0);
  const [womenOnly, setWomenOnly] = useState(false);
  const [groupPreference, setGroupPreference] = useState<"open" | "women" | "men">("open");
  const [flockVisibility, setFlockVisibility] = useState<"public" | "private">("public");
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
  const [editingFlockId, setEditingFlockId] = useState<string | null>(null);
  const [selectedProposal, setSelectedProposal] = useState<FlockProposal | null>(null);
  const [proposalComment, setProposalComment] = useState("");
  const [savingProposalComment, setSavingProposalComment] = useState(false);
  const [selectedWingPass, setSelectedWingPass] = useState<FlockWingPass | null>(null);
  const [wingPassStatusFilter, setWingPassStatusFilter] = useState<"all" | "pending" | "verified" | "rejected">("all");
  const [flockCreatorFilter, setFlockCreatorFilter] = useState<"all" | "admin" | "user">("all");
  const [proposalStatusFilter, setProposalStatusFilter] = useState<"all" | "submitted" | "approved" | "rejected">("all");
  const [itineraryViewMode, setItineraryViewMode] = useState<"detailed" | "summary">("detailed");
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({ 0: true });
  const [linkedCreatorId, setLinkedCreatorId] = useState<string | null>(null);
  const [creatingFlock, setCreatingFlock] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [builderStep, setBuilderStep] = useState<number>(1);
  const [destSearch, setDestSearch] = useState("");
  const [destDropdownOpen, setDestDropdownOpen] = useState(false);
  const [cabPackages, setCabPackages] = useState<CabItineraryPackage[]>([]);
  const [cabDestinations, setCabDestinations] = useState<CabDestination[]>([]);
  const [selectedCabPresetSlug, setSelectedCabPresetSlug] = useState<string>("");

  useEffect(() => {
    fetchCabPackageCatalog(false)
      .then((res) => {
        setCabPackages(res.packages || []);
        setCabDestinations(res.destinations || []);
      })
      .catch(() => {});
  }, []);

  const getProposalBudget = useCallback(
    (p: FlockProposal) => {
      const rawIdea = p.itinerary_idea || "";
      const vehCostMatch = rawIdea.match(/Vehicle\s*₹(\d+)/i);
      const stayCostMatch = rawIdea.match(/Stay\s*₹(\d+)/i);
      const distMatch = rawIdea.match(/Distance\s*(\d+)\s*km/i);
      const cabMatch = rawIdea.match(/Cab:\s*([^\n·]+)/i);
      const stayMatch = rawIdea.match(/Stay:\s*([^\n]+)/i);
      const linkedFl = p.created_flock_id
        ? flocks.find((fl) => fl.id === p.created_flock_id)
        : null;

      let transportCost = vehCostMatch
        ? Number(vehCostMatch[1])
        : linkedFl && Number(linkedFl.vehicle_cost) > 0
        ? Number(linkedFl.vehicle_cost)
        : 0;

      const stayLabel = stayMatch?.[1]?.trim() || "None";
      const hasStay = !/^none$/i.test(stayLabel);
      const stayCost = stayCostMatch
        ? Number(stayCostMatch[1])
        : linkedFl && Number(linkedFl.stay_cost) > 0
        ? Number(linkedFl.stay_cost)
        : 0;

      if (transportCost <= 0) {
        const cabStr = (cabMatch?.[1] || "").toLowerCase();
        const vehicleCategory: PackageVehicleCategory =
          cabStr.includes("innova") || cabStr.includes("crysta") || cabStr.includes("7-seater")
            ? "Premium SUV"
            : cabStr.includes("ertiga") || cabStr.includes("muv")
            ? "SUV"
            : "Sedan";

        const start = new Date(`${p.departure_date}T00:00:00`);
        const end = new Date(`${p.return_date}T00:00:00`);
        const days =
          !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())
            ? Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1)
            : 1;
        const nights = Math.max(0, days - 1);

        let totalDistanceKm = distMatch ? Number(distMatch[1]) : 0;
        const destTokens = (p.destination || "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const matchedCoords = destTokens
          .map((tok) =>
            cabDestinations.find(
              (d) => d.city.toLowerCase().includes(tok) || d.name.toLowerCase().includes(tok)
            )
          )
          .filter((d): d is CabDestination => Boolean(d));

        if (totalDistanceKm <= 0) {
          const toRad = (deg: number) => (deg * Math.PI) / 180;
          const haversine = (lat1: number, lng1: number, lat2: number, lng2: number) => {
            const dLat = toRad(lat2 - lat1);
            const dLng = toRad(lng2 - lng1);
            const a =
              Math.sin(dLat / 2) ** 2 +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
            return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          };
          if (matchedCoords.length > 0) {
            let prevLat = FIXED_ORIGIN_COORDS.lat;
            let prevLng = FIXED_ORIGIN_COORDS.lng;
            let airKm = 0;
            for (const c of matchedCoords) {
              airKm += haversine(prevLat, prevLng, c.latitude, c.longitude);
              prevLat = c.latitude;
              prevLng = c.longitude;
            }
            airKm += haversine(prevLat, prevLng, FIXED_ORIGIN_COORDS.lat, FIXED_ORIGIN_COORDS.lng);
            totalDistanceKm = Math.round(airKm * 1.28);
          } else {
            totalDistanceKm = days * 300;
          }
        }

        const stopsCount = Math.max(1, (rawIdea.match(/Halt\s+\d+h/gi) || []).length);
        const quote = calculateCabPackageFare({
          totalDistanceKm,
          days,
          nights,
          travellers: Math.max(1, p.preferred_group_size || 4),
          stopsCount,
          totalHaltHours: stopsCount * 2,
          pickupTime: "06:00",
          vehicleCategory,
          fareComponents: DEFAULT_FARE_COMPONENTS,
        });
        transportCost = quote.totalFare;
      }

      const parsedMisc = parseIncludedMiscBreakdown(rawIdea.split(/\r?\n/));
      const miscCost = parsedMisc.entryTicketsTotal + parsedMisc.activitiesTotal;
      const totalCost = transportCost + (hasStay ? stayCost : 0) + miscCost;
      const pax = Math.max(1, p.preferred_group_size || 1);
      const perPerson = Math.round(totalCost / pax);
      return {
        transportCost,
        stayCost: hasStay ? stayCost : 0,
        miscCost,
        entryTickets: parsedMisc.entryTickets,
        activities: parsedMisc.activities,
        hasStay,
        stayLabel,
        cabLabel: cabMatch?.[1]?.trim() || "1 × Dzire (Sedan)",
        totalCost,
        perPerson,
        pax,
      };
    },
    [cabDestinations, flocks]
  );

  const handleSelectCabPreset = (slug: string) => {
    if (slug === "__none__") {
      setSelectedCabPresetSlug("__none__");
      setTitle("");
      setDestination("");
      setDescription("");
      setItinerary([]);
      if (!editingFlockId) {
        setScheduledDeps([]);
        setBulkFromDate("");
        setBulkToDate("");
        setQuickDepDate("");
        setQuickDepReturnDate("");
      }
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

    if (!editingFlockId) {
      setScheduledDeps([]);
      setBulkFromDate(depIso);
      const bulkEnd = new Date(defaultDep);
      bulkEnd.setMonth(bulkEnd.getMonth() + 1);
      setBulkToDate(`${bulkEnd.getFullYear()}-${String(bulkEnd.getMonth() + 1).padStart(2, "0")}-${String(bulkEnd.getDate()).padStart(2, "0")}`);
      setBulkSeatsPerDate(String(maxMembers || 7));
      setQuickDepDate("");
      setQuickDepReturnDate("");
      setQuickDepSeats(String(maxMembers || 7));
    }
    setSelectedCabPresetSlug(chosen.slug);
    setTitle(chosen.name);
    const scope: FlockTripScope = durDays <= 1 ? "day_trip" : "outstation";
    handleTripScopeChange(scope);
    setBulkTripMode(durDays <= 1 ? "one_day" : "multi_day");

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
  const INDIA_DESTINATIONS = [
    "Coorg", "Chikmagalur", "Goa", "Gokarna", "Hampi", "Mysuru", "Nandi Hills", "Chikkaballapur",
    "Bengaluru", "Hyderabad", "Araku Valley", "Munnar", "Wayanad", "Alleppey", "Varkala", "Kochi",
    "Ooty", "Kodaikanal", "Yercaud", "Pondicherry", "Manali", "Shimla", "Kasol", "Spiti Valley",
    "Ladakh", "Rishikesh", "Nainital", "Jaipur", "Udaipur", "Jaisalmer", "Jodhpur", "Darjeeling",
    "Gangtok", "Shillong", "Cherrapunji", "Tawang", "Lonavala", "Mahabaleshwar", "Mumbai",
    "Andaman & Nicobar", "Srinagar", "Gulmarg", "Varanasi", "Agra", "Kerala", "Karnataka",
    "Himachal Pradesh", "Rajasthan", "Uttarakhand", "Tamil Nadu", "Telangana", "Andhra Pradesh", "Maharashtra",
  ];
  const FLOCK_DRAFT_KEY = "xplorwing_admin_flock_draft";

  const saveFlockDraft = useCallback(
    (showToast = false) => {
      if (!showToast && editingFlockId) return;
      if (
        !showToast &&
        !title.trim() &&
        !destination.trim() &&
        itinerary.length === 0
      ) {
        return;
      }
      try {
        const draft = {
          builderStep,
          tripScope,
          title,
          distanceKm,
          originCity,
          destination,
          flockType,
          minMembers,
          maxMembers,
          departureDate,
          departureTime,
          returnDate,
          returnTime,
          vehicleIncluded,
          stayIncluded,
          womenOnly,
          inclusionsText,
          exclusionsText,
          itinerary,
        };
        localStorage.setItem(FLOCK_DRAFT_KEY, JSON.stringify(draft));
        if (showToast) toast.success("Draft saved");
      } catch {
        // ignore storage errors
      }
    },
    [
      editingFlockId,
      builderStep,
      tripScope,
      title,
      distanceKm,
      originCity,
      destination,
      flockType,
      minMembers,
      maxMembers,
      departureDate,
      departureTime,
      returnDate,
      returnTime,
      vehicleIncluded,
      stayIncluded,
      womenOnly,
      inclusionsText,
      exclusionsText,
      itinerary,
    ]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FLOCK_DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.builderStep) setBuilderStep(d.builderStep);
      if (d.tripScope) setTripScope(d.tripScope);
      if (d.title !== undefined) setTitle(d.title);
      if (d.distanceKm !== undefined) setDistanceKm(d.distanceKm);
      setOriginCity(FIXED_ORIGIN_CITY);
      setOriginCoords(FIXED_ORIGIN_COORDS);
      if (d.destination !== undefined) setDestination(d.destination);
      if (d.flockType) setFlockType(d.flockType);
      if (d.minMembers !== undefined) setMinMembers(d.minMembers);
      if (d.maxMembers !== undefined) {
        setMaxMembers(d.maxMembers);
        setBulkSeatsPerDate(String(d.maxMembers));
        setQuickDepSeats(String(d.maxMembers));
      }
      if (d.departureDate !== undefined) setDepartureDate(d.departureDate);
      if (d.departureTime !== undefined) setDepartureTime(d.departureTime);
      if (d.returnDate !== undefined) setReturnDate(d.returnDate);
      if (d.returnTime !== undefined) setReturnTime(d.returnTime);
      if (d.vehicleIncluded !== undefined) setVehicleIncluded(d.vehicleIncluded);
      if (d.stayIncluded !== undefined) setStayIncluded(d.stayIncluded);
      if (d.womenOnly !== undefined) setWomenOnly(d.womenOnly);
      if (d.inclusionsText !== undefined) setInclusionsText(d.inclusionsText);
      if (d.exclusionsText !== undefined) setExclusionsText(d.exclusionsText);
      if (Array.isArray(d.itinerary)) setItinerary(d.itinerary);
      // Always start new Troop departures blank; existing departures load on Edit
      setScheduledDeps([]);
    } catch {
      // ignore invalid draft
    }
  }, []);

  useEffect(() => {
    saveFlockDraft(false);
  }, [saveFlockDraft]);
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

      const loadedFlocks = flRes.data ?? [];
      setSchemaMissing(false);
      setFlocks(loadedFlocks);
      setProposals(prRes.data ?? []);
      setWingPasses(wpRes.data ?? []);
      setOrganizers(orgRes.data ?? []);
      setLocks(lkRes.data ?? []);
      setMembers(memRes.data ?? []);
      setPayouts(payRes.data ?? []);

      // Load independent departures (with terms_version & localStorage fallback if migration not yet applied)
      const depRes = await flockDb
        .from<FlockDeparture[]>("flock_departures")
        .select("*")
        .order("departure_date", { ascending: true });
      if (!depRes.error && Array.isArray(depRes.data)) {
        setDepartures(depRes.data);
        try {
          localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(depRes.data));
        } catch {
          // ignore
        }
      } else {
        let cachedDeps: FlockDeparture[] = [];
        try {
          const cached = localStorage.getItem("xplorwing_flock_departures_cache");
          cachedDeps = cached ? (JSON.parse(cached) as FlockDeparture[]) : [];
        } catch {
          cachedDeps = [];
        }
        const mergedByFlock: FlockDeparture[] = [];
        const backfillTargets: Array<{ flockId: string; deps: FlockDeparture[] }> = [];
        for (const f of loadedFlocks) {
          const hasMarker = typeof f.terms_version === "string" && f.terms_version.includes("|DEPS:");
          if (hasMarker) {
            mergedByFlock.push(...parseDeparturesBackup(f.terms_version, f.id));
          } else {
            const localForFlock = cachedDeps.filter((d) => d.flock_id === f.id);
            if (localForFlock.length > 0) {
              mergedByFlock.push(...localForFlock);
              backfillTargets.push({ flockId: f.id, deps: localForFlock });
            }
          }
        }
        const knownFlockIds = new Set(loadedFlocks.map((f) => f.id));
        const orphanCached = cachedDeps.filter((d) => !knownFlockIds.has(d.flock_id));
        const finalDeps = [...mergedByFlock, ...orphanCached].sort((a, b) =>
          a.departure_date.localeCompare(b.departure_date)
        );
        setDepartures(finalDeps);
        try {
          localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(finalDeps));
        } catch {
          // ignore
        }
        // Auto-backfill Supabase flocks.terms_version for any troop cached only in localStorage
        for (const target of backfillTargets) {
          void flockDb
            .from("flocks")
            .update({ terms_version: serializeDeparturesBackup(target.deps) })
            .eq("id", target.flockId);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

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
    } else if (globalIncludeStay) {
      setStayIncluded(true);
      setStaySource("stay_listing");
      setInclusionsText("Verified Xplorwing vehicle & driver\nShared stay accommodation");
    } else {
      setStayIncluded(false);
      setStaySource("none");
      setInclusionsText("Verified Xplorwing vehicle & driver");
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
  const effectiveStayCost = globalIncludeStay && stayIncluded ? Number(stayCost) || 0 : 0;
  const effectiveEntryTicketsCost = globalMiscEntryTickets && entryTicketsIncluded
    ? entryTicketItems.reduce((sum, item) => sum + (Number(item.price) || 0), 0)
    : 0;
  const effectiveActivitiesCost = globalMiscActivities && activitiesIncluded
    ? activityItems.reduce((sum, item) => sum + (Number(item.price) || 0), 0)
    : 0;
  const effectiveMiscCost = effectiveEntryTicketsCost + effectiveActivitiesCost;
  const basePoolContribution = effectiveVehicleCost + effectiveStayCost + effectiveMiscCost;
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
    if (!title.trim() || !destination.trim()) {
      toast.error("Please fill in Troop Title and Destination in Basic Info.");
      setBuilderStep(1);
      return;
    }
    const effectiveDepDate = departureDate || scheduledDeps[0]?.date || "";
    const effectiveRetDate = returnDate || effectiveDepDate;
    if (!effectiveDepDate || !effectiveRetDate) {
      toast.error("Please select Departure and Return dates in Departure / Itinerary.");
      setBuilderStep(3);
      return;
    }

    setCreatingFlock(true);
    try {
      const depDate = new Date(departureDate);
      const cutoffDate = new Date(depDate);
      cutoffDate.setDate(cutoffDate.getDate() - settings.cutoff_days_before_departure);

      const slug = `${slugifyTitle(title)}-${Date.now().toString(36).slice(-4)}`;
      const miscInclusions = [
        ...(globalMiscEntryTickets && entryTicketsIncluded
          ? entryTicketItems
              .filter((x) => x.name.trim())
              .map((x) => `Entry Ticket: ${x.name.trim()} (₹${Number(x.price) || 0})`)
          : []),
        ...(globalMiscActivities && activitiesIncluded
          ? activityItems
              .filter((x) => x.name.trim())
              .map((x) => `Activity: ${x.name.trim()} (₹${Number(x.price) || 0})`)
          : []),
      ];
      const effectiveHasStay = globalIncludeStay && stayIncluded;
      const inclusionsArr = applyGroupPreferenceToInclusions(
        [
          ...inclusionsText
            .split("\n")
            .map((s) => s.trim())
            .filter((s) => Boolean(s) && (effectiveHasStay || !/stay\s*accommodation/i.test(s))),
          ...miscInclusions,
        ],
        groupPreference
      );
      const exclusionsArr = exclusionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      if (editingFlockId) {
        const updatePayload: Record<string, unknown> = {
          title: title.trim(),
          trip_scope: tripScope,
          origin_city: originCity.trim(),
          destination: destination.trim(),
          distance_km: distanceKm ? Number(distanceKm) : null,
          flock_type: flockType,
          departure_date: departureDate,
          departure_time: departureTime || "06:00",
          return_date: returnDate,
          return_time: returnTime || "21:00",
          cutoff_at: cutoffDate.toISOString(),
          min_members: Number(minMembers),
          max_members: Number(maxMembers),
          age_band_restriction: ageBand.trim() || null,
          women_only: womenOnly,
          visibility: flockVisibility,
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
          platform_fee: 0,
          organizer_cost: calculatedOrganizerCost,
          per_person_max_price: maxPerPerson,
          current_per_person_price: maxPerPerson,
          inclusions: inclusionsArr,
          exclusions: exclusionsArr,
          itinerary,
          cover_image: coverImage.trim() || null,
          description: description.trim() || null,
          ...(vehicleTierCosts
            ? {
                terms_version: buildFlockTermsMetadata({
                  baseTermsVersion: flocks.find((fl) => fl.id === editingFlockId)?.terms_version,
                  tiers: vehicleTierCosts,
                }),
              }
            : {}),
          updated_at: new Date().toISOString(),
        };
        let { error: updErr } = await flockDb
          .from("flocks")
          .update(updatePayload)
          .eq("id", editingFlockId);
        if (updErr && updErr.message?.toLowerCase().includes("visibility")) {
          const { visibility: _omit, ...fallbackUpdate } = updatePayload;
          const retry = await flockDb
            .from("flocks")
            .update(fallbackUpdate)
            .eq("id", editingFlockId);
          updErr = retry.error;
        }
        if (updErr) throw new Error(updErr.message || "Failed to update Troop");

        if (scheduledDeps.length > 0) {
          const depPayloads = scheduledDeps.map((sd) => {
            const retDt = new Date(`${sd.date}T00:00:00`);
            retDt.setDate(retDt.getDate() + Math.max(0, tripDays - 1));
            const retStr = `${retDt.getFullYear()}-${String(retDt.getMonth() + 1).padStart(2, "0")}-${String(retDt.getDate()).padStart(2, "0")}`;
            const mappedStatus: FlockDepartureStatus = sd.status === "Sold out" ? "Full" : sd.status;
            return {
              flock_id: editingFlockId,
              itinerary_id: editingFlockId,
              departure_date: sd.date,
              return_date: sd.returnDate || retStr,
              max_capacity: Number(sd.seats) || Number(maxMembers) || 7,
              joined_members: Number(sd.booked) || 0,
              pricing: maxPerPerson,
              departure_status: mappedStatus,
              vehicle_allocation: vehicleIncluded ? vehicleType.trim() : "Self-arrival",
              booking_status: (mappedStatus === "Full" || mappedStatus === "Cancelled" ? "closed" : "open") as FlockDepartureBookingStatus,
            };
          });
          let insDeps: FlockDeparture[] | null = null;
          let insDepErr: { message?: string } | null = null;
          const rpcBulk = await flockDb.rpc<FlockDeparture[]>("save_flock_departures_bulk", {
            p_flock_id: editingFlockId,
            p_departures: depPayloads,
          });
          if (!rpcBulk.error && Array.isArray(rpcBulk.data)) {
            insDeps = rpcBulk.data;
          } else {
            await flockDb.from("flock_departures").delete().eq("flock_id", editingFlockId);
            const directIns = await flockDb
              .from<FlockDeparture[]>("flock_departures")
              .insert(depPayloads)
              .select("*");
            insDeps = directIns.data;
            insDepErr = directIns.error;
          }
          const resolvedDeps: FlockDeparture[] =
            !insDepErr && Array.isArray(insDeps) && insDeps.length > 0
              ? insDeps
              : depPayloads.map((p, idx) => ({
                  ...p,
                  id: `dep-${Date.now()}-${idx}`,
                  available_capacity: Math.max(0, p.max_capacity - p.joined_members),
                }));
          const backupOk = await persistDeparturesBackupToFlock(editingFlockId, resolvedDeps);
          if (insDepErr && !backupOk) {
            toast.warning(`Departures cached locally only (${insDepErr.message || "run flock_departures migration in Supabase"} so other browsers can see them).`);
          }
          const others = departures.filter((d) => d.flock_id !== editingFlockId);
          const nextDeps: FlockDeparture[] = [...others, ...resolvedDeps];
          setDepartures(nextDeps);
          try {
            localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(nextDeps));
          } catch {
            // ignore
          }
        }

        toast.success(`"${title.trim()}" updated!`);
        setEditingFlockId(null);
        setScheduledDeps([]);
        setBuilderStep(1);
        await loadAll();
        setActiveTab("existing-flocks");
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set("tab", "existing-flocks");
            return next;
          },
          { replace: true }
        );
        return;
      }

      const insertPayload: Record<string, unknown> = {
          slug,
          title: title.trim(),
          trip_scope: tripScope,
          origin_city: originCity.trim(),
          destination: destination.trim(),
          distance_km: distanceKm ? Number(distanceKm) : null,
          flock_type: flockType,
          status: "forming",
          departure_date: effectiveDepDate,
          departure_time: departureTime || "06:00",
          return_date: effectiveRetDate,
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
          visibility: flockVisibility,
          ...(vehicleTierCosts
            ? {
                terms_version: buildFlockTermsMetadata({
                  tiers: vehicleTierCosts,
                }),
              }
            : {}),
      };

      let { data: inserted, error } = await flockDb
        .from("flocks")
        .insert(insertPayload)
        .select("id")
        .single<{ id: string }>();
      if (error && error.message?.toLowerCase().includes("visibility")) {
        const { visibility: _omit, ...fallbackPayload } = insertPayload;
        const retry = await flockDb
          .from("flocks")
          .insert(fallbackPayload)
          .select("id")
          .single<{ id: string }>();
        inserted = retry.data;
        error = retry.error;
      }

      if (error || !inserted) throw new Error(error?.message || "Failed to create Troop");

      if (linkedCreatorId) {
        await flockDb.from("flock_members").insert({
          flock_id: inserted.id,
          user_id: linkedCreatorId,
          status: "queued",
          queue_position: 1,
          amount_due: maxPerPerson,
        });
      }

      if (scheduledDeps.length > 0) {
        const depPayloads = scheduledDeps.map((sd) => {
          const retDt = new Date(`${sd.date}T00:00:00`);
          retDt.setDate(retDt.getDate() + Math.max(0, tripDays - 1));
          const retStr = `${retDt.getFullYear()}-${String(retDt.getMonth() + 1).padStart(2, "0")}-${String(retDt.getDate()).padStart(2, "0")}`;
          const mappedStatus: FlockDepartureStatus =
            sd.status === "Sold out" ? "Full" : sd.status;
          return {
            flock_id: inserted.id,
            itinerary_id: slug,
            departure_date: sd.date,
            return_date: sd.returnDate || retStr,
            max_capacity: Number(sd.seats) || Number(maxMembers) || 7,
            joined_members: Number(sd.booked) || 0,
            pricing: maxPerPerson,
            departure_status: mappedStatus,
            vehicle_allocation: vehicleIncluded ? vehicleType.trim() : "Self-arrival",
            booking_status: (mappedStatus === "Full" || mappedStatus === "Cancelled" ? "closed" : "open") as FlockDepartureBookingStatus,
          };
        });
        let insDeps: FlockDeparture[] | null = null;
        let insDepErr: { message?: string } | null = null;
        const rpcBulk = await flockDb.rpc<FlockDeparture[]>("save_flock_departures_bulk", {
          p_flock_id: inserted.id,
          p_departures: depPayloads,
        });
        if (!rpcBulk.error && Array.isArray(rpcBulk.data)) {
          insDeps = rpcBulk.data;
        } else {
          const directIns = await flockDb
            .from<FlockDeparture[]>("flock_departures")
            .insert(depPayloads)
            .select("*");
          insDeps = directIns.data;
          insDepErr = directIns.error;
        }
        const resolvedDeps: FlockDeparture[] =
          !insDepErr && Array.isArray(insDeps) && insDeps.length > 0
            ? insDeps
            : depPayloads.map((p, idx) => ({
                ...p,
                id: `dep-${Date.now()}-${idx}`,
                available_capacity: Math.max(0, p.max_capacity - p.joined_members),
              }));
        const backupOk = await persistDeparturesBackupToFlock(inserted.id, resolvedDeps);
        if (insDepErr && !backupOk) {
          toast.warning(`Departures cached locally only (${insDepErr.message || "run flock_departures migration in Supabase"} so other browsers can see them).`);
        }
        const nextDeps: FlockDeparture[] = [...departures, ...resolvedDeps];
        setDepartures(nextDeps);
        try {
          localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(nextDeps));
        } catch {
          // ignore
        }
      }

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

      toast.success("Troop published! Now visible in Existing Troops.");
      try {
        localStorage.removeItem(FLOCK_DRAFT_KEY);
      } catch {
        // ignore
      }
      setTitle("");
      setDestination("");
      setDescription("");
      setItinerary([]);
      setEntryTicketItems([]);
      setActivityItems([]);
      setScheduledDeps([]);
      setSelectedDepIds([]);
      setBulkFromDate("");
      setBulkToDate("");
      setBulkSeatsPerDate(String(maxMembers || 7));
      setQuickDepDate("");
      setQuickDepSeats(String(maxMembers || 7));
      setDepartureDate("");
      setReturnDate("");
      setLinkedProposalId(null);
      setLinkedCreatorId(null);
      setFlockVisibility("public");
      setGroupPreference("open");
      setWomenOnly(false);
      setVehicleTierCosts(null);
      setBuilderStep(1);
      await loadAll();
      setActiveTab("existing-flocks");
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("tab", "existing-flocks");
          return next;
        },
        { replace: true }
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not create Troop");
    } finally {
      setCreatingFlock(false);
    }
  };

  const [launchingProposalId, setLaunchingProposalId] = useState<string | null>(null);

  const handleLaunchProposalDirectly = async (p: FlockProposal) => {
    setLaunchingProposalId(p.id);
    try {
      const depDate = new Date(p.departure_date);
      const cutoffDate = new Date(depDate);
      cutoffDate.setDate(cutoffDate.getDate() - settings.cutoff_days_before_departure);

      const rawText = p.itinerary_idea || "";
      const parsedItinerary: Array<{ day: number; title: string; details: string }> = [];
      const dayRegex = /Day\s+(\d+)\s*\(([^)]+)\):\s*([\s\S]*?)(?=(?:\n\nDay\s+\d+\s*\(|\n\nCab:|\n\nPricing:|$))/g;
      let match: RegExpExecArray | null;
      while ((match = dayRegex.exec(rawText)) !== null) {
        parsedItinerary.push({
          day: Number(match[1]),
          title: match[2].trim(),
          details: match[3].trim(),
        });
      }

      const cabMatch = rawText.match(/Cab:\s*([^\n·]+)/i);
      const stayMatch = rawText.match(/Stay:\s*([^\n]+)/i);
      const vehCostMatch = rawText.match(/Vehicle\s*₹(\d+)/i);
      const stayCostMatch = rawText.match(/Stay\s*₹(\d+)/i);
      const distMatch = rawText.match(/Distance\s*(\d+)\s*km/i);

      const budget = getProposalBudget(p);
      const sameDay = p.departure_date === p.return_date;
      const minM = p.flock_type === "led" ? settings.led_flock_min : settings.small_flock_min;
      const maxM =
        p.flock_type === "led"
          ? Math.max(15, p.preferred_group_size || minM, minM)
          : Math.min(7, Math.max(p.preferred_group_size || minM, minM));
      const vehCost = budget.transportCost;
      const stCost = budget.stayCost;
      const stayLabel = budget.stayLabel;
      const hasStay = !sameDay && budget.hasStay;
      const total = vehCost + (hasStay ? stCost : 0) + budget.miscCost;
      const perMax = Math.round(total / Math.max(1, minM));
      const launchPref: "open" | "women" | "men" = p.women_only
        ? "women"
        : /\bmen[\s-]+only\b/i.test(rawText)
          ? "men"
          : "open";
      const launchInclusions = applyGroupPreferenceToInclusions(
        [
          "Verified Xplorwing vehicle & driver",
          ...(hasStay ? ["Shared stay accommodation"] : []),
          ...budget.entryTickets.map((t) => `Entry Ticket: ${t.name} (₹${t.price})`),
          ...budget.activities.map((a) => `Activity: ${a.name} (₹${a.price})`),
        ],
        launchPref
      );

      const descClean = rawText
        .split(/\n\nDay\s+\d+\s*\(/)[0]
        ?.replace(/\n\nCab:[\s\S]*/i, "")
        ?.replace(/\n\nPricing:[\s\S]*/i, "")
        .trim();

      const slug = `${slugifyTitle(p.title)}-${Date.now().toString(36).slice(-4)}`;

      const launchPayload: Record<string, unknown> = {
          slug,
          title: p.title.trim(),
          trip_scope: sameDay ? "day_trip" : "outstation",
          origin_city: p.origin_city.trim(),
          destination: p.destination.trim(),
          distance_km: distMatch ? Number(distMatch[1]) : null,
          flock_type: p.flock_type,
          status: "forming",
          departure_date: p.departure_date,
          departure_time: "06:00",
          return_date: p.return_date,
          return_time: "21:00",
          cutoff_at: cutoffDate.toISOString(),
          min_members: minM,
          max_members: maxM,
          age_band_restriction: p.age_band_restriction || null,
          women_only: p.women_only,
          vehicle_included: true,
          vehicle_source: "custom",
          vehicle_id: null,
          vehicle_rate_mode: "fixed",
          vehicle_base_rate: vehCost,
          vehicle_type: cabMatch ? cabMatch[1].trim() : "Xplorwing Cab",
          stay_included: hasStay,
          stay_source: hasStay ? "custom" : "none",
          stay_listing_id: null,
          stay_type: hasStay ? stayLabel : "No stay required",
          stay_occupancy: hasStay ? "Shared occupancy (twin/triple)" : "Day / Local trip",
          private_room_enabled: false,
          private_room_supplement: 0,
          vehicle_cost: vehCost,
          stay_cost: hasStay ? stCost : 0,
          platform_fee: 0,
          organizer_cost: 0,
          per_person_max_price: perMax,
          current_per_person_price: perMax,
          inclusions: launchInclusions,
          exclusions: ["Food & meals", "Entry tickets & activities", "Personal expenses"],
          itinerary: parsedItinerary,
          cover_image: null,
          description: descClean || null,
          proposal_id: p.id,
          creator_user_id: p.creator_user_id,
          visibility: p.visibility || "private",
      };

      let { data: inserted, error } = await flockDb
        .from("flocks")
        .insert(launchPayload)
        .select("id")
        .single<{ id: string }>();
      if (error && error.message?.toLowerCase().includes("visibility")) {
        const { visibility: _omit, ...fallbackPayload } = launchPayload;
        const retry = await flockDb
          .from("flocks")
          .insert(fallbackPayload)
          .select("id")
          .single<{ id: string }>();
        inserted = retry.data;
        error = retry.error;
      }

      if (error || !inserted) throw new Error(error?.message || "Failed to launch Troop");

      if (p.creator_user_id) {
        await flockDb.from("flock_members").insert({
          flock_id: inserted.id,
          user_id: p.creator_user_id,
          status: "queued",
          queue_position: 1,
          amount_due: perMax,
        });
      }

      await flockDb
        .from("flock_proposals")
        .update({
          status: "approved",
          created_flock_id: inserted.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", p.id);

      setSelectedProposal(null);
      toast.success(`"${p.title}" launched live! Visible on Troops UI & Existing Troops.`);
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not launch proposal");
    } finally {
      setLaunchingProposalId(null);
    }
  };

  const persistDeparturesBackupToFlock = async (
    targetFlockId: string,
    targetDeps: FlockDeparture[]
  ): Promise<boolean> => {
    try {
      const existingTerms = flocks.find((fl) => fl.id === targetFlockId)?.terms_version;
      const serialized = serializeDeparturesBackup(
        targetDeps,
        buildFlockTermsMetadata({
          baseTermsVersion: existingTerms,
          tiers: vehicleTierCosts ?? undefined,
        })
      );
      const { error } = await flockDb
        .from("flocks")
        .update({ terms_version: serialized })
        .eq("id", targetFlockId);
      return !error;
    } catch {
      return false;
    }
  };

  const persistScheduledDeparturesToDb = async (
    targetFlockId: string,
    itinerarySlug: string,
    rows: Array<{ id: string; date: string; returnDate?: string; seats: number; booked: number; status: "Open" | "Sold out" | "Scheduled" | "Cancelled" }>
  ): Promise<FlockDeparture[] | null> => {
    if (rows.length === 0) return [];
    setSavingDepartures(true);
    try {
      const depPayloads = rows.map((sd) => {
        const retDt = new Date(`${sd.date}T00:00:00`);
        retDt.setDate(retDt.getDate() + Math.max(0, tripDays - 1));
        const retStr = `${retDt.getFullYear()}-${String(retDt.getMonth() + 1).padStart(2, "0")}-${String(retDt.getDate()).padStart(2, "0")}`;
        const mappedStatus: FlockDepartureStatus = sd.status === "Sold out" ? "Full" : sd.status;
        return {
          flock_id: targetFlockId,
          itinerary_id: itinerarySlug,
          departure_date: sd.date,
          return_date: sd.returnDate || retStr,
          max_capacity: Number(sd.seats) || Number(maxMembers) || 7,
          joined_members: Number(sd.booked) || 0,
          pricing: maxPerPerson,
          departure_status: mappedStatus,
          vehicle_allocation: vehicleIncluded ? vehicleType.trim() : "Self-arrival",
          booking_status: (mappedStatus === "Full" || mappedStatus === "Cancelled" ? "closed" : "open") as FlockDepartureBookingStatus,
        };
      });

      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const existingRows: Array<{ id: string; payload: (typeof depPayloads)[number] }> = [];
      const newPayloads: typeof depPayloads = [];

      rows.forEach((sd, idx) => {
        if (uuidPattern.test(sd.id)) {
          existingRows.push({ id: sd.id, payload: depPayloads[idx] });
        } else {
          newPayloads.push(depPayloads[idx]);
        }
      });

      const savedRows: FlockDeparture[] = [];

      // 1. Update existing DB rows in-place (never deletes rows referenced by flock_members)
      for (const item of existingRows) {
        const { data: updated, error: updErr } = await flockDb
          .from<FlockDeparture>("flock_departures")
          .update(item.payload)
          .eq("id", item.id)
          .select("*")
          .maybeSingle();
        if (!updErr && updated) {
          savedRows.push(updated);
        } else {
          savedRows.push({
            ...item.payload,
            id: item.id,
            available_capacity: Math.max(0, item.payload.max_capacity - item.payload.joined_members),
          });
        }
      }

      // 2. Insert newly added rows
      if (newPayloads.length > 0) {
        const { data: inserted, error: insErr } = await flockDb
          .from<FlockDeparture[]>("flock_departures")
          .insert(newPayloads)
          .select("*");
        if (!insErr && Array.isArray(inserted) && inserted.length > 0) {
          savedRows.push(...inserted);
        } else {
          if (insErr && !isFlockSchemaMissing(insErr)) {
            console.warn("[AdminFlocks] flock_departures insert fallback to backup:", insErr.message);
          }
          savedRows.push(
            ...newPayloads.map((p, idx) => ({
              ...p,
              id: `dep-${Date.now()}-${idx}`,
              available_capacity: Math.max(0, p.max_capacity - p.joined_members),
            }))
          );
        }
      }

      savedRows.sort((a, b) => a.departure_date.localeCompare(b.departure_date));

      const others = departures.filter((d) => d.flock_id !== targetFlockId);
      const nextDeps = [...others, ...savedRows];
      await persistDeparturesBackupToFlock(targetFlockId, savedRows);
      setDepartures(nextDeps);
      try {
        localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(nextDeps));
      } catch {
        // ignore
      }
      return savedRows;
    } finally {
      setSavingDepartures(false);
    }
  };

  const handleDeleteScheduledRows = async (idsToDelete: string[]) => {
    if (idsToDelete.length === 0) return;
    const targetRows = scheduledDeps.filter((r) => idsToDelete.includes(r.id));
    const bookedRowsCount = targetRows.filter((r) => r.booked > 0).length;
    const confirmMsg =
      bookedRowsCount > 0
        ? `${bookedRowsCount} of ${targetRows.length} selected departure(s) have existing bookings. Delete anyway?`
        : `Delete ${targetRows.length} scheduled departure date${targetRows.length === 1 ? "" : "s"}?`;
    const confirmed = window.confirm(confirmMsg);
    if (!confirmed) return;

    const deletedDeparturesSnapshot = editingFlockId
      ? departures.filter((d) => idsToDelete.includes(d.id))
      : [];

    if (editingFlockId) {
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const dbIds = idsToDelete.filter((x) => uuidPattern.test(x));
      if (dbIds.length > 0) {
        const rpcRes = await flockDb.rpc<number>("delete_flock_departures", {
          p_flock_id: editingFlockId,
          p_departure_ids: dbIds,
        });
        if (rpcRes.error) {
          // Remove departure-linked member rows first so ON DELETE SET NULL cannot collide with idx_flock_members_unique_legacy_no_dep
          await flockDb
            .from("flock_members")
            .delete()
            .in("departure_id", dbIds)
            .eq("flock_id", editingFlockId);
          const { error: delErr } = await flockDb
            .from("flock_departures")
            .delete()
            .in("id", dbIds)
            .eq("flock_id", editingFlockId);
          if (delErr && !isFlockSchemaMissing(delErr)) {
            toast.error(`Could not delete departure(s): ${delErr.message}`);
            return;
          }
          setMembers((prev) =>
            prev.filter((m) => !(m.flock_id === editingFlockId && m.departure_id && dbIds.includes(m.departure_id)))
          );
        }
      }
      const nextAll = departures.filter((d) => !idsToDelete.includes(d.id));
      await persistDeparturesBackupToFlock(
        editingFlockId,
        nextAll.filter((d) => d.flock_id === editingFlockId)
      );
      setDepartures(nextAll);
      try {
        localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(nextAll));
      } catch {
        // ignore
      }
    }

    setScheduledDeps((prev) => prev.filter((r) => !idsToDelete.includes(r.id)));
    setSelectedDepIds((prev) => prev.filter((id) => !idsToDelete.includes(id)));
    toast.success(`Removed ${targetRows.length} departure date${targetRows.length === 1 ? "" : "s"}.`, {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () => {
          void (async () => {
            try {
              if (editingFlockId && deletedDeparturesSnapshot.length > 0) {
                await flockDb.from("flock_departures").insert(deletedDeparturesSnapshot);
                const restoredAll = [...departures.filter((d) => !idsToDelete.includes(d.id)), ...deletedDeparturesSnapshot];
                await persistDeparturesBackupToFlock(
                  editingFlockId,
                  restoredAll.filter((d) => d.flock_id === editingFlockId)
                );
                setDepartures(restoredAll);
                try {
                  localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(restoredAll));
                } catch {
                  // ignore
                }
              }
              setScheduledDeps((prev) =>
                [...prev, ...targetRows].sort((a, b) => a.date.localeCompare(b.date))
              );
              toast.success("Departure date(s) restored");
            } catch (undoErr: unknown) {
              toast.error(undoErr instanceof Error ? undoErr.message : "Could not undo delete");
            }
          })();
        },
      },
    });
  };

  const handleEditAdminFlock = async (f: FlockRecord, initialStep = 1) => {
    setEditingFlockId(f.id);
    setSelectedDepIds([]);
    setLoadingDepartures(true);
    try {
      const depRes = await flockDb
        .from<FlockDeparture[]>("flock_departures")
        .select("*")
        .eq("flock_id", f.id)
        .order("departure_date", { ascending: true });
      const dbRows = !depRes.error && Array.isArray(depRes.data) ? depRes.data : [];
      const backupRows = parseDeparturesBackup(f.terms_version, f.id);
      const localRows = departures.filter((d) => d.flock_id === f.id);
      const mergedMap = new Map<string, FlockDeparture>();
      if (f.departure_date) {
        mergedMap.set(f.departure_date.slice(0, 10), {
          id: `primary-${f.id}`,
          flock_id: f.id,
          itinerary_id: f.id,
          departure_date: f.departure_date,
          return_date: f.return_date || f.departure_date,
          max_capacity: f.max_members || 7,
          joined_members: 0,
          pricing: f.current_per_person_price || f.per_person_max_price || 0,
          departure_status: "Open",
          vehicle_allocation: f.vehicle_type || "Cab",
          booking_status: "open",
          available_capacity: f.max_members || 7,
        });
      }
      for (const r of [...backupRows, ...localRows, ...dbRows]) {
        if (r?.departure_date) mergedMap.set(r.departure_date.slice(0, 10), r);
      }
      const mergedRows = Array.from(mergedMap.values()).sort((a, b) =>
        a.departure_date.localeCompare(b.departure_date)
      );
      const activeFlockMembers = members.filter(
        (m) =>
          m.flock_id === f.id &&
          (m.status === "queued" || m.status === "awaiting_payment" || m.status === "paid")
      );
      const mapped = mergedRows.map((d, idx) => {
        const scopedCount = activeFlockMembers.filter((m) =>
          m.departure_id ? m.departure_id === d.id : idx === 0
        ).length;
        const liveBooked = Math.max(Number(d.joined_members) || 0, scopedCount);
        const cap = Math.max(1, Number(d.max_capacity) || Number(f.max_members) || 1);
        const derivedStatus =
          d.departure_status === "Full" || liveBooked >= cap ? "Sold out" : d.departure_status;
        return {
          id: d.id,
          date: d.departure_date,
          returnDate: d.return_date ?? undefined,
          seats: cap,
          booked: liveBooked,
          status: derivedStatus as
            | "Open"
            | "Sold out"
            | "Scheduled"
            | "Cancelled",
        };
      });
      setScheduledDeps(mapped);
    } finally {
      setLoadingDepartures(false);
    }
    const editDurDays = computeTripDays(f.departure_date, f.return_date);
    setBulkTripMode(editDurDays <= 1 && f.trip_scope !== "outstation" ? "one_day" : "multi_day");
    const defBulkStart = new Date();
    defBulkStart.setDate(defBulkStart.getDate() + 4);
    const defBulkEnd = new Date(defBulkStart);
    defBulkEnd.setMonth(defBulkEnd.getMonth() + 1);
    setBulkFromDate(
      `${defBulkStart.getFullYear()}-${String(defBulkStart.getMonth() + 1).padStart(2, "0")}-${String(defBulkStart.getDate()).padStart(2, "0")}`
    );
    setBulkToDate(
      `${defBulkEnd.getFullYear()}-${String(defBulkEnd.getMonth() + 1).padStart(2, "0")}-${String(defBulkEnd.getDate()).padStart(2, "0")}`
    );
    setBulkSeatsPerDate(String(f.max_members || maxMembers || 7));
    setQuickDepDate("");
    setQuickDepReturnDate("");
    setQuickDepSeats(String(f.max_members || maxMembers || 7));
    setLinkedProposalId(f.proposal_id ?? null);
    setLinkedCreatorId(f.creator_user_id ?? null);
    setTitle(f.title);
    setTripScope(f.trip_scope || "outstation");
    setOriginCity(FIXED_ORIGIN_CITY);
    setOriginCoords(FIXED_ORIGIN_COORDS);
    setDestination(f.destination);
    setDistanceKm(f.distance_km ? String(f.distance_km) : "");
    setFlockType(f.flock_type);
    setMinMembers(f.min_members);
    setMaxMembers(f.max_members);
    setDepartureDate(f.departure_date);
    setDepartureTime(f.departure_time || "06:00 AM");
    setReturnDate(f.return_date);
    setReturnTime(f.return_time || "09:00 PM");
    setAgeBand(f.age_band_restriction ?? "");
    setWomenOnly(Boolean(f.women_only));
    setGroupPreference(f.women_only ? "women" : isMenOnlyFlock(f) ? "men" : "open");
    setFlockVisibility(f.visibility === "private" ? "private" : "public");
    setVehicleIncluded(f.vehicle_included !== false);
    setVehicleSource(f.vehicle_source || "custom");
    setVehicleType(f.vehicle_type || "Xplorwing Cab");
    setVehicleCost(Number(f.vehicle_cost) || 0);
    setVehicleTierCosts(parseVehicleTiers(f.terms_version));
    setStayIncluded(f.stay_included !== false);
    setStaySource(f.stay_source || "custom");
    setStayType(f.stay_type || "Homestay / Boutique Stay");
    setStayOccupancy(f.stay_occupancy || "Shared occupancy (twin/triple)");
    setStayCost(Number(f.stay_cost) || 0);
    setPrivateRoomEnabled(Boolean(f.private_room_enabled));
    setPrivateSupplement(Number(f.private_room_supplement) || 0);
    setDescription(f.description || "");
    const rawInclusions = Array.isArray(f.inclusions) ? f.inclusions : [];
    const parsedMisc = parseIncludedMiscBreakdown(rawInclusions);
    setEntryTicketItems(
      parsedMisc.entryTickets.map((t, idx) => ({
        id: `et-${f.id}-${idx}`,
        name: t.name,
        price: t.price > 0 ? String(t.price) : "",
      }))
    );
    setActivityItems(
      parsedMisc.activities.map((a, idx) => ({
        id: `act-${f.id}-${idx}`,
        name: a.name,
        price: a.price > 0 ? String(a.price) : "",
      }))
    );
    setInclusionsText(
      rawInclusions
        .filter(
          (line) =>
            !/^(Entry Ticket|Activity):/i.test(line.trim()) &&
            !/^men[-\s]+only(\s+group|\s+trip)?$/i.test(line.trim())
        )
        .join("\n")
    );
    setExclusionsText(Array.isArray(f.exclusions) ? f.exclusions.join("\n") : "");
    setItinerary(Array.isArray(f.itinerary) ? f.itinerary : []);
    setBuilderStep(initialStep);
    setActiveTab("existing-flocks");
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", "existing-flocks");
        return next;
      },
      { replace: true }
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.info(`Editing "${f.title}"`);
  };

  const cancelEditFlock = () => {
    setEditingFlockId(null);
    setLinkedProposalId(null);
    setLinkedCreatorId(null);
    setTitle("");
    setDestination("");
    setDescription("");
    setItinerary([]);
    setEntryTicketItems([]);
    setActivityItems([]);
    setScheduledDeps([]);
    setSelectedDepIds([]);
    setBulkFromDate("");
    setBulkToDate("");
    setBulkSeatsPerDate("");
    setQuickDepDate("");
    setQuickDepSeats("");
    setDepartureDate("");
    setReturnDate("");
    setFlockVisibility("public");
    setGroupPreference("open");
    setWomenOnly(false);
    setVehicleTierCosts(null);
    setBuilderStep(1);
  };

  const prefillFromProposal = (p: FlockProposal) => {
    const budget = getProposalBudget(p);
    const rawIdea = p.itinerary_idea || "";
    const pref: "open" | "women" | "men" = p.women_only
      ? "women"
      : /\bmen[\s-]+only\b/i.test(rawIdea)
        ? "men"
        : "open";
    const resolvedMax =
      p.flock_type === "led"
        ? Math.max(15, settings.led_flock_min || 15, p.preferred_group_size || 15)
        : Math.min(7, Math.max(settings.small_flock_min || 3, p.preferred_group_size || 7));
    const cleanDesc = rawIdea
      .split(/\n\nDay\s+\d+\s*\(/)[0]
      ?.replace(/\n\nCab:[\s\S]*/i, "")
      ?.replace(/\n\nPricing:[\s\S]*/i, "")
      .trim();

    setLinkedProposalId(p.id);
    setLinkedCreatorId(p.creator_user_id);
    setTitle(p.title);
    setOriginCity(FIXED_ORIGIN_CITY);
    setOriginCoords(FIXED_ORIGIN_COORDS);
    setDestination(p.destination);
    setDepartureDate(p.departure_date);
    setReturnDate(p.return_date);
    const sameDay = p.departure_date === p.return_date;
    setTripScope(sameDay ? "day_trip" : "outstation");
    setFlockType(p.flock_type);
    setMinMembers(p.flock_type === "led" ? settings.led_flock_min : settings.small_flock_min);
    setMaxMembers(resolvedMax);
    setBulkSeatsPerDate(String(resolvedMax));
    setQuickDepSeats(String(resolvedMax));
    setWomenOnly(pref === "women");
    setGroupPreference(pref);
    setFlockVisibility(p.visibility === "public" ? "public" : "private");
    setAgeBand(p.age_band_restriction ?? "");
    setVehicleIncluded(true);
    setVehicleType(budget.cabLabel || "Xplorwing Cab");
    setVehicleCost(budget.transportCost);
    setStayIncluded(!sameDay && budget.hasStay);
    setStayType(budget.hasStay ? budget.stayLabel : "No stay required");
    setStayCost(!sameDay && budget.hasStay ? budget.stayCost : 0);
    setEntryTicketItems(
      budget.entryTickets.map((t, idx) => ({
        id: `et-prop-${p.id}-${idx}`,
        name: t.name,
        price: t.price > 0 ? String(t.price) : "",
      }))
    );
    setActivityItems(
      budget.activities.map((a, idx) => ({
        id: `act-prop-${p.id}-${idx}`,
        name: a.name,
        price: a.price > 0 ? String(a.price) : "",
      }))
    );
    setDescription((cleanDesc || p.title).slice(0, 200));
    setBuilderStep(1);
    setActiveTab("flocks");
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("tab");
        return next;
      },
      { replace: true }
    );
    toast.info("Proposal loaded into the Troop Builder. Review & click Publish Troop.");
  };

  const handleSaveProposalComment = async (id: string, comment: string) => {
    setSavingProposalComment(true);
    try {
      await flockDb
        .from("flock_proposals")
        .update({ admin_notes: comment.trim() })
        .eq("id", id);
      toast.success("Comment saved");
      setSelectedProposal((prev) => (prev ? { ...prev, admin_notes: comment.trim() } : null));
      void loadAll();
    } finally {
      setSavingProposalComment(false);
    }
  };

  const handleDeleteProposal = async (id: string) => {
    if (!window.confirm("Permanently delete this proposal?")) return;
    const deletedProposal = proposals.find((item) => item.id === id) ?? null;
    try {
      const { error } = await flockDb.from("flock_proposals").delete().eq("id", id);
      if (error) throw new Error(error.message || "Failed to delete proposal");
      setProposals((prev) => prev.filter((item) => item.id !== id));
      if (selectedProposal?.id === id) setSelectedProposal(null);
      toast.success("Proposal deleted", {
        duration: 8000,
        action: deletedProposal
          ? {
              label: "Undo",
              onClick: () => {
                void (async () => {
                  try {
                    const { error: undoErr } = await flockDb
                      .from("flock_proposals")
                      .insert(deletedProposal);
                    if (undoErr) throw new Error(undoErr.message || "Could not restore proposal");
                    setProposals((prev) => [deletedProposal, ...prev.filter((item) => item.id !== deletedProposal.id)]);
                    toast.success("Proposal restored");
                  } catch (err: unknown) {
                    toast.error(err instanceof Error ? err.message : "Could not undo delete");
                  }
                })();
              },
            }
          : undefined,
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not delete proposal");
    }
  };

  const handleRejectProposal = async (id: string, customReason?: string) => {
    const reason = customReason !== undefined ? customReason : window.prompt("Rejection note for Creator:");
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
    setSelectedProposal(null);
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
    toast.success(approve ? "Organizer locked onto Troop" : "Lock rejected");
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

    toast.success("Troop marked completed! Completion rewards & settlement generated.");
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
          cancellation_reason: "Troop cancelled by Xplorwing Admin",
          cancellation_refund_amount: m.amount_paid,
          cancellation_refund_status: m.amount_paid > 0 ? "pending" : "none",
        })
        .eq("id", m.id);
    }
    toast.success("Troop cancelled and refunds queued.");
    void loadAll();
  };

  const handleDeleteFlock = async (flock: FlockRecord) => {
    const paidCnt = members.filter((m) => m.flock_id === flock.id && m.status === "paid").length;
    if (
      !window.confirm(
        paidCnt > 0
          ? `"${flock.title}" has ${paidCnt} paid member(s). Permanently remove this troop?`
          : `Permanently remove "${flock.title}" from Existing Troops?`
      )
    ) {
      return;
    }
    const flockMembersSnapshot = members.filter((m) => m.flock_id === flock.id);
    const flockDeparturesSnapshot = departures.filter((d) => d.flock_id === flock.id);
    try {
      if (flock.proposal_id) {
        await flockDb
          .from("flock_proposals")
          .update({ created_flock_id: null })
          .eq("id", flock.proposal_id);
      }
      await flockDb.from("flock_members").delete().eq("flock_id", flock.id);
      const { error } = await flockDb.from("flocks").delete().eq("id", flock.id);
      if (error) throw new Error(error.message || "Failed to remove flock");
      setFlocks((prev) => prev.filter((item) => item.id !== flock.id));
      toast.success(`Removed "${flock.title}"`, {
        duration: 8000,
        action: {
          label: "Undo",
          onClick: () => {
            void (async () => {
              try {
                const { error: restoreErr } = await flockDb.from("flocks").insert(flock);
                if (restoreErr) throw new Error(restoreErr.message || "Could not restore flock");
                if (flock.proposal_id) {
                  await flockDb
                    .from("flock_proposals")
                    .update({ created_flock_id: flock.id })
                    .eq("id", flock.proposal_id);
                }
                if (flockMembersSnapshot.length > 0) {
                  await flockDb.from("flock_members").insert(flockMembersSnapshot);
                }
                if (flockDeparturesSnapshot.length > 0) {
                  await flockDb.from("flock_departures").insert(flockDeparturesSnapshot);
                }
                setFlocks((prev) => [flock, ...prev.filter((item) => item.id !== flock.id)]);
                toast.success(`Restored "${flock.title}"`);
                void loadAll();
              } catch (undoErr: unknown) {
                toast.error(undoErr instanceof Error ? undoErr.message : "Could not undo remove");
              }
            })();
          },
        },
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not remove flock");
    }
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

  const handleSaveMiscItems = async (kind: "tickets" | "activities") => {
    const items = kind === "tickets" ? entryTicketItems : activityItems;
    const label = kind === "tickets" ? "Entry Tickets" : "Activities";
    if (items.some((x) => !x.name.trim())) {
      toast.error(`Please enter a name for all ${label.toLowerCase()} before saving.`);
      return;
    }

    if (!editingFlockId) {
      toast.success(`${label} saved! Reflected in Step 5 Preview Budget Breakdown.`);
      return;
    }

    setSavingMiscKind(kind);
    try {
      const miscInclusions = [
        ...(globalMiscEntryTickets && entryTicketsIncluded
          ? entryTicketItems
              .filter((x) => x.name.trim())
              .map((x) => `Entry Ticket: ${x.name.trim()} (₹${Number(x.price) || 0})`)
          : []),
        ...(globalMiscActivities && activitiesIncluded
          ? activityItems
              .filter((x) => x.name.trim())
              .map((x) => `Activity: ${x.name.trim()} (₹${Number(x.price) || 0})`)
          : []),
      ];
      const baseInclusions = inclusionsText
        .split("\n")
        .map((s) => s.trim())
        .filter((s) => s && !/^(Entry Ticket|Activity):/i.test(s));
      const nextInclusions = [...baseInclusions, ...miscInclusions];

      const { error } = await flockDb
        .from("flocks")
        .update({
          inclusions: nextInclusions,
          per_person_max_price: maxPerPerson,
          current_per_person_price: maxPerPerson,
        })
        .eq("id", editingFlockId);

      if (error) {
        toast.error(`Failed to save ${label.toLowerCase()}: ${error.message}`);
        return;
      }

      setFlocks((prev) =>
        prev.map((fl) =>
          fl.id === editingFlockId
            ? {
                ...fl,
                inclusions: nextInclusions,
                per_person_max_price: maxPerPerson,
                current_per_person_price: maxPerPerson,
              }
            : fl
        )
      );
      toast.success(`${label} saved & updated in Budget Breakdown!`);
    } finally {
      setSavingMiscKind(null);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await saveFlockSettings(settings);
      toast.success("Troop settings saved!");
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
            <Users className="h-6 w-6 text-[#005445]" /> Wing Troops Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Connected to Vehicles, Car Rentals, Stays, Hotels, Resorts &amp; Service Cities.
          </p>
        </div>
      </div>

      {/* Admin Preview URL Bar */}
      <Card className="border-dashed border-[#005445]/40 bg-[#005445]/5">
        <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-bold text-[#005445]">Troop Module URL Previews (Hidden from Public Header)</p>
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
          <AlertTitle>Troop Migration Required</AlertTitle>
          <AlertDescription className="text-xs space-y-1">
            <p>
              Run <code className="bg-muted px-1 py-0.5 rounded">supabase/migrations/20261208000000_flock_system.sql</code> and{" "}
              <code className="bg-muted px-1 py-0.5 rounded">supabase/migrations/20261208000001_flock_advanced_backend.sql</code> in Supabase SQL Editor.
            </p>
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val === "flocks" && editingFlockId) {
            cancelEditFlock();
          }
          setActiveTab(val);
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            if (val === "flocks") next.delete("tab");
            else next.set("tab", val);
            return next;
          }, { replace: true });
        }}
        className="space-y-4"
      >
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="flocks">Create a Troop</TabsTrigger>
          <TabsTrigger value="existing-flocks">Existing Troops ({flocks.length})</TabsTrigger>
          <TabsTrigger value="proposals">Proposals ({proposals.filter((p) => p.status === "submitted").length} new)</TabsTrigger>
          <TabsTrigger value="verification">Wing Pass &amp; Organizers</TabsTrigger>
          <TabsTrigger value="refunds">Refunds &amp; Payouts ({pendingRefundMembers.length})</TabsTrigger>
          <TabsTrigger value="settings">
            <Settings2 className="h-3.5 w-3.5 mr-1.5" /> Troop Settings
          </TabsTrigger>
        </TabsList>

        {/* ── FLOCK BUILDER (Create New in "flocks" tab, or Inline Edit in "existing-flocks" tab) ── */}
        <TabsContent value="flocks" className="hidden" />
        {(activeTab === "flocks" || (activeTab === "existing-flocks" && Boolean(editingFlockId))) && (
          <div className="space-y-6">
          <Card className={editingFlockId ? "border-[#005445]/40 shadow-md" : undefined}>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex flex-wrap items-center gap-2">
                    {editingFlockId ? (
                      <>
                        <span>Editing Troop: {title || "Untitled"}</span>
                        <Badge className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D] text-[11px]">
                          Editing
                        </Badge>
                      </>
                    ) : linkedProposalId ? (
                      "Approve Proposal as Live Troop"
                    ) : (
                      "Create New Troop (Backend Connected)"
                    )}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {editingFlockId
                      ? `Updating "${title || "this Troop"}" inside Existing Troops. Click Update Troop on Step 5 to save changes.`
                      : "Select predefined Xplorwing cabs/vehicles or stay listings to auto-calculate costs, or toggle stays/private rooms off for local/day trips."}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  {editingFlockId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={cancelEditFlock}
                    >
                      <X className="h-3.5 w-3.5 mr-1.5" /> Cancel Edit
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => saveFlockDraft(true)}
                  >
                    <Save className="h-3.5 w-3.5 mr-1.5" /> Save as Draft
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-3">
                {[
                  { step: 1, label: "1. Basic Info" },
                  { step: 2, label: "2. Departure" },
                  { step: 3, label: "3. Itinerary" },
                  { step: 4, label: "4. Stay & Misc" },
                  { step: 5, label: "5. Preview" },
                ].map((s) => (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setBuilderStep(s.step)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${builderStep === s.step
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
              <form onSubmit={handleCreateFlock} noValidate className="space-y-6">
                {/* 1. Basics & Trip Scope */}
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
                      <div
                        className="relative min-h-10 max-h-20 overflow-y-auto w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs flex flex-wrap items-center gap-1.5 cursor-text focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2"
                        onClick={() => setDestDropdownOpen(true)}
                      >
                        {destination
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .map((place) => (
                            <Badge key={place} variant="secondary" className="text-[11px] flex items-center gap-1 pr-1 py-0.5">
                              <span>{place}</span>
                              <button
                                type="button"
                                className="hover:text-destructive"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const next = destination
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter((s) => s && s !== place);
                                  setDestination(next.join(", "));
                                }}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                        <input
                          type="text"
                          value={destSearch}
                          onFocus={() => setDestDropdownOpen(true)}
                          onBlur={() => setTimeout(() => setDestDropdownOpen(false), 180)}
                          onChange={(e) => {
                            setDestSearch(e.target.value);
                            setDestDropdownOpen(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const val = destSearch.trim();
                              if (!val) return;
                              const current = destination ? destination.split(",").map((s) => s.trim()).filter(Boolean) : [];
                              if (!current.some((c) => c.toLowerCase() === val.toLowerCase())) {
                                setDestination([...current, val].join(", "));
                              }
                              setDestSearch("");
                            }
                          }}
                          placeholder={destination ? "Add more..." : "Search Indian places..."}
                          className="flex-1 min-w-[100px] bg-transparent outline-none text-xs placeholder:text-muted-foreground"
                        />
                        <button
                          type="button"
                          aria-label="Toggle destinations dropdown"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDestDropdownOpen((o) => !o);
                          }}
                          className="ml-auto shrink-0 text-muted-foreground hover:text-foreground px-1 text-xs"
                        >
                          ▾
                        </button>
                      </div>
                      {destDropdownOpen && (
                          <div className="absolute left-0 top-full z-50 mt-1 w-full max-h-52 overflow-y-auto rounded-md border bg-popover p-1 shadow-md">
                            {INDIA_DESTINATIONS.filter((place) =>
                              place.toLowerCase().includes(destSearch.trim().toLowerCase())
                            )
                              .slice(0, 15)
                              .map((place) => {
                                const current = destination ? destination.split(",").map((s) => s.trim()).filter(Boolean) : [];
                                const isSelected = current.some((c) => c.toLowerCase() === place.toLowerCase());
                                return (
                                  <button
                                    key={place}
                                    type="button"
                                    className={`w-full text-left px-2.5 py-1.5 text-xs rounded flex items-center justify-between transition-colors ${
                                      isSelected ? "bg-[#005445]/10 text-[#005445] font-semibold" : "hover:bg-muted"
                                    }`}
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      if (isSelected) {
                                        setDestination(current.filter((c) => c.toLowerCase() !== place.toLowerCase()).join(", "));
                                      } else {
                                        setDestination([...current, place].join(", "));
                                      }
                                      setDestSearch("");
                                    }}
                                  >
                                    <span>{place}</span>
                                    {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-[#005445]" />}
                                  </button>
                                );
                              })}
                            {destSearch.trim() &&
                              !INDIA_DESTINATIONS.some((p) => p.toLowerCase() === destSearch.trim().toLowerCase()) && (
                                <button
                                  type="button"
                                  className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-muted text-[#005445] font-medium"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    const val = destSearch.trim();
                                    const current = destination ? destination.split(",").map((s) => s.trim()).filter(Boolean) : [];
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
                          const nextMax =
                            t === "led"
                              ? Math.max(15, settings.led_flock_max || 25)
                              : Math.min(7, Math.max(3, settings.small_flock_max || 7));
                          setMaxMembers(nextMax);
                          setBulkSeatsPerDate(String(nextMax));
                          setQuickDepSeats(String(nextMax));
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
                        <Input type="number" min={2} value={minMembers} readOnly disabled className="bg-muted/50 cursor-not-allowed" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Max Pax</Label>
                        <Select
                          value={String(
                            flockType === "small"
                              ? Math.min(7, Math.max(3, maxMembers))
                              : Math.max(15, maxMembers)
                          )}
                          onValueChange={(v) => {
                            const nextMax = Number(v);
                            setMaxMembers(nextMax);
                            setBulkSeatsPerDate(String(nextMax));
                            setQuickDepSeats(String(nextMax));
                          }}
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
                          setBulkTripMode(d <= 1 ? "one_day" : "multi_day");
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

                {/* 2. Departure (Bulk Add & Scheduled Departures - Tag 1 & Tag 2) */}
                <div className={builderStep === 2 ? "space-y-4 pt-3 border-t border-border" : "hidden"}>
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                    2. Departure Management
                  </Label>

                  {/* Tag - 2: Scheduled Departures */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="text-base font-bold text-[#005445] dark:text-foreground">
                          Scheduled Departures ({scheduledDeps.length})
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          Past dates are hidden automatically on the public page.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {selectedDepIds.length > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-10 text-destructive border-destructive/40 hover:bg-destructive/10"
                            onClick={() => void handleDeleteScheduledRows(selectedDepIds)}
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete Selected ({selectedDepIds.length})
                          </Button>
                        )}
                        {editingFlockId && scheduledDeps.length > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingDepartures}
                            className="h-10 bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 font-semibold"
                            onClick={async () => {
                              const saved = await persistScheduledDeparturesToDb(editingFlockId, editingFlockId, scheduledDeps);
                              if (saved) {
                                setScheduledDeps(
                                  saved.map((d) => ({
                                    id: d.id,
                                    date: d.departure_date,
                                    returnDate: d.return_date ?? undefined,
                                    seats: d.max_capacity,
                                    booked: d.joined_members,
                                    status: (d.departure_status === "Full" ? "Sold out" : d.departure_status) as
                                      | "Open"
                                      | "Sold out"
                                      | "Scheduled"
                                      | "Cancelled",
                                  }))
                                );
                                await loadAll();
                                toast.success(`Saved ${saved.length} departure(s) to database!`);
                              }
                            }}
                          >
                            {savingDepartures ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
                            Save Departures
                          </Button>
                        )}
                        <div className="w-[150px]">
                          <DatePickerPopover
                            value={quickDepDate}
                            onChange={(val) => {
                              setQuickDepDate(val);
                              const activePreset = cabPackages.find((p) => p.slug === selectedCabPresetSlug);
                              const dur = Math.max(1, Number(activePreset?.duration_days) || Number(tripDays) || 1);
                              if (val) {
                                const dt = new Date(`${val}T00:00:00`);
                                dt.setDate(dt.getDate() + Math.max(0, dur - 1));
                                setQuickDepReturnDate(
                                  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`
                                );
                              }
                            }}
                            minDate={new Date()}
                            placeholder="From date"
                          />
                        </div>
                        <div className="w-[150px]">
                          <DatePickerPopover
                            value={quickDepReturnDate}
                            onChange={setQuickDepReturnDate}
                            minDate={quickDepDate ? new Date(`${quickDepDate}T00:00:00`) : new Date()}
                            placeholder="To date"
                          />
                        </div>
                        <Input
                          type="text"
                          inputMode="numeric"
                          placeholder={String(maxMembers)}
                          className="w-20 h-10 text-xs"
                          value={quickDepSeats}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/\D/g, "");
                            if (!cleaned) {
                              setQuickDepSeats("");
                              return;
                            }
                            const capped = Math.min(Math.max(1, maxMembers), Number(cleaned));
                            setQuickDepSeats(String(capped));
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10 font-semibold"
                          onClick={() => {
                            if (!quickDepDate) {
                              toast.error("Please select a From date.");
                              return;
                            }
                            const effectiveRet = quickDepReturnDate && quickDepReturnDate >= quickDepDate
                              ? quickDepReturnDate
                              : quickDepDate;
                            const parsedQuickSeats = quickDepSeats.trim()
                              ? Math.max(1, Number(quickDepSeats) || 1)
                              : Math.max(1, Number(maxMembers) || 4);
                            if (scheduledDeps.some((d) => d.date === quickDepDate)) {
                              toast.info("This date is already scheduled.");
                              return;
                            }
                            const next = [
                              ...scheduledDeps,
                              {
                                id: `sd-${quickDepDate}-${Date.now()}`,
                                date: quickDepDate,
                                returnDate: effectiveRet,
                                seats: parsedQuickSeats,
                                booked: 0,
                                status: "Open" as const,
                              },
                            ].sort((a, b) => a.date.localeCompare(b.date));
                            setScheduledDeps(next);
                            if (!departureDate) {
                              setDepartureDate(quickDepDate);
                              setReturnDate(effectiveRet);
                            }
                            setQuickDepDate("");
                            setQuickDepReturnDate("");
                            if (editingFlockId) {
                              void persistScheduledDeparturesToDb(editingFlockId, editingFlockId, next).then((saved) => {
                                if (saved) {
                                  setScheduledDeps(
                                    saved.map((d) => ({
                                      id: d.id,
                                      date: d.departure_date,
                                      returnDate: d.return_date ?? undefined,
                                      seats: d.max_capacity,
                                      booked: d.joined_members,
                                      status: (d.departure_status === "Full" ? "Sold out" : d.departure_status) as
                                        | "Open"
                                        | "Sold out"
                                        | "Scheduled"
                                        | "Cancelled",
                                    }))
                                  );
                                  void loadAll();
                                  toast.success("Departure date saved!");
                                }
                              });
                            }
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" /> Add Date
                        </Button>
                      </div>
                    </div>

                    {loadingDepartures ? (
                      <div className="py-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin text-[#005445]" /> Loading saved departures from database...
                      </div>
                    ) : scheduledDeps.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-3 text-center border border-dashed rounded-lg">
                        No departure dates scheduled yet. Use Bulk Add above or Add Date to schedule departures.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 px-1 text-[11px] text-muted-foreground">
                          <Checkbox
                            checked={scheduledDeps.length > 0 && selectedDepIds.length === scheduledDeps.length}
                            onCheckedChange={(checked) =>
                              setSelectedDepIds(checked ? scheduledDeps.map((r) => r.id) : [])
                            }
                          />
                          <span>Select all ({scheduledDeps.length})</span>
                        </div>
                        {scheduledDeps.map((row) => (
                          <div
                            key={row.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs"
                          >
                            <Checkbox
                              checked={selectedDepIds.includes(row.id)}
                              onCheckedChange={(checked) =>
                                setSelectedDepIds((prev) =>
                                  checked ? [...prev, row.id] : prev.filter((id) => id !== row.id)
                                )
                              }
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="w-[150px]">
                                <DatePickerPopover
                                  value={row.date}
                                  onChange={(newD) =>
                                    setScheduledDeps((prev) =>
                                      prev
                                        .map((x) => (x.id === row.id ? { ...x, date: newD, returnDate: x.returnDate && x.returnDate >= newD ? x.returnDate : newD } : x))
                                        .sort((a, b) => a.date.localeCompare(b.date))
                                    )
                                  }
                                />
                              </div>
                              <span className="text-muted-foreground">→</span>
                              <div className="w-[150px]">
                                <DatePickerPopover
                                  value={row.returnDate || row.date}
                                  minDate={new Date(`${row.date}T00:00:00`)}
                                  onChange={(newR) =>
                                    setScheduledDeps((prev) =>
                                      prev.map((x) => (x.id === row.id ? { ...x, returnDate: newR } : x))
                                    )
                                  }
                                />
                              </div>
                              {row.returnDate && row.returnDate !== row.date && (
                                <Badge variant="outline" className="text-[11px] bg-[#005445]/5 text-[#005445] border-[#005445]/25">
                                  {Math.max(1, computeTripDays(row.date, row.returnDate))}D
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-muted-foreground">Seats:</span>
                              <Input
                                type="text"
                                inputMode="numeric"
                                placeholder={String(maxMembers)}
                                className="w-16 h-9 text-xs"
                                value={row.seats > 0 ? String(row.seats) : ""}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/\D/g, "");
                                  setScheduledDeps((prev) =>
                                    prev.map((x) =>
                                      x.id === row.id ? { ...x, seats: cleaned ? Number(cleaned) : 0 } : x
                                    )
                                  );
                                }}
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-muted-foreground">
                                Booked: <strong className="text-foreground">{row.booked}</strong>
                              </span>
                              {(() => {
                                const effectiveRowSeats = Math.max(1, Number(row.seats) || Number(maxMembers) || 1);
                                const seatsLeft = Math.max(0, effectiveRowSeats - (Number(row.booked) || 0));
                                const isRowFull = row.status === "Sold out" || seatsLeft <= 0;
                                return (
                                  <Badge
                                    variant="outline"
                                    className={`text-[11px] font-semibold ${
                                      isRowFull
                                        ? "bg-amber-50 text-amber-800 border-amber-300"
                                        : "bg-emerald-50 text-emerald-800 border-emerald-300"
                                    }`}
                                  >
                                    {isRowFull ? "Full" : `${seatsLeft} left`}
                                  </Badge>
                                );
                              })()}
                            </div>
                            <Select
                              value={row.status}
                              onValueChange={(val) =>
                                setScheduledDeps((prev) =>
                                  prev.map((x) =>
                                    x.id === row.id
                                      ? { ...x, status: val as "Open" | "Sold out" | "Scheduled" | "Cancelled" }
                                      : x
                                  )
                                )
                              }
                            >
                              <SelectTrigger className="w-[130px] h-9 text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Open">Open</SelectItem>
                                <SelectItem value="Sold out">Sold out</SelectItem>
                                <SelectItem value="Scheduled">Scheduled</SelectItem>
                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                              </SelectContent>
                            </Select>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive"
                              onClick={() => void handleDeleteScheduledRows([row.id])}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Tag - 1: Bulk Add Departure Dates */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="text-base font-bold text-[#005445] dark:text-foreground">
                          Bulk Add Departure Dates
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          {bulkTripMode === "one_day"
                            ? "One-Day Trip: schedule recurring single-day departures (itinerary auto-sets to 1 day)."
                            : "Multi-Day Trip: pick one start day (e.g. Sat) and the remaining trip days are calculated automatically."}
                        </p>
                      </div>
                      <div
                        role="group"
                        aria-label="Departure trip duration mode"
                        className="inline-flex items-center gap-1 rounded-xl bg-muted/70 p-1 border border-border shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => setBulkTripMode("one_day")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            bulkTripMode === "one_day"
                              ? "bg-[#005445] text-[#E5F76D] shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          One-Day Trip
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkTripMode("multi_day")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            bulkTripMode === "multi_day"
                              ? "bg-[#005445] text-[#E5F76D] shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Multi-Day Trip
                        </button>
                      </div>
                    </div>

                    {bulkTripMode === "multi_day" && (() => {
                      const activePreset = cabPackages.find((p) => p.slug === selectedCabPresetSlug);
                      const effectiveMultiDays = Math.max(
                        2,
                        Number(activePreset?.duration_days) || Number(tripDays) || 2
                      );
                      const startDow = bulkMultiWeekdays[0] ?? 6;
                      const coveredDows = Array.from(
                        { length: effectiveMultiDays },
                        (_, idx) => (startDow + idx) % 7
                      );
                      const dowLabels: Record<number, string> = {
                        0: "Sun", 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat",
                      };
                      const endDow = coveredDows[coveredDows.length - 1];
                      return (
                        <div className="rounded-lg bg-muted/40 border border-border/80 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Label className="text-xs font-semibold text-foreground">
                              Select Start Weekday (Remaining days auto-configured)
                            </Label>
                            <span className="text-[11px] font-bold text-[#005445]">
                              {dowLabels[startDow]} → {dowLabels[endDow]} ({effectiveMultiDays}D/{effectiveMultiDays - 1}N)
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { dow: 1, short: "Mon" },
                              { dow: 2, short: "Tue" },
                              { dow: 3, short: "Wed" },
                              { dow: 4, short: "Thu" },
                              { dow: 5, short: "Fri" },
                              { dow: 6, short: "Sat" },
                              { dow: 0, short: "Sun" },
                            ].map((item) => {
                              const isStart = item.dow === startDow;
                              const isCovered = coveredDows.includes(item.dow);
                              return (
                                <button
                                  key={item.dow}
                                  type="button"
                                  aria-pressed={isStart}
                                  onClick={() => setBulkMultiWeekdays([item.dow])}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                    isStart
                                      ? "bg-[#005445] text-[#E5F76D] border-[#005445]"
                                      : isCovered
                                        ? "bg-[#E5F76D]/50 text-[#005445] border-[#005445]/40"
                                        : "bg-background text-foreground border-border hover:bg-muted"
                                  }`}
                                >
                                  {item.short}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      {bulkTripMode === "one_day" && (
                        <div className="space-y-1">
                          <Label className="text-xs">Weekday</Label>
                          <Select value={bulkWeekday} onValueChange={setBulkWeekday}>
                            <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day) => (
                                <SelectItem key={day} value={day}>{day}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      <div className="space-y-1">
                        <Label className="text-xs">From Date</Label>
                        <DatePickerPopover
                          value={bulkFromDate}
                          onChange={setBulkFromDate}
                          minDate={new Date()}
                          placeholder="Select start"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">To Date</Label>
                        <DatePickerPopover
                          value={bulkToDate}
                          onChange={setBulkToDate}
                          minDate={bulkFromDate ? new Date(`${bulkFromDate}T00:00:00`) : new Date()}
                          placeholder="Select end"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Seats / Date</Label>
                        <Input
                          type="text"
                          inputMode="numeric"
                          placeholder={String(maxMembers)}
                          className="h-10"
                          value={bulkSeatsPerDate}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/\D/g, "");
                            if (!cleaned) {
                              setBulkSeatsPerDate("");
                              return;
                            }
                            const capped = Math.min(Math.max(1, maxMembers), Number(cleaned));
                            setBulkSeatsPerDate(String(capped));
                          }}
                        />
                      </div>
                      <Button
                        type="button"
                        className={`h-10 bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 font-semibold ${
                          bulkTripMode === "multi_day" ? "sm:col-span-2 lg:col-span-2" : ""
                        }`}
                        onClick={() => {
                          if (!bulkFromDate || !bulkToDate) {
                            toast.error("Please select From Date and To Date.");
                            return;
                          }
                          const parsedBulkSeats = bulkSeatsPerDate.trim()
                            ? Math.max(1, Number(bulkSeatsPerDate) || 1)
                            : Math.max(1, Number(maxMembers) || 4);
                          const activePreset = cabPackages.find((p) => p.slug === selectedCabPresetSlug);
                          const resolvedDurationDays = Math.max(
                            1,
                            Number(activePreset?.duration_days) || Number(tripDays) || 1
                          );
                          const weekdayMap: Record<string, number> = {
                            Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6,
                          };
                          const weekdaysToUse =
                            bulkTripMode === "one_day"
                              ? [weekdayMap[bulkWeekday] ?? 0]
                              : [bulkMultiWeekdays[0] ?? 6];
                          const bundles = generateBulkDepartureBundles({
                            mode: bulkTripMode,
                            weekdays: weekdaysToUse,
                            fromDate: bulkFromDate,
                            toDate: bulkToDate,
                            durationDays: bulkTripMode === "multi_day" ? Math.max(2, resolvedDurationDays) : 1,
                          });
                          if (bundles.length === 0) {
                            toast.info("No matching departure dates found in that range.");
                            return;
                          }
                          const existingSet = new Set(scheduledDeps.map((d) => d.date));
                          const generated = bundles
                            .filter((b) => !existingSet.has(b.departureDate))
                            .map((b) => ({
                              id: `sd-${b.departureDate}-${Math.random().toString(36).slice(2, 6)}`,
                              date: b.departureDate,
                              returnDate: b.returnDate,
                              seats: parsedBulkSeats,
                              booked: 0,
                              status: "Open" as const,
                            }));
                          if (generated.length === 0) {
                            toast.info("All matching dates in that range are already scheduled.");
                            return;
                          }
                          const merged = [...scheduledDeps, ...generated].sort((a, b) => a.date.localeCompare(b.date));
                          setScheduledDeps(merged);
                          if (bulkTripMode === "one_day") {
                            setTripScope("day_trip");
                            setDepartureDate(merged[0].date);
                            setReturnDate(merged[0].date);
                            toast.success(`Added ${generated.length} one-day departure(s)!`);
                          } else {
                            setTripScope("outstation");
                            setDepartureDate(merged[0].date);
                            setReturnDate(merged[0].returnDate || merged[0].date);
                            toast.success(
                              `Added ${generated.length} multi-day departure bundle(s) (${bundles[0].days}D/${Math.max(0, bundles[0].days - 1)}N)!`
                            );
                          }
                          if (editingFlockId) {
                            void persistScheduledDeparturesToDb(editingFlockId, editingFlockId, merged).then((saved) => {
                              if (saved) void loadAll();
                            });
                          }
                        }}
                      >
                        <Plus className="h-4 w-4 mr-1.5" /> Bulk Add
                      </Button>
                    </div>
                  </div>
                </div>

                {/* 3. Itinerary */}
                <div className={builderStep === 3 ? "space-y-3 pt-3 border-t border-border" : "hidden"}>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      3. Itinerary
                    </Label>
                  </div>
                  <FlockCabCircuitBuilder
                    isActiveStep={builderStep === 3}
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
                      if (patch.maxMembers !== undefined) setMaxMembers(Math.max(minMembers, patch.maxMembers));
                      if (patch.vehicleCost !== undefined) {
                        setVehicleIncluded(true);
                        setVehicleSource("custom");
                        setVehicleRateMode("fixed");
                        setVehicleBaseRate(patch.vehicleCost);
                        setVehicleCost(patch.vehicleCost);
                      }
                      if (patch.vehicleType !== undefined) setVehicleType(patch.vehicleType);
                      if (patch.vehicleTierCosts !== undefined) setVehicleTierCosts(patch.vehicleTierCosts);
                      if (patch.coverImage && !coverImage) setCoverImage(patch.coverImage);
                      if (patch.itinerary && patch.itinerary.length > 0) setItinerary(patch.itinerary);
                      if (showToast) toast.success("Circuit, Ola Maps route & cab fare synced to Troop!");
                    }}
                  />
                </div>

                {/* 3. Predefined Vehicle & Cab Services (Optional) */}
                <div className="hidden">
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
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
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
                <div className={builderStep === 4 ? "space-y-3 pt-3 border-t border-border rounded-xl p-4 bg-muted/20" : "hidden"}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BedDouble className="h-4 w-4 text-[#005445]" />
                      <Label className="text-xs font-bold uppercase tracking-wider">
                        4. Stay &amp; Miscellaneous
                      </Label>
                    </div>
                    {globalIncludeStay && (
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
                              setInclusionsText((prev) =>
                                prev
                                  .split("\n")
                                  .filter((line) => !/stay\s*accommodation/i.test(line))
                                  .join("\n")
                              );
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {globalIncludeStay && stayIncluded ? (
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
                                setStayListingId(null);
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
                                  <SelectValue placeholder={options.length ? "Select property..." : "No active stays in DB"} />
                                </SelectTrigger>
                                <SelectContent>
                                  {options.map((s) => (
                                    <SelectItem key={`${s.source}:${s.id}`} value={`${s.source}:${s.id}`}>
                                      [{s.source.replace("_listing", "").toUpperCase()}] {s.title} · {s.location} · {formatINR(s.price_per_night)}/night (max {s.max_guests})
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
                          <Input type="number" min={0} value={stayCost} onChange={(e) => setStayCost(Number(e.target.value))} />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Stay disabled — ideal for local events (e.g. shop foundation), airport transfers, or 1-day excursions. Private room add-on is automatically hidden.
                    </p>
                  )}

                  {/* Miscellaneous: Entry Tickets & Activities */}
                  {(globalMiscEntryTickets || globalMiscActivities) ? (
                    <div className="space-y-4 pt-3 border-t border-border/60">
                      {globalMiscEntryTickets && (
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
                                      const cleaned = e.target.value.replace(/[^\d.]/g, "");
                                      setEntryTicketItems((prev) =>
                                        prev.map((x) => (x.id === item.id ? { ...x, price: cleaned } : x))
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
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/60">
                                <div className="flex flex-wrap items-center gap-1.5">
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
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={savingMiscKind === "tickets"}
                                  onClick={() => void handleSaveMiscItems("tickets")}
                                  className="h-8 text-xs bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                                >
                                  {savingMiscKind === "tickets" ? (
                                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                  ) : (
                                    <Save className="h-3.5 w-3.5 mr-1" />
                                  )}
                                  Save
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {globalMiscActivities && (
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
                                      const cleaned = e.target.value.replace(/[^\d.]/g, "");
                                      setActivityItems((prev) =>
                                        prev.map((x) => (x.id === item.id ? { ...x, price: cleaned } : x))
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
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/60">
                                <div className="flex flex-wrap items-center gap-1.5">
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
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={savingMiscKind === "activities"}
                                  onClick={() => void handleSaveMiscItems("activities")}
                                  className="h-8 text-xs bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                                >
                                  {savingMiscKind === "activities" ? (
                                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                  ) : (
                                    <Save className="h-3.5 w-3.5 mr-1" />
                                  )}
                                  Save
                                </Button>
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

                {/* 5. Platform Fee, Restrictions, Cover & Itinerary */}
                <div className={builderStep === 5 ? "space-y-4 pt-3 border-t border-border" : "hidden"}>
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    5. Preview &amp; Fees
                  </Label>

                  {/* ── Gathered Summary Preview (Proposal UI Format) ── */}
                  <div className="rounded-2xl border border-[#005445]/25 bg-card p-4 sm:p-5 space-y-5 text-xs">
                    {/* 1. Header */}
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#005445]">
                          {title.trim() || "Untitled Troop"}
                        </h3>
                        <Badge variant="outline" className="capitalize">{tripScope.replace("_", " ")}</Badge>
                        {womenOnly && <Badge className="bg-pink-600 text-white">Women Only</Badge>}
                      </div>
                      <p className="text-muted-foreground">
                        {originCity || "Origin"} → {destination || "Destination"} · {departureDate || "—"} to {returnDate || "—"} · {minMembers}–{maxMembers} members ({flockType === "led" ? "Large Group" : "Small Group"})
                        {distanceKm ? ` · ${distanceKm} km` : ""}
                      </p>
                    </div>

                    {/* 1. Basic Info Card */}
                    <div className="rounded-xl border p-4 space-y-4 bg-background">
                      <h4 className="text-sm font-bold text-[#005445]">Basic Info</h4>
                      <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
                        {description.trim() || "No description provided yet."}
                      </p>
                      <div className="border-t pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span className="text-muted-foreground block">Route</span>
                          <span className="font-semibold">
                            {originCity || "Origin"} → {destination || "Destination"}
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
                            {groupPreference === "women" ? "Women Only" : groupPreference === "men" ? "Men Only" : "Open to All"} · Age: {ageBand.trim() || "Any"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Visibility &amp; Transport</span>
                          <span className="font-semibold">
                            {flockVisibility === "private" ? "Private (Invite & Members Only)" : "Public (Visible on Discover)"} · {tripDays}D{stayIncluded ? ` / ${stayNights}N` : ""} · {vehicleIncluded ? vehicleType : "Self-arrival"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 2. Itinerary Section */}
                    {(() => {
                      const shortOrigin = (originCity || "Origin").split(",")[0].trim();
                      const shortDest = (destination || "Destination").split(",")[0].trim();
                      const validItinerary = itinerary.filter((d) => d.title?.trim() || d.details?.trim());
                      const previewDays =
                        validItinerary.length > 0
                          ? validItinerary.map((d) => {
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
                                    : [{ time: departureTime || "06:00 AM", activity: `${shortOrigin} → ${shortDest}` }],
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
                                      { time: departureTime || "06:00 AM", activity: `Depart from ${shortOrigin}` },
                                      { time: "08:30 AM", activity: "Breakfast stop" },
                                      { time: "11:15 AM", activity: `Reach ${shortDest}` },
                                    ]
                                  : idx === tripDays - 1
                                  ? [
                                      { time: "09:00 AM", activity: `Depart from ${shortDest}` },
                                      { time: returnTime || "09:00 PM", activity: `Arrive back in ${shortOrigin}` },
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
                                    itineraryViewMode === "detailed" ? "bg-[#005445] text-[#E5F76D]" : "text-muted-foreground"
                                  }`}
                                  onClick={() => setItineraryViewMode("detailed")}
                                >
                                  Detailed
                                </button>
                                <button
                                  type="button"
                                  className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
                                    itineraryViewMode === "summary" ? "bg-[#005445] text-[#E5F76D]" : "text-muted-foreground"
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
                                    onClick={() => setExpandedDays((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <span className="px-2 py-0.5 rounded-full bg-[#005445] text-[#E5F76D] text-[10px] font-bold">
                                        DAY {d.day}
                                      </span>
                                      <span className="font-semibold text-sm text-[#005445]">{d.title}</span>
                                    </div>
                                    <span className="text-muted-foreground text-xs">{isOpen ? "▲" : "▼"}</span>
                                  </button>
                                  {isOpen && itineraryViewMode === "detailed" && (
                                    <div className="px-4 pb-4 pt-3 border-t">
                                      <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-emerald-200">
                                        {d.steps.map((step, sIdx) => (
                                          <div key={sIdx} className="relative flex items-start gap-3">
                                            <span className="absolute -left-6 top-1 h-3.5 w-3.5 rounded-full border-2 border-[#005445] bg-[#E5F76D]" />
                                            <span className="pt-0.5 text-xs text-foreground">{step.activity}</span>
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

                    {/* 3. Stay Details Card */}
                    <div className="rounded-xl border p-4 space-y-3 bg-background">
                      <h4 className="text-sm font-bold text-[#005445]">Stay Details</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span className="text-muted-foreground block">Stay Included</span>
                          <span className="font-semibold">
                            {stayIncluded ? `Yes (${stayNights} night${stayNights === 1 ? "" : "s"})` : "No (Day / Local Trip)"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Property / Stay Type</span>
                          <span className="font-semibold">
                            {stayIncluded ? stayType : "N/A"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Occupancy</span>
                          <span className="font-semibold">
                            {stayIncluded ? stayOccupancy : "N/A"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Private Room</span>
                          <span className="font-semibold">
                            {stayIncluded && privateRoomEnabled ? `Yes (+${formatINR(privateSupplement)})` : "No"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 4. Budget Breakdown Card */}
                    {(() => {
                      const isAutoDyn = Boolean(vehicleIncluded && vehicleTierCosts && maxMembers <= 7);
                      const minVeh = isAutoDyn ? (vehicleTierCosts!.sedan || effectiveVehicleCost) : effectiveVehicleCost;
                      const maxVeh = isAutoDyn
                        ? (maxMembers >= 6 ? vehicleTierCosts!.suv : maxMembers >= 4 ? vehicleTierCosts!.muv : vehicleTierCosts!.sedan) || effectiveVehicleCost
                        : effectiveVehicleCost;
                      const minDiv = isAutoDyn ? 3 : Math.max(1, minMembers);
                      const maxDiv = isAutoDyn ? (maxMembers >= 6 ? 7 : maxMembers >= 4 ? 5 : 3) : Math.max(1, maxMembers);
                      const minPoolTotal = minVeh + effectiveStayCost + effectiveMiscCost;
                      const maxPoolTotal = maxVeh + effectiveStayCost + effectiveMiscCost;
                      return (
                        <div className="rounded-xl border bg-background p-4 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-bold text-[#005445] text-sm">
                              Budget Breakdown (Per-Person by Group Size)
                            </h4>
                            <span className="text-[11px] text-muted-foreground">
                              {isAutoDyn
                                ? "Sedan ≤3 · MUV ≤5 · SUV ≤7 (Auto)"
                                : `Scales as members join (${minMembers} to ${maxMembers} pax)`}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-2 text-[11px] font-semibold text-muted-foreground border-b pb-1.5">
                            <span>Component</span>
                            <span className="text-right">Total Cost</span>
                            <span className="text-right">At {minDiv} Pax</span>
                            <span className="text-right">At {maxDiv} Pax</span>
                          </div>
                          {vehicleIncluded && (
                            <div className="grid grid-cols-4 gap-2 text-xs">
                              <span className="font-medium">Cab / Vehicle</span>
                              <span className="text-right font-semibold">
                                {isAutoDyn && minVeh !== maxVeh
                                  ? `${formatINR(minVeh)} – ${formatINR(maxVeh)}`
                                  : formatINR(effectiveVehicleCost)}
                              </span>
                              <span className="text-right">{formatINR(Math.round(minVeh / minDiv))}/pax</span>
                              <span className="text-right text-emerald-700 font-semibold">{formatINR(Math.round(maxVeh / maxDiv))}/pax</span>
                            </div>
                          )}
                          {globalIncludeStay && stayIncluded && (
                            <div className="grid grid-cols-4 gap-2 text-xs">
                              <span className="font-medium">Stay</span>
                              <span className="text-right font-semibold">{formatINR(effectiveStayCost)}</span>
                              <span className="text-right">{formatINR(Math.round(effectiveStayCost / minDiv))}/pax</span>
                              <span className="text-right text-emerald-700 font-semibold">{formatINR(Math.round(effectiveStayCost / maxDiv))}/pax</span>
                            </div>
                          )}
                          {globalMiscEntryTickets && entryTicketsIncluded && effectiveEntryTicketsCost > 0 && (
                            <div className="grid grid-cols-4 gap-2 text-xs">
                              <span className="font-medium truncate">
                                Entry Tickets ({entryTicketItems.filter((x) => x.name.trim()).map((x) => x.name.trim()).join(", ") || "Misc"})
                              </span>
                              <span className="text-right font-semibold">{formatINR(effectiveEntryTicketsCost)}</span>
                              <span className="text-right">{formatINR(Math.round(effectiveEntryTicketsCost / minDiv))}/pax</span>
                              <span className="text-right text-emerald-700 font-semibold">{formatINR(Math.round(effectiveEntryTicketsCost / maxDiv))}/pax</span>
                            </div>
                          )}
                          {globalMiscActivities && activitiesIncluded && effectiveActivitiesCost > 0 && (
                            <div className="grid grid-cols-4 gap-2 text-xs">
                              <span className="font-medium truncate">
                                Activities ({activityItems.filter((x) => x.name.trim()).map((x) => x.name.trim()).join(", ") || "Misc"})
                              </span>
                              <span className="text-right font-semibold">{formatINR(effectiveActivitiesCost)}</span>
                              <span className="text-right">{formatINR(Math.round(effectiveActivitiesCost / minDiv))}/pax</span>
                              <span className="text-right text-emerald-700 font-semibold">{formatINR(Math.round(effectiveActivitiesCost / maxDiv))}/pax</span>
                            </div>
                          )}
                          <div className="grid grid-cols-4 gap-2 text-xs font-extrabold text-[#005445] border-t pt-2">
                            <span>Total Pool</span>
                            <span className="text-right">
                              {isAutoDyn && minPoolTotal !== maxPoolTotal
                                ? `${formatINR(minPoolTotal)} – ${formatINR(maxPoolTotal)}`
                                : formatINR(minPoolTotal)}
                            </span>
                            <span className="text-right">
                              {formatINR(Math.round(minPoolTotal / minDiv))}/pax
                            </span>
                            <span className="text-right">
                              {formatINR(Math.round(maxPoolTotal / maxDiv))}/pax
                            </span>
                          </div>

                          {/* Exact Per-Person Split for Every Group Size (minMembers to maxMembers) */}
                          <div className="pt-2 border-t border-border/60 space-y-1.5">
                            <span className="text-[11px] font-semibold text-muted-foreground block">
                              Equal Split by Joined Group Size (Total Pool ÷ Tier Capacity)
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {Array.from(
                                { length: Math.max(1, Number(maxMembers) - Number(minMembers) + 1) },
                                (_, i) => Number(minMembers) + i
                              ).map((n) => {
                                const tierVeh = isAutoDyn
                                  ? (n <= 3 ? vehicleTierCosts!.sedan : n <= 5 ? vehicleTierCosts!.muv : vehicleTierCosts!.suv) || effectiveVehicleCost
                                  : effectiveVehicleCost;
                                const tierDiv = isAutoDyn ? Math.max(3, n) : n;
                                return (
                                  <div
                                    key={n}
                                    className="rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-[11px]"
                                  >
                                    <span className="text-muted-foreground">
                                      {n} Members{isAutoDyn ? ` (${n <= 3 ? "Sedan" : n <= 5 ? "MUV" : "SUV"})` : ""}:{" "}
                                    </span>
                                    <strong className="text-[#005445]">
                                      {formatINR(Math.round((tierVeh + effectiveStayCost + effectiveMiscCost) / tierDiv))}/pax
                                    </strong>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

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
                  </div>
                </div>

                {/* Step Navigation */}
                <div className="flex flex-wrap items-center justify-end gap-4 pt-2">
                  <div className="flex items-center gap-2">
                    {builderStep > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setBuilderStep((s) => Math.max(1, s - 1))}
                      >
                        Previous
                      </Button>
                    )}
                    {builderStep < 5 ? (
                      <Button
                        key="next-step-btn"
                        type="button"
                        className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                        onClick={async () => {
                          if (builderStep === 2) {
                            saveFlockDraft(false);
                            if (editingFlockId && scheduledDeps.length > 0) {
                              const depPayloads = scheduledDeps.map((sd) => {
                                const retDt = new Date(`${sd.date}T00:00:00`);
                                retDt.setDate(retDt.getDate() + Math.max(0, tripDays - 1));
                                const retStr = `${retDt.getFullYear()}-${String(retDt.getMonth() + 1).padStart(2, "0")}-${String(retDt.getDate()).padStart(2, "0")}`;
                                const mappedStatus: FlockDepartureStatus = sd.status === "Sold out" ? "Full" : sd.status;
                                return {
                                  flock_id: editingFlockId,
                                  itinerary_id: editingFlockId,
                                  departure_date: sd.date,
                                  return_date: sd.returnDate || retStr,
                                  max_capacity: Number(sd.seats) || Number(maxMembers) || 7,
                                  joined_members: Number(sd.booked) || 0,
                                  pricing: maxPerPerson,
                                  departure_status: mappedStatus,
                                  vehicle_allocation: vehicleIncluded ? vehicleType.trim() : "Self-arrival",
                                  booking_status: (mappedStatus === "Full" || mappedStatus === "Cancelled" ? "closed" : "open") as FlockDepartureBookingStatus,
                                };
                              });
                              await flockDb.from("flock_departures").delete().eq("flock_id", editingFlockId);
                              const { data: insDeps, error: insDepErr } = await flockDb
                                .from<FlockDeparture[]>("flock_departures")
                                .insert(depPayloads)
                                .select("*");
                              const others = departures.filter((d) => d.flock_id !== editingFlockId);
                              const nextDeps: FlockDeparture[] =
                                !insDepErr && Array.isArray(insDeps) && insDeps.length > 0
                                  ? [...others, ...insDeps]
                                  : [
                                      ...others,
                                      ...depPayloads.map((p, idx) => ({
                                        ...p,
                                        id: `dep-${Date.now()}-${idx}`,
                                        available_capacity: Math.max(0, p.max_capacity - p.joined_members),
                                      })),
                                    ];
                              setDepartures(nextDeps);
                              try {
                                localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(nextDeps));
                              } catch {
                                // ignore
                              }
                            }
                            if (scheduledDeps.length > 0) {
                              toast.success(`Saved ${scheduledDeps.length} scheduled departure(s)!`);
                            }
                          }
                          setBuilderStep((s) => Math.min(5, s + 1));
                        }}
                      >
                        {builderStep === 2 ? "Save & Next" : "Next Step"}
                      </Button>
                    ) : (
                      <Button
                        key="submit-flock-btn"
                        type="button"
                        disabled={creatingFlock || schemaMissing}
                        onClick={(e) => void handleCreateFlock(e)}
                        className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                      >
                        {creatingFlock ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Plus className="h-4 w-4 mr-1.5" />}
                        {editingFlockId ? "Update Troop" : "Publish Troop"}
                      </Button>
                    )}
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
          </div>
        )}

        {/* ── TAB 1B: EXISTING FLOCKS LIST (Minimal Table like Manage Experiences) ── */}
        <TabsContent value="existing-flocks">
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            {/* Header + Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
              <h2 className="text-lg font-bold text-[#005445] dark:text-foreground">Manage Troops</h2>
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "all", label: `All (${flocks.length})` },
                    { key: "admin", label: `Admin Created (${flocks.filter((f) => !f.proposal_id).length})` },
                    { key: "user", label: `User Created (${flocks.filter((f) => !!f.proposal_id).length})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFlockCreatorFilter(opt.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                      flockCreatorFilter === opt.key
                        ? "bg-[#E5F76D] text-[#005445] border-[#E5F76D]"
                        : "bg-background text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Minimal Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                    <th className="py-3 px-5">Name</th>
                    <th className="py-3 px-4">Destination</th>
                    <th className="py-3 px-4">Departure Dates</th>
                    <th className="py-3 px-4">Joined / Share</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {flocks
                    .filter((f) => {
                      if (flockCreatorFilter === "admin") return !f.proposal_id;
                      if (flockCreatorFilter === "user") return !!f.proposal_id;
                      return true;
                    })
                    .map((f) => {
                      const previewPath = `/troops/${f.id}`;
                      const joinedCnt = members.filter(
                        (m) =>
                          m.flock_id === f.id &&
                          (m.status === "queued" || m.status === "awaiting_payment" || m.status === "paid")
                      ).length;
                      const statusPillClass =
                        f.status === "confirmed" || f.status === "completed"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : f.status === "confirming"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : f.status === "cancelled"
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-slate-100 text-slate-700 border-slate-200";

                      return (
                        <tr key={f.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3.5 px-5 max-w-[260px]">
                            <p className="font-semibold text-foreground leading-snug line-clamp-2">{f.title}</p>
                            <span className="text-[11px] text-muted-foreground">
                              {f.proposal_id ? "User Created" : "Admin Created"} · {f.flock_type === "led" ? "Large" : "Small"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-foreground/90 whitespace-nowrap">
                            {f.destination}
                          </td>
                          <td className="py-3.5 px-4 max-w-[200px]">
                            {(() => {
                              const dbDeps = departures.filter((d) => d.flock_id === f.id);
                              const backupDeps = parseDeparturesBackup(f.terms_version, f.id);
                              const mergedByDate = new Map<
                                string,
                                { id?: string; departure_date: string; return_date?: string | null }
                              >();
                              if (f.departure_date) {
                                mergedByDate.set(f.departure_date.slice(0, 10), {
                                  id: `primary-${f.id}`,
                                  departure_date: f.departure_date,
                                  return_date: f.return_date,
                                });
                              }
                              for (const d of [...backupDeps, ...dbDeps]) {
                                if (d?.departure_date) {
                                  mergedByDate.set(d.departure_date.slice(0, 10), d);
                                }
                              }
                              const allDeps = Array.from(mergedByDate.values()).sort((a, b) =>
                                a.departure_date.localeCompare(b.departure_date)
                              );

                              const fmtCompact = (depIso: string, retIso?: string | null) => {
                                const d1 = new Date(`${depIso.slice(0, 10)}T00:00:00`);
                                if (Number.isNaN(d1.getTime())) return depIso;
                                const day1 = d1.toLocaleDateString("en-GB", { day: "2-digit" });
                                const mon1 = d1.toLocaleDateString("en-GB", { month: "short" });
                                if (retIso && retIso.slice(0, 10) !== depIso.slice(0, 10)) {
                                  const d2 = new Date(`${retIso.slice(0, 10)}T00:00:00`);
                                  if (!Number.isNaN(d2.getTime())) {
                                    const day2 = d2.toLocaleDateString("en-GB", { day: "2-digit" });
                                    const mon2 = d2.toLocaleDateString("en-GB", { month: "short" });
                                    return mon1 === mon2
                                      ? `${day1}–${day2} ${mon1}`
                                      : `${day1} ${mon1}–${day2} ${mon2}`;
                                  }
                                }
                                return `${day1} ${mon1}`;
                              };

                              const visible = allDeps.slice(0, 2);
                              const extra = Math.max(0, allDeps.length - visible.length);
                              return (
                                <div className="flex flex-wrap gap-1 items-center">
                                  {visible.map((d, idx) => (
                                    <span
                                      key={d.id || `${f.id}-d-${idx}`}
                                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/80 whitespace-nowrap"
                                    >
                                      {fmtCompact(d.departure_date, d.return_date)}
                                    </span>
                                  ))}
                                  {extra > 0 && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-muted text-muted-foreground whitespace-nowrap">
                                      +{extra} more
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                            {(() => {
                              const shareRange = computeDynamicPriceRange(f);
                              const shareText =
                                shareRange.isDynamic && shareRange.maxShare > shareRange.minShare
                                  ? `${formatINR(shareRange.minShare)} – ${formatINR(shareRange.maxShare)}/pax`
                                  : `${formatINR(shareRange.minShare || f.current_per_person_price)}/pax`;
                              return (
                                <>
                                  <span className="font-medium text-foreground">{joinedCnt}/{f.max_members}</span>
                                  <span className="text-muted-foreground"> · {shareText}</span>
                                </>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize border ${statusPillClass}`}
                            >
                              {f.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5">
                            <div className="flex items-center justify-end gap-1">
                              {!f.cutoff_extended && (f.status === "forming" || f.status === "confirming") && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-[11px] rounded-full"
                                  onClick={() => handleExtendCutoff(f)}
                                >
                                  +3d
                                </Button>
                              )}
                              {f.status === "confirmed" && (
                                <Button
                                  size="sm"
                                  className="h-7 px-2.5 text-[11px] rounded-full bg-[#005445] text-[#E5F76D]"
                                  onClick={() => handleCompleteFlock(f)}
                                >
                                  Complete
                                </Button>
                              )}
                              <Button
                                asChild
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-muted-foreground hover:text-[#005445]"
                                title="Preview"
                              >
                                <Link to={previewPath} target="_blank" rel="noreferrer">
                                  <Eye className="h-4 w-4" />
                                </Link>
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-muted-foreground hover:text-[#005445]"
                                title="Copy URL"
                                onClick={() => copyUrl(previewPath)}
                              >
                                <Copy className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-[11px] rounded-full border-[#005445]/30 text-[#005445] hover:bg-[#005445]/10"
                                title="Add or manage departure dates directly"
                                onClick={() => void handleEditAdminFlock(f, 2)}
                              >
                                <Calendar className="h-3 w-3 mr-1" />
                                + Dates
                              </Button>
                              {!f.proposal_id && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-muted-foreground hover:text-[#005445]"
                                  title="Edit"
                                  onClick={() => void handleEditAdminFlock(f, 1)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                              )}
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive/80 hover:text-destructive hover:bg-destructive/10"
                                title="Delete"
                                onClick={() => void handleDeleteFlock(f)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  {flocks.filter((f) => {
                    if (flockCreatorFilter === "admin") return !f.proposal_id;
                    if (flockCreatorFilter === "user") return !!f.proposal_id;
                    return true;
                  }).length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                        No flocks found in this category.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* ── TAB 1C: DEPARTURE MANAGEMENT ────────────────────────────────── */}
        <TabsContent value="departures" className="space-y-4">
          {(() => {
            const synthesized: FlockDeparture[] = flocks
              .filter((f) => !departures.some((d) => d.flock_id === f.id))
              .map((f) => {
                const joinedCnt = members.filter(
                  (m) =>
                    m.flock_id === f.id &&
                    (m.status === "queued" || m.status === "awaiting_payment" || m.status === "paid")
                ).length;
                const derivedStatus: FlockDepartureStatus =
                  f.status === "cancelled"
                    ? "Cancelled"
                    : f.status === "completed"
                      ? "Completed"
                      : joinedCnt >= f.max_members
                        ? "Full"
                        : "Open";
                return {
                  id: `primary-${f.id}`,
                  flock_id: f.id,
                  itinerary_id: f.slug || f.id,
                  departure_date: f.departure_date,
                  return_date: f.return_date,
                  max_capacity: f.max_members,
                  joined_members: joinedCnt,
                  available_capacity: Math.max(0, f.max_members - joinedCnt),
                  pricing: Number(f.current_per_person_price || f.per_person_max_price || 0),
                  departure_status: derivedStatus,
                  vehicle_allocation: f.vehicle_type || "Xplorwing Cab",
                  booking_status:
                    derivedStatus === "Full" || derivedStatus === "Cancelled" || derivedStatus === "Completed"
                      ? "closed"
                      : "open",
                };
              });

            const allDepartures = [...departures, ...synthesized].sort((a, b) =>
              a.departure_date.localeCompare(b.departure_date)
            );
            const filteredDepartures = allDepartures.filter(
              (d) => departureFlockFilter === "all" || d.flock_id === departureFlockFilter
            );

            const persistLocalDepartures = (next: FlockDeparture[]) => {
              setDepartures(next);
              try {
                localStorage.setItem("xplorwing_flock_departures_cache", JSON.stringify(next));
              } catch {
                // ignore
              }
            };

            const handleAddDeparture = async () => {
              const targetFlockId = newDepFlockId || flocks[0]?.id;
              const datesToCreate = Array.from(
                new Set([
                  ...newDepBulkDates,
                  ...(newDepDate ? [newDepDate] : []),
                ])
              ).filter(Boolean).sort();

              if (!targetFlockId || datesToCreate.length === 0) {
                toast.error("Please select a Troop and at least one Departure Date.");
                return;
              }
              const targetFlock = flocks.find((f) => f.id === targetFlockId);
              const computedStatus: FlockDepartureStatus =
                newDepJoined >= newDepMaxCap && newDepStatus === "Open" ? "Full" : newDepStatus;
              setSavingDeparture(true);
              try {
                const baseTripDays = targetFlock
                  ? Math.max(
                      1,
                      Math.round(
                        (new Date(`${targetFlock.return_date}T00:00:00`).getTime() -
                          new Date(`${targetFlock.departure_date}T00:00:00`).getTime()) /
                          86_400_000
                      ) + 1
                    )
                  : 1;

                const payloads = datesToCreate.map((dStr) => {
                  const retDt = new Date(`${dStr}T00:00:00`);
                  retDt.setDate(retDt.getDate() + (baseTripDays - 1));
                  const retStr = `${retDt.getFullYear()}-${String(retDt.getMonth() + 1).padStart(2, "0")}-${String(retDt.getDate()).padStart(2, "0")}`;
                  return {
                    flock_id: targetFlockId,
                    itinerary_id: targetFlock?.slug || targetFlockId,
                    departure_date: dStr,
                    return_date: retStr,
                    max_capacity: Number(newDepMaxCap) || 7,
                    joined_members: Number(newDepJoined) || 0,
                    pricing: Number(newDepPricing) || Number(targetFlock?.current_per_person_price || 0),
                    departure_status: computedStatus,
                    vehicle_allocation: newDepVehicle.trim() || targetFlock?.vehicle_type || "Xplorwing Cab",
                    booking_status: (computedStatus === "Full" || computedStatus === "Cancelled"
                      ? "closed"
                      : newDepBookingStatus) as FlockDepartureBookingStatus,
                  };
                });

                const { data, error } = await flockDb
                  .from<FlockDeparture[]>("flock_departures")
                  .insert(payloads)
                  .select("*");
                if (!error && Array.isArray(data) && data.length > 0) {
                  persistLocalDepartures([...departures, ...data]);
                } else {
                  const localRows: FlockDeparture[] = payloads.map((p, idx) => ({
                    ...p,
                    id: `dep-${Date.now()}-${idx}`,
                    available_capacity: Math.max(0, p.max_capacity - p.joined_members),
                  }));
                  persistLocalDepartures([...departures, ...localRows]);
                }
                setShowAddDeparture(false);
                setNewDepDate("");
                setNewDepReturnDate("");
                setNewDepBulkDates([]);
                toast.success(`${payloads.length} departure${payloads.length === 1 ? "" : "s"} added!`);
              } finally {
                setSavingDeparture(false);
              }
            };

            const handleStatusUpdate = async (dep: FlockDeparture, nextStatus: FlockDepartureStatus) => {
              const nextBooking: FlockDepartureBookingStatus =
                nextStatus === "Full" || nextStatus === "Cancelled" || nextStatus === "Completed"
                  ? "closed"
                  : "open";
              if (dep.id.startsWith("primary-")) {
                const created: FlockDeparture = {
                  ...dep,
                  id: `dep-${Date.now()}`,
                  departure_status: nextStatus,
                  booking_status: nextBooking,
                };
                const { data, error } = await flockDb
                  .from<FlockDeparture>("flock_departures")
                  .insert({
                    flock_id: dep.flock_id,
                    itinerary_id: dep.itinerary_id,
                    departure_date: dep.departure_date,
                    return_date: dep.return_date,
                    max_capacity: dep.max_capacity,
                    joined_members: dep.joined_members,
                    pricing: dep.pricing,
                    departure_status: nextStatus,
                    vehicle_allocation: dep.vehicle_allocation,
                    booking_status: nextBooking,
                  })
                  .select("*")
                  .single<FlockDeparture>();
                persistLocalDepartures([...departures, !error && data ? data : created]);
              } else {
                await flockDb
                  .from("flock_departures")
                  .update({ departure_status: nextStatus, booking_status: nextBooking })
                  .eq("id", dep.id);
                persistLocalDepartures(
                  departures.map((x) =>
                    x.id === dep.id ? { ...x, departure_status: nextStatus, booking_status: nextBooking } : x
                  )
                );
              }
              toast.success(`Departure status updated to ${nextStatus}`);
            };

            const handleDeleteDeparture = async (dep: FlockDeparture) => {
              if (dep.id.startsWith("primary-")) {
                toast.info("Primary flock departure is synced from the main Troop record.");
                return;
              }
              await flockDb.from("flock_departures").delete().eq("id", dep.id);
              const remaining = departures.filter((x) => x.id !== dep.id);
              persistLocalDepartures(remaining);
              toast.success("Departure removed", {
                duration: 8000,
                action: {
                  label: "Undo",
                  onClick: () => {
                    void (async () => {
                      try {
                        const { error: restoreErr } = await flockDb.from("flock_departures").insert(dep);
                        if (restoreErr) throw new Error(restoreErr.message || "Could not restore departure");
                        persistLocalDepartures([...remaining, dep].sort((a, b) => a.departure_date.localeCompare(b.departure_date)));
                        toast.success("Departure restored");
                      } catch (undoErr: unknown) {
                        toast.error(undoErr instanceof Error ? undoErr.message : "Could not undo remove");
                      }
                    })();
                  },
                },
              });
            };

            return (
              <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
                  <div>
                    <h2 className="text-lg font-bold text-[#005445] dark:text-foreground">
                      Departure Management ({filteredDepartures.length})
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Manage independent departures, capacities, vehicle allocations, pricing, and statuses per Troop.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select value={departureFlockFilter} onValueChange={setDepartureFlockFilter}>
                      <SelectTrigger className="w-[210px] h-9 text-xs">
                        <SelectValue placeholder="Filter by Troop" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Troops ({allDepartures.length})</SelectItem>
                        {flocks.map((f) => (
                          <SelectItem key={f.id} value={f.id}>
                            {f.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      className="h-9 bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 text-xs"
                      onClick={() => {
                        const firstFlock =
                          departureFlockFilter !== "all"
                            ? flocks.find((f) => f.id === departureFlockFilter)
                            : flocks[0];
                        if (firstFlock) {
                          setNewDepFlockId(firstFlock.id);
                          setNewDepMaxCap(firstFlock.max_members);
                          setNewDepPricing(Number(firstFlock.current_per_person_price || 0));
                          setNewDepVehicle(firstFlock.vehicle_type || "1 × Dzire (Sedan)");
                        }
                        setShowAddDeparture((v) => !v);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add Departure
                    </Button>
                  </div>
                </div>

                {showAddDeparture && (
                  <div className="p-4 bg-muted/30 border-b border-border space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Troop / Itinerary *</Label>
                        <Select
                          value={newDepFlockId}
                          onValueChange={(val) => {
                            setNewDepFlockId(val);
                            const fl = flocks.find((f) => f.id === val);
                            if (fl) {
                              setNewDepMaxCap(fl.max_members);
                              setNewDepPricing(Number(fl.current_per_person_price || 0));
                              setNewDepVehicle(fl.vehicle_type || "Xplorwing Cab");
                            }
                          }}
                        >
                          <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Select Troop" /></SelectTrigger>
                          <SelectContent>
                            {flocks.map((f) => (
                              <SelectItem key={f.id} value={f.id}>{f.title}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Departure Date(s) * (Click to add bulk dates)</Label>
                        <DatePickerPopover
                          value={newDepDate}
                          onChange={(v) => {
                            setNewDepDate(v);
                            if (v && !newDepBulkDates.includes(v)) {
                              setNewDepBulkDates((prev) => [...prev, v].sort());
                            }
                            if (!newDepReturnDate || newDepReturnDate < v) setNewDepReturnDate(v);
                          }}
                          minDate={new Date()}
                          placeholder="Pick date(s)"
                        />
                        {newDepBulkDates.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {newDepBulkDates.map((d) => (
                              <span
                                key={d}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#005445]/10 text-[#005445] text-[10px] font-semibold"
                              >
                                {d}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNewDepBulkDates((prev) => prev.filter((x) => x !== d))
                                  }
                                  className="hover:text-destructive"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Max Capacity *</Label>
                        <Input
                          type="number"
                          min={1}
                          className="h-9 text-xs"
                          value={newDepMaxCap}
                          onChange={(e) => setNewDepMaxCap(Number(e.target.value))}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Joined Members</Label>
                        <Input
                          type="number"
                          min={0}
                          className="h-9 text-xs"
                          value={newDepJoined}
                          onChange={(e) => setNewDepJoined(Number(e.target.value))}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Pricing (₹ / pax)</Label>
                        <Input
                          type="number"
                          min={0}
                          className="h-9 text-xs"
                          value={newDepPricing}
                          onChange={(e) => setNewDepPricing(Number(e.target.value))}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Vehicle Allocation</Label>
                        <Input
                          className="h-9 text-xs"
                          value={newDepVehicle}
                          onChange={(e) => setNewDepVehicle(e.target.value)}
                          placeholder="e.g. 1 × Tempo Traveller"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Departure Status</Label>
                        <Select
                          value={newDepStatus}
                          onValueChange={(v) => setNewDepStatus(v as FlockDepartureStatus)}
                        >
                          <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Scheduled">Scheduled</SelectItem>
                            <SelectItem value="Open">Open</SelectItem>
                            <SelectItem value="Full">Full</SelectItem>
                            <SelectItem value="Cancelled">Cancelled</SelectItem>
                            <SelectItem value="Completed">Completed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex items-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingDeparture}
                          className="h-9 bg-[#005445] text-[#E5F76D]"
                          onClick={() => void handleAddDeparture()}
                        >
                          {savingDeparture ? "Saving..." : "Save Departure"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-9"
                          onClick={() => setShowAddDeparture(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                        <th className="py-3 px-5">Troop / Itinerary</th>
                        <th className="py-3 px-4">Departure</th>
                        <th className="py-3 px-4">Joined</th>
                        <th className="py-3 px-4">Capacity</th>
                        <th className="py-3 px-4">Pricing</th>
                        <th className="py-3 px-4">Vehicle</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {filteredDepartures.map((dep) => {
                        const fl = flocks.find((f) => f.id === dep.flock_id);
                        const avail = Math.max(0, dep.max_capacity - dep.joined_members);
                        const statusPillClass =
                          dep.departure_status === "Open"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : dep.departure_status === "Full"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : dep.departure_status === "Scheduled"
                                ? "bg-sky-50 text-sky-700 border-sky-200"
                                : dep.departure_status === "Cancelled"
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : "bg-slate-100 text-slate-700 border-slate-200";
                        return (
                          <tr key={dep.id} className="hover:bg-muted/30 transition-colors">
                            <td className="py-3.5 px-5 max-w-[220px]">
                              <p className="font-semibold text-foreground line-clamp-1">
                                {fl?.title || "Troop"}
                              </p>
                              <span className="text-[11px] font-mono text-muted-foreground">
                                ID: {dep.id.replace("primary-", "").slice(0, 8)}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                                {dep.departure_date}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-foreground">
                              {dep.joined_members}
                            </td>
                            <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                              <span className="font-semibold text-foreground">{dep.max_capacity}</span>
                              <span className="text-muted-foreground"> ({avail} avail)</span>
                            </td>
                            <td className="py-3.5 px-4 text-xs font-semibold text-[#005445] whitespace-nowrap">
                              {formatINR(dep.pricing)}/pax
                            </td>
                            <td className="py-3.5 px-4 text-xs text-muted-foreground max-w-[160px] truncate">
                              {dep.vehicle_allocation}
                            </td>
                            <td className="py-3.5 px-4">
                              <Select
                                value={dep.departure_status}
                                onValueChange={(v) => void handleStatusUpdate(dep, v as FlockDepartureStatus)}
                              >
                                <SelectTrigger className={`h-7 w-[115px] text-xs font-medium rounded-full border ${statusPillClass}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Scheduled">Scheduled</SelectItem>
                                  <SelectItem value="Open">Open</SelectItem>
                                  <SelectItem value="Full">Full</SelectItem>
                                  <SelectItem value="Cancelled">Cancelled</SelectItem>
                                  <SelectItem value="Completed">Completed</SelectItem>
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive/80 hover:text-destructive hover:bg-destructive/10"
                                title="Delete Departure"
                                onClick={() => void handleDeleteDeparture(dep)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredDepartures.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-sm text-muted-foreground">
                            No departures found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </TabsContent>

        {/* ── TAB 2: PROPOSALS (Minimal Table like Manage Troops) ────────────── */}
        <TabsContent value="proposals">
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            {/* Header + Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
              <h2 className="text-lg font-bold text-[#005445] dark:text-foreground">Manage Proposals</h2>
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "all", label: `All (${proposals.length})` },
                    { key: "submitted", label: `Pending (${proposals.filter((p) => p.status === "submitted").length})` },
                    { key: "approved", label: `Approved (${proposals.filter((p) => p.status === "approved").length})` },
                    { key: "rejected", label: `Rejected (${proposals.filter((p) => p.status === "rejected").length})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setProposalStatusFilter(opt.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                      proposalStatusFilter === opt.key
                        ? "bg-[#E5F76D] text-[#005445] border-[#E5F76D]"
                        : "bg-background text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Minimal Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                    <th className="py-3 px-5">Name</th>
                    <th className="py-3 px-4">Destination</th>
                    <th className="py-3 px-4">Departure Dates</th>
                    <th className="py-3 px-4">Est. Share</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {proposals
                    .filter((p) => proposalStatusFilter === "all" || p.status === proposalStatusFilter)
                    .map((p) => {
                      const budget = getProposalBudget(p);
                      const statusPillClass =
                        p.status === "approved"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : p.status === "rejected"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-amber-50 text-amber-700 border-amber-200";
                      const statusLabel =
                        p.status === "approved"
                          ? "Approved by Admin"
                          : p.status === "rejected"
                            ? "Rejected by Admin"
                            : "Pending";

                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-muted/30 transition-colors cursor-pointer"
                          onClick={() => {
                            setSelectedProposal(p);
                            setProposalComment(p.admin_notes || "");
                          }}
                        >
                          <td className="py-3.5 px-5 max-w-[260px]">
                            <p className="font-semibold text-foreground leading-snug line-clamp-2">{p.title}</p>
                            <span className="text-[11px] text-muted-foreground">
                              User Created · {p.preferred_group_size} pax ({p.flock_type})
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-foreground/90 max-w-[200px]">
                            <span className="line-clamp-2">{p.destination}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-col gap-1 items-start">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/80 whitespace-nowrap">
                                {p.departure_date}
                              </span>
                              {p.return_date && p.return_date !== p.departure_date && (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/80 whitespace-nowrap">
                                  {p.return_date}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                            <span className="font-semibold text-[#005445] dark:text-foreground">
                              {formatINR(budget.perPerson)}/pax
                            </span>
                            <span className="block text-[11px] text-muted-foreground truncate max-w-[140px]">
                              {budget.cabLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${statusPillClass}`}
                            >
                              {statusLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-5" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              {p.status === "submitted" && (
                                <>
                                  <Button
                                    size="sm"
                                    disabled={launchingProposalId === p.id}
                                    className="h-7 px-2.5 text-[11px] rounded-full bg-[#005445] hover:bg-[#005445]/90 text-[#E5F76D] font-semibold"
                                    onClick={() => void handleLaunchProposalDirectly(p)}
                                  >
                                    {launchingProposalId === p.id ? (
                                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                    ) : null}
                                    Approve Troop
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2.5 text-[11px] rounded-full text-destructive border-destructive/30"
                                    onClick={() => handleRejectProposal(p.id)}
                                  >
                                    Reject
                                  </Button>
                                </>
                              )}
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-muted-foreground hover:text-[#005445]"
                                title="View Proposal"
                                onClick={() => {
                                  setSelectedProposal(p);
                                  setProposalComment(p.admin_notes || "");
                                }}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive/80 hover:text-destructive hover:bg-destructive/10"
                                title="Delete Proposal"
                                onClick={() => void handleDeleteProposal(p.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  {proposals.filter((p) => proposalStatusFilter === "all" || p.status === proposalStatusFilter).length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                        No proposals in this category.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* ── TAB 3: WING PASS & ORGANIZERS (KYC Review Tag-1 Style) ─────────── */}
        <TabsContent value="verification" className="space-y-6">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#005445] dark:text-foreground flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#005445]" />
                Explorer Wing Pass Verifications ({wingPasses.length})
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Review and manually verify explorer identity documents.
              </p>
            </div>

            {/* Status Filter Pills (KYC Review Tag-1 style) */}
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-muted/70 p-1 border border-border/60">
              {(
                [
                  { key: "pending", label: `Pending (${wingPasses.filter((w) => w.verification_status === "pending").length})` },
                  { key: "verified", label: `Verified (${wingPasses.filter((w) => w.verification_status === "verified").length})` },
                  { key: "rejected", label: `Rejected (${wingPasses.filter((w) => w.verification_status === "rejected").length})` },
                  { key: "all", label: `All (${wingPasses.length})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setWingPassStatusFilter(opt.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    wingPassStatusFilter === opt.key
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Minimal KYC-style Table */}
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                      <th className="py-3 px-5">User</th>
                      <th className="py-3 px-4">Age / Gender</th>
                      <th className="py-3 px-4">Documents</th>
                      <th className="py-3 px-4">Emergency Contact</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {wingPasses
                      .filter((wp) => wingPassStatusFilter === "all" || wp.verification_status === wingPassStatusFilter)
                      .map((wp) => {
                        const statusPillClass =
                          wp.verification_status === "verified"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : wp.verification_status === "rejected"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-amber-50 text-amber-700 border-amber-200";
                        return (
                          <tr
                            key={wp.user_id}
                            className="hover:bg-muted/30 transition-colors cursor-pointer"
                            onClick={() => setSelectedWingPass(wp)}
                          >
                            <td className="py-3.5 px-5">
                              <p className="font-semibold text-foreground leading-snug">{wp.full_name}</p>
                              <span className="text-xs text-muted-foreground">{wp.phone}</span>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-foreground/90 capitalize whitespace-nowrap">
                              {wp.age_band} · {wp.gender.replace(/_/g, " ")}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-foreground/90 whitespace-nowrap">
                              {wp.govt_id_type.toUpperCase()} ****{wp.govt_id_last4}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-muted-foreground">
                              {wp.emergency_contact_name} ({wp.emergency_contact_phone})
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize border ${statusPillClass}`}
                              >
                                {wp.verification_status}
                              </span>
                            </td>
                            <td className="py-3.5 px-5 text-right" onClick={(e) => e.stopPropagation()}>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-3.5 rounded-lg text-xs font-semibold"
                                onClick={() => setSelectedWingPass(wp)}
                              >
                                Review
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    {wingPasses.filter(
                      (wp) => wingPassStatusFilter === "all" || wp.verification_status === wingPassStatusFilter
                    ).length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                          No Wing Pass requests in this status.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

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
                    Lock Request for Troop <strong>{lk.flock_id.slice(0, 8)}</strong> by Organizer <strong>{lk.organizer_user_id.slice(0, 8)}</strong>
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

              {locks
                .filter(
                  (l) =>
                    l.status === "withdrawn" &&
                    flocks.some((f) => f.id === l.flock_id && f.organizer_lock_status === "locked")
                )
                .map((lk) => (
                  <div key={`wd-${lk.id}`} className="p-3 rounded-xl border border-orange-200 bg-orange-50/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span>
                      Withdrawn Lock for Troop <strong>{lk.flock_id.slice(0, 8)}</strong> by Organizer <strong>{lk.organizer_user_id.slice(0, 8)}</strong>
                      {lk.handover_notes ? ` · "${lk.handover_notes}"` : ""}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void (async () => {
                          await flockDb
                            .from("flocks")
                            .update({
                              organizer_id: null,
                              organizer_lock_status: "unassigned",
                              organizer_locked_at: null,
                            })
                            .eq("id", lk.flock_id);
                          toast.success("Troop organizer marked unassigned");
                          await loadAll();
                        })();
                      }}
                    >
                      Mark Unassigned
                    </Button>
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
                      <p className="font-bold">Member {m.user_id.slice(0, 8)} · Troop {m.flock_id.slice(0, 8)}</p>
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
              <CardTitle className="text-base flex items-center gap-2">
                <BedDouble className="h-4 w-4 text-[#005445]" /> Stay &amp; Miscellaneous
              </CardTitle>
              <CardDescription className="text-xs">
                Manage Stay availability separately for Admin Troops and User Proposals, plus Miscellaneous inclusions (Entry Tickets &amp; Activities).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* 1. Include Stay (Admin & User) */}
              <div className="flex items-center justify-between rounded-xl border border-border p-4 bg-muted/20">
                <div className="space-y-0.5 pr-4">
                  <Label className="text-sm font-semibold">Include Stay</Label>
                  <p className="text-xs text-muted-foreground">
                    Enable or disable Stay &amp; Private Room options across both Admin Troops and User Proposals.
                  </p>
                </div>
                <Switch
                  checked={globalIncludeStay}
                  onCheckedChange={(checked) => {
                    setGlobalIncludeStay(checked);
                    setStayIncluded(checked);
                    if (!checked) {
                      setStayCost(0);
                      setPrivateRoomEnabled(false);
                      setPrivateSupplement(0);
                      setInclusionsText((prev) =>
                        prev
                          .split("\n")
                          .filter((line) => !/stay\s*accommodation/i.test(line))
                          .join("\n")
                      );
                    }
                    try {
                      localStorage.setItem("xplorwing_flock_include_stay", String(checked));
                    } catch {
                      // ignore storage errors
                    }
                  }}
                />
              </div>

              {/* 2. Miscellaneous — Entry Tickets (Admin & User) */}
              <div className="flex items-center justify-between rounded-xl border border-border p-4 bg-muted/20">
                <div className="space-y-0.5 pr-4">
                  <Label className="text-sm font-semibold">Miscellaneous — Entry Tickets</Label>
                  <p className="text-xs text-muted-foreground">
                    Enable Entry Tickets across both Admin Troops and User Proposals.
                  </p>
                </div>
                <Switch
                  checked={globalMiscEntryTickets}
                  onCheckedChange={(checked) => {
                    setGlobalMiscEntryTickets(checked);
                    try {
                      localStorage.setItem("xplorwing_flock_misc_entry_tickets", String(checked));
                    } catch {
                      // ignore storage errors
                    }
                  }}
                />
              </div>

              {/* 3. Miscellaneous — Activities (Admin & User) */}
              <div className="flex items-center justify-between rounded-xl border border-border p-4 bg-muted/20">
                <div className="space-y-0.5 pr-4">
                  <Label className="text-sm font-semibold">Miscellaneous — Activities</Label>
                  <p className="text-xs text-muted-foreground">
                    Enable Activities across both Admin Troops and User Proposals.
                  </p>
                </div>
                <Switch
                  checked={globalMiscActivities}
                  onCheckedChange={(checked) => {
                    setGlobalMiscActivities(checked);
                    try {
                      localStorage.setItem("xplorwing_flock_misc_activities", String(checked));
                    } catch {
                      // ignore storage errors
                    }
                  }}
                />
              </div>
            </CardContent>
          </Card>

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
                  <Label className="text-[11px]">Joining Cutoff (days before)</Label>
                  <Input type="number" min={0} max={60} value={settings.cutoff_days_before_departure} onChange={(e) => setSettings((s) => ({ ...s, cutoff_days_before_departure: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Payment Cutoff (days before)</Label>
                  <Input type="number" min={0} max={60} value={settings.payment_cutoff_days_before ?? 2} onChange={(e) => setSettings((s) => ({ ...s, payment_cutoff_days_before: Number(e.target.value) }))} />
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
                  <Label className="text-[11px]">Max Active Troops</Label>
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
                Save Troop Settings
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── PROPOSAL DETAILS DIALOG ─────────────────────────────────────── */}
      <Dialog open={!!selectedProposal} onOpenChange={(open) => !open && setSelectedProposal(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedProposal && (() => {
            const pWithDays = selectedProposal as ProposalWithLegacyDays;
            const shortPlace = (raw: string) => {
              const first = (raw || "").split(",")[0].trim();
              return first.replace(/\s+Provision Stores.*$/i, "").trim() || raw;
            };
            const shortOrigin = shortPlace(selectedProposal.origin_city);
            const shortDest = shortPlace(selectedProposal.destination);
            const start = new Date(selectedProposal.departure_date);
            const end = new Date(selectedProposal.return_date);
            const dayCount =
              !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())
                ? Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1)
                : 1;
            type TimelineStep = { time: string; activity: string; self_sponsored?: boolean };
            const rawIdea = selectedProposal.itinerary_idea || "";
            const proposalDescription = rawIdea
              .split(/\n\nDay\s+\d+\s*\(/)[0]
              ?.replace(/\n\nCab:[\s\S]*/i, "")
              ?.replace(/\n\nPricing:[\s\S]*/i, "")
              .trim();
            const cabIdeaMatch = rawIdea.match(/Cab:\s*([^\n·]+)/i);
            const stayIdeaMatch = rawIdea.match(/Stay:\s*([^\n]+)/i);
            const selectedBudget = getProposalBudget(selectedProposal);
            const proposalTransportCost = selectedBudget.transportCost;
            const proposalStayCost = selectedBudget.stayCost;
            const proposalPerPerson = selectedBudget.perPerson;

            const parsedDaysFromIdea: Array<{ day: number; title: string; steps: TimelineStep[] }> = [];
            const dayBlockRegex = /Day\s+(\d+)\s*\(([^)]+)\):\s*([\s\S]*?)(?=(?:\n\nDay\s+\d+\s*\(|\n\nCab:|\n\nPricing:|$))/g;
            let dayMatch: RegExpExecArray | null;
            while ((dayMatch = dayBlockRegex.exec(rawIdea)) !== null) {
              const stepLines = dayMatch[3]
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean);
              parsedDaysFromIdea.push({
                day: Number(dayMatch[1]),
                title: dayMatch[2].trim(),
                steps: stepLines.map((l) => {
                  const sep = l.indexOf(" | ");
                  if (sep !== -1) {
                    return { time: l.slice(0, sep).trim(), activity: l.slice(sep + 3).trim() };
                  }
                  return { time: "Stop", activity: l };
                }),
              });
            }

            const itineraryDays: Array<{ day: number; title: string; steps: TimelineStep[] }> =
              Array.isArray(pWithDays.itinerary_days) && pWithDays.itinerary_days.length > 0
                ? pWithDays.itinerary_days.map((d, idx) => ({
                  day: d.day ?? idx + 1,
                  title: d.title || `${shortOrigin} → ${shortDest}`,
                  steps: Array.isArray(d.steps)
                    ? d.steps
                    : Array.isArray(d.timeline)
                      ? d.timeline
                      : [],
                }))
                : parsedDaysFromIdea.length > 0
                  ? parsedDaysFromIdea
                  : Array.from({ length: dayCount }, (_, idx) => ({
                    day: idx + 1,
                    title:
                      idx === 0
                        ? `${shortOrigin} → ${shortDest}`
                        : idx === dayCount - 1
                          ? `${shortDest} → ${shortOrigin}`
                          : `${shortDest} Sightseeing`,
                    steps:
                      idx === 0
                        ? [
                          { time: "05:00 AM", activity: `Depart from ${shortOrigin}` },
                          { time: "08:30 AM", activity: "Breakfast stop" },
                          { time: "11:15 AM", activity: `Reach ${shortDest}` },
                          { time: "01:30 PM", activity: "Lunch; self-sponsored", self_sponsored: true },
                          { time: "03:00 PM", activity: `${shortDest} local sightseeing` },
                        ]
                        : idx === dayCount - 1
                          ? [
                            { time: "08:00 AM", activity: "Breakfast & check-out" },
                            { time: "10:00 AM", activity: `Depart from ${shortDest}` },
                            { time: "01:30 PM", activity: "Lunch; self-sponsored", self_sponsored: true },
                            { time: "06:00 PM", activity: `Arrive back in ${shortOrigin}` },
                          ]
                          : [
                            { time: "08:00 AM", activity: "Breakfast" },
                            { time: "09:30 AM", activity: `${shortDest} sightseeing` },
                            { time: "01:30 PM", activity: "Lunch; self-sponsored", self_sponsored: true },
                          ],
                  }));
            const allExpanded = itineraryDays.every((_, idx) => !!expandedDays[idx]);

            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <span>{selectedProposal.title}</span>
                    <Badge variant="outline" className="capitalize">{selectedProposal.status}</Badge>
                  </DialogTitle>
                  <DialogDescription>
                    {selectedProposal.origin_city} → {selectedProposal.destination} · {selectedProposal.departure_date} to {selectedProposal.return_date} · {selectedProposal.preferred_group_size} members ({selectedProposal.flock_type})
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 text-xs">
                  {/* About This Troop */}
                  <div className="rounded-xl border p-4 space-y-4">
                    <h3 className="text-sm font-bold text-[#005445]">About This Troop</h3>
                    <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
                      {proposalDescription || "No description provided."}
                    </p>
                    <div className="border-t pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-muted-foreground block">Transport Preference</span>
                        <span className="font-semibold">
                          {pWithDays.transport_preference || cabIdeaMatch?.[1]?.trim() || "Shared Tempo Traveller / Cab"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Accommodation Preference</span>
                        <span className="font-semibold">
                          {pWithDays.accommodation_preference || stayIdeaMatch?.[1]?.trim() || (dayCount > 1 ? "Boutique Stays / Cottages" : "Day Trip (No Stay)")}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Member Requirements</span>
                        <span className="font-semibold">
                          {pWithDays.member_requirements ||
                            `${
                              selectedProposal.women_only
                                ? "Women Only"
                                : /\bmen[\s-]+only\b/i.test(rawIdea)
                                  ? "Men Only"
                                  : "Open to All"
                            } · Age: ${selectedProposal.age_band_restriction || "Any"}`}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Visibility &amp; Join Mode</span>
                        <span className="font-semibold">
                          {pWithDays.visibility_join_mode ||
                            (selectedProposal.visibility === "private"
                              ? "Private · Invite & Members Only"
                              : "Public · Instant Join")}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Day-by-Day Itinerary */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[#005445]">Itinerary</h3>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-full text-xs"
                          onClick={() => {
                            const next: Record<number, boolean> = {};
                            itineraryDays.forEach((_, idx) => {
                              next[idx] = !allExpanded;
                            });
                            setExpandedDays(next);
                          }}
                        >
                          {allExpanded ? "Collapse all" : "Expand all"}
                        </Button>
                        <div className="inline-flex rounded-full border p-0.5 bg-muted/40">
                          <button
                            type="button"
                            className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${itineraryViewMode === "detailed" ? "bg-[#005445] text-[#E5F76D]" : "text-muted-foreground"
                              }`}
                            onClick={() => setItineraryViewMode("detailed")}
                          >
                            Detailed
                          </button>
                          <button
                            type="button"
                            className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${itineraryViewMode === "summary" ? "bg-[#005445] text-[#E5F76D]" : "text-muted-foreground"
                              }`}
                            onClick={() => setItineraryViewMode("summary")}
                          >
                            Summary
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {itineraryDays.map((d, idx) => {
                        const isOpen = !!expandedDays[idx];
                        return (
                          <div key={d.day} className="rounded-xl border bg-background">
                            <button
                              type="button"
                              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left"
                              onClick={() => setExpandedDays((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="px-2 py-0.5 rounded-full bg-[#005445] text-[#E5F76D] text-[10px] font-bold">
                                  DAY {d.day}
                                </span>
                                <span className="font-semibold text-sm text-[#005445]">{d.title}</span>
                              </div>
                              <span className="text-muted-foreground text-xs">{isOpen ? "▲" : "▼"}</span>
                            </button>
                            {isOpen && itineraryViewMode === "detailed" && (
                              <div className="px-4 pb-4 pt-3 border-t">
                                <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-emerald-200">
                                  {d.steps.map((step, sIdx) => (
                                    <div key={sIdx} className="relative flex items-start gap-3">
                                      <span className="absolute -left-6 top-1 h-3.5 w-3.5 rounded-full border-2 border-[#005445] bg-[#E5F76D]" />
                                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-foreground">
                                        <span>{step.activity}</span>
                                        {step.self_sponsored && (
                                          <span className="px-2 py-0.5 rounded-full border border-amber-300 bg-amber-50 text-amber-800 text-[10px] font-medium">
                                            Self-sponsored
                                          </span>
                                        )}
                                      </div>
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

                  {/* Budget Breakdown */}
                  <div className="rounded-xl border p-4 space-y-2">
                    <h3 className="text-sm font-bold text-[#005445]">Budget Breakdown</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="bg-muted/40 p-2.5 rounded-lg">
                        <span className="text-muted-foreground block">Transport</span>
                        <span className="font-semibold">{formatINR(proposalTransportCost)}</span>
                      </div>
                      <div className="bg-muted/40 p-2.5 rounded-lg">
                        <span className="text-muted-foreground block">Stay</span>
                        <span className="font-semibold">
                          {proposalStayCost > 0 ? formatINR(proposalStayCost) : "None (₹0)"}
                        </span>
                      </div>
                      <div className="bg-muted/40 p-2.5 rounded-lg">
                        <span className="text-muted-foreground block">Total Pool</span>
                        <span className="font-semibold">{formatINR(selectedBudget.totalCost)}</span>
                      </div>
                      <div className="bg-muted/40 p-2.5 rounded-lg">
                        <span className="text-muted-foreground block">
                          Est. Per Person ({selectedBudget.pax} pax)
                        </span>
                        <span className="font-semibold text-[#005445]">
                          {formatINR(proposalPerPerson)}/pax
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Admin Comment / Notes */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Admin Comment / Notes</Label>
                    <Textarea
                      rows={3}
                      placeholder="Add a comment or review note for this proposal..."
                      value={proposalComment}
                      onChange={(e) => setProposalComment(e.target.value)}
                    />
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={savingProposalComment}
                        onClick={() => handleSaveProposalComment(selectedProposal.id, proposalComment)}
                      >
                        {savingProposalComment ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <MessageSquare className="h-3.5 w-3.5 mr-1" />}
                        Save Comment
                      </Button>
                    </div>
                  </div>
                </div>

                <DialogFooter className="gap-2 sm:gap-0">
                  {selectedProposal.status === "submitted" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-destructive"
                        onClick={() => handleRejectProposal(selectedProposal.id, proposalComment)}
                      >
                        <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                      </Button>
                      <Button
                        size="sm"
                        disabled={launchingProposalId === selectedProposal.id}
                        className="bg-[#005445] text-[#E5F76D]"
                        onClick={() => void handleLaunchProposalDirectly(selectedProposal)}
                      >
                        {launchingProposalId === selectedProposal.id ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                        )}
                        Approve &amp; Launch Troop
                      </Button>
                    </>
                  )}
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ── WING PASS DETAILS DIALOG ────────────────────────────────────── */}
      <Dialog open={!!selectedWingPass} onOpenChange={(open) => !open && setSelectedWingPass(null)}>
        <DialogContent className="max-w-lg">
          {selectedWingPass && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{selectedWingPass.full_name}</span>
                  <Badge variant="outline" className="capitalize">{selectedWingPass.verification_status}</Badge>
                </DialogTitle>
                <DialogDescription>
                  Explorer Wing Pass Verification Details
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 bg-muted/40 p-3 rounded-lg">
                  <div>
                    <span className="text-muted-foreground block">Age Band &amp; Gender</span>
                    <span className="font-medium capitalize">{selectedWingPass.age_band} · {selectedWingPass.gender}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Phone</span>
                    <span className="font-medium">{selectedWingPass.phone}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Govt ID</span>
                    <span className="font-medium">{selectedWingPass.govt_id_type.toUpperCase()} ****{selectedWingPass.govt_id_last4}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Emergency Contact</span>
                    <span className="font-medium">{selectedWingPass.emergency_contact_name} ({selectedWingPass.emergency_contact_phone})</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">User ID</span>
                    <span className="font-mono text-[11px]">{selectedWingPass.user_id}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Verification Status</span>
                    <span className="font-medium capitalize">{selectedWingPass.verification_status}</span>
                  </div>
                </div>
              </div>
              <DialogFooter className="gap-2 sm:gap-0">
                {selectedWingPass.verification_status !== "rejected" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive"
                    onClick={() => {
                      void handleWingPassDecision(selectedWingPass.user_id, "rejected");
                      setSelectedWingPass(null);
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                  </Button>
                )}
                {selectedWingPass.verification_status !== "verified" && (
                  <Button
                    size="sm"
                    className="bg-emerald-700 text-white"
                    onClick={() => {
                      void handleWingPassDecision(selectedWingPass.user_id, "verified");
                      setSelectedWingPass(null);
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Verify
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
