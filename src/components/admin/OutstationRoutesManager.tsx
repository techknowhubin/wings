import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  OutstationRouteOverride,
  fetchOutstationRoutes,
  saveOutstationRoutes,
} from "@/lib/outstationRoutesConfig";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import { olaRouteDistance, OutstationCabCategory } from "@/lib/olaMaps";
import {
  CabFleetConfig,
  OutstationBufferPackage,
  fetchCabFleetConfig,
  getOutstationBufferPackages,
  readCachedCabFleetConfig,
  saveCabFleetConfig,
} from "@/lib/cabFleetConfig";
import defaultRoutesJson from "@/lib/defaultOutstationRoutes.json";

const ORIGIN_CITY_COORDS: Record<"bangalore" | "hyderabad", { lat: number; lng: number }> = {
  bangalore: { lat: 12.9716, lng: 77.5946 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
};

const DEFAULT_SEED_ROUTES = defaultRoutesJson as OutstationRouteOverride[];

const GOA_ROUTE_CODES = new Set(["GOA", "PNJ", "MRG", "CLG", "PLM"]);
const TELANGANA_CODES = new Set(["HYD", "WGL", "NGR", "YDG", "BHC"]);

const STATE_OPTIONS = [
  { value: "karnataka", label: "Karnataka" },
  { value: "tamilnadu", label: "Tamil Nadu" },
  { value: "kerala", label: "Kerala" },
  { value: "goa", label: "Goa" },
  { value: "maharashtra", label: "Maharashtra" },
  { value: "telangana", label: "Telangana" },
  { value: "andhra", label: "Andhra Pradesh" },
];

export default function OutstationRoutesManager() {
  const { toast } = useToast();
  const [routes, setRoutes] = useState<OutstationRouteOverride[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [columnMissing, setColumnMissing] = useState(false);
  const [originFilter, setOriginFilter] = useState<"all" | "bangalore" | "hyderabad">("all");
  const [stateFilter, setStateFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<
    "default" | "city_asc" | "city_desc" | "dist_asc" | "dist_desc" | "state_asc" | "active_first"
  >("default");

  const [newCity, setNewCity] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newOrigin, setNewOrigin] = useState<"bangalore" | "hyderabad">("bangalore");
  const [newState, setNewState] = useState("karnataka");
  const [newDistKm, setNewDistKm] = useState(150);
  const [newRtBuffer, setNewRtBuffer] = useState(50);
  const [newOwBuffer, setNewOwBuffer] = useState(50);
  const [newPlaceType, setNewPlaceType] = useState("");
  const [newDropLat, setNewDropLat] = useState<number | undefined>(undefined);
  const [newDropLng, setNewDropLng] = useState<number | undefined>(undefined);
  const [newDropPlaceId, setNewDropPlaceId] = useState<string | undefined>(undefined);
  const [calculatingDist, setCalculatingDist] = useState(false);
  const [mapSearchOpen, setMapSearchOpen] = useState(false);
  const [mapSearchText, setMapSearchText] = useState("");
  const [syncingLiveKm, setSyncingLiveKm] = useState(false);
  const [fleetConfig, setFleetConfig] = useState<CabFleetConfig>(() => readCachedCabFleetConfig());
  const [bufferPackages, setBufferPackages] = useState<OutstationBufferPackage[]>(() =>
    getOutstationBufferPackages(readCachedCabFleetConfig())
  );
  const [savingBuffers, setSavingBuffers] = useState(false);

  const syncLiveDistancesForRoutes = async (
    targetRoutes: OutstationRouteOverride[],
    forceRefresh = false
  ) => {
    const updatedMap = new Map<string, number>();
    const toFetch: OutstationRouteOverride[] = [];

    for (const r of targetRoutes) {
      if (!Number.isFinite(r.dropLat) || !Number.isFinite(r.dropLng)) continue;
      const cacheKey = `wings_route_dist_v2_${r.originCity.toLowerCase().trim()}_${r.toCity.toLowerCase().trim()}_${r.dropLat}_${r.dropLng}`;
      if (!forceRefresh) {
        try {
          const cached = localStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed?.km > 0 && Date.now() - (parsed.ts || 0) < 7 * 24 * 60 * 60 * 1000) {
              updatedMap.set(r.id, Math.round(parsed.km));
              continue;
            }
          }
        } catch {
          // ignore
        }
      }
      toFetch.push(r);
    }

    if (updatedMap.size > 0) {
      setRoutes((prev) =>
        prev.map((r) => (updatedMap.has(r.id) ? { ...r, distanceKm: updatedMap.get(r.id)! } : r))
      );
    }

    if (toFetch.length === 0) return;
    setSyncingLiveKm(true);
    try {
      const batchSize = 5;
      for (let i = 0; i < toFetch.length; i += batchSize) {
        const chunk = toFetch.slice(i, i + batchSize);
        const results = await Promise.all(
          chunk.map(async (r) => {
            try {
              const origin = ORIGIN_CITY_COORDS[r.originCity];
              const res = await olaRouteDistance(origin, { lat: r.dropLat!, lng: r.dropLng! });
              if (res && res.distanceKm > 0) {
                const roundedKm = Math.round(res.distanceKm);
                const cacheKey = `wings_route_dist_v2_${r.originCity.toLowerCase().trim()}_${r.toCity.toLowerCase().trim()}_${r.dropLat}_${r.dropLng}`;
                try {
                  localStorage.setItem(cacheKey, JSON.stringify({ km: roundedKm, ts: Date.now() }));
                } catch {
                  // ignore
                }
                return { id: r.id, km: roundedKm };
              }
            } catch {
              // ignore individual failures
            }
            return null;
          })
        );
        const chunkUpdates = new Map(
          results.filter((x): x is { id: string; km: number } => Boolean(x)).map((x) => [x.id, x.km])
        );
        if (chunkUpdates.size > 0) {
          setRoutes((prev) =>
            prev.map((r) => (chunkUpdates.has(r.id) ? { ...r, distanceKm: chunkUpdates.get(r.id)! } : r))
          );
        }
      }
    } finally {
      setSyncingLiveKm(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchCabFleetConfig().then(({ config }) => {
      if (!active) return;
      setFleetConfig(config);
      setBufferPackages(getOutstationBufferPackages(config));
    });
    fetchOutstationRoutes()
      .then(({ routes: loaded, columnMissing: missing }) => {
        if (!active) return;
        const coordByCode = new Map(
          DEFAULT_SEED_ROUTES.filter((r) => Number.isFinite(r.dropLat) && Number.isFinite(r.dropLng)).map(
            (r) => [r.toCode.toUpperCase(), { dropLat: r.dropLat, dropLng: r.dropLng }]
          )
        );
        const enriched = (loaded.length > 0 ? loaded : DEFAULT_SEED_ROUTES).map((r) => {
          let next = r;
          if (next.state === "goa_maharashtra") {
            const isGoa =
              GOA_ROUTE_CODES.has(next.toCode.toUpperCase()) ||
              /goa|panaji|margao|calangute|palolem/i.test(next.toCity);
            next = { ...next, state: isGoa ? "goa" : "maharashtra" };
          } else if (next.state === "telangana_andhra") {
            const isTs =
              TELANGANA_CODES.has(next.toCode.toUpperCase()) ||
              /hyderabad|warangal|nagarjuna|yadadri|bhadrachalam/i.test(next.toCity);
            next = { ...next, state: isTs ? "telangana" : "andhra" };
          }
          if (Number.isFinite(next.dropLat) && Number.isFinite(next.dropLng)) return next;
          const fallback = coordByCode.get(next.toCode.toUpperCase());
          return fallback ? { ...next, ...fallback } : next;
        });
        setRoutes(enriched);
        setColumnMissing(missing);
        void syncLiveDistancesForRoutes(enriched);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stateCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const s of STATE_OPTIONS) counts[s.value] = 0;
    for (const r of routes) {
      if (originFilter !== "all" && r.originCity !== originFilter) continue;
      counts.all += 1;
      counts[r.state] = (counts[r.state] || 0) + 1;
    }
    return counts;
  }, [routes, originFilter]);

  const visibleRoutes = useMemo(() => {
    const filtered = routes.filter((r) => {
      if (originFilter !== "all" && r.originCity !== originFilter) return false;
      if (stateFilter !== "all" && r.state !== stateFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.toCity.toLowerCase().includes(q) ||
          r.toCode.toLowerCase().includes(q) ||
          r.state.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (sortBy === "default") return filtered;
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "city_asc":
          return a.toCity.localeCompare(b.toCity);
        case "city_desc":
          return b.toCity.localeCompare(a.toCity);
        case "dist_asc":
          return a.distanceKm - b.distanceKm;
        case "dist_desc":
          return b.distanceKm - a.distanceKm;
        case "state_asc":
          return a.state.localeCompare(b.state) || a.toCity.localeCompare(b.toCity);
        case "active_first":
          return Number(b.active) - Number(a.active) || a.toCity.localeCompare(b.toCity);
        default:
          return 0;
      }
    });
  }, [routes, originFilter, stateFilter, search, sortBy]);

  const normalizeStateValue = (raw: string): string => {
    const clean = raw.trim().toLowerCase().replace(/[^a-z]/g, "");
    if (clean.includes("karnataka")) return "karnataka";
    if (clean.includes("tamil")) return "tamilnadu";
    if (clean.includes("kerala")) return "kerala";
    if (clean.includes("goa")) return "goa";
    if (clean.includes("maharashtra")) return "maharashtra";
    if (clean.includes("telangana")) return "telangana";
    if (clean.includes("andhra")) return "andhra";
    return "karnataka";
  };

  const handleExcelImport = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, { defval: "" });

      if (!rows.length) {
        toast({ title: "Empty Excel sheet", variant: "destructive" });
        return;
      }

      const pickCol = (row: Record<string, any>, candidates: string[]) => {
        for (const key of Object.keys(row)) {
          const norm = key.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
          if (candidates.includes(norm)) return row[key];
        }
        return "";
      };

      const imported: OutstationRouteOverride[] = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const toCity = String(
          pickCol(r, ["destination", "tocity", "city", "to", "place"]) || ""
        ).trim();
        if (!toCity) continue;

        const rawOrigin = String(
          pickCol(r, ["origin", "origincity", "from", "fromcity"]) || "bangalore"
        ).toLowerCase();
        const originCity: "bangalore" | "hyderabad" = rawOrigin.includes("hyd")
          ? "hyderabad"
          : "bangalore";

        const rawState = String(pickCol(r, ["state", "statetab", "region"]) || "karnataka");
        const state = normalizeStateValue(rawState);

        const toCode =
          String(pickCol(r, ["code", "tocode", "citycode"]) || "").trim().toUpperCase() ||
          toCity.slice(0, 3).toUpperCase();

        const distanceKm = Math.max(
          1,
          Number(pickCol(r, ["distance", "distancekm", "km", "1waykm", "onewaykm"])) || 150
        );
        const roundTripBufferKm = Math.max(
          0,
          Number(pickCol(r, ["rtbuffer", "rtbufferkm", "roundtripbuffer", "roundtripbufferkm", "buffer"])) || 50
        );
        const oneWayBufferKm = Math.max(
          0,
          Number(pickCol(r, ["1waybuffer", "1waybufferkm", "onewaybuffer", "onewaybufferkm"])) || roundTripBufferKm
        );
        const placeType = String(pickCol(r, ["badge", "tag", "placetype", "type"]) || "").trim() || undefined;
        const activeRaw = String(pickCol(r, ["active", "enabled", "status"]) || "true").toLowerCase();
        const active = activeRaw !== "false" && activeRaw !== "0" && activeRaw !== "no";

        imported.push({
          id: `${originCity}-${toCode.toLowerCase()}-${i}-${Date.now()}`,
          originCity,
          state,
          fromCode: originCity === "bangalore" ? "BLR" : "HYD",
          fromCity: originCity === "bangalore" ? "Bangalore" : "Hyderabad",
          toCode,
          toCity,
          distanceKm,
          roundTripBufferKm,
          oneWayBufferKm,
          placeType,
          active,
        });
      }

      if (imported.length === 0) {
        toast({
          title: "No valid routes found",
          description: "Ensure your Excel file has a 'Destination' (or 'City') column.",
          variant: "destructive",
        });
        return;
      }

      setRoutes((prev) => {
        const map = new Map<string, OutstationRouteOverride>();
        for (const existing of prev) {
          map.set(`${existing.originCity}::${existing.state}::${existing.toCity.toLowerCase()}`, existing);
        }
        for (const item of imported) {
          map.set(`${item.originCity}::${item.state}::${item.toCity.toLowerCase()}`, item);
        }
        return Array.from(map.values());
      });

      toast({
        title: `Imported ${imported.length} route${imported.length === 1 ? "" : "s"} from Excel`,
        description: "Review the table and click Save Destinations to publish.",
      });
    } catch (err) {
      toast({
        title: "Excel import failed",
        description: err instanceof Error ? err.message : "Could not parse Excel file.",
        variant: "destructive",
      });
    }
  };

  const handleExportExcel = () => {
    const exportRows = routes.map((r) => ({
      Origin: r.originCity === "bangalore" ? "Bangalore" : "Hyderabad",
      State: STATE_OPTIONS.find((s) => s.value === r.state)?.label || r.state,
      Destination: r.toCity,
      Code: r.toCode,
      "1-Way KM": r.distanceKm,
      "RT Buffer KM": r.roundTripBufferKm,
      "1-Way Buffer KM": r.oneWayBufferKm,
      Badge: r.placeType || "",
      Active: r.active ? "TRUE" : "FALSE",
    }));
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Outstation Routes");
    XLSX.writeFile(wb, "xplorwing-outstation-destinations.xlsx");
  };

  const updateRoute = (id: string, patch: Partial<OutstationRouteOverride>) => {
    setRoutes((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleDestinationPicked = async (
    loc: LocationData,
    originOverride?: "bangalore" | "hyderabad"
  ) => {
    const shortName = loc.address.split(",")[0]?.trim() || loc.address.trim();
    setNewCity(shortName);
    setNewDropLat(loc.lat);
    setNewDropLng(loc.lng);
    setNewDropPlaceId(loc.placeId);
    if (!newCode.trim() && shortName) {
      setNewCode(shortName.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase());
    }
    setCalculatingDist(true);
    try {
      const origin = ORIGIN_CITY_COORDS[originOverride ?? newOrigin];
      const res = await olaRouteDistance(origin, { lat: loc.lat, lng: loc.lng });
      if (res && res.distanceKm > 0) {
        setNewDistKm(Math.max(1, Math.round(res.distanceKm)));
      }
    } catch {
      // Keep manual distance if route lookup fails
    } finally {
      setCalculatingDist(false);
    }
  };

  const handleAddRoute = () => {
    if (!newCity.trim()) {
      toast({ title: "Destination name is required", variant: "destructive" });
      return;
    }
    const cleanCode =
      newCode.trim().toUpperCase() || newCity.trim().slice(0, 3).toUpperCase();
    const item: OutstationRouteOverride = {
      id: `${newOrigin}-${cleanCode.toLowerCase()}-${Date.now()}`,
      originCity: newOrigin,
      state: newState,
      fromCode: newOrigin === "bangalore" ? "BLR" : "HYD",
      fromCity: newOrigin === "bangalore" ? "Bangalore" : "Hyderabad",
      toCode: cleanCode,
      toCity: newCity.trim(),
      distanceKm: Math.max(1, Number(newDistKm) || 150),
      roundTripBufferKm: Math.max(0, Number(newRtBuffer) || 0),
      oneWayBufferKm: Math.max(0, Number(newOwBuffer) || 0),
      placeType: newPlaceType.trim() || undefined,
      dropLat: newDropLat,
      dropLng: newDropLng,
      dropPlaceId: newDropPlaceId,
      active: true,
    };
    setRoutes((prev) => [item, ...prev]);
    setNewCity("");
    setNewCode("");
    setNewPlaceType("");
    setNewDropLat(undefined);
    setNewDropLng(undefined);
    setNewDropPlaceId(undefined);
    toast({ title: `Added ${item.toCity}`, description: "Click Save Destinations to publish." });
  };

  const handleSaveBufferPackages = async () => {
    setSavingBuffers(true);
    try {
      const cleaned = bufferPackages
        .map((p) => {
          const sedanPrice = Math.max(0, Number(p.prices?.Sedan ?? p.price) || 0);
          return {
            ...p,
            km: Math.max(1, Number(p.km) || 25),
            price: sedanPrice,
            prices: {
              Sedan: sedanPrice,
              MUV: Math.max(0, Number(p.prices?.MUV ?? sedanPrice) || 0),
              SUV: Math.max(0, Number(p.prices?.SUV ?? sedanPrice) || 0),
              "Tempo Traveller": Math.max(0, Number(p.prices?.["Tempo Traveller"] ?? sedanPrice) || 0),
              Urbania: Math.max(0, Number(p.prices?.Urbania ?? sedanPrice) || 0),
            },
            label: `+${Math.max(1, Number(p.km) || 25)} km`,
          };
        })
        .sort((a, b) => a.km - b.km);
      setBufferPackages(cleaned);
      const nextCfg: CabFleetConfig = {
        ...fleetConfig,
        outstationBufferPackages: cleaned,
      };
      const res = await saveCabFleetConfig(nextCfg);
      setFleetConfig(nextCfg);
      toast({
        title: res.savedToDb ? "Buffer packages saved" : "Buffer packages saved locally",
        description: "Updated live on all booking pop-ups.",
      });
    } finally {
      setSavingBuffers(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveOutstationRoutes(routes);
      setColumnMissing(res.columnMissing);
      if (res.savedToDb) {
        toast({ title: "Outstation destinations saved", description: "Updated live across all fare cards." });
      } else {
        toast({
          title: "Saved locally (DB migration pending)",
          description: "Run supabase/migrations/20261209000003_outstation_routes.sql in Supabase SQL Editor.",
          variant: "destructive",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-xl bg-muted animate-pulse" />;
  }

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#005445]" />
            Outstation Cab Destinations &amp; Live Kilometers
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage state-wise outstation destinations, live Maps distances (KM), and customer-selectable buffer packages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={syncingLiveKm}
            onClick={() => void syncLiveDistancesForRoutes(routes, true)}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncingLiveKm ? "animate-spin" : ""}`} />
            {syncingLiveKm ? "Syncing KM..." : "Sync Live KM"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setRoutes(DEFAULT_SEED_ROUTES);
              toast({
                title: `Loaded all ${DEFAULT_SEED_ROUTES.length} routes`,
                description: "Click Save Destinations to publish.",
              });
            }}
          >
            Load All {DEFAULT_SEED_ROUTES.length} Routes
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportExcel}>
            <Download className="h-4 w-4 mr-1.5" />
            Export / Template
          </Button>
          <Label
            htmlFor="excel-routes-import"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground text-xs font-medium cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#005445]" />
            Import Excel
          </Label>
          <input
            id="excel-routes-import"
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleExcelImport(file);
              e.target.value = "";
            }}
          />
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving}
            className="bg-[#005445] hover:bg-[#005445]/90 text-white"
          >
            <Save className="h-4 w-4 mr-1.5" />
            {saving ? "Saving..." : "Save Destinations"}
          </Button>
        </div>
      </div>

      {columnMissing && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Database migration pending</AlertTitle>
          <AlertDescription>
            Run <code>supabase/migrations/20261209000003_outstation_routes.sql</code> in Supabase SQL Editor to persist destination routes across all visitors.
          </AlertDescription>
        </Alert>
      )}

      <Dialog open={mapSearchOpen} onOpenChange={setMapSearchOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-[#005445]" />
              Search Destination on Maps
            </DialogTitle>
            <DialogDescription className="text-xs">
              Select a destination to auto-fill its coordinates and 1-way distance from{" "}
              <span className="font-semibold capitalize">{newOrigin}</span>.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <LocationAutocomplete
              label="Destination"
              value={mapSearchText}
              onQueryChange={setMapSearchText}
              onChange={(loc) => {
                setMapSearchOpen(false);
                void handleDestinationPicked(loc);
              }}
              onClear={() => setMapSearchText("")}
              placeholder="Search city or tourist destination (e.g. Mysore, Coorg)..."
              allowMapModal
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Outstation Buffer Packages Settings */}
      <div className="rounded-xl border border-[#005445]/20 bg-[#005445]/5 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#005445]" />
              Customer Safe-Side Buffer Packages
            </h4>
            <p className="text-xs text-muted-foreground">
              Offered as selectable pills inside the booking pop-up so customers can add extra buffer KM at a fixed package price.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() =>
                setBufferPackages((prev) => [
                  ...prev,
                  {
                    id: `buf-${Date.now()}`,
                    km: 25,
                    price: 250,
                    prices: { Sedan: 250, MUV: 325, SUV: 400, "Tempo Traveller": 550, Urbania: 700 },
                    label: "+25 km",
                    active: true,
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Package
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={savingBuffers}
              onClick={handleSaveBufferPackages}
              className="h-8 text-xs bg-[#005445] hover:bg-[#005445]/90 text-white"
            >
              <Save className="h-3.5 w-3.5 mr-1" />
              {savingBuffers ? "Saving..." : "Save Buffers"}
            </Button>
          </div>
        </div>
        <div className="space-y-2">
          {bufferPackages.map((pkg) => (
            <div
              key={pkg.id}
              className={`rounded-lg border bg-background p-3 space-y-2 ${
                !pkg.active ? "opacity-60" : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Label className="text-[11px] font-semibold">Buffer KM</Label>
                  <Input
                    type="number"
                    min={1}
                    value={pkg.km}
                    onChange={(e) => {
                      const km = Math.max(1, Number(e.target.value) || 0);
                      setBufferPackages((prev) =>
                        prev.map((item) =>
                          item.id === pkg.id ? { ...item, km, label: `+${km} km` } : item
                        )
                      );
                    }}
                    className="h-8 w-20 text-xs font-bold"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={pkg.active}
                    onCheckedChange={(checked) =>
                      setBufferPackages((prev) =>
                        prev.map((item) => (item.id === pkg.id ? { ...item, active: checked } : item))
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                    onClick={() =>
                      setBufferPackages((prev) => prev.filter((item) => item.id !== pkg.id))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(["Sedan", "MUV", "SUV", "Tempo Traveller", "Urbania"] as OutstationCabCategory[]).map(
                  (cat) => (
                    <div key={`${pkg.id}-${cat}`} className="space-y-0.5">
                      <Label className="text-[10px] text-muted-foreground truncate block">
                        {cat} (₹)
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        value={pkg.prices?.[cat] ?? pkg.price}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          setBufferPackages((prev) =>
                            prev.map((item) => {
                              if (item.id !== pkg.id) return item;
                              const nextPrices: Record<OutstationCabCategory, number> = {
                                Sedan: item.prices?.Sedan ?? item.price,
                                MUV: item.prices?.MUV ?? item.price,
                                SUV: item.prices?.SUV ?? item.price,
                                "Tempo Traveller": item.prices?.["Tempo Traveller"] ?? item.price,
                                Urbania: item.prices?.Urbania ?? item.price,
                                [cat]: val,
                              };
                              return {
                                ...item,
                                price: nextPrices.Sedan,
                                prices: nextPrices,
                              };
                            })
                          );
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add New Destination Route */}
      <div className="rounded-xl border bg-muted/25 p-3.5 space-y-3">
        <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          + Add Destination Route
        </Label>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 items-end">
          <div className="space-y-1">
            <Label className="text-[11px]">Origin</Label>
            <Select
              value={newOrigin}
              onValueChange={(v) => {
                const nextOrigin = v as "bangalore" | "hyderabad";
                setNewOrigin(nextOrigin);
                if (newDropLat !== undefined && newDropLng !== undefined) {
                  void handleDestinationPicked(
                    { address: newCity, lat: newDropLat, lng: newDropLng, placeId: newDropPlaceId },
                    nextOrigin
                  );
                }
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bangalore">Bangalore</SelectItem>
                <SelectItem value="hyderabad">Hyderabad</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">State Tab</Label>
            <Select value={newState} onValueChange={setNewState}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATE_OPTIONS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] flex items-center justify-between">
              <span>City *</span>
              {newDropLat !== undefined && (
                <span className="text-[10px] font-medium text-[#005445]">Maps linked</span>
              )}
            </Label>
            <div className="flex items-center gap-1">
              <Input
                value={newCity}
                onChange={(e) => {
                  setNewCity(e.target.value);
                  setNewDropLat(undefined);
                  setNewDropLng(undefined);
                  setNewDropPlaceId(undefined);
                }}
                placeholder="e.g. Mysore"
                className="h-8 text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 shrink-0"
                title="Search destination on Maps"
                onClick={() => {
                  setMapSearchText(newCity);
                  setMapSearchOpen(true);
                }}
              >
                <MapPin className="h-3.5 w-3.5 text-[#005445]" />
              </Button>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Code</Label>
            <Input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="MYS" className="h-8 text-xs uppercase" maxLength={5} />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">
              1-Way KM {calculatingDist ? "..." : ""}
            </Label>
            <Input type="number" value={newDistKm} onChange={(e) => setNewDistKm(Number(e.target.value))} className="h-8 text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Tag</Label>
            <Input value={newPlaceType} onChange={(e) => setNewPlaceType(e.target.value)} placeholder="Heritage" className="h-8 text-xs" />
          </div>
          <Button type="button" size="sm" onClick={handleAddRoute} className="h-8 bg-[#005445] text-white">
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add
          </Button>
        </div>
      </div>

      {/* Filters & Sorting */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search destination, code, or state..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
            <SelectTrigger className="w-full md:w-52 h-9 text-xs">
              <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
              <SelectValue placeholder="Sort destinations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Sort: Default Order</SelectItem>
              <SelectItem value="city_asc">Destination (A → Z)</SelectItem>
              <SelectItem value="city_desc">Destination (Z → A)</SelectItem>
              <SelectItem value="dist_asc">Distance (Low → High)</SelectItem>
              <SelectItem value="dist_desc">Distance (High → Low)</SelectItem>
              <SelectItem value="state_asc">State (A → Z)</SelectItem>
              <SelectItem value="active_first">Active First</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex gap-1.5">
            {(["all", "bangalore", "hyderabad"] as const).map((o) => (
              <Button
                key={o}
                type="button"
                size="sm"
                variant={originFilter === o ? "default" : "outline"}
                className={originFilter === o ? "bg-[#005445] text-white h-9 text-xs capitalize" : "h-9 text-xs capitalize"}
                onClick={() => setOriginFilter(o)}
              >
                {o === "all" ? "All Origins" : o}
              </Button>
            ))}
          </div>
        </div>

        {/* Dynamic State Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStateFilter("all")}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors border ${
              stateFilter === "all"
                ? "bg-[#005445] text-white border-[#005445]"
                : "bg-background hover:bg-muted text-foreground border-border"
            }`}
          >
            All States ({stateCounts.all ?? 0})
          </button>
          {STATE_OPTIONS.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => setStateFilter(s.value)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors border ${
                stateFilter === s.value
                  ? "bg-[#005445] text-white border-[#005445]"
                  : "bg-background hover:bg-muted text-foreground border-border"
              }`}
            >
              {s.label} ({stateCounts[s.value] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Routes Table */}
      <div className="overflow-x-auto border rounded-xl">
        <table className="w-full text-xs">
          <thead className="bg-muted/60 text-left">
            <tr>
              <th className="p-2.5 font-semibold">Origin</th>
              <th className="p-2.5 font-semibold">
                <button
                  type="button"
                  onClick={() => setSortBy("state_asc")}
                  className="inline-flex items-center gap-1 hover:text-[#005445]"
                >
                  State
                  <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
              <th className="p-2.5 font-semibold">
                <button
                  type="button"
                  onClick={() => setSortBy(sortBy === "city_asc" ? "city_desc" : "city_asc")}
                  className="inline-flex items-center gap-1 hover:text-[#005445]"
                >
                  Destination
                  {sortBy === "city_asc" ? (
                    <ArrowUp className="h-3 w-3 text-[#005445]" />
                  ) : sortBy === "city_desc" ? (
                    <ArrowDown className="h-3 w-3 text-[#005445]" />
                  ) : (
                    <ArrowUpDown className="h-3 w-3 opacity-60" />
                  )}
                </button>
              </th>
              <th className="p-2.5 font-semibold">Code</th>
              <th className="p-2.5 font-semibold">
                <button
                  type="button"
                  onClick={() => setSortBy(sortBy === "dist_asc" ? "dist_desc" : "dist_asc")}
                  className="inline-flex items-center gap-1 hover:text-[#005445]"
                >
                  1-Way KM
                  {sortBy === "dist_asc" ? (
                    <ArrowUp className="h-3 w-3 text-[#005445]" />
                  ) : sortBy === "dist_desc" ? (
                    <ArrowDown className="h-3 w-3 text-[#005445]" />
                  ) : (
                    <ArrowUpDown className="h-3 w-3 opacity-60" />
                  )}
                </button>
              </th>
              <th className="p-2.5 font-semibold">Badge</th>
              <th className="p-2.5 font-semibold text-center">
                <button
                  type="button"
                  onClick={() => setSortBy("active_first")}
                  className="inline-flex items-center gap-1 hover:text-[#005445]"
                >
                  Active
                  <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
              <th className="p-2.5 font-semibold text-right">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {visibleRoutes.map((r) => (
              <tr key={r.id} className={!r.active ? "opacity-55" : ""}>
                <td className="p-2.5 font-medium capitalize">{r.originCity}</td>
                <td className="p-2">
                  <Select value={r.state} onValueChange={(v) => updateRoute(r.id, { state: v })}>
                    <SelectTrigger className="h-8 w-36 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATE_OPTIONS.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>
                <td className="p-2">
                  <Input
                    value={r.toCity}
                    onChange={(e) => updateRoute(r.id, { toCity: e.target.value })}
                    className="h-8 w-32 text-xs font-semibold"
                  />
                </td>
                <td className="p-2">
                  <Input
                    value={r.toCode}
                    onChange={(e) => updateRoute(r.id, { toCode: e.target.value.toUpperCase() })}
                    className="h-8 w-16 text-xs uppercase font-mono"
                    maxLength={5}
                  />
                </td>
                <td className="p-2">
                  <Input
                    type="number"
                    min={1}
                    value={r.distanceKm}
                    onChange={(e) => updateRoute(r.id, { distanceKm: Number(e.target.value) || 0 })}
                    className="h-8 w-20 text-xs"
                  />
                </td>
                <td className="p-2">
                  <Input
                    value={r.placeType || ""}
                    onChange={(e) => updateRoute(r.id, { placeType: e.target.value })}
                    placeholder="Tag"
                    className="h-8 w-24 text-xs"
                  />
                </td>
                <td className="p-2 text-center">
                  <Switch
                    checked={r.active}
                    onCheckedChange={(checked) => updateRoute(r.id, { active: checked })}
                  />
                </td>
                <td className="p-2 text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => setRoutes((prev) => prev.filter((item) => item.id !== r.id))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
