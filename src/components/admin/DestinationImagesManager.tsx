import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ImagePlus, MapPin, Plus, RotateCcw, Save, Search, Trash2, Upload } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_DESTINATION_IMAGES,
  DestinationImagesMap,
  KNOWN_DESTINATIONS,
  fetchDestinationImages,
  normalizeDestinationKey,
  saveDestinationImages,
} from "@/lib/destinationImagesConfig";

export default function DestinationImagesManager() {
  const { toast } = useToast();
  const [overrides, setOverrides] = useState<DestinationImagesMap>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [columnMissing, setColumnMissing] = useState(false);
  const [search, setSearch] = useState("");
  const [newDestName, setNewDestName] = useState("");
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchDestinationImages()
      .then(({ images, columnMissing: missing }) => {
        if (!active) return;
        setOverrides(images);
        setColumnMissing(missing);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const allEntries = useMemo(() => {
    const knownMap = new Map(KNOWN_DESTINATIONS.map((d) => [d.key, d.label]));
    const keys = new Set<string>([
      ...KNOWN_DESTINATIONS.map((d) => d.key),
      ...Object.keys(overrides),
    ]);

    return Array.from(keys)
      .map((key) => ({
        key,
        label: knownMap.get(key) || key.charAt(0).toUpperCase() + key.slice(1),
        overrideUrl: overrides[key] || "",
        defaultUrl: DEFAULT_DESTINATION_IMAGES[key] || "",
      }))
      .filter(
        (item) =>
          !search.trim() ||
          item.label.toLowerCase().includes(search.toLowerCase()) ||
          item.key.toLowerCase().includes(search.toLowerCase())
      );
  }, [overrides, search]);

  const persist = async (next: DestinationImagesMap, msg = "Destination images saved") => {
    setSaving(true);
    try {
      const res = await saveDestinationImages(next);
      setOverrides(next);
      setColumnMissing(res.columnMissing);
      if (res.savedToDb) {
        toast({ title: msg, description: "Updated live across all fare cards." });
      } else {
        toast({
          title: "Saved locally (DB migration pending)",
          description: "Run supabase/migrations/20261209000002_destination_images.sql in Supabase SQL Editor.",
          variant: "destructive",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUploadForDestination = async (key: string, file: File) => {
    setUploadingKey(key);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const filePath = `destinations/${key}-${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("listing-images")
        .upload(filePath, file, { upsert: true });

      if (!uploadErr) {
        const { data: pub } = supabase.storage.from("listing-images").getPublicUrl(filePath);
        if (pub?.publicUrl) {
          const next = { ...overrides, [key]: pub.publicUrl };
          await persist(next, `Updated image for ${key}`);
          return;
        }
      }

      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result === "string") {
          const next = { ...overrides, [key]: reader.result };
          await persist(next, `Updated image for ${key}`);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setUploadingKey(null);
    }
  };

  const handleAddDestination = () => {
    const key = normalizeDestinationKey(newDestName);
    if (!key) return;
    if (!overrides[key]) {
      setOverrides((prev) => ({ ...prev, [key]: DEFAULT_DESTINATION_IMAGES[key] || "" }));
    }
    setNewDestName("");
  };

  if (loading) {
    return <div className="h-64 rounded-xl bg-muted animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Centralized Destination Images</h2>
          <p className="text-xs text-muted-foreground">
            Upload or override destination photos used across Outstation Cab Fare cards. Destinations without an image show a branded placeholder.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => persist(overrides)}
          disabled={saving}
          className="bg-[#005445] hover:bg-[#005445]/90 text-white shrink-0"
        >
          <Save className="h-4 w-4 mr-1.5" />
          {saving ? "Saving..." : "Save Destination Images"}
        </Button>
      </div>

      {columnMissing && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Database migration pending</AlertTitle>
          <AlertDescription>
            Run <code>supabase/migrations/20261209000002_destination_images.sql</code> in Supabase SQL Editor to persist destination images across all visitors.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search destinations (e.g. Mysore, Coorg, Chikmagalur)..."
            className="pl-9"
          />
        </div>
        <div className="flex gap-2">
          <Input
            value={newDestName}
            onChange={(e) => setNewDestName(e.target.value)}
            placeholder="Add destination name..."
            className="w-48"
          />
          <Button type="button" variant="outline" onClick={handleAddDestination}>
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {allEntries.map((item) => {
          const previewUrl = item.overrideUrl || item.defaultUrl;
          const isCustom = Boolean(item.overrideUrl);
          return (
            <Card key={item.key} className="overflow-hidden">
              <div className="relative h-32 bg-muted flex items-center justify-center overflow-hidden">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={item.label}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-muted-foreground">
                    <MapPin className="h-6 w-6 mb-1 opacity-60" />
                    <span className="text-[11px] font-medium">Placeholder</span>
                  </div>
                )}
                <Badge
                  className="absolute top-2 left-2 text-[10px]"
                  variant={isCustom ? "default" : previewUrl ? "secondary" : "outline"}
                >
                  {isCustom ? "Custom" : previewUrl ? "Default" : "No Image"}
                </Badge>
              </div>
              <CardContent className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-sm truncate">{item.label}</p>
                  <span className="text-[10px] font-mono text-muted-foreground">{item.key}</span>
                </div>

                <Input
                  value={item.overrideUrl}
                  onChange={(e) =>
                    setOverrides((prev) => ({ ...prev, [item.key]: e.target.value }))
                  }
                  placeholder="Custom image URL..."
                  className="h-8 text-xs"
                />

                <div className="flex items-center gap-1.5">
                  <Label
                    htmlFor={`dest-upload-${item.key}`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md border bg-background hover:bg-muted text-xs font-medium cursor-pointer"
                  >
                    {uploadingKey === item.key ? (
                      <Upload className="h-3.5 w-3.5 animate-pulse" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    {uploadingKey === item.key ? "Uploading..." : "Upload"}
                  </Label>
                  <input
                    id={`dest-upload-${item.key}`}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadForDestination(item.key, f);
                    }}
                  />
                  {isCustom && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      title="Reset to default"
                      onClick={() => {
                        const next = { ...overrides };
                        delete next[item.key];
                        setOverrides(next);
                      }}
                    >
                      {item.defaultUrl ? <RotateCcw className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
