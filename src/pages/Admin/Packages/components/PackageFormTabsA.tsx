import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Star,
  Upload,
  Loader2,
  ClipboardPaste,
  Check,
  X as XIcon,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { uploadImage, uploadDocument } from "@/lib/r2-upload";
import {
  DIFFICULTY_LEVELS,
  FACT_ICON_OPTIONS,
  INCLUSION_ICON_OPTIONS,
  PACKAGE_CATEGORIES,
  parseItineraryPaste,
  slugifyTitle,
} from "@/lib/package-helpers";
import { PackageFormState } from "./PackageFormTypes";
import { PackageDayTimelineItem } from "@/types/tour-packages";
import { TimePickerPopover } from "@/components/ui/time-picker";

interface TabProps {
  state: PackageFormState;
  setState: React.Dispatch<React.SetStateAction<PackageFormState>>;
}

// ─── 1. BASICS TAB ────────────────────────────────────────────────────────────
export function BasicsTab({ state, setState }: TabProps) {
  const [tagInput, setTagInput] = useState("");
  const [slugEdited, setSlugEdited] = useState(Boolean(state.slug));

  const update = (field: keyof PackageFormState, value: any) =>
    setState((prev) => ({ ...prev, [field]: value }));

  const addTag = () => {
    const clean = tagInput.trim();
    if (!clean) return;
    if (!state.tags.includes(clean)) {
      update("tags", [...state.tags, clean]);
    }
    setTagInput("");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Basic Information</CardTitle>
        <CardDescription>Core details, URL slug, categorization, and visibility.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Package Title *</Label>
            <Input
              value={state.name}
              placeholder="e.g. Nandi Hills Sunrise & Isha Day Trip"
              onChange={(e) => {
                const val = e.target.value;
                setState((prev) => ({
                  ...prev,
                  name: val,
                  slug: slugEdited ? prev.slug : slugifyTitle(val),
                }));
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label>URL Slug *</Label>
            <Input
              value={state.slug}
              placeholder="nandi-hills-sunrise-day-trip"
              onChange={(e) => {
                setSlugEdited(true);
                update("slug", slugifyTitle(e.target.value));
              }}
            />
            <p className="text-[11px] text-muted-foreground">/experiences/{state.slug || "your-slug"}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label>Destination *</Label>
            <Input
              value={state.destination}
              placeholder="e.g. Coorg / Chikkaballapur"
              onChange={(e) => update("destination", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>State</Label>
            <Input
              value={state.state}
              placeholder="e.g. Karnataka"
              onChange={(e) => update("state", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Start City</Label>
            <Input
              value={state.departure_city}
              placeholder="Bangalore"
              onChange={(e) => update("departure_city", e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <Label>Duration</Label>
            <Input
              value={state.duration}
              placeholder="e.g. 2 Days / 1 Night"
              onChange={(e) => update("duration", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Distance from Start (km)</Label>
            <Input
              type="number"
              value={state.distance_km}
              placeholder="e.g. 140"
              onChange={(e) => update("distance_km", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Min Age</Label>
            <Input
              type="number"
              value={state.min_age}
              placeholder="5"
              onChange={(e) => update("min_age", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Max Group Capacity</Label>
            <Input
              type="number"
              value={state.max_capacity}
              onChange={(e) => update("max_capacity", Number(e.target.value) || 20)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={state.category} onValueChange={(v) => update("category", v)}>
              <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
              <SelectContent>
                {PACKAGE_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Difficulty</Label>
            <Select value={state.difficulty} onValueChange={(v) => update("difficulty", v)}>
              <SelectTrigger><SelectValue placeholder="Difficulty" /></SelectTrigger>
              <SelectContent>
                {DIFFICULTY_LEVELS.map((d) => (
                  <SelectItem key={d} value={d}>{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Best Time to Visit</Label>
            <Input
              value={state.best_time}
              placeholder="e.g. Oct – Mar"
              onChange={(e) => update("best_time", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={state.status} onValueChange={(v: any) => update("status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <Label>Tags</Label>
          <div className="flex gap-2">
            <Input
              value={tagInput}
              placeholder="Add tag (e.g. Sunrise, Weekend, Trek) and press Enter"
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag();
                }
              }}
            />
            <Button type="button" variant="outline" onClick={addTag}>Add</Button>
          </div>
          {state.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {state.tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="gap-1">
                  {tag}
                  <button
                    type="button"
                    onClick={() => update("tags", state.tags.filter((t) => t !== tag))}
                    className="ml-1 hover:text-destructive"
                  >
                    ×
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>

        {/* Enquiry-only toggle */}
        <div className="flex items-center justify-between rounded-xl border p-4 bg-muted/30">
          <div>
            <p className="font-medium text-sm">Enquiry-Only Mode</p>
            <p className="text-xs text-muted-foreground">
              Hide instant Razorpay checkout and prompt users to send an enquiry instead.
            </p>
          </div>
          <Switch
            checked={state.enquiry_only}
            onCheckedChange={(checked) => update("enquiry_only", checked)}
          />
        </div>
      </CardContent>
    </Card>
  );
}

// ─── 2. MEDIA TAB ─────────────────────────────────────────────────────────────
export function MediaTab({ state, setState }: TabProps) {
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingImages(true);
    try {
      const uploaded: { url: string; isCover: boolean }[] = [];
      for (const file of files) {
        const { publicUrl } = await uploadImage(file, "listing-gallery/packages");
        uploaded.push({ url: publicUrl, isCover: false });
      }
      setState((prev) => {
        const combined = [...prev.images, ...uploaded];
        if (combined.length > 0 && !combined.some((i) => i.isCover)) {
          combined[0].isCover = true;
        }
        return { ...prev, images: combined };
      });
      toast.success(`Uploaded ${uploaded.length} image(s)`);
    } catch (err: any) {
      toast.error(err.message || "Image upload failed");
    } finally {
      setUploadingImages(false);
      e.target.value = "";
    }
  };

  const handleBrochureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPdf(true);
    try {
      const { publicUrl } = await uploadDocument(file, "documents/brochures");
      setState((prev) => ({ ...prev, brochure_url: publicUrl }));
      toast.success("Brochure PDF uploaded");
    } catch (err: any) {
      toast.error(err.message || "PDF upload failed");
    } finally {
      setUploadingPdf(false);
      e.target.value = "";
    }
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= state.images.length) return;
    setState((prev) => {
      const next = [...prev.images];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, images: next };
    });
  };

  const setCover = (idx: number) => {
    setState((prev) => ({
      ...prev,
      images: prev.images.map((img, i) => ({ ...img, isCover: i === idx })),
    }));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Media & Brochure</CardTitle>
        <CardDescription>Upload hero & gallery images, mark the cover photo, and attach a PDF brochure.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Multi-image upload */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Hero & Gallery Images *</Label>
            <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0d2318] text-[#E5F76D] text-xs font-semibold hover:opacity-90">
              {uploadingImages ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Upload Images
              <input type="file" multiple accept="image/*" className="hidden" onChange={handleImageUpload} disabled={uploadingImages} />
            </label>
          </div>

          {state.images.length === 0 ? (
            <div className="border-2 border-dashed rounded-xl p-8 text-center text-sm text-muted-foreground">
              No images uploaded yet. Upload at least 1 hero image.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {state.images.map((img, idx) => (
                <div key={img.url + idx} className={`relative rounded-xl border overflow-hidden group ${img.isCover ? "ring-2 ring-[#E5F76D]" : ""}`}>
                  <img src={img.url} alt="" className="w-full h-36 object-cover" />
                  {img.isCover && (
                    <span className="absolute top-2 left-2 bg-[#0d2318] text-[#E5F76D] text-[10px] font-bold px-2 py-0.5 rounded-full">
                      COVER
                    </span>
                  )}
                  <div className="p-2 flex items-center justify-between gap-1 bg-card border-t">
                    <div className="flex items-center gap-1">
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => moveImage(idx, -1)} disabled={idx === 0}>
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => moveImage(idx, 1)} disabled={idx === state.images.length - 1}>
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      {!img.isCover && (
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title="Mark as cover" onClick={() => setCover(idx)}>
                          <Star className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      onClick={() =>
                        setState((prev) => {
                          const filtered = prev.images.filter((_, i) => i !== idx);
                          if (filtered.length > 0 && !filtered.some((i) => i.isCover)) filtered[0].isCover = true;
                          return { ...prev, images: filtered };
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Video URL */}
        <div className="space-y-1.5">
          <Label>Optional Video URL (YouTube / Vimeo / MP4)</Label>
          <Input
            value={state.video_url}
            placeholder="https://www.youtube.com/watch?v=..."
            onChange={(e) => setState((prev) => ({ ...prev, video_url: e.target.value }))}
          />
        </div>

        {/* Brochure PDF */}
        <div className="space-y-2">
          <Label>Brochure PDF (Optional)</Label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium hover:bg-muted">
              {uploadingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Upload PDF Brochure
              <input type="file" accept="application/pdf" className="hidden" onChange={handleBrochureUpload} disabled={uploadingPdf} />
            </label>
            {state.brochure_url && (
              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg">
                <a href={state.brochure_url} target="_blank" rel="noreferrer" className="underline">View Uploaded Brochure</a>
                <button type="button" onClick={() => setState((p) => ({ ...p, brochure_url: "" }))} className="text-destructive">×</button>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── 3. OVERVIEW & HIGHLIGHTS TAB ─────────────────────────────────────────────
export function OverviewTab({ state, setState }: TabProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Overview & Highlights</CardTitle>
        <CardDescription>Tagline, full description, key highlights, and quick facts grid.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-1.5">
          <Label>Short Tagline</Label>
          <Input
            value={state.tagline}
            placeholder="e.g. Catch the misty dawn above the clouds & witness the Adiyogi laser spectacle"
            onChange={(e) => setState((p) => ({ ...p, tagline: e.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Long Description</Label>
          <Textarea
            rows={6}
            value={state.description}
            placeholder="Describe the journey, experience vibe, and what makes this trip special..."
            onChange={(e) => setState((p) => ({ ...p, description: e.target.value }))}
          />
        </div>

        {/* Highlights repeater */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Trip Highlights</Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setState((p) => ({ ...p, highlights: [...p.highlights, { text: "" }] }))}
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Highlight
            </Button>
          </div>
          <div className="space-y-2">
            {state.highlights.map((h, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Input
                  value={h.text}
                  placeholder={`Highlight #${idx + 1}`}
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      highlights: p.highlights.map((item, i) => (i === idx ? { ...item, text: e.target.value } : item)),
                    }))
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setState((p) => ({ ...p, highlights: p.highlights.filter((_, i) => i !== idx) }))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* Quick facts repeater */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Quick Facts (e.g. Starting day: Friday, Max altitude: 7,735 ft)</Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setState((p) => ({ ...p, facts: [...p.facts, { label: "", value: "", icon: "info" }] }))}
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Fact
            </Button>
          </div>
          <div className="space-y-2">
            {state.facts.map((f, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-3">
                  <Select
                    value={f.icon || "info"}
                    onValueChange={(val) =>
                      setState((p) => ({
                        ...p,
                        facts: p.facts.map((item, i) => (i === idx ? { ...item, icon: val } : item)),
                      }))
                    }
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FACT_ICON_OPTIONS.map((opt) => (
                        <SelectItem key={opt.key} value={opt.key}>{opt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Input
                  className="sm:col-span-4"
                  value={f.label}
                  placeholder="Label (e.g. Starting Day)"
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      facts: p.facts.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                    }))
                  }
                />
                <Input
                  className="sm:col-span-4"
                  value={f.value}
                  placeholder="Value (e.g. Every Friday)"
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      facts: p.facts.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                    }))
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="sm:col-span-1 text-destructive"
                  onClick={() => setState((p) => ({ ...p, facts: p.facts.filter((_, i) => i !== idx) }))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── 4. ITINERARY TAB (WITH PASTE REGEX HELPER) ────────────────────────────────
export function ItineraryTab({ state, setState }: TabProps) {
  const [pasteTargetDayIdx, setPasteTargetDayIdx] = useState<number | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [pastePreview, setPastePreview] = useState<PackageDayTimelineItem[]>([]);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const addDay = (dayNumber?: number) => {
    const nextNum =
      dayNumber !== undefined
        ? dayNumber
        : state.days.length === 0
          ? 1
          : Math.max(...state.days.map((d) => d.day_number)) + 1;
    setState((p) => ({
      ...p,
      days: [
        ...p.days,
        {
          day_number: nextNum,
          title: nextNum === 0 ? "Departure from Start City" : `Day ${nextNum} Exploration`,
          description: "",
          images: [],
          items: [{ time: "", text: "", self_sponsored: false }],
          places: [],
        },
      ],
    }));
  };

  const moveDay = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= state.days.length) return;
    setState((p) => {
      const next = [...p.days];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...p, days: next };
    });
  };

  const handleDayImagesUpload = async (dayIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingKey(`day-${dayIdx}`);
    try {
      const urls: string[] = [];
      for (const file of files) {
        const { publicUrl } = await uploadImage(file, "listing-gallery/itinerary");
        urls.push(publicUrl);
      }
      setState((p) => ({
        ...p,
        days: p.days.map((d, i) => (i === dayIdx ? { ...d, images: [...d.images, ...urls] } : d)),
      }));
      toast.success("Day images uploaded");
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploadingKey(null);
    }
  };

  const handlePlaceImageUpload = async (dayIdx: number, placeIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingKey(`place-${dayIdx}-${placeIdx}`);
    try {
      const { publicUrl } = await uploadImage(file, "listing-gallery/places");
      setState((p) => ({
        ...p,
        days: p.days.map((d, i) =>
          i === dayIdx
            ? {
                ...d,
                places: d.places.map((pl, pi) => (pi === placeIdx ? { ...pl, image: publicUrl } : pl)),
              }
            : d
        ),
      }));
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleConfirmPaste = () => {
    if (pasteTargetDayIdx === null || pastePreview.length === 0) return;
    setState((p) => ({
      ...p,
      days: p.days.map((d, i) =>
        i === pasteTargetDayIdx
          ? {
              ...d,
              items: [...d.items.filter((x) => x.text.trim()), ...pastePreview],
            }
          : d
      ),
    }));
    toast.success(`Imported ${pastePreview.length} timeline item(s)`);
    setPasteTargetDayIdx(null);
    setPasteText("");
    setPastePreview([]);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Day-wise Itinerary</CardTitle>
            <CardDescription>Allow Day 0 for overnight departure. Add timeline items, places covered, and day photos.</CardDescription>
          </div>
          <div className="flex gap-2">
            {!state.days.some((d) => d.day_number === 0) && (
              <Button type="button" size="sm" variant="outline" onClick={() => addDay(0)}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Day 0 (Departure)
              </Button>
            )}
            <Button type="button" size="sm" onClick={() => addDay()}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Day
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* Paste Itinerary Modal/Drawer Card */}
      {pasteTargetDayIdx !== null && (
        <Card className="border-[#0d2318] bg-[#f8faf6]">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ClipboardPaste className="h-4 w-4" />
              Paste Itinerary for Day {state.days[pasteTargetDayIdx]?.day_number}
            </CardTitle>
            <CardDescription>
              Paste lines in format <code>07:00 PM - Activity description</code> (rule-based regex parser, no AI).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              rows={5}
              value={pasteText}
              placeholder={"07:00 PM - Pickup from Hebbal\n09:30 PM - Dinner break (self-sponsored)\n06:15 AM - Sunrise viewpoint"}
              onChange={(e) => {
                setPasteText(e.target.value);
                setPastePreview(parseItineraryPaste(e.target.value));
              }}
            />
            {pastePreview.length > 0 && (
              <div className="rounded-lg border bg-white p-3 space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">Preview ({pastePreview.length} items):</p>
                {pastePreview.map((item, i) => (
                  <div key={i} className="text-xs flex items-center gap-2">
                    <Badge variant="outline" className="font-mono">{item.time || "—"}</Badge>
                    <span>{item.text}</span>
                    {item.self_sponsored && <Badge variant="secondary">Self-sponsored</Badge>}
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Button type="button" size="sm" onClick={handleConfirmPaste} disabled={pastePreview.length === 0}>
                Import {pastePreview.length} Item(s)
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setPasteTargetDayIdx(null); setPasteText(""); setPastePreview([]); }}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {state.days.map((day, dIdx) => (
        <Card key={dIdx}>
          <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge className="bg-[#0d2318] text-[#E5F76D]">Day {day.day_number}</Badge>
              <span className="font-semibold text-sm">{day.title || "Untitled Day"}</span>
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" size="sm" variant="outline" onClick={() => { setPasteTargetDayIdx(dIdx); setPasteText(""); setPastePreview([]); }}>
                <ClipboardPaste className="h-3.5 w-3.5 mr-1" /> Paste Itinerary
              </Button>
              <Button type="button" size="icon" variant="ghost" onClick={() => moveDay(dIdx, -1)} disabled={dIdx === 0}>
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button type="button" size="icon" variant="ghost" onClick={() => moveDay(dIdx, 1)} disabled={dIdx === state.days.length - 1}>
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-destructive"
                onClick={() => setState((p) => ({ ...p, days: p.days.filter((_, i) => i !== dIdx) }))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Day Number</Label>
                <Input
                  type="number"
                  min={0}
                  value={day.day_number}
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      days: p.days.map((d, i) => (i === dIdx ? { ...d, day_number: Number(e.target.value) } : d)),
                    }))
                  }
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <Label className="text-xs">Day Title *</Label>
                <Input
                  value={day.title}
                  placeholder="e.g. Nandi Hills Sunrise & Temple Trail"
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      days: p.days.map((d, i) => (i === dIdx ? { ...d, title: e.target.value } : d)),
                    }))
                  }
                />
              </div>
            </div>

            {/* Timeline items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Timeline Items</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setState((p) => ({
                      ...p,
                      days: p.days.map((d, i) =>
                        i === dIdx ? { ...d, items: [...d.items, { time: "", text: "", self_sponsored: false }] } : d
                      ),
                    }))
                  }
                >
                  <Plus className="h-3 w-3 mr-1" /> Add Item
                </Button>
              </div>
              {day.items.map((item, iIdx) => (
                <div key={iIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-muted/20 p-2 rounded-lg">
                  <div className="sm:col-span-3">
                    <TimePickerPopover
                      value={item.time}
                      placeholder="Pick time"
                      onChange={(val) =>
                        setState((p) => ({
                          ...p,
                          days: p.days.map((d, i) =>
                            i === dIdx
                              ? { ...d, items: d.items.map((it, ii) => (ii === iIdx ? { ...it, time: val } : it)) }
                              : d
                          ),
                        }))
                      }
                    />
                  </div>
                  <Input
                    className="sm:col-span-5 h-8 text-xs"
                    value={item.text}
                    placeholder="Activity description"
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        days: p.days.map((d, i) =>
                          i === dIdx
                            ? { ...d, items: d.items.map((it, ii) => (ii === iIdx ? { ...it, text: e.target.value } : it)) }
                            : d
                        ),
                      }))
                    }
                  />
                  <label className="sm:col-span-3 flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.self_sponsored}
                      onChange={(e) =>
                        setState((p) => ({
                          ...p,
                          days: p.days.map((d, i) =>
                            i === dIdx
                              ? {
                                  ...d,
                                  items: d.items.map((it, ii) => (ii === iIdx ? { ...it, self_sponsored: e.target.checked } : it)),
                                }
                              : d
                          ),
                        }))
                      }
                    />
                    Self-sponsored
                  </label>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="sm:col-span-1 h-7 w-7 text-destructive"
                    onClick={() =>
                      setState((p) => ({
                        ...p,
                        days: p.days.map((d, i) =>
                          i === dIdx ? { ...d, items: d.items.filter((_, ii) => ii !== iIdx) } : d
                        ),
                      }))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            {/* Places covered */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Places Covered</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setState((p) => ({
                      ...p,
                      days: p.days.map((d, i) =>
                        i === dIdx ? { ...d, places: [...d.places, { name: "", image: "", note: "" }] } : d
                      ),
                    }))
                  }
                >
                  <Plus className="h-3 w-3 mr-1" /> Add Place
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {day.places.map((pl, pIdx) => (
                  <div key={pIdx} className="border rounded-xl p-3 space-y-2 bg-muted/10">
                    <div className="flex items-center gap-2">
                      <Input
                        className="h-8 text-xs"
                        value={pl.name}
                        placeholder="Place name"
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            days: p.days.map((d, i) =>
                              i === dIdx
                                ? { ...d, places: d.places.map((x, pi) => (pi === pIdx ? { ...x, name: e.target.value } : x)) }
                                : d
                            ),
                          }))
                        }
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive shrink-0"
                        onClick={() =>
                          setState((p) => ({
                            ...p,
                            days: p.days.map((d, i) =>
                              i === dIdx ? { ...d, places: d.places.filter((_, pi) => pi !== pIdx) } : d
                            ),
                          }))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <Input
                      className="h-8 text-xs"
                      value={pl.note || ""}
                      placeholder="Short note (optional)"
                      onChange={(e) =>
                        setState((p) => ({
                          ...p,
                          days: p.days.map((d, i) =>
                            i === dIdx
                              ? { ...d, places: d.places.map((x, pi) => (pi === pIdx ? { ...x, note: e.target.value } : x)) }
                              : d
                          ),
                        }))
                      }
                    />
                    <div className="flex items-center gap-2">
                      {pl.image && <img src={pl.image} alt="" className="h-10 w-14 rounded object-cover" />}
                      <label className="cursor-pointer text-xs underline text-primary-text flex items-center gap-1">
                        {uploadingKey === `place-${dIdx}-${pIdx}` && <Loader2 className="h-3 w-3 animate-spin" />}
                        {pl.image ? "Change photo" : "Upload photo"}
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePlaceImageUpload(dIdx, pIdx, e)} />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Day photos */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Day Cover Photos</Label>
                <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded border hover:bg-muted">
                  {uploadingKey === `day-${dIdx}` ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                  Upload
                  <input type="file" multiple accept="image/*" className="hidden" onChange={(e) => handleDayImagesUpload(dIdx, e)} />
                </label>
              </div>
              {day.images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {day.images.map((url, idx) => (
                    <div key={url + idx} className="relative w-20 h-16 rounded overflow-hidden border">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setState((p) => ({
                            ...p,
                            days: p.days.map((d, i) =>
                              i === dIdx ? { ...d, images: d.images.filter((_, ii) => ii !== idx) } : d
                            ),
                          }))
                        }
                        className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full w-4 h-4 text-[10px] flex items-center justify-center"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── 5. INCLUSIONS & EXCLUSIONS TAB ───────────────────────────────────────────
export function InclusionsTab({ state, setState }: TabProps) {
  const included = state.inclusions.map((item, idx) => ({ ...item, _idx: idx })).filter((i) => i.type === "include");
  const excluded = state.inclusions.map((item, idx) => ({ ...item, _idx: idx })).filter((i) => i.type === "exclude");

  const addItem = (type: "include" | "exclude") => {
    setState((p) => ({
      ...p,
      inclusions: [...p.inclusions, { type, text: "", icon: "check" }],
    }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Check className="h-3.5 w-3.5" />
            </span>
            <CardTitle className="text-lg">Inclusions</CardTitle>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => addItem("include")}>
            <Plus className="h-3.5 w-3.5 mr-1" /> Add
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {included.map((item) => (
            <div key={item._idx} className="flex items-center gap-2">
              <Select
                value={item.icon || "check"}
                onValueChange={(val) =>
                  setState((p) => ({
                    ...p,
                    inclusions: p.inclusions.map((x, i) => (i === item._idx ? { ...x, icon: val } : x)),
                  }))
                }
              >
                <SelectTrigger className="w-[140px] h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INCLUSION_ICON_OPTIONS.map((opt) => (
                    <SelectItem key={opt.key} value={opt.key}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={item.text}
                placeholder="What's included..."
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    inclusions: p.inclusions.map((x, i) => (i === item._idx ? { ...x, text: e.target.value } : x)),
                  }))
                }
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-destructive shrink-0"
                onClick={() => setState((p) => ({ ...p, inclusions: p.inclusions.filter((_, i) => i !== item._idx) }))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <XIcon className="h-3.5 w-3.5" />
            </span>
            <CardTitle className="text-lg">Exclusions</CardTitle>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => addItem("exclude")}>
            <Plus className="h-3.5 w-3.5 mr-1" /> Add
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {excluded.map((item) => (
            <div key={item._idx} className="flex items-center gap-2">
              <Input
                value={item.text}
                placeholder="What's excluded..."
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    inclusions: p.inclusions.map((x, i) => (i === item._idx ? { ...x, text: e.target.value } : x)),
                  }))
                }
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-destructive shrink-0"
                onClick={() => setState((p) => ({ ...p, inclusions: p.inclusions.filter((_, i) => i !== item._idx) }))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
