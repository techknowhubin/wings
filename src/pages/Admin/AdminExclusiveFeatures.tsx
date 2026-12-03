import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Smartphone,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Link as LinkIcon,
  Image as ImageIcon,
  Check,
  Loader2,
  Save,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Pipette,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { uploadImage } from "@/lib/r2-upload";
import {
  AdaptiveCtaColors,
  CAROUSEL_RATIO_OPTIONS,
  CarouselAspectRatio,
  DEFAULT_EXCLUSIVE_FEATURES,
  ExclusiveFeaturesConfig,
  MobileCarouselSlide,
  XPLORWING_THEME_COLORS,
  detectClosestInstagramRatio,
  extractDominantColor,
  fetchExclusiveFeatures,
  getAspectClass,
  getContrastTextColor,
  optimizeExistingImageUrl,
  parseFormattedText,
  saveMobileCarousel,
  wrapSelectionBold,
} from "@/lib/exclusiveFeatures";

function readImageDimensions(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export default function AdminExclusiveFeatures() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [config, setConfig] = useState<ExclusiveFeaturesConfig>(DEFAULT_EXCLUSIVE_FEATURES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [columnMissing, setColumnMissing] = useState(false);
  const [autoMatchRatio, setAutoMatchRatio] = useState(true);
  const [newImageUrl, setNewImageUrl] = useState("");
  const [feedButtonLabel, setFeedButtonLabel] = useState("Explore Xplorwing Feed");
  const [previewIdx, setPreviewIdx] = useState(0);
  const [previewColors, setPreviewColors] = useState<AdaptiveCtaColors>({
    bgColor: "#065f46",
    textColor: "#ffffff",
  });

  useEffect(() => {
    fetchExclusiveFeatures()
      .then(({ config: loaded, columnMissing: missing }) => {
        setConfig(loaded);
        setFeedButtonLabel(loaded.xplorwingFeed.buttonLabel || "Explore Xplorwing Feed");
        setColumnMissing(missing);
      })
      .finally(() => setLoading(false));
  }, []);

  const mc = config.mobileCarousel;
  const aspectClass = getAspectClass(mc.aspectRatio);
  const activePreviewSlide = mc.slides[previewIdx];

  useEffect(() => {
    if (!activePreviewSlide?.imageUrl || !activePreviewSlide?.linkUrl) return;
    if (activePreviewSlide.buttonColor?.trim()) {
      const hex = activePreviewSlide.buttonColor.trim();
      setPreviewColors({
        bgColor: hex,
        textColor: getContrastTextColor(hex),
      });
      return;
    }
    let cancelled = false;
    extractDominantColor(activePreviewSlide.imageUrl).then((colors) => {
      if (!cancelled) setPreviewColors(colors);
    });
    return () => {
      cancelled = true;
    };
  }, [activePreviewSlide?.imageUrl, activePreviewSlide?.linkUrl, activePreviewSlide?.buttonColor]);

  const updateCarousel = (partial: Partial<typeof mc>) => {
    setConfig((prev) => ({
      ...prev,
      mobileCarousel: { ...prev.mobileCarousel, ...partial },
    }));
  };

  const addSlideWithOptionalRatioMatch = async (imageUrl: string) => {
    const slide: MobileCarouselSlide = {
      id: crypto.randomUUID(),
      imageUrl,
      caption: "",
      linkUrl: "",
    };

    let matchedRatio: CarouselAspectRatio | null = null;
    if (autoMatchRatio) {
      const dims = await readImageDimensions(imageUrl);
      if (dims) {
        matchedRatio = detectClosestInstagramRatio(dims.width, dims.height);
      }
    }

    setConfig((prev) => ({
      ...prev,
      mobileCarousel: {
        ...prev.mobileCarousel,
        enabled: prev.mobileCarousel.slides.length === 0 ? true : prev.mobileCarousel.enabled,
        aspectRatio: matchedRatio ?? prev.mobileCarousel.aspectRatio,
        slides: [...prev.mobileCarousel.slides, slide],
      },
    }));

    if (matchedRatio && matchedRatio !== mc.aspectRatio) {
      toast({
        title: `Matched carousel ratio to ${matchedRatio}`,
        description: "All slides in this carousel now use the same uniform size.",
      });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setUploading(true);
    try {
      for (const file of files) {
        const { publicUrl } = await uploadImage(file, "exclusive-features");
        await addSlideWithOptionalRatioMatch(publicUrl);
      }
      toast({
        title: files.length === 1 ? "Slide uploaded" : `${files.length} slides uploaded`,
        description: "Remember to click Save Changes to publish to mobile.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: err?.message || "Could not upload image.",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAddUrl = async () => {
    const url = newImageUrl.trim();
    if (!url) return;
    await addSlideWithOptionalRatioMatch(url);
    setNewImageUrl("");
  };

  const updateSlide = (id: string, patch: Partial<MobileCarouselSlide>) => {
    updateCarousel({
      slides: mc.slides.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const moveSlide = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= mc.slides.length) return;
    const next = [...mc.slides];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    updateCarousel({ slides: next });
  };

  const removeSlide = (id: string) => {
    const next = mc.slides.filter((s) => s.id !== id);
    updateCarousel({ slides: next });
    if (previewIdx >= next.length) setPreviewIdx(Math.max(0, next.length - 1));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { savedToDb, columnMissing: missing } = await saveMobileCarousel(
        config.mobileCarousel,
        feedButtonLabel
      );
      setColumnMissing(missing);
      if (savedToDb) {
        toast({
          title: "Featured Carousel saved",
          description: "Mobile homepage carousel configuration is live.",
        });
      } else {
        toast({
          title: "Saved locally (DB migration pending)",
          description: "Run the SQL migration shown above so all mobile visitors see these slides.",
        });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Save failed",
        description: err?.message || "Could not save configuration.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <ImageIcon className="h-5 w-5 text-emerald-700" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Featured Carousel</h1>
            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50">
              <Smartphone className="h-3 w-3 mr-1" /> Mobile Only
            </Badge>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Exclusive Features module — configure the Instagram-style homepage carousel for mobile devices.
          </p>
        </div>

        <Button onClick={handleSave} disabled={saving || loading} className="bg-[#005445] hover:bg-[#005445]/90 text-white gap-2">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Changes
        </Button>
      </div>

      {columnMissing && (
        <Card className="border-amber-300 bg-amber-50/70">
          <CardContent className="pt-4 flex items-start gap-3 text-sm text-amber-900">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div className="space-y-1.5">
              <p className="font-semibold">Database column setup needed for live sync</p>
              <p className="text-xs text-amber-800">
                Run <code className="bg-amber-100 px-1.5 py-0.5 rounded">supabase/migrations/20261203000004_exclusive_features.sql</code> in Supabase SQL Editor so mobile visitors across all devices receive your carousel settings:
              </p>
              <pre className="text-[11px] bg-white/90 border border-amber-200 rounded-md p-2 overflow-x-auto">
{`ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS exclusive_features jsonb NOT NULL DEFAULT '{}'::jsonb;`}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Configuration & Slides */}
        <div className="xl:col-span-7 space-y-6">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base">Instagram-Style Mobile Carousel</CardTitle>
                  <CardDescription>
                    Swipeable story/post slider shown on the homepage only on mobile screens.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="mc-enabled" className="text-xs font-medium text-slate-600">
                    {mc.enabled ? "Active" : "Disabled"}
                  </Label>
                  <Switch
                    id="mc-enabled"
                    checked={mc.enabled}
                    onCheckedChange={(checked) => updateCarousel({ enabled: checked })}
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Uniform Aspect Ratio Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">Uniform Carousel Aspect Ratio</Label>
                  <span className="text-[11px] text-slate-500">Applies equally to all slides</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {CAROUSEL_RATIO_OPTIONS.map((opt) => {
                    const selected = mc.aspectRatio === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateCarousel({ aspectRatio: opt.value })}
                        className={`text-left p-3 rounded-xl border-2 transition-all ${
                          selected
                            ? "border-emerald-700 bg-emerald-50/70 shadow-sm"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900">{opt.value}</span>
                          {selected && <Check className="h-4 w-4 text-emerald-700" />}
                        </div>
                        <p className="text-xs font-medium text-slate-700 mt-0.5">{opt.label.split(" (")[0]}</p>
                        <p className="text-[11px] text-slate-500">{opt.dimensions}</p>
                      </button>
                    );
                  })}
                </div>

                <label className="flex items-center gap-2 pt-1 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoMatchRatio}
                    onChange={(e) => setAutoMatchRatio(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  Auto-match all carousel slides to uploaded image ratio (e.g. 1:1, 4:5, or 3:4)
                </label>
              </div>

              {/* Optional Title & Autoplay */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5">
                  <Label htmlFor="mc-title" className="text-xs font-semibold">
                    Section Heading (optional)
                  </Label>
                  <Input
                    id="mc-title"
                    value={mc.title}
                    onChange={(e) => updateCarousel({ title: e.target.value })}
                    placeholder="e.g. Highlights for You"
                  />
                </div>
                <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 self-end">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">Auto-slide</p>
                      <p className="text-[11px] text-slate-500">
                        Advance every {mc.autoPlaySeconds || 4.5}s
                      </p>
                    </div>
                    <Switch
                      checked={mc.autoPlay}
                      onCheckedChange={(checked) => updateCarousel({ autoPlay: checked })}
                    />
                  </div>
                  {mc.autoPlay && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                      <Label htmlFor="mc-interval" className="text-[11px] text-slate-600">
                        Timing (seconds)
                      </Label>
                      <Input
                        id="mc-interval"
                        type="number"
                        min={1.5}
                        max={30}
                        step={0.5}
                        value={mc.autoPlaySeconds ?? 4.5}
                        onChange={(e) =>
                          updateCarousel({
                            autoPlaySeconds: Math.max(1.5, Number(e.target.value) || 4.5),
                          })
                        }
                        className="w-20 h-7 text-xs text-right"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Feed CTA Button Text (links to /feed) */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="mc-feed-btn" className="text-xs font-semibold">
                    Xplorwing Feed Button Text (below carousel)
                  </Label>
                  <span className="text-[11px] text-slate-500 font-mono">Links to /feed</span>
                </div>
                <Input
                  id="mc-feed-btn"
                  value={feedButtonLabel}
                  onChange={(e) => setFeedButtonLabel(e.target.value)}
                  placeholder="Explore Xplorwing Feed"
                />
              </div>
            </CardContent>
          </Card>

          {/* Slides Manager */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Carousel Slides ({mc.slides.length})</CardTitle>
                  <CardDescription>
                    Upload Instagram-ratio images or paste image URLs. All slides render at{" "}
                    <span className="font-semibold text-slate-700">{mc.aspectRatio}</span>.
                  </CardDescription>
                </div>
                <div className="w-full sm:w-auto flex flex-wrap gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  {mc.slides.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={optimizing || uploading}
                      onClick={async () => {
                        setOptimizing(true);
                        try {
                          let count = 0;
                          const nextSlides = await Promise.all(
                            mc.slides.map(async (s) => {
                              const res = await optimizeExistingImageUrl(s.imageUrl);
                              if (res.optimized) count += 1;
                              return { ...s, imageUrl: res.url };
                            })
                          );
                          updateCarousel({ slides: nextSlides });
                          toast({
                            title: count > 0 ? `Compressed ${count} image(s) to WebP` : "Images already optimized",
                            description: count > 0 ? "Click Save Changes to publish the lighter images." : "All slides are already lightweight.",
                          });
                        } finally {
                          setOptimizing(false);
                        }
                      }}
                      className="w-full sm:w-auto h-10 sm:h-9 gap-1.5 text-xs"
                    >
                      {optimizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Compress Existing
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full sm:w-auto h-10 sm:h-9 gap-1.5 border-emerald-700/30 text-emerald-800 hover:bg-emerald-50"
                  >
                    {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    Upload Image(s)
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Add by URL */}
              <div className="flex gap-2">
                <Input
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="Or paste image URL (https://...)"
                  className="min-w-0 flex-1 h-10 sm:h-9"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAddUrl();
                    }
                  }}
                />
                <Button type="button" variant="secondary" onClick={handleAddUrl} disabled={!newImageUrl.trim()} className="shrink-0 h-10 sm:h-9">
                  <Plus className="h-4 w-4 mr-1" /> Add
                </Button>
              </div>

              {mc.slides.length === 0 ? (
                <div className="border-2 border-dashed border-slate-200 rounded-xl py-10 text-center text-sm text-slate-500">
                  No slides yet. Upload an image above to build your mobile Instagram carousel.
                </div>
              ) : (
                <div className="space-y-3">
                  {mc.slides.map((slide, idx) => (
                    <div
                      key={slide.id}
                      className="flex flex-col sm:flex-row gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/50"
                    >
                      {/* Thumbnail + mobile action header */}
                      <div className="flex items-start justify-between gap-3 sm:block">
                        <div className="flex items-center gap-3">
                          <div className={`w-16 sm:w-20 shrink-0 ${aspectClass} rounded-lg overflow-hidden bg-slate-200 border border-slate-200`}>
                            <img
                              src={slide.imageUrl}
                              alt={slide.caption || `Slide ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-700 sm:hidden">Slide #{idx + 1}</span>
                        </div>

                        <div className="flex items-center gap-1 sm:hidden">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9"
                            disabled={idx === 0}
                            onClick={() => moveSlide(idx, -1)}
                            title="Move up"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9"
                            disabled={idx === mc.slides.length - 1}
                            onClick={() => moveSlide(idx, 1)}
                            title="Move down"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-red-500 hover:text-red-600 hover:bg-red-50"
                            onClick={() => removeSlide(slide.id)}
                            title="Delete slide"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="flex-1 space-y-2 min-w-0">
                        <div className="hidden sm:flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700">Slide #{idx + 1}</span>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              disabled={idx === 0}
                              onClick={() => moveSlide(idx, -1)}
                              title="Move up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              disabled={idx === mc.slides.length - 1}
                              onClick={() => moveSlide(idx, 1)}
                              title="Move down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-500 hover:text-red-600 hover:bg-red-50"
                              onClick={() => removeSlide(slide.id)}
                              title="Delete slide"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium text-slate-500">
                              Caption
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                const ta = e.currentTarget
                                  .closest(".space-y-1")
                                  ?.querySelector("textarea") as HTMLTextAreaElement | null;
                                updateSlide(slide.id, {
                                  caption: wrapSelectionBold(ta, slide.caption ?? ""),
                                });
                              }}
                              className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-extrabold text-slate-700"
                              title="Bold selected text"
                            >
                              B
                            </button>
                          </div>
                          <Textarea
                            rows={2}
                            value={slide.caption ?? ""}
                            onChange={(e) => updateSlide(slide.id, { caption: e.target.value })}
                            placeholder="Optional caption (e.g. Weekend Escape in Coorg)"
                            className="text-sm sm:text-xs bg-white resize-y min-h-[56px]"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="relative">
                            <LinkIcon className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <Input
                              value={slide.linkUrl ?? ""}
                              onChange={(e) => updateSlide(slide.id, { linkUrl: e.target.value })}
                              placeholder="Tap link (e.g. /experiences)"
                              className="h-9 sm:h-8 pl-8 text-sm sm:text-xs bg-white"
                            />
                          </div>
                          <Input
                            value={slide.linkLabel ?? ""}
                            onChange={(e) => updateSlide(slide.id, { linkLabel: e.target.value })}
                            placeholder="Button text (default: Learn more)"
                            className="h-9 sm:h-8 text-sm sm:text-xs bg-white"
                          />
                        </div>

                        {/* Button Color Picker: Xplorwing Theme Swatches + Custom Color + Eyedropper */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] font-medium text-slate-500 mr-0.5">Button color:</span>
                          {XPLORWING_THEME_COLORS.map((swatch) => {
                            const active = slide.buttonColor?.toLowerCase() === swatch.hex.toLowerCase();
                            return (
                              <button
                                key={swatch.hex}
                                type="button"
                                title={swatch.name}
                                onClick={() => updateSlide(slide.id, { buttonColor: swatch.hex })}
                                style={{ backgroundColor: swatch.hex }}
                                className={`w-6 h-6 rounded-full border transition-transform ${
                                  active
                                    ? "ring-2 ring-emerald-700 ring-offset-1 scale-110 border-slate-400"
                                    : "border-slate-300 hover:scale-105"
                                }`}
                              />
                            );
                          })}

                          <label
                            title="Pick custom color"
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 cursor-pointer hover:bg-slate-50"
                          >
                            <input
                              type="color"
                              value={slide.buttonColor || "#065f46"}
                              onChange={(e) => updateSlide(slide.id, { buttonColor: e.target.value })}
                              className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                            />
                            <span>Custom</span>
                          </label>

                          {typeof window !== "undefined" && "EyeDropper" in window && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-[11px] gap-1"
                              title="Pick color from image on screen"
                              onClick={async () => {
                                try {
                                  const picker = new (window as any).EyeDropper();
                                  const result = await picker.open();
                                  if (result?.sRGBHex) {
                                    updateSlide(slide.id, { buttonColor: result.sRGBHex });
                                  }
                                } catch {
                                  // User cancelled eyedropper
                                }
                              }}
                            >
                              <Pipette className="w-3 h-3" />
                              Pick
                            </Button>
                          )}

                          {slide.buttonColor && (
                            <button
                              type="button"
                              onClick={() => updateSlide(slide.id, { buttonColor: "" })}
                              className="text-[11px] text-slate-500 hover:text-slate-800 underline ml-1"
                            >
                              Auto
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Live Mobile Frame Preview */}
        <div className="xl:col-span-5 flex flex-col items-center">
          <div className="w-full max-w-[340px] rounded-[2rem] border-[6px] border-slate-900 bg-white shadow-2xl overflow-hidden">
            {/* Phone notch bar */}
            <div className="h-6 bg-slate-900 flex items-center justify-center">
              <div className="w-16 h-1.5 rounded-full bg-slate-700" />
            </div>

            <div className="py-3 bg-white min-h-[420px]">
              <div className="flex items-center justify-between px-3.5 pb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Mobile Home Preview
                </span>
                <Badge variant="outline" className="text-[10px]">
                  {mc.aspectRatio}
                </Badge>
              </div>

              {mc.title && (
                <h3 className="text-sm font-bold text-slate-900 px-3.5 pb-2">{mc.title}</h3>
              )}

              {mc.slides.length === 0 ? (
                <div className={`${aspectClass} w-full border-y border-dashed border-slate-300 bg-slate-100/70 flex flex-col items-center justify-center text-center p-4`}>
                  <ImageIcon className="h-7 w-7 text-slate-400 mb-2" />
                  <p className="text-xs font-medium text-slate-500">
                    Add slides to preview the {mc.aspectRatio} Instagram-style slider
                  </p>
                </div>
              ) : (
                <div>
                  <div className="relative">
                    <div className={`${aspectClass} w-full overflow-hidden bg-slate-200 relative`}>
                      <img
                        src={mc.slides[previewIdx]?.imageUrl}
                        alt={mc.slides[previewIdx]?.caption || "Preview"}
                        className="w-full h-full object-cover"
                      />
                      {mc.slides.length > 1 && (
                        <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-white text-[10px] font-medium">
                          {previewIdx + 1}/{mc.slides.length}
                        </div>
                      )}
                      {previewIdx > 0 && (
                        <button
                          type="button"
                          onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}
                          aria-label="Previous preview slide"
                          className="absolute left-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-sm text-white flex items-center justify-center"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {previewIdx < mc.slides.length - 1 && (
                        <button
                          type="button"
                          onClick={() => setPreviewIdx((i) => Math.min(mc.slides.length - 1, i + 1))}
                          aria-label="Next preview slide"
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-sm text-white flex items-center justify-center"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Instagram-style full-width CTA link bar directly below image */}
                  {mc.slides[previewIdx]?.linkUrl && (
                    <div
                      style={{
                        backgroundColor: previewColors.bgColor,
                        color: previewColors.textColor,
                      }}
                      className="flex items-center justify-between w-full px-3.5 py-2.5 text-[13px] font-semibold transition-colors duration-300"
                    >
                      <span className="truncate">
                        {mc.slides[previewIdx].linkLabel?.trim() || "Learn more"}
                      </span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </div>
                  )}

                  {/* Instagram-style small circular dots */}
                  {mc.slides.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5 py-2.5">
                      {mc.slides.map((s, i) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setPreviewIdx(i)}
                          aria-label={`Preview slide ${i + 1}`}
                          className={`w-1.5 h-1.5 rounded-full transition-colors ${
                            i === previewIdx ? "bg-[#0095F6]" : "bg-slate-300"
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {mc.slides[previewIdx]?.caption && (
                    <p className="px-3.5 pb-2 text-xs text-slate-800 leading-snug whitespace-pre-line">
                      {parseFormattedText(mc.slides[previewIdx].caption!).map((seg, i) =>
                        seg.bold ? <strong key={i} className="font-bold">{seg.text}</strong> : <span key={i}>{seg.text}</span>
                      )}
                    </p>
                  )}

                  {config.xplorwingFeed.enabled && config.xplorwingFeed.posts.some((p) => p.slides.length > 0) && (
                    <div className="px-3.5 py-2.5 flex justify-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#005445] text-[#E5F76D] px-5 py-2 text-xs font-bold shadow-sm">
                        {feedButtonLabel.trim() || "Explore Xplorwing Feed"} <ChevronRight className="h-4 w-4" />
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky mobile save bar */}
      <div className="sm:hidden sticky bottom-3 z-20 pt-2">
        <Button
          onClick={handleSave}
          disabled={saving || loading}
          className="w-full h-11 bg-[#005445] hover:bg-[#005445]/90 text-white shadow-lg gap-2 rounded-xl"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Changes
        </Button>
      </div>
    </div>
  );
}
