import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { slugifyTitle } from "@/lib/package-helpers";

interface ServiceCity {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  image_url: string | null;
  is_enabled: boolean;
  sort_order: number;
}

export default function AdminCities() {
  const [cities, setCities] = useState<ServiceCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  const loadCities = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("service_cities" as any)
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });
      if (error) throw error;
      setCities((data || []) as any);
    } catch (err: any) {
      toast.error(err.message || "Failed to load cities (make sure service_cities migration is applied)");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCities();
  }, []);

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
      const { error } = await supabase.from("service_cities" as any).insert({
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
      loadCities();
    } catch (err: any) {
      toast.error(err.message || "Failed to add city");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (city: ServiceCity, nextEnabled: boolean) => {
    setCities((prev) => prev.map((c) => (c.id === city.id ? { ...c, is_enabled: nextEnabled } : c)));
    const { error } = await supabase
      .from("service_cities" as any)
      .update({ is_enabled: nextEnabled })
      .eq("id", city.id);
    if (error) {
      toast.error(error.message || "Failed to update city status");
      loadCities();
      return;
    }
    toast.success(`${city.name} ${nextEnabled ? "enabled" : "temporarily disabled"}`);
  };

  const handleDeleteCity = async (city: ServiceCity) => {
    if (!confirm(`Remove "${city.name}" from service cities?`)) return;
    const { error } = await supabase.from("service_cities" as any).delete().eq("id", city.id);
    if (error) {
      toast.error(error.message || "Failed to delete city");
      return;
    }
    toast.success(`${city.name} removed`);
    loadCities();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <MapPin className="h-6 w-6 text-[#005445]" /> Service Cities
        </h1>
        <p className="text-sm text-muted-foreground">
          Add, remove, or temporarily disable cities shown in the traveler city picker.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add New City</CardTitle>
          <CardDescription>New cities appear immediately in the city picker when enabled.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddCity} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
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
            <div className="space-y-1">
              <Label className="text-xs">Image URL (optional)</Label>
              <Input
                value={imageUrl}
                placeholder="https://..."
                onChange={(e) => setImageUrl(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={saving} className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90">
              {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Plus className="h-4 w-4 mr-1.5" />}
              Add City
            </Button>
          </form>
        </CardContent>
      </Card>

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
                  <TableHead>City</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>Tagline</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Active Toggle</TableHead>
                  <TableHead>Remove</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cities.map((c) => (
                  <TableRow key={c.id}>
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
                    <TableCell>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => handleDeleteCity(c)}
                        aria-label={`Delete ${c.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
