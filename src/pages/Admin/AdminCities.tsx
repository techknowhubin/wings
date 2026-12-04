import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertCircle,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Palette,
  Pencil,
  Plus,
  RectangleHorizontal,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { slugifyTitle } from "@/lib/package-helpers";
import { uploadImage } from "@/lib/r2-upload";
import { CityPickerCard } from "@/components/CitySelectionModal";
import {
  DEFAULT_CITY_PICKER_CONFIG,
  fetchCityPickerConfig,
  resolveCityImage,
  saveCityPickerConfig,
  SERVICE_CITIES_UPDATED_EVENT,
  type CityPickerConfig,
  type CityPickerOverlay,
  type CityPickerSize,
  type CityPickerStyle,
  type CityPickerSubtitleSize,
  type CityPickerTextSize,
} from "@/lib/cityPickerConfig";

interface ServiceCity {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  image_url: string | null;
  is_enabled: boolean;
  sort_order: number;
}

interface ServiceCitiesClient {
  from: (table: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => {
        order: (col: string, opts: { ascending: boolean }) => Promise<{
          data: ServiceCity[] | null;
          error: { message?: string } | null;
        }>;
      };
    };
    insert: (row: Record<string, unknown>) => Promise<{ error: { message?: string } | null }>;
    update: (row: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{ error: { message?: string } | null }>;
    };
    delete: () => {
      eq: (col: string, val: string) => Promise<{ error: { message?: string } | null }>;
    };
  };
}

const serviceCitiesDb = supabase as unknown as ServiceCitiesClient;

const STYLE_OPTIONS: Array<{
  value: CityPickerStyle;
  label: string;
  desc: string;
  icon: React.ElementType;
}> = [
  {
    value: "image_button",
    label: "Full-Image Button",
    desc: "City photo fills button with text on top",
    icon: Sparkles,
  },
  {
    value: "card",
    label: "Photo Card",
    desc: "Visual card with select footer button",
    icon: LayoutGrid,
  },
  {
    value: "pill",
    label: "Compact Pill",
    desc: "Small thumbnail beside city name",
    icon: RectangleHorizontal,
  },
  {
    value: "minimal_list",
    label: "Minimal List",
    desc: "Clean rows with optional mini icon",
    icon: List,
  },
];

const MIGRATION_SQL = `ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS city_picker_config jsonb NOT NULL DEFAULT '{}'::jsonb;`;

function notifyServiceCitiesUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SERVICE_CITIES_UPDATED_EVENT));
  }
}

export default function AdminCities() {
  const [cities, setCities] = useState<ServiceCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Add new city form
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingAddImg, setUploadingAddImg] = useState(false);
  const addFileRef = useRef<HTMLInputElement>(null);

  // Edit city modal
  const [editingCity, setEditingCity] = useState<ServiceCity | null>(null);
  const [editName, setEditName] = useState("");
  const [editTagline, setEditTagline] = useState("");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [editSortOrder, setEditSortOrder] = useState(1);
  const [uploadingEditImg, setUploadingEditImg] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const editFileRef = useRef<HTMLInputElement>(null);

  // CitySelection modal style config
  const [pickerConfig, setPickerConfig] = useState<CityPickerConfig>(DEFAULT_CITY_PICKER_CONFIG);
  const [configLoading, setConfigLoading] = useState(true);
  const [configColumnMissing, setConfigColumnMissing] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [previewSelected, setPreviewSelected] = useState<string | null>("hyderabad");

  const loadCities = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await serviceCitiesDb
        .from("service_cities")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });
      if (error) throw error;
      setCities(data ?? []);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load cities";
      toast.error(`${message} (make sure service_cities migration is applied)`);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPickerConfig = useCallback(async () => {
    setConfigLoading(true);
    const res = await fetchCityPickerConfig();
    setPickerConfig(res.config);
    setConfigColumnMissing(res.columnMissing);
    setConfigLoading(false);
  }, []);

  useEffect(() => {
    void loadCities();
    void loadPickerConfig();
  }, [loadCities, loadPickerConfig]);

  const handleImageUpload = async (
    file: File,
    onSuccess: (url: string) => void,
    setBusy: (busy: boolean) => void
  ) => {
    setBusy(true);
    try {
      const { publicUrl } = await uploadImage(file, "cities");
      onSuccess(publicUrl);
      toast.success("City image compressed & uploaded!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanSlug = slugifyTitle(slug.trim() || cleanName);
    if (!cleanName || !cleanSlug) {
      toast.error("City name is required");
      return;
    }

    setSaving(true);
    try {
      const { error } = await serviceCitiesDb.from("service_cities").insert({
        name: cleanName,
        slug: cleanSlug,
        tagline: tagline.trim() || null,
        image_url: imageUrl.trim() || null,
        is_enabled: true,
        sort_order: cities.length + 1,
      });
      if (error) throw error;
      toast.success(`Added ${cleanName}`);
      setName("");
      setSlug("");
      setTagline("");
      setImageUrl("");
      notifyServiceCitiesUpdated();
      await loadCities();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to add city");
    } finally {
      setSaving(false);
    }
  };

  const openEditDialog = (city: ServiceCity) => {
    setEditingCity(city);
    setEditName(city.name);
    setEditTagline(city.tagline ?? "");
    setEditImageUrl(city.image_url ?? "");
    setEditSortOrder(city.sort_order ?? 1);
  };

  const handleSaveEditCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCity) return;
    const cleanName = editName.trim();
    if (!cleanName) {
      toast.error("City name is required");
      return;
    }

    setSavingEdit(true);
    try {
      const { error } = await serviceCitiesDb
        .from("service_cities")
        .update({
          name: cleanName,
          tagline: editTagline.trim() || null,
          image_url: editImageUrl.trim() || null,
          sort_order: Number(editSortOrder) || 1,
        })
        .eq("id", editingCity.id);
      if (error) throw error;
      toast.success(`Updated ${cleanName}`);
      setEditingCity(null);
      notifyServiceCitiesUpdated();
      await loadCities();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update city");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleEnabled = async (city: ServiceCity, nextEnabled: boolean) => {
    setCities((prev) => prev.map((c) => (c.id === city.id ? { ...c, is_enabled: nextEnabled } : c)));
    const { error } = await serviceCitiesDb
      .from("service_cities")
      .update({ is_enabled: nextEnabled })
      .eq("id", city.id);
    if (error) {
      toast.error(error.message || "Failed to update city status");
      void loadCities();
      return;
    }
    notifyServiceCitiesUpdated();
    toast.success(`${city.name} ${nextEnabled ? "enabled" : "temporarily disabled"}`);
  };

  const handleDeleteCity = async (city: ServiceCity) => {
    if (!confirm(`Remove "${city.name}" from service cities?`)) return;
    const { error } = await serviceCitiesDb.from("service_cities").delete().eq("id", city.id);
    if (error) {
      toast.error(error.message || "Failed to delete city");
      return;
    }
    toast.success(`${city.name} removed`);
    notifyServiceCitiesUpdated();
    void loadCities();
  };

  const handleSavePickerConfig = async () => {
    setSavingConfig(true);
    try {
      const res = await saveCityPickerConfig(pickerConfig);
      setConfigColumnMissing(res.columnMissing);
      if (res.savedToDb) {
        toast.success("City Selection modal style saved!");
      } else {
        toast.info("Saved locally — run the SQL migration below so all visitors see this style.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save modal style");
    } finally {
      setSavingConfig(false);
    }
  };

  const previewCities = cities.filter((c) => c.is_enabled);
  const previewList =
    previewCities.length > 0
      ? previewCities
      : [
          { slug: "hyderabad", name: "Hyderabad", tagline: "City of Pearls", image_url: null },
          { slug: "bangalore", name: "Bangalore", tagline: "Garden City", image_url: null },
        ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <MapPin className="h-6 w-6 text-[#005445]" /> Service Cities
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage cities, customize each city&apos;s photo, and choose the City Selection pop-up layout and style.
        </p>
      </div>

      {/* ── 1. City Selection Modal Style & Appearance ─────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Palette className="h-4 w-4 text-[#005445]" />
            City Selection Modal Style &amp; Layout
          </CardTitle>
          <CardDescription>
            Customize how the city picker pop-up appears to visitors on desktop and mobile.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {configColumnMissing && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Database Column Pending</AlertTitle>
              <AlertDescription className="space-y-2 text-xs">
                <p>
                  Run this SQL once in Supabase SQL Editor to persist City Selection modal styles for all visitors:
                </p>
                <pre className="bg-muted text-foreground rounded-md p-2.5 overflow-x-auto font-mono text-[11px]">
                  {MIGRATION_SQL}
                </pre>
              </AlertDescription>
            </Alert>
          )}

          {configLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left: Controls */}
              <div className="xl:col-span-7 space-y-4">
                {/* Style Selector */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Option Button / Card Style</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {STYLE_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = pickerConfig.style === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setPickerConfig((p) => ({ ...p, style: opt.value }))}
                          className={`p-2.5 rounded-xl border text-left transition-all ${
                            active
                              ? "border-[#005445] bg-[#005445]/10 ring-1 ring-[#005445]"
                              : "border-border hover:bg-muted/50"
                          }`}
                        >
                          <Icon className={`h-4 w-4 mb-1.5 ${active ? "text-[#005445]" : "text-muted-foreground"}`} />
                          <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5 leading-snug">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Size, Columns, Backdrop */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Modal Size</Label>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-muted">
                      {(["compact", "medium", "large"] as CityPickerSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setPickerConfig((p) => ({ ...p, size: sz }))}
                          className={`py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                            pickerConfig.size === sz
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Layout Columns</Label>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted">
                      {([2, 1] as const).map((cols) => (
                        <button
                          key={cols}
                          type="button"
                          onClick={() => setPickerConfig((p) => ({ ...p, columns: cols }))}
                          className={`py-1 rounded-md text-xs font-medium transition-colors ${
                            pickerConfig.columns === cols
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {cols} Col{cols > 1 ? "s" : ""}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Backdrop Dimming</Label>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-muted">
                      {(["light", "medium", "dark"] as CityPickerOverlay[]).map((ov) => (
                        <button
                          key={ov}
                          type="button"
                          onClick={() => setPickerConfig((p) => ({ ...p, overlayOpacity: ov }))}
                          className={`py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                            pickerConfig.overlayOpacity === ov
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {ov}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Heading & Subtitle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Modal Heading</Label>
                    <Input
                      value={pickerConfig.title}
                      onChange={(e) => setPickerConfig((p) => ({ ...p, title: e.target.value }))}
                      placeholder="Select your city"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">Modal Subtitle</Label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-muted-foreground">Show</span>
                        <Switch
                          checked={pickerConfig.showSubtitle}
                          onCheckedChange={(v) =>
                            setPickerConfig((p) => ({ ...p, showSubtitle: v }))
                          }
                          aria-label="Show modal subtitle"
                        />
                      </div>
                    </div>
                    <Input
                      value={pickerConfig.subtitle}
                      disabled={!pickerConfig.showSubtitle}
                      onChange={(e) => setPickerConfig((p) => ({ ...p, subtitle: e.target.value }))}
                      placeholder="Personalize cabs & stays"
                    />
                  </div>
                </div>

                {pickerConfig.showSubtitle && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Subtitle Text Size</Label>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-muted">
                        {(
                          [
                            { id: "xs", label: "S" },
                            { id: "sm", label: "M" },
                            { id: "md", label: "L" },
                          ] as const
                        ).map((sz) => (
                          <button
                            key={sz.id}
                            type="button"
                            onClick={() =>
                              setPickerConfig((p) => ({
                                ...p,
                                subtitleSize: sz.id as CityPickerSubtitleSize,
                              }))
                            }
                            className={`py-1 rounded-md text-xs font-semibold transition-colors ${
                              pickerConfig.subtitleSize === sz.id
                                ? "bg-background text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {sz.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold">Subtitle Color</Label>
                        {pickerConfig.subtitleColor && (
                          <button
                            type="button"
                            onClick={() => setPickerConfig((p) => ({ ...p, subtitleColor: "" }))}
                            className="text-[11px] text-muted-foreground hover:text-foreground underline"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={pickerConfig.subtitleColor || "#64748b"}
                          onChange={(e) =>
                            setPickerConfig((p) => ({ ...p, subtitleColor: e.target.value }))
                          }
                          aria-label="Subtitle text color"
                          className="h-9 w-11 rounded-md border border-border bg-background p-0.5 cursor-pointer shrink-0"
                        />
                        <div className="flex items-center gap-1.5">
                          {[
                            { hex: "", label: "Default Muted" },
                            { hex: "#005445", label: "Emerald" },
                            { hex: "#0F172A", label: "Dark Slate" },
                            { hex: "#64748B", label: "Muted Gray" },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              title={preset.label}
                              onClick={() =>
                                setPickerConfig((p) => ({ ...p, subtitleColor: preset.hex }))
                              }
                              style={{ backgroundColor: preset.hex || "#94A3B8" }}
                              className={`h-6 w-6 rounded-full border transition-transform ${
                                pickerConfig.subtitleColor.toUpperCase() === preset.hex
                                  ? "border-[#005445] ring-2 ring-[#005445] scale-110"
                                  : "border-border"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* City Button Text Size, Color & Card Labels */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Button Text Size</Label>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-muted">
                      {(
                        [
                          { id: "sm", label: "S" },
                          { id: "md", label: "M" },
                          { id: "lg", label: "L" },
                          { id: "xl", label: "XL" },
                        ] as const
                      ).map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() =>
                            setPickerConfig((p) => ({ ...p, textSize: sz.id as CityPickerTextSize }))
                          }
                          className={`py-1 rounded-md text-xs font-semibold transition-colors ${
                            pickerConfig.textSize === sz.id
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Button Text Color</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={pickerConfig.textColor}
                        onChange={(e) =>
                          setPickerConfig((p) => ({ ...p, textColor: e.target.value }))
                        }
                        aria-label="Button text color"
                        className="h-9 w-11 rounded-md border border-border bg-background p-0.5 cursor-pointer shrink-0"
                      />
                      <div className="flex items-center gap-1.5">
                        {[
                          { hex: "#FFFFFF", label: "White" },
                          { hex: "#E5F76D", label: "Lime" },
                          { hex: "#FEF9C3", label: "Cream" },
                          { hex: "#005445", label: "Emerald" },
                        ].map((preset) => (
                          <button
                            key={preset.hex}
                            type="button"
                            title={preset.label}
                            onClick={() =>
                              setPickerConfig((p) => ({ ...p, textColor: preset.hex }))
                            }
                            style={{ backgroundColor: preset.hex }}
                            className={`h-6 w-6 rounded-full border transition-transform ${
                              pickerConfig.textColor.toUpperCase() === preset.hex
                                ? "border-[#005445] ring-2 ring-[#005445] scale-110"
                                : "border-border"
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {pickerConfig.style === "card" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold">Card Action Text</Label>
                      <Input
                        value={pickerConfig.selectButtonText}
                        onChange={(e) =>
                          setPickerConfig((p) => ({ ...p, selectButtonText: e.target.value }))
                        }
                        placeholder="Select"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold">Card Selected Text</Label>
                      <Input
                        value={pickerConfig.selectedButtonText}
                        onChange={(e) =>
                          setPickerConfig((p) => ({ ...p, selectedButtonText: e.target.value }))
                        }
                        placeholder="Selected"
                      />
                    </div>
                  </div>
                )}

                {/* Visibility Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-border">
                    <Label className="text-xs font-medium">Show Images</Label>
                    <Switch
                      checked={pickerConfig.showImages}
                      onCheckedChange={(v) => setPickerConfig((p) => ({ ...p, showImages: v }))}
                    />
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-border">
                    <Label className="text-xs font-medium">Show Tagline</Label>
                    <Switch
                      checked={pickerConfig.showTagline}
                      onCheckedChange={(v) => setPickerConfig((p) => ({ ...p, showTagline: v }))}
                    />
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-border">
                    <Label className="text-xs font-medium">Close (X) Button</Label>
                    <Switch
                      checked={pickerConfig.showCloseButton}
                      onCheckedChange={(v) => setPickerConfig((p) => ({ ...p, showCloseButton: v }))}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    disabled={savingConfig}
                    onClick={handleSavePickerConfig}
                    className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                  >
                    {savingConfig ? (
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4 mr-1.5" />
                    )}
                    Save Modal Style
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setPickerConfig(DEFAULT_CITY_PICKER_CONFIG)}
                  >
                    <RotateCcw className="h-4 w-4 mr-1.5" />
                    Reset Defaults
                  </Button>
                </div>
              </div>

              {/* Right: Live Interactive Preview */}
              <div className="xl:col-span-5 space-y-2">
                <Label className="text-xs font-semibold">Live Modal Preview</Label>
                <div className="rounded-2xl border border-dashed border-border p-4 sm:p-6 bg-gradient-to-br from-emerald-950/10 via-muted/40 to-lime-500/10 flex items-center justify-center min-h-[240px]">
                  <CityPickerCard
                    cities={previewList}
                    selected={previewSelected}
                    config={pickerConfig}
                    onSelect={(slugVal) => setPreviewSelected(slugVal)}
                    onClose={() => toast.info("Close button clicked in preview")}
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── 2. Add New City ────────────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add New City</CardTitle>
          <CardDescription>
            New cities appear immediately in the city picker when enabled. Upload a photo or paste an image URL.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddCity} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="space-y-1">
              <Label className="text-xs">City Name *</Label>
              <Input
                value={name}
                placeholder="e.g. Chennai"
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slug) setSlug(slugifyTitle(e.target.value));
                }}
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Slug</Label>
              <Input
                value={slug}
                placeholder="chennai"
                onChange={(e) => setSlug(slugifyTitle(e.target.value))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tagline</Label>
              <Input
                value={tagline}
                placeholder="Gateway to South"
                onChange={(e) => setTagline(e.target.value)}
              />
            </div>
            <div className="space-y-1 lg:col-span-2">
              <Label className="text-xs">City Image (URL or Upload)</Label>
              <div className="flex gap-2">
                <Input
                  value={imageUrl}
                  placeholder="https://... or upload"
                  onChange={(e) => setImageUrl(e.target.value)}
                />
                <input
                  ref={addFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void handleImageUpload(file, setImageUrl, setUploadingAddImg);
                    }
                    e.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={uploadingAddImg}
                  onClick={() => addFileRef.current?.click()}
                  title="Upload city image"
                >
                  {uploadingAddImg ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
            <Button type="submit" disabled={saving || uploadingAddImg} className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90">
              {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Plus className="h-4 w-4 mr-1.5" />}
              Add City
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* ── 3. Configured Cities Table ─────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configured Cities ({cities.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : cities.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">No cities configured yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Image</TableHead>
                  <TableHead>City</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>Tagline</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Active Toggle</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cities.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <img
                        src={resolveCityImage(c)}
                        alt={c.name}
                        className="w-14 h-10 rounded-lg object-cover border border-border"
                      />
                    </TableCell>
                    <TableCell className="font-semibold">{c.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{c.slug}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{c.tagline || "—"}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          c.is_enabled
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : "bg-amber-100 text-amber-800 border-amber-300"
                        }
                      >
                        {c.is_enabled ? "Enabled" : "Disabled"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={c.is_enabled}
                          onCheckedChange={(chk) => handleToggleEnabled(c, chk)}
                          aria-label={`Toggle ${c.name}`}
                        />
                        <span className="text-xs text-muted-foreground">
                          {c.is_enabled ? "Live" : "Paused"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => openEditDialog(c)}
                          aria-label={`Edit ${c.name}`}
                          title="Edit city & image"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => handleDeleteCity(c)}
                          aria-label={`Delete ${c.name}`}
                          title="Delete city"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ── Edit City & Image Dialog ───────────────────────────────────────── */}
      <Dialog open={Boolean(editingCity)} onOpenChange={(open) => !open && setEditingCity(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Service City</DialogTitle>
            <DialogDescription>
              Customize the city display name, tagline, order, and background image.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEditCity} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Button Text / City Name *</Label>
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sort Order</Label>
                <Input
                  type="number"
                  min={1}
                  value={editSortOrder}
                  onChange={(e) => setEditSortOrder(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Tagline</Label>
              <Input
                value={editTagline}
                onChange={(e) => setEditTagline(e.target.value)}
                placeholder="e.g. City of Pearls"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs">City Background Image</Label>
              {editingCity && (
                <div className="relative h-28 w-full rounded-xl overflow-hidden border border-border">
                  <img
                    src={
                      editImageUrl.trim() ||
                      resolveCityImage({ slug: editingCity.slug, image_url: null })
                    }
                    alt={editName || editingCity.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                    <span className="text-sm font-bold text-white drop-shadow">
                      {editName || editingCity.name}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <Input
                  value={editImageUrl}
                  onChange={(e) => setEditImageUrl(e.target.value)}
                  placeholder="Paste custom image URL or upload"
                />
                <input
                  ref={editFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void handleImageUpload(file, setEditImageUrl, setUploadingEditImg);
                    }
                    e.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploadingEditImg}
                  onClick={() => editFileRef.current?.click()}
                >
                  {uploadingEditImg ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  ) : (
                    <Upload className="h-4 w-4 mr-1.5" />
                  )}
                  Upload
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Uploaded images are auto-compressed to WebP (max 480px, ≤60 KB) for instant pop-up loading.
              </p>
              {editImageUrl && (
                <button
                  type="button"
                  onClick={() => setEditImageUrl("")}
                  className="text-[11px] text-muted-foreground hover:text-foreground underline"
                >
                  Clear custom URL (use built-in default image)
                </button>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingCity(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingEdit || uploadingEditImg}
                className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
              >
                {savingEdit ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
                Save City
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
