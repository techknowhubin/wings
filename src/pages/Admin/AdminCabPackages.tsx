import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  Compass,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Route,
  Save,
  Search,
  Settings2,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog } from "@/components/ui/dialog";
import { BrandedModalShell } from "@/components/ui/BrandedModalShell";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import {
  CabDestination,
  CabItineraryPackage,
  CabPackageCategory,
  CabPackageFareComponent,
  CabRouteDistanceOverride,
  DEFAULT_FARE_COMPONENTS,
  DEFAULT_PACKAGE_EXCLUSIONS,
  DEFAULT_PACKAGE_INCLUSIONS,
  DEFAULT_PACKAGE_TERMS,
  FareChargeType,
  PackageVehicleCategory,
  formatDurationLabel,
  optimizeCircuitStops,
} from "@/lib/cabPackageEstimator";
import {
  deleteDestinationFromDb,
  deleteFareComponentFromDb,
  deletePackageFromDb,
  deleteRouteOverrideFromDb,
  fetchCabPackageCatalog,
  saveDestinationsCatalog,
  saveLocalFareComponents,
  savePackagesCatalog,
  saveRouteOverrides,
  seedCatalogToSupabase,
} from "@/lib/cabPackageStorage";

const DESTINATION_CATEGORY_OPTIONS = [
  "Beaches & Temple",
  "Coastal & Culture",
  "Coastal & Temple",
  "Coffee Hills",
  "Culture & Crafts",
  "Forests & Hills",
  "Heritage & Caves",
  "Heritage & Temple",
  "Hill Station",
  "Hills & Adventure",
  "Hills & Caves",
  "Hills & Sunrise",
  "Hills & Sunset",
  "Hills & Temple",
  "Hills & Trekking",
  "Nature & Gardens",
  "Nature & Hills",
  "Nature & Lakes",
  "Royal Heritage",
  "Spiritual & Temple",
  "UNESCO Heritage",
  "Waterfalls & Nature",
  "Wildlife & Safari",
] as const;

export default function AdminCabPackages() {
  const [loading, setLoading] = useState(true);
  const [fromSupabase, setFromSupabase] = useState(false);

  const [destinations, setDestinations] = useState<CabDestination[]>([]);
  const [packages, setPackages] = useState<CabItineraryPackage[]>([]);
  const [fareComponents, setFareComponents] = useState<CabPackageFareComponent[]>(
    DEFAULT_FARE_COMPONENTS
  );
  const [overrides, setOverrides] = useState<CabRouteDistanceOverride[]>([]);

  const [savingComps, setSavingComps] = useState(false);
  const [savingDests, setSavingDests] = useState(false);
  const [savingPkgs, setSavingPkgs] = useState(false);
  const [savingOverrides, setSavingOverrides] = useState(false);
  const [syncingSeed, setSyncingSeed] = useState(false);

  // Selected package for stop editing
  const [editingPkgId, setEditingPkgId] = useState<string>("");
  const [addStopDestId, setAddStopDestId] = useState<string>("");

  // New Destination form
  const [newDestName, setNewDestName] = useState("");
  const [newDestCity, setNewDestCity] = useState("");
  const [newDestState, setNewDestState] = useState("Karnataka");
  const [newDestLat, setNewDestLat] = useState("12.9716");
  const [newDestLng, setNewDestLng] = useState("77.5946");
  const [newDestCat, setNewDestCat] = useState("Nature & Hills");
  const [destCityFilter, setDestCityFilter] = useState<string>("all");
  const [destSearch, setDestSearch] = useState("");
  const [uploadingDestId, setUploadingDestId] = useState<string | null>(null);

  const handleUploadDestinationImage = async (destId: string, slug: string, file: File) => {
    setUploadingDestId(destId);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const safeKey = (slug || destId).replace(/[^a-z0-9-_]/gi, "-");
      const filePath = `cab-spots/${safeKey}-${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("listing-images")
        .upload(filePath, file, { upsert: true });

      if (!uploadErr) {
        const { data: pub } = supabase.storage.from("listing-images").getPublicUrl(filePath);
        if (pub?.publicUrl) {
          setDestinations((prev) =>
            prev.map((x) => (x.id === destId ? { ...x, image_url: pub.publicUrl } : x))
          );
          toast.success("Image uploaded. Click Save Locations to persist.");
          return;
        }
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setDestinations((prev) =>
            prev.map((x) => (x.id === destId ? { ...x, image_url: reader.result as string } : x))
          );
          toast.success("Image attached. Click Save Locations to persist.");
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setUploadingDestId(null);
    }
  };

  // New Override form
  const [newOvOrigin, setNewOvOrigin] = useState("Bengaluru");
  const [newOvDest, setNewOvDest] = useState("");
  const [newOvKm, setNewOvKm] = useState(145);

  // Maps search modal state
  const [mapPickerTarget, setMapPickerTarget] = useState<
    | null
    | { mode: "new_dest" }
    | { mode: "edit_dest"; destId: string }
    | { mode: "add_stop"; pkgId: string }
  >(null);
  const [mapSearchText, setMapSearchText] = useState("");

  const handleMapLocationPicked = (loc: LocationData) => {
    const parts = loc.address
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const shortName = parts[0] || loc.address;
    const guessedCity = parts[1] || shortName;
    const guessedState =
      parts.find((p) => /karnataka|tamil nadu|kerala|andhra|telangana|goa|maharashtra/i.test(p)) ||
      "Karnataka";

    if (!mapPickerTarget) return;
    if (mapPickerTarget.mode === "new_dest") {
      setNewDestName(shortName);
      setNewDestCity(guessedCity);
      setNewDestState(guessedState);
      setNewDestLat(String(Number(loc.lat.toFixed(6))));
      setNewDestLng(String(Number(loc.lng.toFixed(6))));
      toast.success(`Picked ${shortName} (${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)})`);
    } else if (mapPickerTarget.mode === "edit_dest") {
      setDestinations((prev) =>
        prev.map((d) =>
          d.id === mapPickerTarget.destId
            ? {
                ...d,
                latitude: Number(loc.lat.toFixed(6)),
                longitude: Number(loc.lng.toFixed(6)),
              }
            : d
        )
      );
      toast.success(`Updated coordinates for ${shortName}. Click Save Destinations to publish.`);
    } else if (mapPickerTarget.mode === "add_stop") {
      const slugBase = shortName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      let targetDest = destinations.find(
        (d) => d.name.toLowerCase() === shortName.toLowerCase()
      );
      if (!targetDest) {
        targetDest = {
          id: `dest-${slugBase}-${Date.now()}`,
          name: shortName,
          slug: `${slugBase}-${Date.now().toString().slice(-4)}`,
          city: guessedCity,
          state: guessedState,
          latitude: Number(loc.lat.toFixed(6)),
          longitude: Number(loc.lng.toFixed(6)),
          category: "Custom Place",
          is_active: true,
        };
        setDestinations((prev) => [targetDest!, ...prev]);
      }
      setPackages((prev) =>
        prev.map((p) => {
          if (p.id !== mapPickerTarget.pkgId) return p;
          const nextStops = [
            ...p.stops,
            {
              id: `${p.id}-stop-${Date.now()}`,
              package_id: p.id,
              destination_id: targetDest!.id,
              stop_sequence: p.stops.length + 1,
              suggested_halt_hours: p.duration_days === 1 ? 3 : 12,
              is_optional: false,
              destination: targetDest!,
            },
          ];
          const optimized = optimizeCircuitStops(
            p.starting_lat || 12.9716,
            p.starting_lng || 77.5946,
            nextStops,
            true
          ).map((s, i) => ({ ...s, stop_sequence: i + 1 }));
          return {
            ...p,
            stops: optimized,
          };
        })
      );
      toast.success(`Added ${shortName} & organized circuit for shortest distance.`);
    }
    setMapPickerTarget(null);
    setMapSearchText("");
  };

  const loadCatalog = async (autoSeedIfEmpty = false) => {
    const res = await fetchCabPackageCatalog(true);
    if (autoSeedIfEmpty && res.dbReachable && !res.fromSupabase) {
      const seeded = await seedCatalogToSupabase();
      if (seeded.ok) {
        const fresh = await fetchCabPackageCatalog(true);
        setDestinations(fresh.destinations);
        setPackages(fresh.packages);
        setFareComponents(fresh.fareComponents);
        setOverrides(fresh.overrides);
        setFromSupabase(fresh.fromSupabase);
        if (fresh.packages[0]) setEditingPkgId(fresh.packages[0].id);
        toast.success("Synced 30 curated packages & 105 destinations to Supabase.");
        return;
      }
    }
    setDestinations(res.destinations);
    setPackages(res.packages);
    setFareComponents(res.fareComponents);
    setOverrides(res.overrides);
    setFromSupabase(res.fromSupabase);
    if (res.packages[0]) setEditingPkgId((prev) => prev || res.packages[0].id);
  };

  useEffect(() => {
    let active = true;
    loadCatalog(true)
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const editingPkg = packages.find((p) => p.id === editingPkgId) ?? null;

  const updateComponent = (id: string, patch: Partial<CabPackageFareComponent>) => {
    setFareComponents((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleAddFareComponent = () => {
    const ts = Date.now();
    setFareComponents((prev) => [
      ...prev,
      {
        id: `custom-${ts}`,
        component_key: `custom_fee_${ts}`,
        component_name: "New Fare Component",
        charge_type: "fixed",
        amount: 0,
        vehicle_category: "all",
        is_enabled: true,
        is_core: false,
        notes: "",
        sort_order: prev.length * 10 + 10,
      },
    ]);
  };

  const handleSaveFareComponents = async () => {
    setSavingComps(true);
    try {
      const res = await saveLocalFareComponents(fareComponents);
      if (res.savedToDb) {
        if (res.data) setFareComponents(res.data);
        setFromSupabase(true);
        toast.success("Rate card saved to database & live across estimator.");
      } else {
        toast.error(res.error ? `DB save failed: ${res.error}` : "Rate card saved locally.");
      }
    } finally {
      setSavingComps(false);
    }
  };

  const handleAddDestination = () => {
    if (!newDestName.trim() || !newDestCity.trim()) {
      toast.error("Destination name and city are required.");
      return;
    }
    const slug = newDestName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const item: CabDestination = {
      id: `dest-${slug}-${Date.now()}`,
      name: newDestName.trim(),
      slug: `${slug}-${Date.now().toString().slice(-4)}`,
      city: newDestCity.trim(),
      state: newDestState.trim() || "Karnataka",
      latitude: Number(newDestLat) || 12.9716,
      longitude: Number(newDestLng) || 77.5946,
      category: newDestCat.trim() || "Nature & Hills",
      is_active: true,
    };
    setDestinations((prev) => [item, ...prev]);
    setNewDestName("");
    setNewDestCity("");
    toast.success(`Added destination ${item.name}. Click Save Destinations to publish.`);
  };

  const handleAddPackage = () => {
    const ts = Date.now();
    const newPkg: CabItineraryPackage = {
      id: `pkg-${ts}`,
      name: "New South India Cab Package",
      slug: `new-cab-package-${ts}`,
      starting_location: "Bengaluru",
      starting_lat: 12.9716,
      starting_lng: 77.5946,
      category: "popular_outstation",
      description: "Custom curated itinerary package.",
      duration_days: 2,
      duration_nights: 1,
      duration_label: "2D/1N",
      is_featured: false,
      display_order: packages.length + 1,
      is_active: true,
      approx_distance_km: 300,
      stops: [],
    };
    setPackages((prev) => [newPkg, ...prev]);
    setEditingPkgId(newPkg.id);
    toast.success("Created new itinerary draft. Configure stops and click Save Itineraries.");
  };

  const updatePkg = (id: string, patch: Partial<CabItineraryPackage>) => {
    setPackages((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const movePkgStop = (pkgId: string, idx: number, dir: -1 | 1) => {
    setPackages((prev) =>
      prev.map((p) => {
        if (p.id !== pkgId) return p;
        const target = idx + dir;
        if (target < 0 || target >= p.stops.length) return p;
        const copy = [...p.stops];
        const [item] = copy.splice(idx, 1);
        copy.splice(target, 0, item);
        return {
          ...p,
          stops: copy.map((s, i) => ({ ...s, stop_sequence: i + 1 })),
        };
      })
    );
  };

  const handleAddStopToPkg = (pkgId: string, destId: string) => {
    const dest = destinations.find((d) => d.id === destId);
    if (!dest) return;
    setPackages((prev) =>
      prev.map((p) => {
        if (p.id !== pkgId) return p;
        const nextStops = [
          ...p.stops,
          {
            id: `${pkgId}-stop-${Date.now()}`,
            package_id: pkgId,
            destination_id: dest.id,
            stop_sequence: p.stops.length + 1,
            suggested_halt_hours: p.duration_days === 1 ? 3 : 12,
            is_optional: false,
            destination: dest,
          },
        ];
        const optimized = optimizeCircuitStops(
          p.starting_lat || 12.9716,
          p.starting_lng || 77.5946,
          nextStops,
          true
        ).map((s, i) => ({ ...s, stop_sequence: i + 1 }));
        return {
          ...p,
          stops: optimized,
        };
      })
    );
    setAddStopDestId("");
    toast.success(`Added ${dest.name} & organized circuit for shortest distance.`);
  };

  if (loading) {
    return <div className="h-64 rounded-2xl bg-muted animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Compass className="h-6 w-6 text-[#005445]" />
            Cab Package Estimator &amp; Rate Card
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Manage 30+ itinerary packages, destination coordinates, editable fare components, and route distance overrides.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <Button asChild type="button" size="sm" variant="outline">
            <Link to="/admin/outstation-cabs">Outstation &amp; Package Bookings</Link>
          </Button>
          <Button asChild type="button" size="sm" variant="outline">
            <Link to="/admin/gst">GST &amp; Order Prefixes</Link>
          </Button>
          {!fromSupabase && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={syncingSeed}
              onClick={async () => {
                setSyncingSeed(true);
                try {
                  const res = await seedCatalogToSupabase();
                  if (res.ok) {
                    await loadCatalog(false);
                    toast.success("Synced 30 packages & 105 destinations to Supabase.");
                  } else {
                    toast.error(res.error || "Failed to sync catalog to Supabase.");
                  }
                } finally {
                  setSyncingSeed(false);
                }
              }}
            >
              {syncingSeed ? "Syncing..." : "Sync Catalog to DB"}
            </Button>
          )}
          <Badge variant="outline" className="text-xs">
            {fromSupabase ? "Connected to Supabase" : "Local Seed Mode"}
          </Badge>
        </div>
      </div>

      <Tabs defaultValue="rate_card" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="rate_card" className="gap-1.5">
            <Settings2 className="h-3.5 w-3.5" />
            Rate Card ({fareComponents.length})
          </TabsTrigger>
          <TabsTrigger value="itineraries" className="gap-1.5">
            <Compass className="h-3.5 w-3.5" />
            Itineraries ({packages.length})
          </TabsTrigger>
          <TabsTrigger value="destinations" className="gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            Destinations ({destinations.length})
          </TabsTrigger>
          <TabsTrigger value="overrides" className="gap-1.5">
            <Route className="h-3.5 w-3.5" />
            Distance Overrides ({overrides.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: RATE CARD & FARE COMPONENTS */}
        <TabsContent value="rate_card" className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-base">
                  Independent Fare Components (Dynamic Rate Card)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Every rate, allowance, tax, and custom charge is independently editable and applied immediately across all package estimates.
                </p>
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleAddFareComponent}>
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Component
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingComps}
                  onClick={handleSaveFareComponents}
                  className="bg-[#005445] text-white"
                >
                  <Save className="h-3.5 w-3.5 mr-1.5" />
                  {savingComps ? "Saving..." : "Save Rate Card"}
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto border rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-muted/60 text-left">
                  <tr>
                    <th className="p-2.5 font-semibold">Component Name</th>
                    <th className="p-2.5 font-semibold">Charge Type</th>
                    <th className="p-2.5 font-semibold">Vehicle</th>
                    <th className="p-2.5 font-semibold">Amount</th>
                    <th className="p-2.5 font-semibold">Notes</th>
                    <th className="p-2.5 font-semibold text-center">Enabled</th>
                    <th className="p-2.5 font-semibold text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {fareComponents.map((c) => (
                    <tr key={c.id} className={!c.is_enabled ? "opacity-55" : ""}>
                      <td className="p-2">
                        <Input
                          value={c.component_name}
                          onChange={(e) => updateComponent(c.id, { component_name: e.target.value })}
                          className="h-8 min-w-[180px] text-xs font-semibold"
                        />
                      </td>
                      <td className="p-2">
                        <Select
                          value={c.charge_type}
                          onValueChange={(v) =>
                            updateComponent(c.id, { charge_type: v as FareChargeType })
                          }
                        >
                          <SelectTrigger className="h-8 w-32 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="per_km">Per KM</SelectItem>
                            <SelectItem value="fixed">Fixed (₹ / KM)</SelectItem>
                            <SelectItem value="per_day">Per Day</SelectItem>
                            <SelectItem value="per_night">Per Night</SelectItem>
                            <SelectItem value="percentage">Percentage (%)</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="p-2">
                        <Select
                          value={c.vehicle_category}
                          onValueChange={(v) =>
                            updateComponent(c.id, {
                              vehicle_category: v as "all" | PackageVehicleCategory,
                            })
                          }
                        >
                          <SelectTrigger className="h-8 w-32 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Vehicles</SelectItem>
                            <SelectItem value="Sedan">Sedan</SelectItem>
                            <SelectItem value="SUV">SUV</SelectItem>
                            <SelectItem value="Premium SUV">Premium SUV</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          step="0.1"
                          min={0}
                          value={c.amount}
                          onChange={(e) =>
                            updateComponent(c.id, {
                              amount: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="h-8 w-24 text-xs font-bold"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          value={c.notes || ""}
                          onChange={(e) => updateComponent(c.id, { notes: e.target.value })}
                          placeholder="Admin note..."
                          className="h-8 min-w-[180px] text-xs"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <Switch
                          checked={c.is_enabled}
                          onCheckedChange={(checked) =>
                            updateComponent(c.id, { is_enabled: checked })
                          }
                        />
                      </td>
                      <td className="p-2 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={Boolean(c.is_core)}
                          className="h-8 w-8 text-destructive disabled:opacity-30"
                          onClick={async () => {
                            setFareComponents((prev) => prev.filter((item) => item.id !== c.id));
                            const del = await deleteFareComponentFromDb(c.id);
                            if (!del.ok) toast.error(del.error || "Failed to delete from database.");
                          }}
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
        </TabsContent>

        {/* TAB 2: ITINERARIES */}
        <TabsContent value="itineraries" className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-base">Curated Itinerary Packages</h2>
                <p className="text-xs text-muted-foreground">
                  Select a package to edit its details, stops, duration, featured badge, or active status.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={savingPkgs || packages.length === 0}
                  onClick={async () => {
                    setSavingPkgs(true);
                    try {
                      const reorganized = packages.map((p) => {
                        if (p.stops.length < 2) return p;
                        const optimized = optimizeCircuitStops(
                          p.starting_lat || 12.9716,
                          p.starting_lng || 77.5946,
                          p.stops,
                          true,
                          { pickupTime: "05:00" }
                        ).map((s, i) => ({ ...s, stop_sequence: i + 1 }));
                        return { ...p, stops: optimized };
                      });
                      setPackages(reorganized);
                      const res = await savePackagesCatalog(reorganized, destinations);
                      if (res.savedToDb) {
                        await loadCatalog(false);
                        toast.success(
                          `Reorganized & saved all ${reorganized.length} itineraries for shortest route and best visiting times.`
                        );
                      } else {
                        toast.success(
                          `Reorganized all ${reorganized.length} itineraries locally.`
                        );
                      }
                    } finally {
                      setSavingPkgs(false);
                    }
                  }}
                >
                  <Route className="h-3.5 w-3.5 mr-1 text-[#005445]" />
                  {savingPkgs ? "Optimizing..." : "Optimize All Circuits"}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleAddPackage}>
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  New Itinerary
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingPkgs}
                  onClick={async () => {
                    setSavingPkgs(true);
                    try {
                      const res = await savePackagesCatalog(packages, destinations);
                      if (res.savedToDb) {
                        await loadCatalog(false);
                        toast.success("Itineraries saved to database.");
                      } else {
                        toast.error(res.error ? `DB save failed: ${res.error}` : "Itineraries saved locally.");
                      }
                    } finally {
                      setSavingPkgs(false);
                    }
                  }}
                  className="bg-[#005445] text-white"
                >
                  <Save className="h-3.5 w-3.5 mr-1.5" />
                  {savingPkgs ? "Saving..." : "Save Itineraries"}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Package selector list */}
              <div className="lg:col-span-5 border rounded-xl max-h-[520px] overflow-y-auto divide-y">
                {packages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setEditingPkgId(p.id)}
                    className={`w-full text-left p-3 transition-colors flex items-center justify-between gap-2 ${
                      p.id === editingPkgId ? "bg-[#005445]/10" : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{p.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {p.duration_label} · {p.stops.length} stops · ~{p.approx_distance_km || 0} km
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!p.is_active && (
                        <Badge variant="outline" className="text-[9px]">
                          Hidden
                        </Badge>
                      )}
                      {p.is_featured && (
                        <Badge className="bg-[#E5F76D] text-[#005445] border-0 text-[9px]">
                          Featured
                        </Badge>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {/* Package editor */}
              {editingPkg && (
                <div className="lg:col-span-7 border rounded-xl p-4 space-y-4 bg-muted/15">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Package Name</Label>
                      <Input
                        value={editingPkg.name}
                        onChange={(e) => updatePkg(editingPkg.id, { name: e.target.value })}
                        className="h-9 text-xs font-semibold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Category</Label>
                      <Select
                        value={editingPkg.category}
                        onValueChange={(v) =>
                          updatePkg(editingPkg.id, { category: v as CabPackageCategory })
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="nearby_100km">Nearby (≤100 KM)</SelectItem>
                          <SelectItem value="popular_outstation">Popular Outstation</SelectItem>
                          <SelectItem value="multi_destination">Multi-Destination</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Days</Label>
                        <Input
                          type="number"
                          min={1}
                          value={editingPkg.duration_days}
                          onChange={(e) => {
                            const d = Math.max(1, Number(e.target.value) || 1);
                            const n = Math.max(0, d - 1);
                            updatePkg(editingPkg.id, {
                              duration_days: d,
                              duration_nights: n,
                              duration_label: formatDurationLabel(d, n),
                            });
                          }}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Approx KM</Label>
                        <Input
                          type="number"
                          min={1}
                          value={editingPkg.approx_distance_km || 0}
                          onChange={(e) =>
                            updatePkg(editingPkg.id, {
                              approx_distance_km: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Package Cover Image URL</Label>
                      <div className="flex items-center gap-2">
                        {editingPkg.image_url && (
                          <img
                            src={editingPkg.image_url}
                            alt={editingPkg.name}
                            className="h-9 w-14 rounded-lg object-cover border shrink-0"
                          />
                        )}
                        <Input
                          value={editingPkg.image_url || ""}
                          onChange={(e) => updatePkg(editingPkg.id, { image_url: e.target.value })}
                          placeholder="https://..."
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Description</Label>
                      <Input
                        value={editingPkg.description || ""}
                        onChange={(e) => updatePkg(editingPkg.id, { description: e.target.value })}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Highlights (one per line)</Label>
                      <textarea
                        rows={3}
                        value={(editingPkg.highlights || []).join("\n")}
                        onChange={(e) =>
                          updatePkg(editingPkg.id, {
                            highlights: e.target.value
                              .split("\n")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                        placeholder="Scenic sunrise viewpoint..."
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Inclusions (one per line)</Label>
                      <textarea
                        rows={3}
                        value={(editingPkg.inclusions || DEFAULT_PACKAGE_INCLUSIONS).join("\n")}
                        onChange={(e) =>
                          updatePkg(editingPkg.id, {
                            inclusions: e.target.value
                              .split("\n")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Exclusions (one per line)</Label>
                      <textarea
                        rows={2}
                        value={(editingPkg.exclusions || DEFAULT_PACKAGE_EXCLUSIONS).join("\n")}
                        onChange={(e) =>
                          updatePkg(editingPkg.id, {
                            exclusions: e.target.value
                              .split("\n")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Terms &amp; Conditions</Label>
                      <textarea
                        rows={3}
                        value={editingPkg.terms_conditions ?? DEFAULT_PACKAGE_TERMS}
                        onChange={(e) => updatePkg(editingPkg.id, { terms_conditions: e.target.value })}
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-1 sm:col-span-2">
                      <div className="flex items-center gap-4">
                        <label className="flex items-center gap-2 text-xs font-medium">
                          <Switch
                            checked={editingPkg.is_active}
                            onCheckedChange={(c) => updatePkg(editingPkg.id, { is_active: c })}
                          />
                          Active
                        </label>
                        <label className="flex items-center gap-2 text-xs font-medium">
                          <Switch
                            checked={editingPkg.is_featured}
                            onCheckedChange={(c) => updatePkg(editingPkg.id, { is_featured: c })}
                          />
                          Featured
                        </label>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-destructive hover:text-destructive"
                        onClick={async () => {
                          const targetId = editingPkg.id;
                          setPackages((prev) => prev.filter((p) => p.id !== targetId));
                          setEditingPkgId("");
                          const del = await deletePackageFromDb(targetId);
                          if (!del.ok) toast.error(del.error || "Failed to delete package from DB.");
                          else toast.success("Package deleted.");
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        Delete Package
                      </Button>
                    </div>
                  </div>

                  {/* Stops list */}
                  <div className="space-y-2 pt-2 border-t">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs font-bold">Itinerary Circuit Stops ({editingPkg.stops.length})</Label>
                      {editingPkg.stops.length >= 2 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px] font-semibold"
                          onClick={() => {
                            const optimized = optimizeCircuitStops(
                              editingPkg.starting_lat || 12.9716,
                              editingPkg.starting_lng || 77.5946,
                              editingPkg.stops,
                              true
                            ).map((s, i) => ({ ...s, stop_sequence: i + 1 }));
                            updatePkg(editingPkg.id, { stops: optimized });
                            toast.success("Circuit stops ordered to connect the dots without backtracking.");
                          }}
                        >
                          <Route className="h-3 w-3 mr-1 text-[#005445]" />
                          Optimize Circuit
                        </Button>
                      )}
                    </div>
                    {editingPkg.stops.map((s, idx) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 bg-background border rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {s.destination?.image_url && (
                            <img
                              src={s.destination.image_url}
                              alt={s.destination.name}
                              className="h-7 w-9 rounded object-cover shrink-0 border"
                            />
                          )}
                          <div className="min-w-0">
                            <span className="font-semibold truncate block">
                              {idx + 1}. {s.destination?.name || s.destination_id}
                            </span>
                            {s.destination?.opening_timings && (
                              <span className="text-[10px] text-muted-foreground truncate block">
                                {s.destination.opening_timings}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={idx === 0}
                            onClick={() => movePkgStop(editingPkg.id, idx, -1)}
                          >
                            <ArrowUp className="h-3 w-3" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={idx === editingPkg.stops.length - 1}
                            onClick={() => movePkgStop(editingPkg.id, idx, 1)}
                          >
                            <ArrowDown className="h-3 w-3" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            onClick={() =>
                              updatePkg(editingPkg.id, {
                                stops: editingPkg.stops
                                  .filter((item) => item.id !== s.id)
                                  .map((item, i) => ({ ...item, stop_sequence: i + 1 })),
                              })
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Select
                        value={addStopDestId}
                        onValueChange={(val) => handleAddStopToPkg(editingPkg.id, val)}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <Plus className="h-3.5 w-3.5 mr-1" />
                          <SelectValue placeholder="Add destination stop..." />
                        </SelectTrigger>
                        <SelectContent>
                          {destinations.map((d) => (
                            <SelectItem key={d.id} value={d.id}>
                              {d.name} ({d.city})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs border-[#005445]/30 text-[#005445]"
                        onClick={() => {
                          setMapSearchText("");
                          setMapPickerTarget({ mode: "add_stop", pkgId: editingPkg.id });
                        }}
                      >
                        <MapPin className="h-3.5 w-3.5 mr-1.5" />
                        Search Place on Maps
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </TabsContent>

        {/* TAB 3: DESTINATIONS -> MAPPED LOCATIONS (ACCORDION VISUAL LAYOUT) */}
        <TabsContent value="destinations" className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-base">Destinations &amp; Mapped Locations</h2>
                <p className="text-xs text-muted-foreground">
                  Expand any destination below to visually manage its mapped sightseeing locations, images, timings, and Ola Maps coordinates.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={syncingSeed}
                  onClick={async () => {
                    setSyncingSeed(true);
                    try {
                      const res = await seedCatalogToSupabase();
                      if (res.ok) {
                        await loadCatalog(false);
                        toast.success("Synced latest destination images, timings & packages to Supabase.");
                      } else {
                        toast.error(res.error || "Failed to sync seed catalog.");
                      }
                    } finally {
                      setSyncingSeed(false);
                    }
                  }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncingSeed ? "animate-spin" : ""}`} />
                  {syncingSeed ? "Syncing..." : "Sync Default Images & Data"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingDests}
                  onClick={async () => {
                    setSavingDests(true);
                    try {
                      const res = await saveDestinationsCatalog(destinations);
                      if (res.savedToDb) {
                        if (res.data) setDestinations(res.data);
                        toast.success("Destinations & mapped locations saved to database.");
                      } else {
                        toast.error(res.error ? `DB save failed: ${res.error}` : "Destinations saved locally.");
                      }
                    } finally {
                      setSavingDests(false);
                    }
                  }}
                  className="bg-[#005445] text-white"
                >
                  <Save className="h-3.5 w-3.5 mr-1.5" />
                  {savingDests ? "Saving..." : "Save Destinations & Locations"}
                </Button>
              </div>
            </div>

            {/* Search & Add New Destination/Location Bar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end bg-muted/25 p-3 rounded-xl border">
              <div className="lg:col-span-3 space-y-1">
                <Label className="text-[11px]">Search Destination or Location</Label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={destSearch}
                    onChange={(e) => setDestSearch(e.target.value)}
                    placeholder="e.g. Mysuru, Nandi, Abbey..."
                    className="h-8 pl-8 text-xs bg-background"
                  />
                </div>
              </div>
              <div className="lg:col-span-9 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-[11px]">New Location Name *</Label>
                  <div className="flex items-center gap-1">
                    <Input
                      value={newDestName}
                      onChange={(e) => setNewDestName(e.target.value)}
                      className="h-8 text-xs bg-background"
                      placeholder="e.g. Kabini Backwaters"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      title="Search location on Ola Maps"
                      onClick={() => {
                        setMapSearchText(
                          newDestName || (destCityFilter !== "all" ? destCityFilter : "")
                        );
                        setMapPickerTarget({ mode: "new_dest" });
                      }}
                    >
                      <MapPin className="h-3.5 w-3.5 text-[#005445]" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Destination (City) *</Label>
                  <Input
                    value={newDestCity}
                    onChange={(e) => setNewDestCity(e.target.value)}
                    className="h-8 text-xs bg-background"
                    placeholder="Mysuru"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">State</Label>
                  <Input
                    value={newDestState}
                    onChange={(e) => setNewDestState(e.target.value)}
                    className="h-8 text-xs bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Lat / Lng</Label>
                  <div className="flex gap-1">
                    <Input
                      value={newDestLat}
                      onChange={(e) => setNewDestLat(e.target.value)}
                      className="h-8 text-[11px] bg-background px-1.5"
                      title="Latitude"
                    />
                    <Input
                      value={newDestLng}
                      onChange={(e) => setNewDestLng(e.target.value)}
                      className="h-8 text-[11px] bg-background px-1.5"
                      title="Longitude"
                    />
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAddDestination}
                  className="h-8 bg-[#005445] text-white"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Location
                </Button>
              </div>
            </div>

            {/* Accordion by Main Destination */}
            <Accordion
              type="multiple"
              defaultValue={["Chikkaballapur", "Mysuru", "Madikeri"]}
              className="space-y-2.5"
            >
              {Array.from(new Set(destinations.map((d) => d.city).filter(Boolean)))
                .sort((a, b) => a.localeCompare(b))
                .filter((city) => {
                  const q = destSearch.trim().toLowerCase();
                  if (!q) return true;
                  const citySpots = destinations.filter((d) => d.city === city);
                  return (
                    city.toLowerCase().includes(q) ||
                    citySpots.some(
                      (s) =>
                        s.name.toLowerCase().includes(q) ||
                        s.category.toLowerCase().includes(q) ||
                        s.state.toLowerCase().includes(q)
                    )
                  );
                })
                .map((city) => {
                  const q = destSearch.trim().toLowerCase();
                  const allCitySpots = destinations.filter((d) => d.city === city);
                  const visibleSpots =
                    !q || city.toLowerCase().includes(q)
                      ? allCitySpots
                      : allCitySpots.filter(
                          (s) =>
                            s.name.toLowerCase().includes(q) ||
                            s.category.toLowerCase().includes(q)
                        );
                  const coverImg = allCitySpots.find((s) => s.image_url)?.image_url;
                  const stateName = allCitySpots[0]?.state || "South India";

                  return (
                    <AccordionItem
                      key={city}
                      value={city}
                      className="border rounded-xl bg-background px-3 sm:px-4 overflow-hidden"
                    >
                      <AccordionTrigger className="hover:no-underline py-3">
                        <div className="flex items-center justify-between w-full pr-3 gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {coverImg ? (
                              <img
                                src={coverImg}
                                alt={city}
                                className="h-10 w-14 rounded-lg object-cover border shrink-0"
                              />
                            ) : (
                              <span className="h-10 w-14 rounded-lg bg-muted flex items-center justify-center shrink-0">
                                <MapPin className="h-4 w-4 text-muted-foreground" />
                              </span>
                            )}
                            <div className="text-left min-w-0">
                              <p className="text-sm font-bold truncate">{city}</p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {stateName} · {allCitySpots.filter((s) => s.is_active).length} active / {allCitySpots.length} mapped locations
                              </p>
                            </div>
                          </div>
                          <Badge variant="outline" className="text-[10px] shrink-0">
                            {visibleSpots.length} {visibleSpots.length === 1 ? "Location" : "Locations"}
                          </Badge>
                        </div>
                      </AccordionTrigger>

                      <AccordionContent className="pt-2 pb-4 space-y-3 border-t">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-muted-foreground">
                            Edit images, timings, or Ola Maps coordinates for spots under <strong>{city}</strong>.
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            onClick={() => {
                              setNewDestCity(city);
                              setNewDestState(stateName);
                              setMapSearchText(city);
                              setMapPickerTarget({ mode: "new_dest" });
                            }}
                          >
                            <Plus className="h-3 w-3 mr-1" />
                            Add Spot to {city} on Maps
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                          {visibleSpots.map((d) => (
                            <div
                              key={d.id}
                              className="rounded-xl border border-border bg-card overflow-hidden flex flex-col"
                            >
                              {/* Visual Image Preview */}
                              <div className="relative h-28 bg-muted overflow-hidden">
                                {d.image_url ? (
                                  <img
                                    src={d.image_url}
                                    alt={d.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
                                    No Image
                                  </div>
                                )}
                                <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-black/65 backdrop-blur-sm rounded-full px-2 py-0.5">
                                  <span className="text-[10px] text-white font-semibold">
                                    {d.is_active ? "Active" : "Hidden"}
                                  </span>
                                  <Switch
                                    checked={d.is_active}
                                    onCheckedChange={(c) =>
                                      setDestinations((prev) =>
                                        prev.map((x) => (x.id === d.id ? { ...x, is_active: c } : x))
                                      )
                                    }
                                    className="scale-75"
                                  />
                                </div>
                              </div>

                              <div className="p-3 space-y-2 text-xs flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-bold text-sm truncate">{d.name}</p>
                                    <p className="text-[10px] text-muted-foreground truncate">
                                      {d.city}, {d.state}
                                    </p>
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive shrink-0"
                                    title="Delete location"
                                    onClick={async () => {
                                      setDestinations((prev) => prev.filter((x) => x.id !== d.id));
                                      const del = await deleteDestinationFromDb(d.id);
                                      if (!del.ok) toast.error(del.error || "Failed to delete location from DB.");
                                    }}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-muted-foreground">Category</Label>
                                    <Select
                                      value={d.category || "Nature & Hills"}
                                      onValueChange={(val) =>
                                        setDestinations((prev) =>
                                          prev.map((x) =>
                                            x.id === d.id ? { ...x, category: val } : x
                                          )
                                        )
                                      }
                                    >
                                      <SelectTrigger className="h-7 text-[11px]">
                                        <SelectValue placeholder="Select category" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {d.category &&
                                          !DESTINATION_CATEGORY_OPTIONS.includes(
                                            d.category as (typeof DESTINATION_CATEGORY_OPTIONS)[number]
                                          ) && (
                                            <SelectItem value={d.category}>{d.category}</SelectItem>
                                          )}
                                        {DESTINATION_CATEGORY_OPTIONS.map((cat) => (
                                          <SelectItem key={cat} value={cat}>
                                            {cat}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-muted-foreground">Image URL</Label>
                                    <div className="flex items-center gap-1">
                                      <Input
                                        value={d.image_url || ""}
                                        onChange={(e) =>
                                          setDestinations((prev) =>
                                            prev.map((x) =>
                                              x.id === d.id ? { ...x, image_url: e.target.value } : x
                                            )
                                          )
                                        }
                                        placeholder="https://..."
                                        className="h-7 text-[11px] flex-1 min-w-0"
                                      />
                                      <label
                                        className="h-7 px-2 rounded-md border border-input bg-background hover:bg-muted inline-flex items-center justify-center cursor-pointer shrink-0"
                                        title="Upload image"
                                      >
                                        {uploadingDestId === d.id ? (
                                          <Loader2 className="h-3 w-3 animate-spin text-[#005445]" />
                                        ) : (
                                          <Upload className="h-3 w-3 text-[#005445]" />
                                        )}
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          disabled={uploadingDestId === d.id}
                                          onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) handleUploadDestinationImage(d.id, d.slug, f);
                                            e.target.value = "";
                                          }}
                                        />
                                      </label>
                                    </div>
                                  </div>
                                </div>

                                <div className="space-y-0.5">
                                  <Label className="text-[10px] text-muted-foreground">Best Time to Visit</Label>
                                  <Input
                                    value={d.best_time_to_visit || ""}
                                    onChange={(e) =>
                                      setDestinations((prev) =>
                                        prev.map((x) =>
                                          x.id === d.id
                                            ? { ...x, best_time_to_visit: e.target.value }
                                            : x
                                        )
                                      )
                                    }
                                    placeholder="e.g. 5:30 AM – 8:30 AM"
                                    className="h-7 text-[11px]"
                                  />
                                </div>

                                <div className="space-y-0.5">
                                  <Label className="text-[10px] text-muted-foreground">Opening Timings</Label>
                                  <Input
                                    value={d.opening_timings || ""}
                                    onChange={(e) =>
                                      setDestinations((prev) =>
                                        prev.map((x) =>
                                          x.id === d.id ? { ...x, opening_timings: e.target.value } : x
                                        )
                                      )
                                    }
                                    placeholder="e.g. 6:00 AM – 8:00 PM Daily"
                                    className="h-7 text-[11px]"
                                  />
                                </div>

                                <div className="flex items-end gap-1.5 pt-0.5">
                                  <div className="flex-1 space-y-0.5">
                                    <Label className="text-[10px] text-muted-foreground">Latitude</Label>
                                    <Input
                                      type="number"
                                      step="0.0001"
                                      value={d.latitude}
                                      onChange={(e) =>
                                        setDestinations((prev) =>
                                          prev.map((x) =>
                                            x.id === d.id
                                              ? { ...x, latitude: Number(e.target.value) || 0 }
                                              : x
                                          )
                                        )
                                      }
                                      className="h-7 text-[11px]"
                                    />
                                  </div>
                                  <div className="flex-1 space-y-0.5">
                                    <Label className="text-[10px] text-muted-foreground">Longitude</Label>
                                    <Input
                                      type="number"
                                      step="0.0001"
                                      value={d.longitude}
                                      onChange={(e) =>
                                        setDestinations((prev) =>
                                          prev.map((x) =>
                                            x.id === d.id
                                              ? { ...x, longitude: Number(e.target.value) || 0 }
                                              : x
                                          )
                                        )
                                      }
                                      className="h-7 text-[11px]"
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-7 w-7 shrink-0"
                                    title="Pick coordinates on Ola Maps"
                                    onClick={() => {
                                      setMapSearchText(`${d.name}, ${d.city}`);
                                      setMapPickerTarget({ mode: "edit_dest", destId: d.id });
                                    }}
                                  >
                                    <MapPin className="h-3.5 w-3.5 text-[#005445]" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  );
                })}
            </Accordion>
          </Card>
        </TabsContent>

        {/* TAB 4: ROUTE DISTANCE OVERRIDES */}
        <TabsContent value="overrides" className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-base">Manual Route Distance Overrides</h2>
                <p className="text-xs text-muted-foreground">
                  Override Ola Maps distances for specific Origin → Destination legs globally.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={savingOverrides}
                onClick={async () => {
                  setSavingOverrides(true);
                  try {
                    const res = await saveRouteOverrides(overrides);
                    if (res.savedToDb) {
                      if (res.data) setOverrides(res.data);
                      toast.success("Overrides saved to database.");
                    } else {
                      toast.error(res.error ? `DB save failed: ${res.error}` : "Overrides saved locally.");
                    }
                  } finally {
                    setSavingOverrides(false);
                  }
                }}
                className="bg-[#005445] text-white"
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {savingOverrides ? "Saving..." : "Save Overrides"}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end bg-muted/25 p-3 rounded-xl border">
              <div className="space-y-1">
                <Label className="text-[11px]">Origin Name</Label>
                <Input value={newOvOrigin} onChange={(e) => setNewOvOrigin(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Destination Name</Label>
                <Input value={newOvDest} onChange={(e) => setNewOvDest(e.target.value)} className="h-8 text-xs" placeholder="e.g. Mysuru" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Manual Distance (KM)</Label>
                <Input type="number" min={1} value={newOvKm} onChange={(e) => setNewOvKm(Number(e.target.value) || 1)} className="h-8 text-xs" />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (!newOvOrigin.trim() || !newOvDest.trim()) return;
                  setOverrides((prev) => [
                    {
                      id: `ov-${Date.now()}`,
                      origin_key: newOvOrigin.trim(),
                      destination_key: newOvDest.trim(),
                      manual_distance_km: Math.max(1, newOvKm),
                      distance_source: "manual",
                    },
                    ...prev,
                  ]);
                  setNewOvDest("");
                }}
                className="h-8 bg-[#005445] text-white"
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                Add Override
              </Button>
            </div>

            <div className="overflow-x-auto border rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-muted/60 text-left">
                  <tr>
                    <th className="p-2.5 font-semibold">Origin</th>
                    <th className="p-2.5 font-semibold">Destination</th>
                    <th className="p-2.5 font-semibold">Manual KM</th>
                    <th className="p-2.5 font-semibold text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {overrides.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-muted-foreground">
                        No manual overrides configured. Ola Maps distances are used by default.
                      </td>
                    </tr>
                  ) : (
                    overrides.map((o) => (
                      <tr key={o.id}>
                        <td className="p-2.5 font-medium">{o.origin_key}</td>
                        <td className="p-2.5 font-medium">{o.destination_key}</td>
                        <td className="p-2.5 font-bold">{o.manual_distance_km} KM</td>
                        <td className="p-2.5 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            onClick={async () => {
                              setOverrides((prev) => prev.filter((item) => item.id !== o.id));
                              const del = await deleteRouteOverrideFromDb(o.id);
                              if (!del.ok) toast.error(del.error || "Failed to delete override from DB.");
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Maps Destination Search Pop-up */}
      <Dialog open={mapPickerTarget !== null} onOpenChange={(o) => !o && setMapPickerTarget(null)}>
        <BrandedModalShell
          title="Search Itinerary Place on Maps"
          icon={<MapPin className="h-4 w-4 text-[#E5F76D] shrink-0" />}
          badge="Ola Maps"
          onClose={() => setMapPickerTarget(null)}
          maxWidthClass="sm:max-w-lg"
        >
          {(() => {
            const targetDest =
              mapPickerTarget?.mode === "edit_dest"
                ? destinations.find((d) => d.id === mapPickerTarget.destId)
                : null;
            const currentCoords = targetDest
              ? {
                  lat: targetDest.latitude,
                  lng: targetDest.longitude,
                  address: `${targetDest.name}, ${targetDest.city}`,
                }
              : mapPickerTarget?.mode === "new_dest"
              ? {
                  lat: Number(newDestLat) || 12.9716,
                  lng: Number(newDestLng) || 77.5946,
                  address: newDestName || newDestCity || "Bengaluru",
                }
              : {
                  lat: editingPkg?.starting_lat || 12.9716,
                  lng: editingPkg?.starting_lng || 77.5946,
                  address: editingPkg?.starting_location || "Bengaluru",
                };

            return (
              <div className="space-y-3">
                <div className="rounded-xl border border-[#005445]/25 bg-[#005445]/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-[#005445] dark:text-[#E5F76D]">
                      {targetDest ? `Editing: ${targetDest.name}` : "Current Reference Coordinates"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Verify the pin below or search to update if these coordinates are incorrect.
                    </p>
                  </div>
                  <Badge variant="outline" className="font-mono text-[11px] bg-background">
                    {currentCoords.lat.toFixed(5)}, {currentCoords.lng.toFixed(5)}
                  </Badge>
                </div>

                <LocationAutocomplete
                  key={targetDest?.id || mapPickerTarget?.mode || "picker"}
                  label="Search or Pick Coordinates on Map"
                  value={mapSearchText}
                  selectedCoords={currentCoords}
                  onQueryChange={setMapSearchText}
                  onChange={handleMapLocationPicked}
                  onClear={() => setMapSearchText("")}
                  placeholder="e.g. Nandi Hills, Coorg, Lepakshi..."
                  allowMapModal
                  showMap
                />
              </div>
            );
          })()}
        </BrandedModalShell>
      </Dialog>
    </div>
  );
}
