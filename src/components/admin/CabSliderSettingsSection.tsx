import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Images,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { uploadImage } from "@/lib/r2-upload";
import {
  CabSliderServiceKey,
  DEFAULT_PREMIUM_CABS_SLIDER,
  PremiumCabSlideItem,
  PremiumCabsSliderConfig,
} from "@/lib/olaMaps";

// Built-in default preview fallbacks when imageUrl is blank
import heroXplorwing from "@/assets/hero-xplorwing.jpg";
import heroOutstationCabs1 from "@/assets/hero-outstation-cabs-1.jpg";
import heroPlaces from "@/assets/hero-places-235345345.jpg";
import airportCabsOriginalImg from "@/assets/airport-cabs.png";
import airportCabsImg from "@/assets/airport-cabs1.png";

const PREVIEW_FALLBACK_BY_ID: Record<string, string> = {
  "slide-airport": airportCabsOriginalImg,
  "slide-outstation": heroOutstationCabs1,
  "slide-local": airportCabsImg,
  "slide-p2p": heroPlaces,
  "slide-exec": heroXplorwing,
};

const PREVIEW_FALLBACK_BY_SERVICE: Record<CabSliderServiceKey, string> = {
  airport: airportCabsOriginalImg,
  outstation: heroOutstationCabs1,
  local: airportCabsImg,
  p2p: heroPlaces,
};

interface CabSliderSettingsSectionProps {
  sliderConfig: PremiumCabsSliderConfig;
  onChange: (next: PremiumCabsSliderConfig) => void;
  onSave: () => Promise<void>;
  saving: boolean;
}

export default function CabSliderSettingsSection({
  sliderConfig,
  onChange,
  onSave,
  saving,
}: CabSliderSettingsSectionProps) {
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const updateField = <K extends keyof PremiumCabsSliderConfig>(
    key: K,
    val: PremiumCabsSliderConfig[K]
  ) => {
    onChange({ ...sliderConfig, [key]: val });
  };

  const updateSlide = (
    idx: number,
    patch: Partial<PremiumCabSlideItem>
  ) => {
    const nextSlides = sliderConfig.slides.map((s, i) =>
      i === idx ? { ...s, ...patch } : s
    );
    updateField("slides", nextSlides);
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sliderConfig.slides.length) return;
    const copy = [...sliderConfig.slides];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    updateField("slides", copy);
  };

  const deleteSlide = (idx: number) => {
    if (sliderConfig.slides.length <= 1) {
      toast.error("At least 1 slide is required for the Premium Cabs slider.");
      return;
    }
    updateField(
      "slides",
      sliderConfig.slides.filter((_, i) => i !== idx)
    );
  };

  const addSlide = () => {
    const newSlide: PremiumCabSlideItem = {
      id: `slide-${Date.now()}`,
      enabled: true,
      service: "outstation",
      pill: "Custom Ride",
      imageUrl: "",
      alt: "Xplorwing Premium Cabs",
      headline: "Xplorwing Chauffeur Rides",
      subline: "Airport · Local · Outstation · P2P",
      description:
        "Seamless chauffeur-driven cab rides with upfront pricing and 24×7 dispatch support.",
      ctaLabel: "",
      ctaLink: "",
    };
    updateField("slides", [...sliderConfig.slides, newSlide]);
  };

  const handleUploadImage = async (idx: number, slideId: string, file: File) => {
    setUploadingId(slideId);
    try {
      const result = await uploadImage(file, "cabs-slider");
      updateSlide(idx, { imageUrl: result.publicUrl });
      toast.success("Slider image uploaded & compressed.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to upload slider image"
      );
    } finally {
      setUploadingId(null);
    }
  };

  const resolvePreviewSrc = (slide: PremiumCabSlideItem) =>
    slide.imageUrl.trim() ||
    PREVIEW_FALLBACK_BY_ID[slide.id] ||
    PREVIEW_FALLBACK_BY_SERVICE[slide.service] ||
    airportCabsOriginalImg;

  return (
    <Card className="p-5 sm:p-6 space-y-5 border-[#005445]/20">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
            <Images className="h-5 w-5 text-[#005445]" />
            Premium Cabs Slider &amp; Buttons Settings
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Upload slider images, edit button/pill labels, link cab modes or custom CTAs, and toggle slideshow behavior on /premium-cabs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange(DEFAULT_PREMIUM_CABS_SLIDER)}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Reset Defaults
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void onSave()}
            disabled={saving}
            className="bg-[#005445] hover:bg-[#004438] text-white"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            ) : (
              <Save className="h-3.5 w-3.5 mr-1.5" />
            )}
            Save Slider Settings
          </Button>
        </div>
      </div>

      {/* Global Slider Toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-2xl bg-muted/40 border border-border">
        <div className="flex items-center justify-between gap-2">
          <div>
            <Label className="text-xs font-semibold">Auto-Play Slideshow</Label>
            <p className="text-[11px] text-muted-foreground">Cycle slides automatically</p>
          </div>
          <Switch
            checked={sliderConfig.autoplay_enabled}
            onCheckedChange={(c) => updateField("autoplay_enabled", c)}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-xs font-semibold">Slide Interval (Seconds)</Label>
          <Input
            type="number"
            min={2}
            max={30}
            step={0.5}
            value={sliderConfig.autoplay_interval_sec}
            onChange={(e) =>
              updateField(
                "autoplay_interval_sec",
                Math.max(2, Number(e.target.value) || 5)
              )
            }
            className="h-8"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div>
            <Label className="text-xs font-semibold">Show Service Pill Buttons</Label>
            <p className="text-[11px] text-muted-foreground">Bottom-left slider pills</p>
          </div>
          <Switch
            checked={sliderConfig.show_service_pills}
            onCheckedChange={(c) => updateField("show_service_pills", c)}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div>
            <Label className="text-xs font-semibold">Show Thumbnail Strip</Label>
            <p className="text-[11px] text-muted-foreground">Bottom-right preview dock</p>
          </div>
          <Switch
            checked={sliderConfig.show_thumbnails}
            onCheckedChange={(c) => updateField("show_thumbnails", c)}
          />
        </div>
      </div>

      {/* Slides Editor */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-foreground">
            Slides ({sliderConfig.slides.length})
          </h4>
          <Button type="button" size="sm" variant="outline" onClick={addSlide}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add Slide
          </Button>
        </div>

        <div className="space-y-4">
          {sliderConfig.slides.map((slide, idx) => (
            <div
              key={slide.id}
              className="rounded-2xl border border-border bg-background p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs font-bold">
                    Slide {idx + 1}
                  </Badge>
                  <span className="text-xs font-semibold text-foreground">
                    {slide.pill || slide.headline || "Untitled"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-1.5 mr-2">
                    <Label className="text-[11px] text-muted-foreground">Visible</Label>
                    <Switch
                      checked={slide.enabled}
                      onCheckedChange={(c) => updateSlide(idx, { enabled: c })}
                    />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={idx === 0}
                    onClick={() => moveSlide(idx, -1)}
                    className="h-8 w-8"
                    title="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={idx === sliderConfig.slides.length - 1}
                    onClick={() => moveSlide(idx, 1)}
                    className="h-8 w-8"
                    title="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => deleteSlide(idx)}
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    title="Delete slide"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4 items-start">
                {/* Preview + Upload */}
                <div className="space-y-2">
                  <div className="relative h-28 w-full rounded-xl overflow-hidden border border-border bg-muted">
                    <img
                      src={resolvePreviewSrc(slide)}
                      alt={slide.alt || slide.pill}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <input
                    ref={(el) => {
                      fileInputsRef.current[slide.id] = el;
                    }}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadImage(idx, slide.id, f);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingId === slide.id}
                    onClick={() => fileInputsRef.current[slide.id]?.click()}
                    className="w-full h-8 text-xs"
                  >
                    {uploadingId === slide.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Upload Slide Image
                  </Button>
                </div>

                {/* Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                    <Label className="text-[11px] font-semibold">
                      Image URL (leave empty to keep default website image)
                    </Label>
                    <Input
                      value={slide.imageUrl}
                      onChange={(e) =>
                        updateSlide(idx, { imageUrl: e.target.value })
                      }
                      placeholder="https://... (auto-filled when you upload above)"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold">
                      Pill / Button Text *
                    </Label>
                    <Input
                      value={slide.pill}
                      onChange={(e) => updateSlide(idx, { pill: e.target.value })}
                      placeholder="e.g. Airport Cabs"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold">
                      Linked Cab Service
                    </Label>
                    <select
                      value={slide.service}
                      onChange={(e) =>
                        updateSlide(idx, {
                          service: e.target.value as CabSliderServiceKey,
                        })
                      }
                      className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs font-medium"
                    >
                      <option value="airport">Airport</option>
                      <option value="outstation">Outstation</option>
                      <option value="local">Local Hourly</option>
                      <option value="p2p">P2P</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold">Alt Text</Label>
                    <Input
                      value={slide.alt}
                      onChange={(e) => updateSlide(idx, { alt: e.target.value })}
                      placeholder="Image alt description"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold">
                      Optional Action CTA Label
                    </Label>
                    <Input
                      value={slide.ctaLabel ?? ""}
                      onChange={(e) =>
                        updateSlide(idx, { ctaLabel: e.target.value })
                      }
                      placeholder="e.g. Explore Routes"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-[11px] font-semibold">
                      Optional Action Link / Section ID
                    </Label>
                    <Input
                      value={slide.ctaLink ?? ""}
                      onChange={(e) =>
                        updateSlide(idx, { ctaLink: e.target.value })
                      }
                      placeholder="e.g. #outstation-fares or /packages (leave blank to switch cab tab)"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2 lg:col-span-1">
                    <Label className="text-[11px] font-semibold">Headline</Label>
                    <Input
                      value={slide.headline}
                      onChange={(e) =>
                        updateSlide(idx, { headline: e.target.value })
                      }
                      placeholder="Main heading below slide"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-[11px] font-semibold">Subline</Label>
                    <Input
                      value={slide.subline}
                      onChange={(e) =>
                        updateSlide(idx, { subline: e.target.value })
                      }
                      placeholder="Coverage cities or key highlights"
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                    <Label className="text-[11px] font-semibold">Description</Label>
                    <Input
                      value={slide.description}
                      onChange={(e) =>
                        updateSlide(idx, { description: e.target.value })
                      }
                      placeholder="Short paragraph displayed below headline"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
