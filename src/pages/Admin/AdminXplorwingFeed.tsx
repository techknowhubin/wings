import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, Save, Smartphone, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import AdminXplorwingFeedEditor from "@/components/admin/AdminXplorwingFeedEditor";
import {
  DEFAULT_EXCLUSIVE_FEATURES,
  MobileCarouselConfig,
  XplorwingFeedConfig,
  XplorwingFeedPost,
  fetchExclusiveFeatures,
  saveMobileCarousel,
  saveXplorwingFeed,
} from "@/lib/exclusiveFeatures";

export default function AdminXplorwingFeed() {
  const { toast } = useToast();
  const [feed, setFeed] = useState<XplorwingFeedConfig>(DEFAULT_EXCLUSIVE_FEATURES.xplorwingFeed);
  const [featuredCarousel, setFeaturedCarousel] = useState<MobileCarouselConfig>(
    DEFAULT_EXCLUSIVE_FEATURES.mobileCarousel
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [columnMissing, setColumnMissing] = useState(false);
  const [copied, setCopied] = useState(false);

  const fullFeedUrl =
    typeof window !== "undefined" ? `${window.location.origin}/feed` : "/feed";

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(fullFeedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Feed URL", description: fullFeedUrl });
    }
  };

  useEffect(() => {
    fetchExclusiveFeatures()
      .then(({ config, columnMissing: missing }) => {
        setFeed(config.xplorwingFeed);
        setFeaturedCarousel(config.mobileCarousel);
        setColumnMissing(missing);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (nextFeed: XplorwingFeedConfig = feed) => {
    setSaving(true);
    try {
      const { savedToDb, columnMissing: missing } = await saveXplorwingFeed(nextFeed);
      setColumnMissing(missing);
      if (savedToDb) {
        toast({
          title: "Xplorwing Feed saved",
          description: "Your mobile Xplorwing Feed posts are live.",
        });
      } else {
        toast({
          title: "Saved locally (DB migration pending)",
          description: "Run the SQL migration shown above so all mobile visitors see these posts.",
        });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Save failed",
        description: err?.message || "Could not save Xplorwing Feed.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePromoteToFeatured = async (post: XplorwingFeedPost) => {
    if (post.slides.length === 0) {
      toast({
        variant: "destructive",
        title: "Add at least 1 image",
        description: "A post needs at least one image before posting as Featured Carousel.",
      });
      return;
    }
    setSaving(true);
    try {
      const nextCarousel: MobileCarouselConfig = {
        enabled: true,
        title: post.title || "",
        aspectRatio: post.aspectRatio,
        autoPlay: Boolean(post.autoPlay ?? featuredCarousel.autoPlay),
        autoPlaySeconds: Number(post.autoPlaySeconds || featuredCarousel.autoPlaySeconds || 4.5),
        slides: post.slides.map((s) => ({
          id: crypto.randomUUID(),
          imageUrl: s.imageUrl,
          caption: s.caption || post.caption || "",
          linkUrl: s.linkUrl || post.linkUrl || "",
          linkLabel: s.linkLabel || post.linkLabel || "",
          buttonColor: s.buttonColor || post.buttonColor || "",
        })),
      };
      const { savedToDb, columnMissing: missing } = await saveMobileCarousel(nextCarousel);
      setFeaturedCarousel(nextCarousel);
      setColumnMissing(missing);
      toast({
        title: savedToDb ? "Posted as Featured Carousel" : "Updated Featured Carousel locally",
        description: "Now live on the mobile homepage and #1 in Xplorwing Feed.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: err?.message || "Could not set post as Featured Carousel.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Sparkles className="h-5 w-5 text-emerald-700" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Xplorwing Feed</h1>
            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50">
              <Smartphone className="h-3 w-3 mr-1" /> Mobile Only
            </Badge>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Exclusive Features module — manage multi-post Instagram-style stories.
          </p>
          <div className="mt-2.5 inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-sm">
            <span className="font-semibold text-slate-500">Page URL:</span>
            <a
              href={fullFeedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-emerald-700 hover:underline break-all"
            >
              {fullFeedUrl}
            </a>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
              title="Copy full URL"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <a
              href={fullFeedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
              title="Open Xplorwing Feed"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open
            </a>
          </div>
        </div>

        <Button onClick={() => void handleSave()} disabled={saving || loading} className="bg-[#005445] hover:bg-[#005445]/90 text-white gap-2">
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
                Run <code className="bg-amber-100 px-1.5 py-0.5 rounded">supabase/migrations/20261203000004_exclusive_features.sql</code> in Supabase SQL Editor:
              </p>
              <pre className="text-[11px] bg-white/90 border border-amber-200 rounded-md p-2 overflow-x-auto">
{`ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS exclusive_features jsonb NOT NULL DEFAULT '{}'::jsonb;`}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}

      <AdminXplorwingFeedEditor
        feed={feed}
        featuredCarousel={featuredCarousel}
        onChange={setFeed}
        onSaveFeed={handleSave}
        onPromoteToFeatured={handlePromoteToFeatured}
        saving={saving}
      />

      <div className="sm:hidden sticky bottom-3 z-20 pt-2">
        <Button
          onClick={() => void handleSave()}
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
