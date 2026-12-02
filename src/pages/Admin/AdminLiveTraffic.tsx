import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { reconfigureTracking, sendTestGaEvent, type TrackingConfig } from "@/lib/trafficTracker";
import {
  Activity,
  Copy,
  ExternalLink,
  Globe,
  Megaphone,
  Monitor,
  RefreshCw,
  Search,
  Settings2,
  Send,
  Save,
  Smartphone,
  Tablet,
  Trash2,
  Users,
  AlertCircle,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

interface TrafficEvent {
  id: string;
  session_id: string;
  page_path: string;
  source_channel: string;
  source_platform?: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  ad_set?: string | null;
  ad_name?: string | null;
  placement?: string | null;
  referrer: string | null;
  click_id_type: string | null;
  device_type: string | null;
  os_name?: string | null;
  browser_name?: string | null;
  created_at: string;
}

const SOURCE_COLORS: Record<string, string> = {
  "Meta Ads": "#1877F2",
  "Google Search": "#34A853",
  "Google Ads": "#FBBC05",
  Instagram: "#E4405F",
  Facebook: "#3b5998",
  WhatsApp: "#25D366",
  Direct: "#005445",
  "Other Search": "#0ea5e9",
  Referral: "#6366f1",
};

const SOURCE_BADGE: Record<string, string> = {
  "Meta Ads": "bg-blue-100 text-blue-800 border-blue-200",
  "Google Search": "bg-emerald-100 text-emerald-800 border-emerald-200",
  "Google Ads": "bg-amber-100 text-amber-800 border-amber-200",
  Instagram: "bg-pink-100 text-pink-800 border-pink-200",
  Facebook: "bg-indigo-100 text-indigo-800 border-indigo-200",
  WhatsApp: "bg-green-100 text-green-800 border-green-200",
  Direct: "bg-slate-100 text-slate-800 border-slate-200",
  "Other Search": "bg-sky-100 text-sky-800 border-sky-200",
  Referral: "bg-violet-100 text-violet-800 border-violet-200",
};

const WINDOW_MINUTES: Record<string, number> = {
  "15m": 15,
  "1h": 60,
  "24h": 60 * 24,
  "7d": 60 * 24 * 7,
};

const META_UTM_TEMPLATE =
  "utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&placement={{placement}}";

export default function AdminLiveTraffic() {
  const [events, setEvents] = useState<TrafficEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [timeWindow, setTimeWindow] = useState<string>("24h");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Booked traveller demographics (from package_travellers)
  const [travellerDemographics, setTravellerDemographics] = useState<{
    total: number;
    male: number;
    female: number;
    other: number;
    ages: { label: string; count: number }[];
  }>({ total: 0, male: 0, female: 0, other: 0, ages: [] });

  // GA4 & Tracking Controls State
  const [showConfig, setShowConfig] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [gaConfig, setGaConfig] = useState<TrackingConfig>({
    ga_measurement_id: import.meta.env.VITE_GA_MEASUREMENT_ID || "",
    ga_enabled: true,
    track_logged_in_users: true,
    track_outbound_clicks: true,
    anonymize_ip: true,
    debug_mode: false,
  });

  useEffect(() => {
    const loadGaConfig = async () => {
      const { data, error } = await supabase
        .from("platform_settings" as any)
        .select(
          "ga_measurement_id, ga_enabled, track_logged_in_users, track_outbound_clicks, anonymize_ip, debug_mode"
        )
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        const d: any = data;
        setGaConfig({
          ga_measurement_id: d.ga_measurement_id || import.meta.env.VITE_GA_MEASUREMENT_ID || "",
          ga_enabled: d.ga_enabled !== false,
          track_logged_in_users: d.track_logged_in_users !== false,
          track_outbound_clicks: d.track_outbound_clicks !== false,
          anonymize_ip: d.anonymize_ip !== false,
          debug_mode: Boolean(d.debug_mode),
        });
      }
    };
    void loadGaConfig();
  }, []);

  useEffect(() => {
    const loadDemographics = async () => {
      const { data, error } = await supabase
        .from("package_travellers" as any)
        .select("age, gender")
        .limit(1000);
      if (error || !data) return;
      const rows = data as any[];
      let male = 0;
      let female = 0;
      let other = 0;
      const buckets: Record<string, number> = {
        "18–24": 0,
        "25–34": 0,
        "35–44": 0,
        "45+": 0,
      };
      for (const r of rows) {
        const g = String(r.gender || "").toLowerCase();
        if (g === "male" || g === "m") male += 1;
        else if (g === "female" || g === "f") female += 1;
        else if (g) other += 1;
        const a = Number(r.age);
        if (a >= 18 && a <= 24) buckets["18–24"] += 1;
        else if (a >= 25 && a <= 34) buckets["25–34"] += 1;
        else if (a >= 35 && a <= 44) buckets["35–44"] += 1;
        else if (a >= 45) buckets["45+"] += 1;
      }
      setTravellerDemographics({
        total: rows.length,
        male,
        female,
        other,
        ages: Object.entries(buckets).map(([label, count]) => ({ label, count })),
      });
    };
    void loadDemographics();
  }, []);

  const handleSaveGaConfig = async (override?: Partial<TrackingConfig>) => {
    const nextConfig: TrackingConfig = {
      ...gaConfig,
      ...override,
      ga_measurement_id: (override?.ga_measurement_id ?? gaConfig.ga_measurement_id).trim().toUpperCase(),
    };
    if (
      nextConfig.ga_measurement_id &&
      !/^G-[A-Z0-9]{4,}$/i.test(nextConfig.ga_measurement_id)
    ) {
      toast.error("Enter a valid GA4 Measurement ID (e.g. G-XXXXXXXXXX) or leave blank to disconnect.");
      return;
    }

    setSavingConfig(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from("platform_settings" as any).upsert({
        id: "00000000-0000-0000-0000-000000000001",
        ga_measurement_id: nextConfig.ga_measurement_id || null,
        ga_enabled: nextConfig.ga_enabled,
        track_logged_in_users: nextConfig.track_logged_in_users,
        track_outbound_clicks: nextConfig.track_outbound_clicks,
        anonymize_ip: nextConfig.anonymize_ip,
        debug_mode: nextConfig.debug_mode,
        updated_at: new Date().toISOString(),
        updated_by: user?.id ?? null,
      });
      if (error) throw error;

      setGaConfig(nextConfig);
      reconfigureTracking(nextConfig);
      toast.success(
        nextConfig.ga_measurement_id
          ? `Google Analytics updated to ${nextConfig.ga_measurement_id}`
          : "Google Analytics ID cleared"
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to save GA4 configuration.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSendTestEvent = () => {
    reconfigureTracking(gaConfig);
    const ok = sendTestGaEvent();
    if (ok) {
      toast.success(`Test event sent to ${gaConfig.ga_measurement_id}! Check GA4 Realtime / DebugView.`);
    } else {
      toast.error("Enable GA4 and enter a valid Measurement ID first.");
    }
  };

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const mins = WINDOW_MINUTES[timeWindow] ?? 1440;
      const since = new Date(Date.now() - mins * 60 * 1000).toISOString();
      let { data, error } = await supabase
        .from("site_traffic_events" as any)
        .select(
          "id, session_id, page_path, source_channel, source_platform, utm_source, utm_medium, utm_campaign, ad_set, ad_name, placement, referrer, click_id_type, device_type, os_name, browser_name, created_at"
        )
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(500);

      if (error && !error.message?.includes("does not exist") && error.code !== "42P01") {
        // Fallback if detailed attribution columns haven't been migrated yet
        const fallback = await supabase
          .from("site_traffic_events" as any)
          .select(
            "id, session_id, page_path, source_channel, utm_source, utm_medium, utm_campaign, referrer, click_id_type, device_type, created_at"
          )
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .limit(500);
        data = fallback.data;
        error = fallback.error;
      }

      if (error) {
        if (error.message?.includes("does not exist") || error.code === "42P01") {
          setMissingTable(true);
        }
        console.error("[AdminLiveTraffic]", error);
      } else {
        setMissingTable(false);
        setEvents((data as unknown as TrafficEvent[]) || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchEvents();
  }, [timeWindow]);

  useEffect(() => {
    const channel = supabase
      .channel("admin-live-traffic-stream")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "site_traffic_events" },
        (payload) => {
          const newRow = payload.new as TrafficEvent;
          setEvents((prev) => [newRow, ...prev].slice(0, 500));
        }
      )
      .subscribe();

    const timer = setInterval(() => setNowTick(Date.now()), 15000);
    return () => {
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, []);

  const filteredEvents = useMemo(() => {
    if (sourceFilter === "all") return events;
    return events.filter((e) => e.source_channel === sourceFilter);
  }, [events, sourceFilter]);

  const activeSessions5m = useMemo(() => {
    const cutoff = nowTick - 5 * 60 * 1000;
    const set = new Set<string>();
    for (const e of events) {
      if (new Date(e.created_at).getTime() >= cutoff) {
        set.add(e.session_id);
      }
    }
    return set.size;
  }, [events, nowTick]);

  const uniqueSessions = useMemo(
    () => new Set(filteredEvents.map((e) => e.session_id)).size,
    [filteredEvents]
  );

  const sourceBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; visits: number; sessions: Set<string> }>();
    for (const e of events) {
      const key = e.source_channel || "Direct";
      const entry = map.get(key) || { name: key, visits: 0, sessions: new Set<string>() };
      entry.visits += 1;
      entry.sessions.add(e.session_id);
      map.set(key, entry);
    }
    return Array.from(map.values())
      .map((item) => ({
        name: item.name,
        visits: item.visits,
        visitors: item.sessions.size,
        color: SOURCE_COLORS[item.name] || "#64748b",
      }))
      .sort((a, b) => b.visits - a.visits);
  }, [events]);

  const metaStats = useMemo(() => {
    let total = 0;
    let ig = 0;
    let fb = 0;
    let msg = 0;
    const placements = new Map<string, number>();
    for (const e of events) {
      if (e.source_channel === "Meta Ads" || e.source_channel === "Instagram" || e.source_channel === "Facebook") {
        if (e.source_channel === "Meta Ads") total += 1;
        const p = (e.source_platform || e.source_channel || "").toLowerCase();
        if (p.includes("instagram")) ig += 1;
        else if (p.includes("messenger")) msg += 1;
        else if (p.includes("facebook")) fb += 1;
        if (e.placement) {
          placements.set(e.placement, (placements.get(e.placement) || 0) + 1);
        }
      }
    }
    return {
      total,
      ig,
      fb,
      msg,
      topPlacements: Array.from(placements.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
    };
  }, [events]);

  const googleCount = useMemo(
    () => events.filter((e) => e.source_channel === "Google Search" || e.source_channel === "Google Ads").length,
    [events]
  );

  const topPages = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of filteredEvents) {
      counts.set(e.page_path, (counts.get(e.page_path) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([path, count]) => ({ path, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredEvents]);

  const osBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of filteredEvents) {
      const label = e.os_name || e.device_type || "Desktop";
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  }, [filteredEvents]);

  const topCampaigns = useMemo(() => {
    const counts = new Map<string, { campaign: string; sub: string; source: string; count: number }>();
    for (const e of filteredEvents) {
      if (!e.utm_campaign) continue;
      const key = `${e.source_channel}::${e.utm_campaign}`;
      const existing = counts.get(key) || {
        campaign: e.utm_campaign,
        sub: e.ad_name || e.ad_set || "",
        source: e.source_channel,
        count: 0,
      };
      existing.count += 1;
      counts.set(key, existing);
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredEvents]);

  const availableSources = useMemo(
    () => Array.from(new Set(events.map((e) => e.source_channel))).sort(),
    [events]
  );

  const formatSourceLabel = (e: TrafficEvent) => {
    if (e.source_channel === "Meta Ads" && e.source_platform && e.source_platform !== "Meta") {
      return `Meta Ads · ${e.source_platform}`;
    }
    return e.source_channel;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
            <Activity className="h-6 w-6 text-[#005445]" />
            Live Website Traffic
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-xs font-semibold">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              LIVE
            </span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time visitors, Meta (Facebook &amp; Instagram), Google Search, and campaign attribution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={timeWindow} onValueChange={setTimeWindow}>
            <SelectTrigger className="w-32 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="15m">Last 15m</SelectItem>
              <SelectItem value="1h">Last 1h</SelectItem>
              <SelectItem value="24h">Last 24h</SelectItem>
              <SelectItem value="7d">Last 7d</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger className="w-36 rounded-xl">
              <SelectValue placeholder="All Sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              {availableSources.map((src) => (
                <SelectItem key={src} value={src}>
                  {src}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="sm" className="gap-1.5 rounded-xl" onClick={fetchEvents}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          <Button
            variant={showConfig ? "default" : "outline"}
            size="sm"
            className="gap-1.5 rounded-xl"
            onClick={() => setShowConfig((v) => !v)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            GA4 &amp; Tracking
            {gaConfig.ga_measurement_id && (
              <Badge variant="secondary" className="ml-1 font-mono text-[10px]">
                {gaConfig.ga_measurement_id}
              </Badge>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 rounded-xl"
            onClick={() => window.open("https://analytics.google.com/", "_blank")}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            GA4
          </Button>
        </div>
      </div>

      {/* Collapsible GA4 & Tracking Config */}
      {showConfig && (
        <Card className="rounded-2xl border-primary/20 shadow-sm">
          <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-[#005445]" />
                Google Analytics (GA4) &amp; Tracking Controls
              </CardTitle>
              <CardDescription>
                Replace or change your GA4 Measurement ID anytime and control how visitor events are tracked.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-xl" onClick={handleSendTestEvent}>
                <Send className="h-3.5 w-3.5" />
                Send Test Event
              </Button>
              <Button
                type="button"
                size="sm"
                className="gap-1.5 rounded-xl bg-[#005445] text-white hover:bg-[#005445]/90"
                disabled={savingConfig}
                onClick={() => handleSaveGaConfig()}
              >
                <Save className="h-3.5 w-3.5" />
                {savingConfig ? "Saving..." : "Save & Apply"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">GA4 Measurement ID</label>
                <div className="flex gap-2">
                  <Input
                    value={gaConfig.ga_measurement_id}
                    onChange={(e) => setGaConfig((prev) => ({ ...prev, ga_measurement_id: e.target.value }))}
                    placeholder="G-XXXXXXXXXX"
                    className="font-mono rounded-xl"
                  />
                  {gaConfig.ga_measurement_id && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      title="Clear / Disconnect GA4 ID"
                      className="rounded-xl shrink-0 text-red-600 hover:text-red-700"
                      disabled={savingConfig}
                      onClick={() => handleSaveGaConfig({ ga_measurement_id: "" })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl border border-border">
                <div>
                  <p className="text-sm font-medium">Enable Google Analytics (GA4)</p>
                  <p className="text-xs text-muted-foreground">Master toggle for sending page views &amp; events to GA4</p>
                </div>
                <Switch
                  checked={gaConfig.ga_enabled}
                  onCheckedChange={(v) => setGaConfig((prev) => ({ ...prev, ga_enabled: v }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t">
              <div className="flex items-center justify-between p-3 rounded-xl border border-border">
                <div className="pr-2">
                  <p className="text-xs font-semibold">Outbound &amp; WhatsApp</p>
                  <p className="text-[11px] text-muted-foreground">Track external &amp; wa.me clicks</p>
                </div>
                <Switch
                  checked={gaConfig.track_outbound_clicks}
                  onCheckedChange={(v) => setGaConfig((prev) => ({ ...prev, track_outbound_clicks: v }))}
                />
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl border border-border">
                <div className="pr-2">
                  <p className="text-xs font-semibold">Track Logged-In Users</p>
                  <p className="text-[11px] text-muted-foreground">Include authenticated travellers</p>
                </div>
                <Switch
                  checked={gaConfig.track_logged_in_users}
                  onCheckedChange={(v) => setGaConfig((prev) => ({ ...prev, track_logged_in_users: v }))}
                />
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl border border-border">
                <div className="pr-2">
                  <p className="text-xs font-semibold">Anonymize Visitor IP</p>
                  <p className="text-[11px] text-muted-foreground">Privacy-safe IP masking</p>
                </div>
                <Switch
                  checked={gaConfig.anonymize_ip}
                  onCheckedChange={(v) => setGaConfig((prev) => ({ ...prev, anonymize_ip: v }))}
                />
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl border border-border">
                <div className="pr-2">
                  <p className="text-xs font-semibold">GA4 DebugView Mode</p>
                  <p className="text-[11px] text-muted-foreground">Stream to GA4 DebugView</p>
                </div>
                <Switch
                  checked={gaConfig.debug_mode}
                  onCheckedChange={(v) => setGaConfig((prev) => ({ ...prev, debug_mode: v }))}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {missingTable && (
        <Card className="border-amber-300 bg-amber-50/70 rounded-2xl">
          <CardContent className="p-4 flex items-start gap-3 text-sm text-amber-900">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-semibold">Traffic table migration pending</p>
              <p className="text-xs mt-1">
                Run <code>supabase/migrations/20261202000001_site_traffic_events.sql</code> in your Supabase SQL Editor to start recording live visitor sources.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4 Compact KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Right Now (5m)</p>
              <p className="text-3xl font-black mt-1 text-emerald-700">{activeSessions5m}</p>
              <p className="text-[11px] text-muted-foreground mt-1">Live active sessions</p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Page Views ({timeWindow})</p>
              <p className="text-3xl font-black mt-1">{filteredEvents.length}</p>
              <p className="text-[11px] text-muted-foreground mt-1">{uniqueSessions} unique visitors</p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Globe className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Meta Ads Traffic</p>
              <p className="text-3xl font-black mt-1 text-blue-700">{metaStats.total}</p>
              <p className="text-[11px] text-muted-foreground mt-1">
                IG {metaStats.ig} · FB {metaStats.fb}
                {metaStats.msg > 0 ? ` · Msg ${metaStats.msg}` : ""}
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <Megaphone className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Google Search &amp; Ads</p>
              <p className="text-3xl font-black mt-1 text-emerald-700">{googleCount}</p>
              <p className="text-[11px] text-muted-foreground mt-1">
                {events.length > 0 ? `${Math.round((googleCount / events.length) * 100)}% of total` : "0% of total"}
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Search className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Traffic by Acquisition Source</CardTitle>
            <CardDescription>Detected via UTM tags, click IDs (fbclid/gclid), referrer &amp; Meta in-app browser</CardDescription>
          </CardHeader>
          <CardContent>
            {loading && events.length === 0 ? (
              <Skeleton className="h-60 w-full rounded-xl" />
            ) : sourceBreakdown.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">
                No visitor events recorded in this window yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={sourceBreakdown} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="visits" name="Page Views" radius={[8, 8, 0, 0]}>
                    {sourceBreakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Source Share</CardTitle>
            <CardDescription>Proportion of visits by channel</CardDescription>
          </CardHeader>
          <CardContent>
            {sourceBreakdown.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">
                Waiting for traffic...
              </div>
            ) : (
              <div className="space-y-3">
                <ResponsiveContainer width="100%" height={165}>
                  <PieChart>
                    <Pie
                      data={sourceBreakdown}
                      dataKey="visits"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={68}
                      paddingAngle={2}
                    >
                      {sourceBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1.5 text-xs">
                  {sourceBreakdown.slice(0, 4).map((s) => (
                    <div key={s.name} className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.name}
                      </span>
                      <span className="font-semibold">{s.visitors} visitors · {s.visits} views</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 3 Minimal, Info-Rich Breakdown Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 1. Meta & Campaigns */}
        <Card className="rounded-2xl">
          <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Meta Ads &amp; Campaigns</CardTitle>
              <CardDescription className="text-xs">Facebook, Instagram &amp; UTM tags</CardDescription>
            </div>
            <div className="flex gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px] gap-1 rounded-lg px-2"
                onClick={() => {
                  navigator.clipboard.writeText(META_UTM_TEMPLATE);
                  toast.success("Meta Ads Manager UTM parameters copied!");
                }}
              >
                <Copy className="h-3 w-3" /> UTM
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px] gap-1 rounded-lg px-2"
                onClick={() =>
                  window.open(
                    `${window.location.origin}/?utm_source=ig&utm_medium=paid_social&utm_campaign=meta_test_campaign&utm_content=reel_creative_1&placement=Instagram_Reels&fbclid=test_${Date.now()}`,
                    "_blank"
                  )
                }
              >
                <ExternalLink className="h-3 w-3" /> Test
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-pink-50 border border-pink-100 p-2">
                <p className="text-[10px] text-pink-700 font-medium">Instagram</p>
                <p className="text-base font-bold text-pink-800">{metaStats.ig}</p>
              </div>
              <div className="rounded-xl bg-blue-50 border border-blue-100 p-2">
                <p className="text-[10px] text-blue-700 font-medium">Facebook</p>
                <p className="text-base font-bold text-blue-800">{metaStats.fb}</p>
              </div>
              <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-2">
                <p className="text-[10px] text-indigo-700 font-medium">Messenger</p>
                <p className="text-base font-bold text-indigo-800">{metaStats.msg}</p>
              </div>
            </div>

            {topCampaigns.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {topCampaigns.map((c) => (
                  <div key={`${c.source}-${c.campaign}`} className="flex items-center justify-between py-1 border-b last:border-0">
                    <div className="truncate pr-2">
                      <p className="font-medium truncate">{c.campaign}</p>
                      {c.sub && <p className="text-[10px] text-muted-foreground truncate">{c.sub}</p>}
                    </div>
                    <Badge variant="secondary" className="shrink-0">{c.count}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Click <strong>UTM</strong> to copy Meta Ads Manager dynamic parameters (<code>site_source_name</code>, <code>placement</code>, <code>campaign.name</code>).
              </p>
            )}
          </CardContent>
        </Card>

        {/* 2. Top Pages & Devices */}
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top Pages &amp; Devices</CardTitle>
            <CardDescription className="text-xs">Most visited routes &amp; OS breakdown</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {topPages.length === 0 ? (
              <p className="text-muted-foreground py-2">No page views yet.</p>
            ) : (
              <div className="space-y-1.5">
                {topPages.map((p) => (
                  <div key={p.path} className="flex items-center justify-between py-1 border-b last:border-0">
                    <code className="font-mono truncate max-w-[78%]">{p.path}</code>
                    <Badge variant="secondary">{p.count}</Badge>
                  </div>
                ))}
              </div>
            )}

            {osBreakdown.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t">
                {osBreakdown.map(([os, cnt]) => (
                  <Badge key={os} variant="outline" className="text-[11px] font-normal">
                    {os}: <strong className="ml-1">{cnt}</strong>
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 3. Audience Demographics (Booked Travellers + GA4 note) */}
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Traveller Demographics</CardTitle>
            <CardDescription className="text-xs">
              Booked travellers ({travellerDemographics.total}) · Visitor age/gender in GA4 Signals
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-muted/50 p-2 border">
                <p className="text-[10px] text-muted-foreground">Male</p>
                <p className="text-base font-bold">{travellerDemographics.male}</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-2 border">
                <p className="text-[10px] text-muted-foreground">Female</p>
                <p className="text-base font-bold">{travellerDemographics.female}</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-2 border">
                <p className="text-[10px] text-muted-foreground">Other</p>
                <p className="text-base font-bold">{travellerDemographics.other}</p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center pt-1">
              {travellerDemographics.ages.map((b) => (
                <div key={b.label} className="rounded-lg border px-1.5 py-1.5">
                  <p className="text-[10px] text-muted-foreground">{b.label}</p>
                  <p className="font-bold text-sm">{b.count}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Live Visitor Feed */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Live Visitor Feed</CardTitle>
          <CardDescription>Most recent page visits updating in real time</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Page</TableHead>
                <TableHead>Campaign / Ad</TableHead>
                <TableHead>Platform / Device</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEvents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    No traffic events found for the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                filteredEvents.slice(0, 50).map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDistanceToNow(new Date(e.created_at), { addSuffix: true })}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`text-[11px] whitespace-nowrap ${SOURCE_BADGE[e.source_channel] || ""}`}>
                        {formatSourceLabel(e)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono max-w-[200px] truncate">{e.page_path}</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[220px] truncate">
                      {e.utm_campaign
                        ? `${e.utm_campaign}${e.ad_name ? ` · ${e.ad_name}` : e.ad_set ? ` · ${e.ad_set}` : ""}`
                        : e.referrer || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        {e.device_type === "mobile" ? (
                          <Smartphone className="h-3.5 w-3.5" />
                        ) : e.device_type === "tablet" ? (
                          <Tablet className="h-3.5 w-3.5" />
                        ) : (
                          <Monitor className="h-3.5 w-3.5" />
                        )}
                        {[e.os_name, e.browser_name].filter(Boolean).join(" · ") || e.device_type || "Desktop"}
                      </span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
