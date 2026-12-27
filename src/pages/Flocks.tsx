import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import CabPackageSplitCover from "@/components/CabPackageSplitCover";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Calendar as DateCalendar } from "@/components/ui/calendar";
import { DatePickerPopover, formatLocalYMD } from "@/components/ui/date-picker";
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SEED_DESTINATIONS } from "@/lib/cabPackageSeed";
import { fetchCabPackageCatalog } from "@/lib/cabPackageStorage";
import type { CabItineraryPackage } from "@/lib/cabPackageEstimator";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { WingPassModal } from "@/components/flock/WingPassModal";
import {
  buildDestinationOptions,
  computeCurrentPerPersonShare,
  computeDynamicPriceRange,
  computeEffectivePoolCost,
  DEFAULT_FLOCK_SETTINGS,
  enrichRosterWithProfiles,
  fetchFlockSettings,
  filterAndSortFlocks,
  FLOCK_AGE_GROUP_OPTIONS,
  FLOCK_DATE_RANGE_OPTIONS,
  flockDb,
  flockMatchesDateRange,
  formatINR,
  getDateRangeBounds,
  getFlockDateLockState,
  getLocalTodayIso,
  isFlockSchemaMissing,
  isMenOnlyFlock,
  isUserCreatedFlock,
  parseDeparturesBackup,
  summarizeFlockDepartures,
  type FlockAgeGroupFilter,
  type FlockDateRangeFilter,
  type FlockDeparture,
  type FlockDepartureSummary,
  type FlockFilterCategory,
  type FlockFilterType,
  type FlockGroupFilter,
  type FlockPublicRosterMember,
  type FlockRecord,
  type FlockSettings,
  type FlockSortOption,
  type FlockWingPass,
} from "@/lib/flock";

interface FlockWithCount extends FlockRecord {
  active_member_count: number;
  active_members: FlockPublicRosterMember[];
  all_active_members: FlockPublicRosterMember[];
  combined_joined: number;
  combined_capacity: number;
  departure_dates: string[];
  departure_summary: FlockDepartureSummary;
}

const PAGE_SIZE = 12;

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  forming: { label: "Forming (Join Free)", className: "bg-sky-100 text-sky-800 border-sky-200" },
  confirming: { label: "Confirming (Pay Window)", className: "bg-amber-100 text-amber-800 border-amber-200" },
  confirmed: { label: "Confirmed", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  in_progress: { label: "In Progress", className: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  completed: { label: "Completed", className: "bg-slate-100 text-slate-700 border-slate-200" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-700 border-red-200" },
};

export default function Flocks() {
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const [flocks, setFlocks] = useState<FlockWithCount[]>([]);
  const [invitedFlockIds, setInvitedFlockIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState<string>("all");
  const [selectedDestinations, setSelectedDestinations] = useState<string[]>([]);
  const [dbDestinations, setDbDestinations] = useState<Array<{ city?: string | null; name?: string | null; state?: string | null }>>([]);
  const [cabPackages, setCabPackages] = useState<CabItineraryPackage[]>([]);
  const [flockSettings, setFlockSettings] = useState<FlockSettings>(DEFAULT_FLOCK_SETTINGS);
  const [destDropdownOpen, setDestDropdownOpen] = useState(false);
  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [showCustomCalendar, setShowCustomCalendar] = useState(false);
  const destDropdownRef = useRef<HTMLDivElement | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<FlockFilterCategory>("all");
  const [typeFilter, setTypeFilter] = useState<FlockFilterType>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<FlockSortOption>("departure_asc");
  const [groupFilter, setGroupFilter] = useState<FlockGroupFilter>("all");
  const [ageGroupFilter, setAgeGroupFilter] = useState<FlockAgeGroupFilter>("all");
  const [dateRangeFilter, setDateRangeFilter] = useState<FlockDateRangeFilter>("all");
  const [customStartDate, setCustomStartDate] = useState<string>("");
  const [customEndDate, setCustomEndDate] = useState<string>("");
  const [currentPage, setCurrentPage] = useState(1);

  const [wingPass, setWingPass] = useState<FlockWingPass | null>(null);
  const [wingPassOpen, setWingPassOpen] = useState(false);

  const loadFlocks = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [{ data, error }, depRes] = await Promise.all([
        flockDb
          .from<FlockRecord[]>("flocks")
          .select("*")
          .in("status", ["forming", "confirming", "confirmed", "in_progress"])
          .order("departure_date", { ascending: true }),
        flockDb
          .from<FlockDeparture[]>("flock_departures")
          .select("id, flock_id, departure_date, return_date, max_capacity, joined_members, departure_status")
          .order("departure_date", { ascending: true }),
      ]);

      if (error) {
        if (isFlockSchemaMissing(error)) {
          setSchemaMissing(true);
        } else {
          setLoadError(error.message || "Could not load Flocks right now. Please try again.");
        }
        setFlocks([]);
        return;
      }

      setSchemaMissing(false);
      const list = data ?? [];
      const departuresByFlock = new Map<string, FlockDeparture[]>();
      if (!depRes.error && Array.isArray(depRes.data)) {
        for (const dep of depRes.data) {
          const arr = departuresByFlock.get(dep.flock_id) ?? [];
          arr.push(dep);
          departuresByFlock.set(dep.flock_id, arr);
        }
      }

      const nowDt = new Date();
      const todayIso = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, "0")}-${String(nowDt.getDate()).padStart(2, "0")}`;

      const allActiveMembers: FlockPublicRosterMember[] = [];
      const enriched = await Promise.all(
        list.map(async (f) => {
          const { data: roster } = await flockDb.rpc<FlockPublicRosterMember[]>(
            "get_flock_public_roster",
            { p_flock_id: f.id }
          );
          const activeAll = (roster ?? []).filter(
            (m) => m.status === "queued" || m.status === "awaiting_payment" || m.status === "paid"
          );

          // Scope card count to the primary upcoming departure when roster rows carry departure_id
          const rawFlockDeps = departuresByFlock.get(f.id) ?? [];
          const flockDeps =
            rawFlockDeps.length > 0
              ? rawFlockDeps
              : parseDeparturesBackup(f.terms_version, f.id);
          const departureDatesSet = new Set<string>();
          if (f.departure_date) departureDatesSet.add(f.departure_date.slice(0, 10));
          for (const d of flockDeps) {
            if (d.departure_date) departureDatesSet.add(d.departure_date.slice(0, 10));
          }
          const hasScopedRoster = activeAll.some((m) => m.departure_id != null);
          const departureSummary = summarizeFlockDepartures(
            flockDeps,
            activeAll,
            f.max_members || 1,
            todayIso
          );
          let activeMembers = activeAll;
          let activeMemberCount = activeAll.length;
          if (flockDeps.length > 0 && hasScopedRoster) {
            const targetDep = departureSummary.displayDeparture;
            if (targetDep) {
              activeMembers = activeAll.filter(
                (m) => m.departure_id === targetDep.id || m.departure_id == null
              );
              activeMemberCount = Math.max(activeMembers.length, targetDep.joined);
            }
          } else if (departureSummary.displayDeparture && departureSummary.totalCount > 1) {
            activeMemberCount = departureSummary.displayDeparture.joined;
          }

          const combinedCapacity =
            departureSummary.totalCount > 0
              ? departureSummary.items.reduce(
                  (sum, d) => sum + Math.max(d.maxCapacity || f.max_members || 1, 1),
                  0
                )
              : Math.max(f.max_members || 1, f.min_members || 1);
          const combinedJoined =
            departureSummary.totalCount > 0
              ? Math.max(
                  activeAll.length,
                  departureSummary.items.reduce((sum, d) => sum + (d.joined || 0), 0)
                )
              : activeMemberCount;

          allActiveMembers.push(...activeAll);
          return {
            ...f,
            active_member_count: activeMemberCount,
            active_members: activeMembers,
            all_active_members: activeAll,
            combined_joined: combinedJoined,
            combined_capacity: combinedCapacity,
            departure_dates: Array.from(departureDatesSet),
            departure_summary: departureSummary,
          };
        })
      );

      // Single batched profile photo enrichment (no N+1 queries)
      const enrichedRoster = await enrichRosterWithProfiles(
        allActiveMembers,
        user?.id
          ? {
              id: user.id,
              avatarUrl:
                profile?.profile_image ||
                (user.user_metadata?.avatar_url as string | undefined) ||
                null,
              fullName: profile?.full_name || null,
            }
          : undefined
      );
      const rosterByKey = new Map<string, FlockPublicRosterMember>();
      for (const m of enrichedRoster) {
        rosterByKey.set(m.member_id || m.user_id, m);
      }
      setFlocks(
        enriched.map((f) => ({
          ...f,
          active_members: f.active_members.map(
            (m) => rosterByKey.get(m.member_id || m.user_id) ?? m
          ),
          all_active_members: f.all_active_members.map(
            (m) => rosterByKey.get(m.member_id || m.user_id) ?? m
          ),
        }))
      );
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : "Could not load Flocks right now. Please try again."
      );
      setFlocks([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id, profile?.profile_image, profile?.full_name, user?.user_metadata?.avatar_url]);

  useEffect(() => {
    void loadFlocks();
  }, [loadFlocks]);

  // Fetch destination names and cab package catalog (for split cover images)
  useEffect(() => {
    let cancelled = false;
    supabase
      .from("cab_destinations" as never)
      .select("name, city, state, is_active")
      .eq("is_active", true)
      .order("city", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && Array.isArray(data) && data.length > 0) {
          setDbDestinations(data as Array<{ city?: string | null; name?: string | null; state?: string | null }>);
        } else {
          setDbDestinations(SEED_DESTINATIONS.filter((d) => d.is_active));
        }
      });

    fetchCabPackageCatalog()
      .then((catalog) => {
        if (!cancelled && Array.isArray(catalog?.packages)) {
          setCabPackages(catalog.packages);
        }
      })
      .catch(() => {});

    fetchFlockSettings()
      .then(({ settings }) => {
        if (!cancelled && settings) {
          setFlockSettings(settings);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // Close destination dropdown when clicking outside
  useEffect(() => {
    if (!destDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (destDropdownRef.current && !destDropdownRef.current.contains(e.target as Node)) {
        setDestDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [destDropdownOpen]);

  // Keep listing synchronized when flocks or memberships change
  useEffect(() => {
    const channel = supabase
      .channel("flocks-listing-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "flocks" }, () => {
        void loadFlocks();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "flock_members" }, () => {
        void loadFlocks();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadFlocks]);

  useEffect(() => {
    if (!user?.id) {
      setWingPass(null);
      setInvitedFlockIds(new Set());
      return;
    }
    let cancelled = false;
    flockDb
      .from<FlockWingPass>("flock_wing_pass")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle<FlockWingPass>()
      .then(({ data }) => {
        if (cancelled) return;
        const userPhoto =
          profile?.profile_image ||
          (user.user_metadata?.avatar_url as string | undefined) ||
          null;
        if (data && !data.profile_photo_url && userPhoto) {
          void flockDb
            .from("flock_wing_pass")
            .update({ profile_photo_url: userPhoto })
            .eq("user_id", user.id);
          setWingPass({ ...data, profile_photo_url: userPhoto });
        } else {
          setWingPass(data ?? null);
        }
      });

    flockDb
      .from<Array<{ flock_id: string; invited_user_id: string | null; invited_email: string | null }>>(
        "flock_invites"
      )
      .select("flock_id, invited_user_id, invited_email")
      .then(({ data, error }) => {
        if (cancelled || error || !Array.isArray(data)) return;
        const emailLower = (user.email || "").toLowerCase();
        const ids = new Set<string>();
        for (const row of data) {
          if (
            row.invited_user_id === user.id ||
            (emailLower && row.invited_email && row.invited_email.toLowerCase() === emailLower)
          ) {
            ids.add(row.flock_id);
          }
        }
        setInvitedFlockIds(ids);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.email, profile?.profile_image, user?.user_metadata?.avatar_url]);

  const publicFlocks = useMemo(() => {
    const todayIso = getLocalTodayIso();
    return flocks.filter((f) => {
      if (f.visibility === "private") return false;
      const joinCutoffDays =
        f.join_cutoff_days_before ?? flockSettings.cutoff_days_before_departure ?? 3;
      const payCutoffDays =
        f.payment_cutoff_days_before ?? flockSettings.payment_cutoff_days_before ?? 2;
      const openJoinableDep =
        f.departure_summary.items.find(
          (d) =>
            !d.isFull &&
            !getFlockDateLockState(d.departure_date, todayIso, joinCutoffDays, payCutoffDays)
              .isJoiningClosed
        ) ?? null;
      const nextDep = openJoinableDep ?? f.departure_summary.displayDeparture;
      const nextDateStr = nextDep?.departure_date || f.departure_date;
      const lockState = getFlockDateLockState(
        nextDateStr,
        todayIso,
        joinCutoffDays,
        payCutoffDays
      );
      return !lockState.isPastDate;
    });
  }, [flocks, flockSettings]);
  const inHouseCount = useMemo(
    () => publicFlocks.filter((f) => !isUserCreatedFlock(f)).length,
    [publicFlocks]
  );
  const userCreatedCount = useMemo(
    () => publicFlocks.filter((f) => isUserCreatedFlock(f)).length,
    [publicFlocks]
  );

  const myPrivateFlocks = useMemo(() => {
    if (!user?.id) return [];
    return flocks.filter(
      (f) =>
        f.visibility === "private" &&
        (f.creator_user_id === user.id ||
          f.organizer_id === user.id ||
          invitedFlockIds.has(f.id) ||
          f.active_members.some((m) => m.user_id === user.id))
    );
  }, [flocks, user?.id, invitedFlockIds]);

  const stateOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of dbDestinations) {
      if (d.state?.trim()) set.add(d.state.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [dbDestinations]);

  const stateDestinationTokens = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const d of dbDestinations) {
      const st = (d.state || "").trim();
      if (!st) continue;
      if (!map.has(st)) map.set(st, new Set());
      const bucket = map.get(st)!;
      if (d.name?.trim()) bucket.add(d.name.trim().toLowerCase());
      if (d.city?.trim()) bucket.add(d.city.trim().toLowerCase());
    }
    return map;
  }, [dbDestinations]);

  const filteredDbDestinations = useMemo(() => {
    if (stateFilter === "all") return dbDestinations;
    return dbDestinations.filter((d) => (d.state || "").trim() === stateFilter);
  }, [dbDestinations, stateFilter]);

  const destinationOptions = useMemo(
    () => buildDestinationOptions(filteredDbDestinations, publicFlocks),
    [filteredDbDestinations, publicFlocks]
  );

  const visibleDestinationOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return destinationOptions;
    return destinationOptions.filter((name) => name.toLowerCase().includes(q));
  }, [destinationOptions, search]);

  const toggleDestination = (dest: string) => {
    setSelectedDestinations((prev) =>
      prev.includes(dest) ? prev.filter((item) => item !== dest) : [...prev, dest]
    );
  };

  const dateRangeMeta = useMemo(() => {
    const now = new Date();
    return FLOCK_DATE_RANGE_OPTIONS.map((opt) => ({
      ...opt,
      bounds: getDateRangeBounds(opt.value, now),
      count: publicFlocks.filter((f) => flockMatchesDateRange(f, opt.value, now)).length,
    }));
  }, [publicFlocks]);

  const filtered = useMemo(() => {
    const base = filterAndSortFlocks(publicFlocks, {
      category: categoryFilter,
      type: typeFilter,
      status: statusFilter,
      groupFilter,
      ageGroup: ageGroupFilter,
      dateRange: dateRangeFilter,
      customStartDate,
      customEndDate,
      destinations: selectedDestinations,
      search,
      sortBy,
    });
    if (stateFilter === "all") return base;
    const stateLower = stateFilter.toLowerCase();
    const tokens = stateDestinationTokens.get(stateFilter);
    return base.filter((f) => {
      const hay = `${f.title ?? ""} ${f.destination ?? ""} ${f.origin_city ?? ""}`.toLowerCase();
      if (hay.includes(stateLower)) return true;
      if (tokens) {
        for (const tok of tokens) {
          if (tok.length >= 3 && hay.includes(tok)) return true;
        }
      }
      return false;
    });
  }, [
    publicFlocks,
    categoryFilter,
    typeFilter,
    statusFilter,
    groupFilter,
    ageGroupFilter,
    dateRangeFilter,
    customStartDate,
    customEndDate,
    selectedDestinations,
    search,
    sortBy,
    stateFilter,
    stateDestinationTokens,
  ]);

  const hasActiveFilters =
    categoryFilter !== "all" ||
    stateFilter !== "all" ||
    typeFilter !== "all" ||
    statusFilter !== "all" ||
    groupFilter !== "all" ||
    ageGroupFilter !== "all" ||
    dateRangeFilter !== "all" ||
    selectedDestinations.length > 0 ||
    search.trim().length > 0 ||
    sortBy !== "departure_asc";

  const activeSecondaryFilterCount =
    (stateFilter !== "all" ? 1 : 0) +
    (dateRangeFilter !== "all" ? 1 : 0) +
    (typeFilter !== "all" ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0) +
    (groupFilter !== "all" ? 1 : 0) +
    (ageGroupFilter !== "all" ? 1 : 0);

  const dateRangeDisplayLabel = useMemo(() => {
    if (dateRangeFilter === "all") return "All Dates";
    if (dateRangeFilter === "custom") {
      const fmt = (iso: string) => {
        if (!iso) return "";
        const d = new Date(`${iso}T00:00:00`);
        return Number.isNaN(d.getTime()) ? iso : format(d, "dd MMM");
      };
      if (customStartDate && customEndDate) return `${fmt(customStartDate)} – ${fmt(customEndDate)}`;
      if (customStartDate) return `From ${fmt(customStartDate)}`;
      if (customEndDate) return `Until ${fmt(customEndDate)}`;
      return "Custom Range";
    }
    return FLOCK_DATE_RANGE_OPTIONS.find((o) => o.value === dateRangeFilter)?.label || "All Dates";
  }, [dateRangeFilter, customStartDate, customEndDate]);

  const resetFilters = () => {
    setSearch("");
    setStateFilter("all");
    setSelectedDestinations([]);
    setDestDropdownOpen(false);
    setDateDropdownOpen(false);
    setShowCustomCalendar(false);
    setCategoryFilter("all");
    setTypeFilter("all");
    setStatusFilter("all");
    setGroupFilter("all");
    setAgeGroupFilter("all");
    setDateRangeFilter("all");
    setCustomStartDate("");
    setCustomEndDate("");
    setSortBy("departure_asc");
    setCurrentPage(1);
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    stateFilter,
    selectedDestinations,
    categoryFilter,
    typeFilter,
    statusFilter,
    groupFilter,
    ageGroupFilter,
    dateRangeFilter,
    customStartDate,
    customEndDate,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedFlocks = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1">
        {/* Hero */}
        <section className="bg-gradient-to-br from-[#005445] via-[#004438] to-[#022a22] text-white py-6 sm:py-8 px-4">
          <div className="container mx-auto max-w-7xl space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <Badge className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D] font-semibold">
                  <Sparkles className="h-3.5 w-3.5 mr-1" />
                  Wing Troops – Group Travel Made Affordable
                </Badge>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Find Your Wing Troop. Feel the Freedom.
                </h1>
                <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                  Discover trips, meet fellow explorers, and split the journey costs fairly.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <Button asChild size="sm" className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D]/90 font-semibold h-9 px-3.5">
                  <Link to="/troops/propose">
                    <Plus className="h-4 w-4 mr-1.5" /> Propose a Troop
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 h-9 px-3.5">
                  <Link to="/organizer/troops">
                    <Compass className="h-4 w-4 mr-1.5" /> Organizer Portal
                  </Link>
                </Button>
                {user && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setWingPassOpen(true)}
                    className="border-white/30 bg-white/10 text-white hover:bg-white/20 h-9 px-3.5"
                  >
                    <ShieldCheck className="h-4 w-4 mr-1.5" />
                    {wingPass?.verification_status === "verified"
                      ? "Wing Pass Verified"
                      : wingPass
                        ? `Wing Pass (${wingPass.verification_status})`
                        : "Verify Wing Pass"}
                  </Button>
                )}
              </div>
            </div>

            {/* Slim Quick Facts Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
              {[
                { label: "Small Troops", value: "3–7 Explorers · Driver Only" },
                { label: "Led Troops", value: "15–25+ · Dedicated Organizer" },
                { label: "Price Guarantee", value: "Share drops as group grows" },
                { label: "Zero Risk Join", value: "Free until min group reaches" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg bg-white/10 border border-white/15 px-3 py-1.5">
                  <p className="text-[10px] uppercase tracking-wide text-[#E5F76D] font-semibold leading-tight">
                    {stat.label}
                  </p>
                  <p className="text-[11px] sm:text-xs font-medium text-white/95 mt-0.5 truncate">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Filters & Grid */}
        <section className="container mx-auto max-w-7xl px-4 py-6 space-y-4">
          {/* Trip Category Tabs + Terms */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-muted/60 p-1 border border-border">
              {[
                { key: "all" as const, label: `All Trips (${publicFlocks.length})` },
                { key: "in_house" as const, label: `In-house Trips (${inHouseCount})` },
                { key: "user_created" as const, label: `User-created Trips (${userCreatedCount})` },
              ].map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategoryFilter(cat.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    categoryFilter === cat.key
                      ? "bg-[#005445] text-[#E5F76D] shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <Link
              to="/troops/terms"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#005445] hover:underline"
            >
              <FileText className="h-3.5 w-3.5" /> Read Troop Terms &amp; Rules
            </Link>
          </div>

          {/* Unified Compact Filter Bar: State -> Destination -> Date Range (with Custom) -> Type / Status / Sort / Group / Age */}
          <div className="flex flex-wrap items-center gap-2">
            {/* 1. State Filter (Desktop inline, before Destination) */}
            <div className="hidden lg:block">
              <Select
                value={stateFilter}
                onValueChange={(v) => {
                  setStateFilter(v);
                  setSelectedDestinations([]);
                }}
              >
                <SelectTrigger className="h-9 w-[128px] text-xs px-2.5" aria-label="Filter by state">
                  <SelectValue placeholder="All States" />
                </SelectTrigger>
                <SelectContent className="w-[var(--radix-select-trigger-width)] min-w-0 [&_[role=option]]:text-xs">
                  <SelectItem value="all">All States</SelectItem>
                  {stateOptions.map((st) => (
                    <SelectItem key={st} value={st}>
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* 2. Destination Search & Multi-Select Dropdown */}
            <div ref={destDropdownRef} className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                value={search}
                onFocus={() => setDestDropdownOpen(true)}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setDestDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setDestDropdownOpen(false);
                }}
                placeholder={
                  selectedDestinations.length > 0
                    ? `${selectedDestinations.length} destination${selectedDestinations.length > 1 ? "s" : ""} selected`
                    : "Search destination or trip..."
                }
                aria-label="Search flocks"
                aria-expanded={destDropdownOpen}
                aria-haspopup="listbox"
                className="h-9 text-xs pl-8 pr-12"
              />
                {(search || selectedDestinations.length > 0) && (
                  <button
                    type="button"
                    aria-label="Clear search and destinations"
                    onClick={() => {
                      setSearch("");
                      setSelectedDestinations([]);
                    }}
                    className="absolute right-8 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Toggle destinations dropdown"
                  onClick={() => setDestDropdownOpen((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${destDropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {destDropdownOpen && (
                  <div
                    role="listbox"
                    aria-multiselectable="true"
                    aria-label="Destinations"
                    className="absolute left-0 right-0 top-full z-50 mt-1.5 rounded-lg border border-border bg-popover text-popover-foreground shadow-lg"
                  >
                    <div className="flex items-center justify-between px-3 py-2 border-b border-border text-xs">
                      <span className="font-semibold text-muted-foreground">
                        Destinations ({visibleDestinationOptions.length})
                      </span>
                      {selectedDestinations.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedDestinations([])}
                          className="text-[#005445] font-semibold hover:underline"
                        >
                          Clear ({selectedDestinations.length})
                        </button>
                      )}
                    </div>
                    <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                      {visibleDestinationOptions.length === 0 ? (
                        <p className="px-2.5 py-3 text-xs text-muted-foreground text-center">
                          No matching destinations found
                        </p>
                      ) : (
                        visibleDestinationOptions.map((dest) => {
                          const isSelected = selectedDestinations.includes(dest);
                          return (
                            <label
                              key={dest}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs cursor-pointer transition-colors ${
                                isSelected
                                  ? "bg-[#005445]/10 text-[#005445] font-semibold"
                                  : "hover:bg-muted"
                              }`}
                            >
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleDestination(dest)}
                                className="data-[state=checked]:bg-[#005445] data-[state=checked]:border-[#005445]"
                              />
                              <MapPin className="h-3.5 w-3.5 shrink-0 opacity-70" />
                              <span className="truncate">{dest}</span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile/Tablet: Sort + Compact Filters Drawer Trigger */}
              <div className="flex lg:hidden items-center gap-2 shrink-0">
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as FlockSortOption)}>
                  <SelectTrigger className="h-9 w-[140px] sm:w-[160px] text-xs" aria-label="Sort flocks">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="departure_asc">Soonest Departure</SelectItem>
                    <SelectItem value="departure_desc">Latest Departure</SelectItem>
                    <SelectItem value="price_asc">Lowest Share</SelectItem>
                    <SelectItem value="price_desc">Highest Share</SelectItem>
                    <SelectItem value="seats_asc">Fewest Seats Left</SelectItem>
                  </SelectContent>
                </Select>

                <Sheet>
                  <SheetTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 text-xs shrink-0">
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Filters</span>
                      {activeSecondaryFilterCount > 0 && (
                        <span className="ml-0.5 inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-[#005445] text-[#E5F76D] text-[10px] font-bold">
                          {activeSecondaryFilterCount}
                        </span>
                      )}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="bottom" className="rounded-t-2xl max-h-[85vh] overflow-y-auto">
                    <SheetHeader className="text-left pb-3 border-b border-border">
                      <SheetTitle className="text-base">Filter Wing Troops</SheetTitle>
                    </SheetHeader>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 py-4">
                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-muted-foreground">State</span>
                        <Select
                          value={stateFilter}
                          onValueChange={(v) => {
                            setStateFilter(v);
                            setSelectedDestinations([]);
                          }}
                        >
                          <SelectTrigger className="h-9 w-full text-xs" aria-label="Filter by state">
                            <SelectValue placeholder="All States" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All States</SelectItem>
                            {stateOptions.map((st) => (
                              <SelectItem key={`mob-st-${st}`} value={st}>
                                {st}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-muted-foreground">Date Range</span>
                        <Select
                          value={dateRangeFilter}
                          onValueChange={(v) => setDateRangeFilter(v as FlockDateRangeFilter)}
                        >
                          <SelectTrigger className="h-9 w-full text-xs" aria-label="Filter by date range">
                            <SelectValue placeholder="All Dates" />
                          </SelectTrigger>
                          <SelectContent>
                            {dateRangeMeta.map((opt) => (
                              <SelectItem key={`mob-dr-${opt.value}`} value={opt.value}>
                                {opt.label} ({opt.count})
                              </SelectItem>
                            ))}
                            <SelectItem value="custom">Custom Range</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {dateRangeFilter === "custom" && (
                        <div className="sm:col-span-2 grid grid-cols-2 gap-2.5 p-2.5 rounded-xl bg-muted/50 border border-border">
                          <div className="space-y-1">
                            <span className="text-[11px] font-medium text-muted-foreground">From Date</span>
                            <DatePickerPopover
                              value={customStartDate}
                              onChange={(ymd) => {
                                setCustomStartDate(ymd);
                                if (customEndDate && ymd > customEndDate) setCustomEndDate("");
                              }}
                              minDate={new Date()}
                              placeholder="Start date"
                              portalled={false}
                              className="h-9 rounded-lg px-2.5 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="text-[11px] font-medium text-muted-foreground">To Date</span>
                            <DatePickerPopover
                              value={customEndDate}
                              onChange={setCustomEndDate}
                              minDate={customStartDate ? new Date(`${customStartDate}T00:00:00`) : new Date()}
                              placeholder="End date"
                              portalled={false}
                              className="h-9 rounded-lg px-2.5 text-xs"
                            />
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-muted-foreground">Troop Type</span>
                        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as FlockFilterType)}>
                          <SelectTrigger className="h-9 w-full text-xs" aria-label="Filter by Troop type">
                            <SelectValue placeholder="Troop Type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Troop Types</SelectItem>
                            <SelectItem value="small">Small Troop (3–7)</SelectItem>
                            <SelectItem value="led">Led Troop (15–25+)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-muted-foreground">Status</span>
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                          <SelectTrigger className="h-9 w-full text-xs" aria-label="Filter by status">
                            <SelectValue placeholder="Status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Statuses</SelectItem>
                            <SelectItem value="forming">Forming</SelectItem>
                            <SelectItem value="confirming">Confirming</SelectItem>
                            <SelectItem value="confirmed">Confirmed</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-muted-foreground">Group Preference</span>
                        <Select value={groupFilter} onValueChange={(v) => setGroupFilter(v as FlockGroupFilter)}>
                          <SelectTrigger className="h-9 w-full text-xs" aria-label="Filter by group preference">
                            <SelectValue placeholder="Open to All" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Open to All</SelectItem>
                            <SelectItem value="women">Women Only</SelectItem>
                            <SelectItem value="men">Men Only</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-muted-foreground">Age Group</span>
                        <Select value={ageGroupFilter} onValueChange={(v) => setAgeGroupFilter(v as FlockAgeGroupFilter)}>
                          <SelectTrigger className="h-9 w-full text-xs" aria-label="Filter by age group">
                            <SelectValue placeholder="Age: Open to All" />
                          </SelectTrigger>
                          <SelectContent>
                            {FLOCK_AGE_GROUP_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.value === "all" ? "Age: Open to All" : opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {hasActiveFilters && (
                      <div className="pt-2 border-t border-border">
                        <Button type="button" variant="outline" size="sm" onClick={resetFilters} className="w-full h-9 text-xs">
                          <X className="h-3.5 w-3.5 mr-1.5" /> Reset All Filters
                        </Button>
                      </div>
                    )}
                  </SheetContent>
                </Sheet>
              </div>

              {/* Desktop: Inline Date Range (with Custom Range) + Secondary Filters */}
              <div className="hidden lg:contents">
                {/* Date Range Dropdown */}
                <Popover
                  open={dateDropdownOpen}
                  onOpenChange={(open) => {
                    setDateDropdownOpen(open);
                    if (open) setShowCustomCalendar(dateRangeFilter === "custom");
                  }}
                >
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={`h-9 w-[132px] px-2.5 text-xs font-normal justify-between gap-1.5 ${
                        dateRangeFilter !== "all"
                          ? "border-[#005445] bg-[#005445]/5 text-[#005445] font-semibold"
                          : ""
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate min-w-0">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-[#005445]" />
                        <span className="truncate">{dateRangeDisplayLabel}</span>
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className={`${
                      !showCustomCalendar
                        ? "w-[var(--radix-popover-trigger-width)] p-1.5 rounded-xl"
                        : "w-auto p-2.5 rounded-2xl"
                    } space-y-1.5 shadow-xl`}
                  >
                    {!showCustomCalendar ? (
                      <div className="w-full space-y-1">
                        <div className="flex items-center justify-between px-1 pb-1 border-b border-border">
                          <span className="text-[11px] font-bold text-foreground">Date Range</span>
                          {dateRangeFilter !== "all" && (
                            <button
                              type="button"
                              onClick={() => {
                                setDateRangeFilter("all");
                                setCustomStartDate("");
                                setCustomEndDate("");
                                setDateDropdownOpen(false);
                              }}
                              className="text-[10px] font-semibold text-[#005445] hover:underline"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          {dateRangeMeta.map((opt) => {
                            const active = dateRangeFilter === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setDateRangeFilter(opt.value);
                                  setDateDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between gap-1 px-2 py-1.5 rounded-md text-xs transition-colors ${
                                  active
                                    ? "bg-[#005445] text-[#E5F76D] font-semibold"
                                    : "hover:bg-muted text-foreground"
                                }`}
                              >
                                <span className="truncate">{opt.label}</span>
                                <span className={`text-[10px] shrink-0 ${active ? "text-[#E5F76D]/90" : "text-muted-foreground"}`}>
                                  {opt.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="pt-1 border-t border-border">
                          <button
                            type="button"
                            onClick={() => setShowCustomCalendar(true)}
                            className={`w-full flex items-center justify-between gap-1 px-2 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                              dateRangeFilter === "custom"
                                ? "bg-[#005445] text-[#E5F76D]"
                                : "bg-muted/60 hover:bg-muted text-foreground"
                            }`}
                          >
                            <span className="truncate">Custom Range</span>
                            <ChevronRight className="h-3 w-3 shrink-0" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-1 pb-1.5 border-b border-border">
                          <button
                            type="button"
                            onClick={() => setShowCustomCalendar(false)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#005445] hover:underline"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            Presets
                          </button>
                          <span className="text-xs font-bold text-foreground">
                            {dateRangeFilter === "custom" && (customStartDate || customEndDate)
                              ? dateRangeDisplayLabel
                              : "Pick Start & End"}
                          </span>
                        </div>

                        <DateCalendar
                          mode="range"
                          selected={{
                            from: customStartDate ? new Date(`${customStartDate}T00:00:00`) : undefined,
                            to: customEndDate ? new Date(`${customEndDate}T00:00:00`) : undefined,
                          }}
                          onSelect={(range) => {
                            setCustomStartDate(range?.from ? formatLocalYMD(range.from) : "");
                            setCustomEndDate(range?.to ? formatLocalYMD(range.to) : "");
                            if (range?.from || range?.to) {
                              setDateRangeFilter("custom");
                            }
                          }}
                          disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
                          className="p-1"
                        />

                        <div className="flex items-center gap-2 pt-1.5 border-t border-border">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setCustomStartDate("");
                              setCustomEndDate("");
                              setDateRangeFilter("all");
                            }}
                            className="flex-1 h-8 text-xs"
                          >
                            Clear
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              if (customStartDate || customEndDate) setDateRangeFilter("custom");
                              setDateDropdownOpen(false);
                            }}
                            className="flex-1 h-8 text-xs bg-[#005445] text-[#E5F76D] hover:bg-[#004438]"
                          >
                            Apply
                          </Button>
                        </div>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>

                <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as FlockFilterType)}>
                  <SelectTrigger className="h-9 w-[125px] text-xs px-2.5" aria-label="Filter by Troop type">
                    <SelectValue placeholder="Troop Type" />
                  </SelectTrigger>
                  <SelectContent className="w-[var(--radix-select-trigger-width)] min-w-0 [&_[role=option]]:text-xs">
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="small">Small Troop (3–7)</SelectItem>
                    <SelectItem value="led">Led Troop (15–25+)</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-9 w-[120px] text-xs px-2.5" aria-label="Filter by status">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent className="w-[var(--radix-select-trigger-width)] min-w-0 [&_[role=option]]:text-xs">
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="forming">Forming</SelectItem>
                    <SelectItem value="confirming">Confirming</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={sortBy} onValueChange={(v) => setSortBy(v as FlockSortOption)}>
                  <SelectTrigger className="h-9 w-[145px] text-xs px-2.5" aria-label="Sort flocks">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent className="w-[var(--radix-select-trigger-width)] min-w-0 [&_[role=option]]:text-xs">
                    <SelectItem value="departure_asc">Soonest Departure</SelectItem>
                    <SelectItem value="departure_desc">Latest Departure</SelectItem>
                    <SelectItem value="price_asc">Lowest Share</SelectItem>
                    <SelectItem value="price_desc">Highest Share</SelectItem>
                    <SelectItem value="seats_asc">Fewest Seats Left</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={groupFilter} onValueChange={(v) => setGroupFilter(v as FlockGroupFilter)}>
                  <SelectTrigger className="h-9 w-[118px] text-xs px-2.5" aria-label="Filter by group preference">
                    <SelectValue placeholder="Open to All" />
                  </SelectTrigger>
                  <SelectContent className="w-[var(--radix-select-trigger-width)] min-w-0 [&_[role=option]]:text-xs">
                    <SelectItem value="all">Open to All</SelectItem>
                    <SelectItem value="women">Women Only</SelectItem>
                    <SelectItem value="men">Men Only</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={ageGroupFilter}
                  onValueChange={(v) => setAgeGroupFilter(v as FlockAgeGroupFilter)}
                >
                  <SelectTrigger className="h-9 w-[128px] text-xs px-2.5" aria-label="Filter by age group">
                    <SelectValue placeholder="Age: Open to All" />
                  </SelectTrigger>
                  <SelectContent className="w-[var(--radix-select-trigger-width)] min-w-0 [&_[role=option]]:text-xs">
                    {FLOCK_AGE_GROUP_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.value === "all" ? "Age: Open to All" : opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="hidden lg:inline-flex h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5 mr-1" /> Clear
                </Button>
              )}
          </div>

          {/* Result Count + Active Filter Chips */}
          {!loading && !schemaMissing && !loadError && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground -mt-1">
              <span>
                Showing <strong className="text-foreground">{filtered.length}</strong> of{" "}
                <strong className="text-foreground">{publicFlocks.length}</strong> Troops
              </span>
              {selectedDestinations.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedDestinations.map((dest) => (
                    <Badge
                      key={dest}
                      variant="secondary"
                      className="bg-[#005445]/10 text-[#005445] border border-[#005445]/20 gap-1 pr-1.5"
                    >
                      <MapPin className="h-3 w-3" />
                      {dest}
                      <button
                        type="button"
                        aria-label={`Remove ${dest}`}
                        onClick={() => toggleDestination(dest)}
                        className="ml-0.5 rounded-full p-0.5 hover:bg-[#005445]/20"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}

          {schemaMissing ? (
            <Card>
              <CardContent className="py-10 text-center space-y-2">
                <p className="text-base font-semibold">Wing Troops Database Migration Pending</p>
                <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                  Apply <code className="bg-muted px-1.5 py-0.5 rounded text-xs">supabase/migrations/20261208000000_flock_system.sql</code> in Supabase SQL Editor, then create Troops from <Link to="/admin/troops" className="underline text-[#005445]">/admin/troops</Link>.
                </p>
              </CardContent>
            </Card>
          ) : loadError ? (
            <Card className="border-destructive/30">
              <CardContent className="py-12 text-center space-y-3">
                <AlertCircle className="h-10 w-10 mx-auto text-destructive" />
                <h3 className="text-lg font-bold">Could not load Wing Troops</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">{loadError}</p>
                <Button
                  type="button"
                  onClick={() => void loadFlocks()}
                  className="bg-[#005445] text-[#E5F76D]"
                >
                  <RefreshCw className="h-4 w-4 mr-1.5" /> Try Again
                </Button>
              </CardContent>
            </Card>
          ) : loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={`flock-skel-${idx}`} className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                  <div className="h-[172px] w-full bg-muted animate-pulse" />
                  <div className="p-3.5 space-y-2.5">
                    <div className="h-4 w-3/4 bg-muted animate-pulse rounded" />
                    <div className="h-3 w-1/2 bg-muted animate-pulse rounded" />
                    <div className="h-3 w-2/3 bg-muted animate-pulse rounded" />
                    <div className="pt-2 border-t border-border/60 flex items-center justify-between">
                      <div className="h-6 w-24 bg-muted animate-pulse rounded" />
                      <div className="h-8 w-24 bg-muted animate-pulse rounded-lg" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="py-14 text-center space-y-3">
                <Users className="h-10 w-10 mx-auto text-muted-foreground" />
                <h3 className="text-lg font-bold">No matching Troops open right now</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  {hasActiveFilters
                    ? "No trips match your current search or filter selection. Try clearing your filters or propose a new Troop."
                    : "Have a destination and dates in mind? Propose your own Troop and we will price and launch it!"}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {hasActiveFilters && (
                    <Button type="button" variant="outline" onClick={resetFilters}>
                      Clear Filters
                    </Button>
                  )}
                  <Button asChild className="bg-[#005445] text-[#E5F76D]">
                    <Link to="/troops/propose">Propose a Troop</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {paginatedFlocks.map((flock) => {
                  const badge = STATUS_BADGE[flock.status] ?? STATUS_BADGE.forming;
                  const isUserCreated = isUserCreatedFlock(flock);
                  const depSummary = flock.departure_summary;
                  const todayIso = getLocalTodayIso();
                  const joinCutoffDays = flock.join_cutoff_days_before ?? flockSettings.cutoff_days_before_departure ?? 3;
                  const payCutoffDays = flock.payment_cutoff_days_before ?? flockSettings.payment_cutoff_days_before ?? 2;

                  const openJoinableDep =
                    depSummary.items.find(
                      (d) =>
                        !d.isFull &&
                        !getFlockDateLockState(d.departure_date, todayIso, joinCutoffDays, payCutoffDays)
                          .isJoiningClosed
                    ) ?? null;
                  const nextDep = openJoinableDep ?? depSummary.displayDeparture;
                  const nextDateStr = nextDep?.departure_date || flock.departure_date;
                  let nextDateLabel = nextDateStr;
                  if (nextDateStr) {
                    const parsed = new Date(`${nextDateStr.slice(0, 10)}T00:00:00`);
                    if (!Number.isNaN(parsed.getTime())) {
                      nextDateLabel = format(parsed, "dd MMM");
                    }
                  }

                  const safeMin = Math.max(flock.min_members || 1, 1);
                  const safeMax = Math.max(safeMin, nextDep?.maxCapacity || flock.max_members || safeMin);
                  const priceRange = computeDynamicPriceRange(flock, safeMin, safeMax);
                  const effectivePoolMax = computeEffectivePoolCost(flock, safeMax);
                  const lowestShare =
                    priceRange.minShare > 0
                      ? priceRange.minShare
                      : effectivePoolMax > 0
                        ? Math.round(effectivePoolMax / safeMax)
                        : Math.round(Number(flock.current_per_person_price || flock.per_person_max_price || 0));
                  const hasDynamicRange = priceRange.isDynamic && priceRange.maxShare > priceRange.minShare;

                  const combinedJoined = flock.combined_joined;
                  const combinedCapacity = flock.combined_capacity;
                  const nextJoined = nextDep ? nextDep.joined : flock.active_member_count;
                  const nextCapacity = safeMax;
                  const rosterAvatars = flock.all_active_members;

                  const lockState = getFlockDateLockState(nextDateStr, todayIso, joinCutoffDays, payCutoffDays);

                  // Match linked Cab Package for split cover images
                  const titleLower = (flock.title || "").toLowerCase();
                  const slugLower = (flock.slug || "").toLowerCase();
                  const destLower = (flock.destination || "").toLowerCase();
                  const matchedPkg =
                    cabPackages.find((p) => p.slug.toLowerCase() === slugLower || slugLower.includes(p.slug.toLowerCase())) ||
                    cabPackages.find((p) => titleLower.includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(titleLower)) ||
                    cabPackages.find((p) => destLower && p.stops.some((s) => (s.destination?.name || "").toLowerCase() === destLower));

                  const coverPlaces = matchedPkg
                    ? matchedPkg.stops.map((s) => ({
                        id: s.id,
                        name: s.destination?.name || matchedPkg.name,
                        imageUrl: s.destination?.image_url,
                        subtitle: s.destination?.city || null,
                      }))
                    : [];

                  // Avoid repeating destination if already part of the title
                  const showDestInRoute =
                    !!flock.destination &&
                    !titleLower.includes(flock.destination.toLowerCase().trim());

                  return (
                    <Link key={flock.id} to={`/troops/${flock.id}`} className="block group">
                      <div className="flex flex-col rounded-2xl overflow-hidden border border-border/80 bg-card shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 h-full">
                        {/* Top Media Area: Split Cab Package Collage + Essential Status/Date Pills */}
                        <div className="relative h-[172px] w-full overflow-hidden bg-zinc-900 shrink-0">
                          <div className={`absolute inset-0 transition-transform duration-500 group-hover:scale-[1.03] ${lockState.isPastDate || lockState.isJoiningClosed ? "grayscale-[30%] opacity-85" : ""}`}>
                            <CabPackageSplitCover
                              places={coverPlaces}
                              fallbackImage={flock.cover_image || matchedPkg?.image_url || "/cab-spots/fallback-bangalore.jpg"}
                              packageName={flock.title}
                              maxStrips={5}
                              interactive={false}
                            />
                          </div>

                          {/* Subtle Scrim for Top Pills Contrast */}
                          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-black/55 via-transparent to-black/25" />

                          {/* Top Badges: Left = Source/Status, Right = Next Upcoming Date & Seats */}
                          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2 z-20">
                            <div className="flex flex-wrap items-center gap-1 max-w-[60%]">
                              <Badge className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border-0 shadow-sm ${isUserCreated ? "bg-blue-600/95 text-white" : "bg-[#E5F76D] text-[#005445]"}`}>
                                {isUserCreated ? "User-created" : "In-house Trip"}
                              </Badge>
                              {lockState.statusLabel ? (
                                <Badge className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${lockState.badgeClassName}`}>
                                  {lockState.statusLabel}
                                </Badge>
                              ) : flock.status !== "forming" && (
                                <Badge variant="outline" className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${badge.className}`}>
                                  {badge.label}
                                </Badge>
                              )}
                              {flock.women_only && (
                                <Badge className="bg-pink-600 text-white border-0 text-[9.5px] px-2 py-0.5 rounded-full">Women-Only</Badge>
                              )}
                              {isMenOnlyFlock(flock) && (
                                <Badge className="bg-sky-600 text-white border-0 text-[9.5px] px-2 py-0.5 rounded-full">Men-Only</Badge>
                              )}
                            </div>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              {nextDateLabel && (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 backdrop-blur-xs ${lockState.isPastDate ? "bg-slate-800/90 text-slate-200" : "bg-black/65 text-white"}`}>
                                  <Calendar className="h-2.5 w-2.5 text-[#E5F76D] shrink-0" />
                                  {lockState.isPastDate ? `Past: ${nextDateLabel}` : `Next: ${nextDateLabel}`}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-black/65 text-[#E5F76D] text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 backdrop-blur-xs">
                                <Users className="h-2.5 w-2.5 shrink-0" />
                                {nextJoined}/{nextCapacity} seats
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Bottom Card Body: Clean Uncrowded Title, Route, Roster, Price & CTA */}
                        <div className="flex-1 flex flex-col justify-between p-3.5 gap-3">
                          <div className="space-y-1.5">
                            <h3 className="font-bold text-sm sm:text-[15px] text-foreground line-clamp-1 group-hover:text-[#005445] dark:group-hover:text-[#E5F76D] transition-colors">
                              {flock.title}
                            </h3>
                            <p className="text-xs text-muted-foreground flex items-center gap-1 truncate">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#005445] dark:text-[#E5F76D]" />
                              <span className="truncate">
                                {showDestInRoute
                                  ? `${flock.origin_city} → ${flock.destination}`
                                  : `From ${flock.origin_city}`}
                              </span>
                            </p>

                            {/* Combined Joined Avatar Stack Across All Scheduled Dates */}
                            <div className="flex items-center gap-1.5 pt-0.5">
                              {rosterAvatars.length > 0 ? (
                                <div className="flex items-center -space-x-1.5 shrink-0">
                                  {rosterAvatars.slice(0, 4).map((mem, idx) => (
                                    <Avatar
                                      key={mem.member_id || mem.user_id || idx}
                                      className="h-5 w-5 border border-background"
                                      title={mem.first_name || "Explorer"}
                                    >
                                      {mem.profile_photo_url && (
                                        <AvatarImage
                                          src={mem.profile_photo_url}
                                          alt={mem.first_name || "Explorer"}
                                          className="object-cover"
                                        />
                                      )}
                                      <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-[9px] font-bold">
                                        {((mem.first_name || "X").trim().charAt(0) || "X").toUpperCase()}
                                      </AvatarFallback>
                                    </Avatar>
                                  ))}
                                </div>
                              ) : (
                                <Users className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                              )}
                              <span className="text-[11px] font-semibold text-foreground/90 truncate">
                                {combinedJoined} / {combinedCapacity} joined
                                {depSummary.totalCount > 0 && (
                                  <span className="text-muted-foreground font-medium">
                                    {" "}· {depSummary.totalCount} troop {depSummary.totalCount === 1 ? "trip" : "trips"} scheduled
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-border/70 flex items-end justify-between gap-2">
                            <div className="flex items-end gap-1">
                              <span className="text-[8.5px] font-semibold uppercase tracking-wide leading-[1.05] text-muted-foreground shrink-0 pb-[2px]">
                                Starting
                                <br />
                                from
                              </span>
                              <span className={`${hasDynamicRange ? "text-[16px] sm:text-[17px]" : "text-[20px] sm:text-[22px]"} font-black leading-none tracking-tight text-[#005445] dark:text-[#E5F76D]`}>
                                {hasDynamicRange
                                  ? `${formatINR(priceRange.minShare)} – ${formatINR(priceRange.maxShare)}`
                                  : formatINR(lowestShare)}
                              </span>
                              <span className="text-[10px] font-semibold text-muted-foreground pb-[1px] shrink-0">
                                /person
                              </span>
                            </div>

                            <div className="inline-flex items-center justify-center gap-1 bg-[#005445] text-[#E5F76D] group-hover:bg-[#004438] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors shrink-0 shadow-xs">
                              <span>{lockState.isJoiningClosed ? "View Details" : "View Troop"}</span>
                              <ChevronRight className="h-3.5 w-3.5" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between gap-3 pt-2">
                  <p className="text-xs text-muted-foreground">
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} trips
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" /> Previous
                    </Button>
                    <span className="text-xs font-medium px-2">
                      Page {safePage} of {totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          {myPrivateFlocks.length > 0 && (
            <div className="pt-6 border-t border-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-[#005445]" />
                  <h2 className="text-base font-bold text-foreground">
                    My Private Trips ({myPrivateFlocks.length})
                  </h2>
                </div>
                <span className="text-xs text-muted-foreground">
                  Hidden from public listings &amp; search — only you and invited members can access
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {myPrivateFlocks.map((pf) => (
                  <Card key={pf.id} className="border-dashed border-[#005445]/30 bg-muted/20">
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="border-[#005445]/40 text-[#005445] gap-1">
                          <Lock className="h-3 w-3" /> Private
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {pf.active_member_count}/{pf.max_members} joined
                        </span>
                      </div>
                      <div>
                        <h3 className="font-bold text-sm line-clamp-1">{pf.title}</h3>
                        <p className="text-xs text-muted-foreground line-clamp-1">
                          {pf.origin_city} → {pf.destination} · {pf.departure_date}
                        </p>
                      </div>
                      <Button asChild size="sm" variant="outline" className="w-full border-[#005445]/30 text-[#005445]">
                        <Link to={`/troops/${pf.id}`}>Manage Private Trip</Link>
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </section>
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
          defaultPhoto={
            profile?.profile_image ||
            (user.user_metadata?.avatar_url as string | undefined) ||
            ""
          }
          onSubmitted={(saved) => setWingPass(saved)}
        />
      )}
    </div>
  );
}
