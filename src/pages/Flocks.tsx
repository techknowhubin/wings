import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SEED_DESTINATIONS } from "@/lib/cabPackageSeed";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { WingPassModal } from "@/components/flock/WingPassModal";
import {
  buildDestinationOptions,
  computeCurrentPerPersonShare,
  computeEffectivePoolCost,
  enrichRosterWithProfiles,
  filterAndSortFlocks,
  FLOCK_AGE_GROUP_OPTIONS,
  FLOCK_DATE_RANGE_OPTIONS,
  flockDb,
  flockMatchesDateRange,
  formatINR,
  getDateRangeBounds,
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
  type FlockSortOption,
  type FlockWingPass,
} from "@/lib/flock";

interface FlockWithCount extends FlockRecord {
  active_member_count: number;
  active_members: FlockPublicRosterMember[];
  departure_dates: string[];
  departure_summary: FlockDepartureSummary;
}

const PAGE_SIZE = 9;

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
  const [selectedDestinations, setSelectedDestinations] = useState<string[]>([]);
  const [dbDestinations, setDbDestinations] = useState<Array<{ city?: string | null; name?: string | null }>>([]);
  const [destDropdownOpen, setDestDropdownOpen] = useState(false);
  const destDropdownRef = useRef<HTMLDivElement | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<FlockFilterCategory>("all");
  const [typeFilter, setTypeFilter] = useState<FlockFilterType>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<FlockSortOption>("departure_asc");
  const [groupFilter, setGroupFilter] = useState<FlockGroupFilter>("all");
  const [ageGroupFilter, setAgeGroupFilter] = useState<FlockAgeGroupFilter>("all");
  const [dateRangeFilter, setDateRangeFilter] = useState<FlockDateRangeFilter>("all");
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

          allActiveMembers.push(...activeMembers);
          return {
            ...f,
            active_member_count: activeMemberCount,
            active_members: activeMembers,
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

  // Fetch destination names from database for the multi-select destination dropdown
  useEffect(() => {
    let cancelled = false;
    supabase
      .from("cab_destinations" as never)
      .select("name, city, is_active")
      .eq("is_active", true)
      .order("city", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && Array.isArray(data) && data.length > 0) {
          setDbDestinations(data as Array<{ city?: string | null; name?: string | null }>);
        } else {
          setDbDestinations(SEED_DESTINATIONS.filter((d) => d.is_active));
        }
      });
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

  const publicFlocks = useMemo(
    () => flocks.filter((f) => f.visibility !== "private"),
    [flocks]
  );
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

  const destinationOptions = useMemo(
    () => buildDestinationOptions(dbDestinations, publicFlocks),
    [dbDestinations, publicFlocks]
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

  const filtered = useMemo(
    () =>
      filterAndSortFlocks(publicFlocks, {
        category: categoryFilter,
        type: typeFilter,
        status: statusFilter,
        groupFilter,
        ageGroup: ageGroupFilter,
        dateRange: dateRangeFilter,
        destinations: selectedDestinations,
        search,
        sortBy,
      }),
    [
      publicFlocks,
      categoryFilter,
      typeFilter,
      statusFilter,
      groupFilter,
      ageGroupFilter,
      dateRangeFilter,
      selectedDestinations,
      search,
      sortBy,
    ]
  );

  const hasActiveFilters =
    categoryFilter !== "all" ||
    typeFilter !== "all" ||
    statusFilter !== "all" ||
    groupFilter !== "all" ||
    ageGroupFilter !== "all" ||
    dateRangeFilter !== "all" ||
    selectedDestinations.length > 0 ||
    search.trim().length > 0 ||
    sortBy !== "departure_asc";

  const resetFilters = () => {
    setSearch("");
    setSelectedDestinations([]);
    setDestDropdownOpen(false);
    setCategoryFilter("all");
    setTypeFilter("all");
    setStatusFilter("all");
    setGroupFilter("all");
    setAgeGroupFilter("all");
    setDateRangeFilter("all");
    setSortBy("departure_asc");
    setCurrentPage(1);
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    selectedDestinations,
    categoryFilter,
    typeFilter,
    statusFilter,
    groupFilter,
    ageGroupFilter,
    dateRangeFilter,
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
        <section className="bg-gradient-to-br from-[#005445] via-[#004438] to-[#022a22] text-white py-12 px-4">
          <div className="container mx-auto max-w-6xl space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <Badge className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D] font-semibold">
                  <Sparkles className="h-3.5 w-3.5 mr-1" />
                  Xplorwing Flock – Group Travel Made Affordable
                </Badge>
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
                  Find Your Flock. Feel the Freedom.
                </h1>
                <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                  Your next adventure might start with a stranger.
                  <br />
                  Discover trips, meet fellow explorers, and make memories together. Share the journey and split the costs fairly.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Button asChild className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D]/90 font-semibold">
                  <Link to="/flocks/propose">
                    <Plus className="h-4 w-4 mr-1.5" /> Propose a Flock
                  </Link>
                </Button>
                <Button asChild variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
                  <Link to="/organizer/flocks">
                    <Compass className="h-4 w-4 mr-1.5" /> Organizer Portal
                  </Link>
                </Button>
                {user && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setWingPassOpen(true)}
                    className="border-white/30 bg-white/10 text-white hover:bg-white/20"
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

            {/* Quick Facts Bar */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
              {[
                { label: "Small Flocks", value: "3–7 Explorers · Driver Only" },
                { label: "Led Flocks", value: "15–25+ · Dedicated Organizer" },
                { label: "Price Guarantee", value: "Share drops as group grows" },
                { label: "Zero Risk Join", value: "Free until min group reaches" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5">
                  <p className="text-[11px] uppercase tracking-wide text-[#E5F76D] font-semibold">
                    {stat.label}
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-white mt-0.5">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Filters & Grid */}
        <section className="container mx-auto max-w-7xl px-4 py-8">
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Left Sidebar: Date Range Filter */}
            <aside className="w-full lg:w-[248px] shrink-0 lg:sticky lg:top-24">
              <Card className="border-border shadow-xs">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#005445]" />
                      <h2 className="text-sm font-bold text-foreground">Date Range</h2>
                    </div>
                    {dateRangeFilter !== "all" && (
                      <button
                        type="button"
                        onClick={() => setDateRangeFilter("all")}
                        className="text-xs font-semibold text-[#005445] hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Filter flocks by date range"
                    className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5"
                  >
                    {dateRangeMeta.map((opt) => {
                      const isActive = dateRangeFilter === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={isActive}
                          onClick={() => setDateRangeFilter(opt.value)}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all flex items-center justify-between gap-2 ${
                            isActive
                              ? "bg-[#005445] text-white border-[#005445] shadow-xs"
                              : "bg-background hover:bg-muted/70 text-foreground border-border/70"
                          }`}
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-xs sm:text-sm font-semibold leading-tight truncate ${
                                isActive ? "text-[#E5F76D]" : "text-foreground"
                              }`}
                            >
                              {opt.label}
                            </p>
                            {opt.bounds && (
                              <p
                                className={`text-[10px] sm:text-[11px] mt-0.5 truncate ${
                                  isActive ? "text-white/80" : "text-muted-foreground"
                                }`}
                              >
                                {opt.bounds.label}
                              </p>
                            )}
                          </div>
                          <span
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                              isActive
                                ? "bg-white/15 text-[#E5F76D]"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {opt.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </aside>

            {/* Right Main Content */}
            <div className="flex-1 min-w-0 w-full space-y-6">
              {/* Trip Category Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-muted/60 p-1 border border-border">
              {[
                { key: "all" as const, label: `All Trips (${publicFlocks.length})` },
                { key: "in_house" as const, label: `In-house Trips (${inHouseCount})` },
                { key: "user_created" as const, label: `User-created Trips (${userCreatedCount})` },
              ].map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategoryFilter(cat.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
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
              to="/flocks/terms"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#005445] hover:underline"
            >
              <FileText className="h-3.5 w-3.5" /> Read Flock Terms &amp; Rules
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex flex-1 flex-wrap gap-2.5 items-center">
              <div ref={destDropdownRef} className="relative flex-1 min-w-[230px] max-w-sm">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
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
                      ? `${selectedDestinations.length} destination${selectedDestinations.length > 1 ? "s" : ""} selected — add more...`
                      : "Search destination, city, or trip..."
                  }
                  aria-label="Search flocks"
                  aria-expanded={destDropdownOpen}
                  aria-haspopup="listbox"
                  className="pl-9 pr-14"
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
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm cursor-pointer transition-colors ${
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

              <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as FlockFilterType)}>
                <SelectTrigger className="w-[170px]" aria-label="Filter by Flock type">
                  <SelectValue placeholder="Flock Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Flock Types</SelectItem>
                  <SelectItem value="small">Small Flock (3–7)</SelectItem>
                  <SelectItem value="led">Led Flock (15–25+)</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[165px]" aria-label="Filter by status">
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

              <Select value={sortBy} onValueChange={(v) => setSortBy(v as FlockSortOption)}>
                <SelectTrigger className="w-[180px]" aria-label="Sort flocks">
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

              <Select value={groupFilter} onValueChange={(v) => setGroupFilter(v as FlockGroupFilter)}>
                <SelectTrigger className="w-[155px]" aria-label="Filter by group preference">
                  <SelectValue placeholder="Open to All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Open to All</SelectItem>
                  <SelectItem value="women">Women Only</SelectItem>
                  <SelectItem value="men">Men Only</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={ageGroupFilter}
                onValueChange={(v) => setAgeGroupFilter(v as FlockAgeGroupFilter)}
              >
                <SelectTrigger className="w-[165px]" aria-label="Filter by age group">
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

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5 mr-1" /> Clear Filters
                </Button>
              )}
            </div>
          </div>

          {selectedDestinations.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 -mt-2">
              <span className="text-xs font-medium text-muted-foreground">Destinations:</span>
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

          {schemaMissing ? (
            <Card>
              <CardContent className="py-10 text-center space-y-2">
                <p className="text-base font-semibold">Flock Database Migration Pending</p>
                <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                  Apply <code className="bg-muted px-1.5 py-0.5 rounded text-xs">supabase/migrations/20261208000000_flock_system.sql</code> in Supabase SQL Editor, then create Flocks from <Link to="/admin/flocks" className="underline text-[#005445]">/admin/flocks</Link>.
                </p>
              </CardContent>
            </Card>
          ) : loadError ? (
            <Card className="border-destructive/30">
              <CardContent className="py-12 text-center space-y-3">
                <AlertCircle className="h-10 w-10 mx-auto text-destructive" />
                <h3 className="text-lg font-bold">Could not load Flocks</h3>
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
            <div className="flex justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-[#005445]" />
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="py-14 text-center space-y-3">
                <Users className="h-10 w-10 mx-auto text-muted-foreground" />
                <h3 className="text-lg font-bold">No matching Flocks open right now</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  {hasActiveFilters
                    ? "No trips match your current search or filter selection. Try clearing your filters or propose a new Flock."
                    : "Have a destination and dates in mind? Propose your own Flock and Xplorwing will price and launch it!"}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {hasActiveFilters && (
                    <Button type="button" variant="outline" onClick={resetFilters}>
                      Clear Filters
                    </Button>
                  )}
                  <Button asChild className="bg-[#005445] text-[#E5F76D]">
                    <Link to="/flocks/propose">Propose a Flock</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {paginatedFlocks.map((flock) => {
                  const badge = STATUS_BADGE[flock.status] ?? STATUS_BADGE.forming;
                  const isUserCreated = isUserCreatedFlock(flock);
                  const depSummary = flock.departure_summary;
                  const hasMultiDepartures = !isUserCreated && depSummary.totalCount > 1;
                  const displayDep = hasMultiDepartures ? depSummary.displayDeparture : null;
                  const safeMin = Math.max(flock.min_members || 1, 1);
                  const safeMax = Math.max(
                    safeMin,
                    displayDep?.maxCapacity || flock.max_members || safeMin
                  );
                  const displayJoined = displayDep ? displayDep.joined : flock.active_member_count;
                  const progressPct = Math.min(100, Math.round((displayJoined / safeMax) * 100));
                  const effectivePoolMax = computeEffectivePoolCost(flock, safeMax);
                  const currentShare = computeCurrentPerPersonShare(flock, displayJoined, safeMin, safeMax);
                  const lowestShare =
                    effectivePoolMax > 0
                      ? Math.round(effectivePoolMax / safeMax)
                      : Math.round(Number(flock.current_per_person_price || flock.per_person_max_price || 0));
                  const seatsLeft = displayDep
                    ? displayDep.seatsLeft
                    : Math.max(0, safeMax - displayJoined);
                  const primaryDateHref = displayDep
                    ? `/flocks/${flock.id}?date=${encodeURIComponent(displayDep.departure_date)}`
                    : `/flocks/${flock.id}`;

                  return (
                    <Card key={flock.id} className="overflow-hidden flex flex-col hover:shadow-lg transition-shadow">
                      <div className="relative h-44 bg-gradient-to-br from-[#005445] to-[#003128]">
                        {flock.cover_image && (
                          <img
                            src={flock.cover_image}
                            alt={flock.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                          <Badge variant="outline" className={badge.className}>
                            {badge.label}
                          </Badge>
                          <Badge className="bg-black/60 text-white border-0">
                            {flock.flock_type === "led" ? "Led Flock" : "Small Flock"}
                          </Badge>
                          <Badge className={isUserCreated ? "bg-blue-600/90 text-white border-0" : "bg-[#E5F76D] text-[#005445] border-0"}>
                            {isUserCreated ? "User-created · Public" : "In-house Trip"}
                          </Badge>
                          {flock.trip_scope && flock.trip_scope !== "outstation" && (
                            <Badge className="bg-white/90 text-[#005445] border-0 capitalize">
                              {flock.trip_scope === "day_trip" ? "Day Trip" : "Local"}
                            </Badge>
                          )}
                          {flock.women_only && (
                            <Badge className="bg-pink-600 text-white border-0">Women-Only</Badge>
                          )}
                          {isMenOnlyFlock(flock) && (
                            <Badge className="bg-sky-600 text-white border-0">Men-Only</Badge>
                          )}
                        </div>
                        <div className="absolute bottom-3 left-3 right-3 text-white">
                          <h3 className="font-bold text-lg leading-tight line-clamp-1">{flock.title}</h3>
                          <p className="text-xs text-white/85 flex items-center gap-1 mt-0.5">
                            <MapPin className="h-3.5 w-3.5" />
                            {flock.origin_city} → {flock.destination}
                          </p>
                        </div>
                      </div>

                      <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1 min-w-0 truncate">
                              <Calendar className="h-3.5 w-3.5 shrink-0" />
                              {displayDep ? (
                                <span className="truncate">
                                  {depSummary.hasFullBeforeOpen ? "Next open: " : ""}
                                  {displayDep.departure_date}
                                  {flock.departure_time ? ` · ${flock.departure_time}` : ""}
                                  {displayDep.return_date ? ` → ${displayDep.return_date}` : ""}
                                </span>
                              ) : (
                                <span className="truncate">
                                  {flock.departure_date} {flock.departure_time ? `· ${flock.departure_time}` : ""} → {flock.return_date}
                                </span>
                              )}
                            </span>
                            {flock.age_band_restriction && (
                              <Badge variant="outline" className="text-[10px] shrink-0">
                                Age {flock.age_band_restriction}
                              </Badge>
                            )}
                          </div>

                          {hasMultiDepartures && (
                            <div className="rounded-lg bg-muted/50 border border-border/80 px-2.5 py-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-foreground">
                                  {depSummary.totalCount} Upcoming Dates
                                </span>
                                {depSummary.allFull ? (
                                  <span className="font-semibold text-amber-700">
                                    All dates full
                                  </span>
                                ) : (
                                  <span className="font-semibold text-[#005445]">
                                    {depSummary.openCount} open
                                    {depSummary.fullCount > 0 ? ` · ${depSummary.fullCount} full` : ""}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {depSummary.items.slice(0, 3).map((dep) => (
                                  <Link
                                    key={dep.id}
                                    to={`/flocks/${flock.id}?date=${encodeURIComponent(dep.departure_date)}`}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium border transition-colors ${
                                      dep.isFull
                                        ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                                        : "bg-[#E5F76D]/35 text-[#005445] border-[#005445]/20 hover:bg-[#E5F76D]/60"
                                    }`}
                                    title={
                                      dep.isFull
                                        ? `${dep.label} is full — click to view waitlist or other dates`
                                        : `${dep.label} · ${dep.seatsLeft} seat(s) left`
                                    }
                                  >
                                    <span>{dep.label}</span>
                                    <span className="opacity-75">
                                      {dep.isFull ? "Full" : `${dep.seatsLeft} left`}
                                    </span>
                                  </Link>
                                ))}
                                {depSummary.items.length > 3 && (
                                  <Link
                                    to={`/flocks/${flock.id}`}
                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-background text-[#005445] border border-border hover:border-[#005445]/40"
                                  >
                                    +{depSummary.items.length - 3} more
                                  </Link>
                                )}
                              </div>
                            </div>
                          )}

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                {flock.active_members.length > 0 && (
                                  <div className="flex items-center -space-x-1.5 shrink-0">
                                    {flock.active_members.slice(0, 4).map((mem, idx) => (
                                      <Avatar
                                        key={mem.member_id || mem.user_id || idx}
                                        className="h-6 w-6 border-2 border-background"
                                        title={mem.first_name || "Explorer"}
                                      >
                                        {mem.profile_photo_url && (
                                          <AvatarImage
                                            src={mem.profile_photo_url}
                                            alt={mem.first_name || "Explorer"}
                                            className="object-cover"
                                          />
                                        )}
                                        <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-[10px] font-bold">
                                          {((mem.first_name || "X").trim().charAt(0) || "X").toUpperCase()}
                                        </AvatarFallback>
                                      </Avatar>
                                    ))}
                                    {flock.active_members.length > 4 && (
                                      <span className="h-6 px-1.5 rounded-full bg-muted border-2 border-background text-[10px] font-bold text-foreground inline-flex items-center justify-center">
                                        +{flock.active_members.length - 4}
                                      </span>
                                    )}
                                  </div>
                                )}
                                <span className="font-medium truncate">
                                  {displayJoined} / {safeMax} joined
                                </span>
                              </div>
                              <span className="text-muted-foreground shrink-0">
                                {seatsLeft > 0
                                  ? `${seatsLeft} seats left`
                                  : hasMultiDepartures && depSummary.openCount > 0
                                    ? `${depSummary.openCount} other dates open`
                                    : "Full"} · Min {flock.min_members}
                              </span>
                            </div>
                            <Progress value={progressPct} className="h-2" />
                          </div>

                          <div className="rounded-xl bg-[#005445]/[0.04] border border-[#005445]/10 p-3 text-xs space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-[10.5px] uppercase tracking-wide font-semibold text-muted-foreground block">
                                  Starting from
                                </span>
                                <div className="flex items-baseline gap-1 mt-0.5">
                                  <span className="text-lg font-extrabold text-[#005445] leading-none">
                                    {formatINR(lowestShare)}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground font-medium">
                                    / person
                                  </span>
                                </div>
                              </div>
                              <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-[#005445]/10 text-[#005445] font-semibold shrink-0">
                                at {safeMax} pax
                              </span>
                            </div>
                            <div className="border-t border-[#005445]/10 pt-2 flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-muted-foreground">
                                {displayJoined >= safeMin
                                  ? `Current price (${displayJoined} joined)`
                                  : displayJoined > 0
                                    ? `Current price (${displayJoined} joined · min ${safeMin})`
                                    : `Current price (at min ${safeMin} pax)`}
                              </span>
                              <span className="font-bold text-foreground shrink-0">
                                {formatINR(currentShare)}/person
                              </span>
                            </div>
                          </div>
                        </div>

                        <Button asChild className="w-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90">
                          <Link to={primaryDateHref}>
                            {hasMultiDepartures && depSummary.openCount > 0
                              ? "Choose Date & Join"
                              : "View Trip & Join"}
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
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
                        <Link to={`/flocks/${pf.id}`}>Manage Private Trip</Link>
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
            </div>
          </div>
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
