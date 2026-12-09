import { useEffect, useState } from "react";
import {
  AlertCircle,
  Car,
  Clock,
  Compass,
  ImagePlus,
  Pencil,
  Plane,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Sliders,
  Trash2,
  Upload,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import CabFareSettingsCard from "@/components/admin/CabFareSettingsCard";
import OutstationRoutesManager from "@/components/admin/OutstationRoutesManager";
import type { OutstationCabCategory } from "@/lib/olaMaps";
import {
  CabFleetConfig,
  CabModelItem,
  DEFAULT_CAB_FLEET_CONFIG,
  fetchCabFleetConfig,
  saveCabFleetConfig,
} from "@/lib/cabFleetConfig";
import { convertCarFileToTransparentPng } from "@/lib/transparentCarImage";
import sedanImg from "@/assets/sedan.png";

const CATEGORIES: OutstationCabCategory[] = [
  "Sedan",
  "MUV",
  "SUV",
  "Tempo Traveller",
  "Urbania",
];

const EMPTY_MODEL: CabModelItem = {
  id: "",
  category: "Sedan",
  name: "",
  tagline: "",
  seats: 4,
  luggage: 2,
  ac: true,
  imageUrl: sedanImg,
  colorVariants: ["#f8fafc", "#94a3b8", "#18181b"],
  active: true,
  showInShowcase: true,
  showInCalculator: true,
};

const QUICK_CAR_COLORS = [
  { label: "Pearl White", hex: "#f8fafc" },
  { label: "Silver", hex: "#94a3b8" },
  { label: "Slate Grey", hex: "#475569" },
  { label: "Obsidian Black", hex: "#18181b" },
  { label: "Midnight Blue", hex: "#1e3a8a" },
  { label: "Burgundy", hex: "#7f1d1d" },
  { label: "Bronze", hex: "#78350f" },
];

export default function AdminCabManagement() {
  const { toast } = useToast();
  const [config, setConfig] = useState<CabFleetConfig>(DEFAULT_CAB_FLEET_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [columnMissing, setColumnMissing] = useState(false);

  const [editingModel, setEditingModel] = useState<CabModelItem | null>(null);
  const [isNewModel, setIsNewModel] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [newColorHex, setNewColorHex] = useState("#005445");

  useEffect(() => {
    let active = true;
    fetchCabFleetConfig()
      .then(({ config: loaded, columnMissing: missing }) => {
        if (!active) return;
        setConfig(loaded);
        setColumnMissing(missing);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistConfig = async (next: CabFleetConfig, successMsg = "Cab settings saved") => {
    setSaving(true);
    try {
      const res = await saveCabFleetConfig(next);
      setConfig(next);
      setColumnMissing(res.columnMissing);
      if (res.savedToDb) {
        toast({ title: successMsg, description: "Live on /premium-cabs and fleet showcase." });
      } else {
        toast({
          title: "Saved locally (DB migration pending)",
          description: "Run supabase/migrations/20261209000001_cab_fleet_settings.sql to persist for all visitors.",
          variant: "destructive",
        });
      }
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save cab settings.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleImageFileUpload = async (file: File) => {
    if (!editingModel) return;
    setUploadingImage(true);
    try {
      const transparentFile = await convertCarFileToTransparentPng(file);
      const ext = transparentFile.name.split(".").pop()?.toLowerCase() || "png";
      const filePath = `cab-models/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("listing-images")
        .upload(filePath, transparentFile, { upsert: true, contentType: transparentFile.type });

      if (!uploadError) {
        const { data: pub } = supabase.storage.from("listing-images").getPublicUrl(filePath);
        if (pub?.publicUrl) {
          setEditingModel((prev) => (prev ? { ...prev, imageUrl: pub.publicUrl } : prev));
          toast({ title: "Transparent PNG uploaded", description: "Click Save Model to apply." });
          return;
        }
      }

      // Fallback to transparent PNG Data URL if bucket upload isn't permitted
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setEditingModel((prev) => (prev ? { ...prev, imageUrl: reader.result as string } : prev));
          toast({ title: "Transparent PNG loaded", description: "Click Save Model to apply." });
        }
      };
      reader.readAsDataURL(transparentFile);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveModelDialog = () => {
    if (!editingModel || !editingModel.name.trim()) {
      toast({ title: "Model name required", variant: "destructive" });
      return;
    }
    const cleanModel: CabModelItem = {
      ...editingModel,
      id: editingModel.id || `cab-${Date.now()}`,
      name: editingModel.name.trim(),
      tagline: editingModel.tagline.trim(),
    };
    const nextModels = isNewModel
      ? [...config.models, cleanModel]
      : config.models.map((m) => (m.id === cleanModel.id ? cleanModel : m));

    const next = { ...config, models: nextModels };
    setEditingModel(null);
    void persistConfig(next, isNewModel ? `Added ${cleanModel.name}` : `Updated ${cleanModel.name}`);
  };

  const handleDeleteModel = (id: string) => {
    if (config.models.length <= 1) {
      toast({ title: "At least one cab model is required", variant: "destructive" });
      return;
    }
    const next = { ...config, models: config.models.filter((m) => m.id !== id) };
    void persistConfig(next, "Cab model removed");
  };

  const handleResetDefaults = () => {
    void persistConfig(DEFAULT_CAB_FLEET_CONFIG, "Reset cab models & booking settings to defaults");
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 rounded bg-muted animate-pulse" />
        <div className="h-96 rounded-xl bg-muted animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <Car className="h-6 w-6 text-[#005445]" />
            Cab Studio &amp; Fleet Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage cab models, upload vehicle images, control P2P &amp; package toggles, and configure rates &amp; APIs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleResetDefaults} disabled={saving}>
            <RotateCcw className="h-4 w-4 mr-1.5" />
            Reset Defaults
          </Button>
          <Button
            size="sm"
            onClick={() => persistConfig(config)}
            disabled={saving}
            className="bg-[#005445] hover:bg-[#005445]/90 text-white"
          >
            <Save className="h-4 w-4 mr-1.5" />
            {saving ? "Saving..." : "Save All Changes"}
          </Button>
        </div>
      </div>

      {columnMissing && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Database migration pending</AlertTitle>
          <AlertDescription>
            <code>platform_settings.cab_fleet_settings</code> does not exist yet. Run{" "}
            <code>supabase/migrations/20261209000001_cab_fleet_settings.sql</code> in Supabase SQL Editor to persist
            fleet changes across all visitors.
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="models" className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1 p-1.5 bg-muted/70 rounded-xl w-full justify-start">
          <TabsTrigger value="models" className="gap-1.5 rounded-lg">
            <Car className="h-4 w-4" />
            Cab Models ({config.models.length})
          </TabsTrigger>
          <TabsTrigger value="booking-card" className="gap-1.5 rounded-lg">
            <Sliders className="h-4 w-4" />
            Booking Card
          </TabsTrigger>
          <TabsTrigger value="outstation" className="gap-1.5 rounded-lg">
            <Compass className="h-4 w-4" />
            Outstation
          </TabsTrigger>
          <TabsTrigger value="airport" className="gap-1.5 rounded-lg">
            <Plane className="h-4 w-4" />
            Airport Transfer
          </TabsTrigger>
          <TabsTrigger value="local" className="gap-1.5 rounded-lg">
            <Clock className="h-4 w-4" />
            Local &amp; P2P
          </TabsTrigger>
          <TabsTrigger value="fees-api" className="gap-1.5 rounded-lg">
            <Settings2 className="h-4 w-4" />
            Fees, Slider &amp; API
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Cab Models & Images */}
        <TabsContent value="models" className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Add new cabs, edit vehicle images, or toggle visibility in the booking card and fleet slider.
            </p>
            <Button
              size="sm"
              className="bg-[#005445] hover:bg-[#005445]/90 text-white"
              onClick={() => {
                setIsNewModel(true);
                setEditingModel({ ...EMPTY_MODEL, id: `cab-${Date.now()}` });
              }}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Add Cab Model
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {config.models.map((model) => (
              <Card key={model.id} className={!model.active ? "opacity-65" : ""}>
                <CardContent className="p-4 space-y-3">
                  <div className="relative h-36 rounded-xl bg-gradient-to-b from-white to-slate-100 border flex items-center justify-center p-3 overflow-hidden">
                    <Badge className="absolute top-2 left-2 bg-[#005445] text-[#E5F76D]">
                      {model.category}
                    </Badge>
                    <Badge
                      variant={model.active ? "default" : "secondary"}
                      className="absolute top-2 right-2"
                    >
                      {model.active ? "Active" : "Hidden"}
                    </Badge>
                    <img
                      src={model.imageUrl}
                      alt={model.name}
                      className="max-h-28 w-auto object-contain"
                    />
                  </div>

                  <div>
                    <h3 className="font-bold text-base leading-tight">{model.name}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {model.tagline || "Chauffeur driven"} · {model.seats} Seats · {model.luggage} Bags
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {model.showInCalculator && <Badge variant="outline">Booking Card</Badge>}
                    {model.showInShowcase && <Badge variant="outline">Fleet Slider</Badge>}
                    {model.ac && <Badge variant="outline">AC</Badge>}
                    {model.colorVariants && model.colorVariants.length > 0 && (
                      <div className="flex items-center gap-1 ml-auto" title="Available color variants">
                        {model.colorVariants.map((hex, i) => (
                          <span
                            key={`${model.id}-c-${i}`}
                            className="h-3 w-3 rounded-full border border-black/20 dark:border-white/25 shrink-0"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setIsNewModel(false);
                        setEditingModel({ ...model });
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1.5" />
                      Edit Model &amp; Image
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => handleDeleteModel(model.id)}
                      aria-label={`Delete ${model.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 2: Booking Card & P2P Controls */}
        <TabsContent value="booking-card" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Service &amp; Package Toggles</CardTitle>
              <CardDescription>
                Control which cab booking options appear on /premium-cabs. P2P is disabled by default.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  key: "enableP2P" as const,
                  title: "Enable P2P (Point-to-Point) Booking",
                  desc: "Show Point-to-Point city drop option in the booking search card.",
                },
                {
                  key: "enableAirportTransfer" as const,
                  title: "Enable Airport Transfer",
                  desc: "Show Airport Pickup & Drop tab with terminal swapper.",
                },
                {
                  key: "enableLocal4h" as const,
                  title: "Enable 4 Hrs / 40 KM Package",
                  desc: "Short city hourly rental package.",
                },
                {
                  key: "enableLocal8h" as const,
                  title: "Enable 8 Hrs / 80 KM Package",
                  desc: "Full-day city hourly rental package.",
                },
                {
                  key: "enableLocal12h" as const,
                  title: "Enable 12 Hrs / 120 KM Package",
                  desc: "Extended full-day city rental package.",
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-xl border p-3.5"
                >
                  <div className="pr-3">
                    <Label className="text-sm font-semibold">{item.title}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
                  </div>
                  <Switch
                    checked={config.bookingCard[item.key]}
                    onCheckedChange={(checked) =>
                      setConfig((prev) => ({
                        ...prev,
                        bookingCard: { ...prev.bookingCard, [item.key]: checked },
                      }))
                    }
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Search Card Heading</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Card Title</Label>
                <Input
                  value={config.bookingCard.cardTitle}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      bookingCard: { ...prev.bookingCard, cardTitle: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Card Subtitle</Label>
                <Input
                  value={config.bookingCard.cardSubtitle}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      bookingCard: { ...prev.bookingCard, cardSubtitle: e.target.value },
                    }))
                  }
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Outstation Rates, Rules & Destination Routes */}
        <TabsContent value="outstation" className="space-y-6">
          <CabFareSettingsCard section="outstation" />
          <OutstationRoutesManager />
        </TabsContent>

        {/* Tab 4: Airport Transfer Rates & Parking */}
        <TabsContent value="airport">
          <CabFareSettingsCard section="airport" />
        </TabsContent>

        {/* Tab 5: Local Hourly & P2P Rates */}
        <TabsContent value="local">
          <CabFareSettingsCard section="local" />
        </TabsContent>

        {/* Tab 6: Platform Fees, Hero Slider & Ola Maps API */}
        <TabsContent value="fees-api" className="space-y-6">
          <CabFareSettingsCard section="fees_api" />
          <CabFareSettingsCard section="slider" />
        </TabsContent>
      </Tabs>

      {/* Add / Edit Cab Model Dialog */}
      <Dialog open={Boolean(editingModel)} onOpenChange={(open) => !open && setEditingModel(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isNewModel ? "Add New Cab Model" : "Edit Cab Model & Image"}</DialogTitle>
            <DialogDescription>
              Configure vehicle category, capacity, and upload or link a transparent/clean car photo.
            </DialogDescription>
          </DialogHeader>

          {editingModel && (
            <div className="space-y-4">
              <div className="rounded-xl border bg-slate-50 p-4 flex flex-col items-center gap-3">
                <img
                  src={editingModel.imageUrl}
                  alt={editingModel.name || "Cab preview"}
                  className="h-28 w-auto object-contain"
                />
                <div className="flex flex-wrap items-center gap-2 w-full">
                  <Label
                    htmlFor="cab-image-upload"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-white text-xs font-semibold cursor-pointer hover:bg-slate-100"
                  >
                    {uploadingImage ? <Upload className="h-3.5 w-3.5 animate-pulse" /> : <ImagePlus className="h-3.5 w-3.5" />}
                    {uploadingImage ? "Uploading..." : "Upload Image"}
                  </Label>
                  <input
                    id="cab-image-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleImageFileUpload(file);
                    }}
                  />
                  <Input
                    value={editingModel.imageUrl}
                    onChange={(e) =>
                      setEditingModel((prev) => (prev ? { ...prev, imageUrl: e.target.value } : prev))
                    }
                    placeholder="Or paste image URL..."
                    className="flex-1 h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Model Name *</Label>
                  <Input
                    value={editingModel.name}
                    onChange={(e) =>
                      setEditingModel((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                    }
                    placeholder="e.g. Toyota Innova Hycross"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Category *</Label>
                  <Select
                    value={editingModel.category}
                    onValueChange={(val) =>
                      setEditingModel((prev) =>
                        prev ? { ...prev, category: val as OutstationCabCategory } : prev
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Subtitle / Tagline</Label>
                <Input
                  value={editingModel.tagline}
                  onChange={(e) =>
                    setEditingModel((prev) => (prev ? { ...prev, tagline: e.target.value } : prev))
                  }
                  placeholder="e.g. Dzire / Etios / Amaze"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Seats</Label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    value={editingModel.seats}
                    onChange={(e) =>
                      setEditingModel((prev) =>
                        prev ? { ...prev, seats: Number(e.target.value) || 4 } : prev
                      )
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Luggage Bags</Label>
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    value={editingModel.luggage}
                    onChange={(e) =>
                      setEditingModel((prev) =>
                        prev ? { ...prev, luggage: Number(e.target.value) || 2 } : prev
                      )
                    }
                  />
                </div>
              </div>

              {/* Color Variants (Non-selectable Display Dots) */}
              <div className="space-y-2 rounded-xl border p-3 bg-muted/20">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Color Variants (Preview Dots)</Label>
                  <span className="text-[11px] text-muted-foreground">
                    {(editingModel.colorVariants || []).length} colors
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 min-h-[28px]">
                  {(editingModel.colorVariants || []).map((hex, idx) => (
                    <button
                      key={`${hex}-${idx}`}
                      type="button"
                      onClick={() =>
                        setEditingModel((prev) =>
                          prev
                            ? {
                                ...prev,
                                colorVariants: (prev.colorVariants || []).filter((_, i) => i !== idx),
                              }
                            : prev
                        )
                      }
                      title={`Remove ${hex}`}
                      className="group relative h-6 w-6 rounded-full border border-black/25 shadow-sm transition-transform hover:scale-110"
                      style={{ backgroundColor: hex }}
                    >
                      <span className="absolute -top-1 -right-1 hidden group-hover:flex h-3.5 w-3.5 items-center justify-center rounded-full bg-destructive text-white text-[9px] font-bold">
                        ×
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="color"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className="h-8 w-9 cursor-pointer rounded border bg-transparent p-0.5"
                    aria-label="Pick car color variant"
                  />
                  <Input
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className="h-8 w-24 font-mono text-xs uppercase"
                    maxLength={7}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      const clean = newColorHex.trim();
                      if (!/^#[0-9a-fA-F]{6}$/.test(clean)) return;
                      setEditingModel((prev) =>
                        prev
                          ? {
                              ...prev,
                              colorVariants: Array.from(new Set([...(prev.colorVariants || []), clean])),
                            }
                          : prev
                      );
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-muted-foreground mr-1">Quick add:</span>
                  {QUICK_CAR_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={`Add ${c.label}`}
                      onClick={() =>
                        setEditingModel((prev) =>
                          prev
                            ? {
                                ...prev,
                                colorVariants: Array.from(new Set([...(prev.colorVariants || []), c.hex])),
                              }
                            : prev
                        )
                      }
                      className="h-4 w-4 rounded-full border border-black/25 hover:scale-110 transition-transform"
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                {[
                  { key: "active" as const, label: "Active" },
                  { key: "ac" as const, label: "AC Equipped" },
                  { key: "showInCalculator" as const, label: "Show in Booking Card" },
                  { key: "showInShowcase" as const, label: "Show in Fleet Slider" },
                ].map((toggle) => (
                  <div key={toggle.key} className="flex items-center justify-between rounded-lg border p-2.5">
                    <Label className="text-xs font-medium">{toggle.label}</Label>
                    <Switch
                      checked={editingModel[toggle.key]}
                      onCheckedChange={(checked) =>
                        setEditingModel((prev) => (prev ? { ...prev, [toggle.key]: checked } : prev))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingModel(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveModelDialog}
              className="bg-[#005445] hover:bg-[#005445]/90 text-white"
            >
              Save Model
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
