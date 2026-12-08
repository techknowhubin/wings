import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Calendar,
  Compass,
  FileText,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { WingPassModal } from "@/components/flock/WingPassModal";
import {
  flockDb,
  formatINR,
  isFlockSchemaMissing,
  type FlockRecord,
  type FlockWingPass,
} from "@/lib/flock";

interface FlockWithCount extends FlockRecord {
  active_member_count: number;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  forming: { label: "Forming (Join Free)", className: "bg-sky-100 text-sky-800 border-sky-200" },
  confirming: { label: "Confirming (Pay Window)", className: "bg-amber-100 text-amber-800 border-amber-200" },
  confirmed: { label: "Confirmed", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  in_progress: { label: "In Progress", className: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  completed: { label: "Completed", className: "bg-slate-100 text-slate-700 border-slate-200" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-700 border-red-200" },
};

export default function Flocks() {
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const [flocks, setFlocks] = useState<FlockWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "small" | "led">("all");
  const [womenOnlyFilter, setWomenOnlyFilter] = useState(false);

  const [wingPass, setWingPass] = useState<FlockWingPass | null>(null);
  const [wingPassOpen, setWingPassOpen] = useState(false);

  const loadFlocks = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await flockDb
        .from<FlockRecord[]>("flocks")
        .select("*")
        .in("status", ["forming", "confirming", "confirmed", "in_progress"])
        .order("departure_date", { ascending: true });

      if (error) {
        if (isFlockSchemaMissing(error)) {
          setSchemaMissing(true);
        }
        setFlocks([]);
        return;
      }

      const list = data ?? [];
      const enriched = await Promise.all(
        list.map(async (f) => {
          const { data: roster } = await flockDb.rpc<Array<{ status: string }>>(
            "get_flock_public_roster",
            { p_flock_id: f.id }
          );
          const activeCount = (roster ?? []).filter(
            (m) => m.status === "queued" || m.status === "awaiting_payment" || m.status === "paid"
          ).length;
          return { ...f, active_member_count: activeCount };
        })
      );
      setFlocks(enriched);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFlocks();
  }, [loadFlocks]);

  useEffect(() => {
    if (!user?.id) {
      setWingPass(null);
      return;
    }
    flockDb
      .from<FlockWingPass>("flock_wing_pass")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle<FlockWingPass>()
      .then(({ data }) => {
        setWingPass(data ?? null);
      });
  }, [user?.id]);

  const filtered = flocks.filter((f) => {
    if (typeFilter !== "all" && f.flock_type !== typeFilter) return false;
    if (womenOnlyFilter && !f.women_only) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (
        !f.title.toLowerCase().includes(q) &&
        !f.destination.toLowerCase().includes(q) &&
        !f.origin_city.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1">
        {/* Hero */}
        <section className="bg-gradient-to-br from-[#005445] via-[#004438] to-[#022a22] text-white py-12 px-4">
          <div className="container mx-auto max-w-6xl space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <Badge className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D] font-semibold">
                  <Sparkles className="h-3.5 w-3.5 mr-1" />
                  Xplorwing Flock — Equal-Split Group Trips
                </Badge>
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
                  Travel Together, Split the Cost Equally
                </h1>
                <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                  Join a verified Small Flock (3–8 explorers with cab &amp; driver) or a Led Flock (15–25+ explorers with a freelance trip organizer). Joining is free until minimum headcount is reached — and your share drops as more explorers confirm.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Button asChild className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D]/90 font-semibold">
                  <Link to="/flocks/propose">
                    <Plus className="h-4 w-4 mr-1.5" /> Propose a Flock
                  </Link>
                </Button>
                <Button asChild variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
                  <Link to="/organizer/flocks">
                    <Compass className="h-4 w-4 mr-1.5" /> Organizer Portal
                  </Link>
                </Button>
                {user && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setWingPassOpen(true)}
                    className="border-white/30 bg-white/10 text-white hover:bg-white/20"
                  >
                    <ShieldCheck className="h-4 w-4 mr-1.5" />
                    {wingPass?.verification_status === "verified"
                      ? "Wing Pass Verified"
                      : wingPass
                        ? `Wing Pass (${wingPass.verification_status})`
                        : "Verify Wing Pass"}
                  </Button>
                )}
              </div>
            </div>

            {/* Quick Facts Bar */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
              {[
                { label: "Small Flocks", value: "3–8 Explorers · Driver Only" },
                { label: "Led Flocks", value: "15–25+ · Dedicated Organizer" },
                { label: "Price Guarantee", value: "Share drops as group grows" },
                { label: "Zero Risk Join", value: "Free until min group reaches" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5">
                  <p className="text-[11px] uppercase tracking-wide text-[#E5F76D] font-semibold">
                    {stat.label}
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-white mt-0.5">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Filters & Grid */}
        <section className="container mx-auto max-w-6xl px-4 py-8 space-y-6">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex flex-1 flex-wrap gap-2.5">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search destination, city, or trip..."
                  className="pl-9"
                />
              </div>

              <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as "all" | "small" | "led")}>
                <SelectTrigger className="w-[170px]">
                  <SelectValue placeholder="Flock Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Flock Types</SelectItem>
                  <SelectItem value="small">Small Flock (3–8)</SelectItem>
                  <SelectItem value="led">Led Flock (15–25+)</SelectItem>
                </SelectContent>
              </Select>

              <Button
                type="button"
                variant={womenOnlyFilter ? "default" : "outline"}
                onClick={() => setWomenOnlyFilter((v) => !v)}
                className={womenOnlyFilter ? "bg-[#005445] text-[#E5F76D]" : ""}
              >
                Women-Only
              </Button>
            </div>

            <Link
              to="/flocks/terms"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#005445] hover:underline"
            >
              <FileText className="h-3.5 w-3.5" /> Read Flock Terms &amp; Rules
            </Link>
          </div>

          {schemaMissing ? (
            <Card>
              <CardContent className="py-10 text-center space-y-2">
                <p className="text-base font-semibold">Flock Database Migration Pending</p>
                <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                  Apply <code className="bg-muted px-1.5 py-0.5 rounded text-xs">supabase/migrations/20261208000000_flock_system.sql</code> in Supabase SQL Editor, then create Flocks from <Link to="/admin/flocks" className="underline text-[#005445]">/admin/flocks</Link>.
                </p>
              </CardContent>
            </Card>
          ) : loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-[#005445]" />
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="py-14 text-center space-y-3">
                <Users className="h-10 w-10 mx-auto text-muted-foreground" />
                <h3 className="text-lg font-bold">No matching Flocks open right now</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  Have a destination and dates in mind? Propose your own Flock and Xplorwing will price and launch it!
                </p>
                <Button asChild className="bg-[#005445] text-[#E5F76D]">
                  <Link to="/flocks/propose">Propose a Flock</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.map((flock) => {
                const badge = STATUS_BADGE[flock.status] ?? STATUS_BADGE.forming;
                const progressPct = Math.min(
                  100,
                  Math.round((flock.active_member_count / Math.max(flock.max_members, 1)) * 100)
                );
                const lowestShare = Math.round(
                  flock.total_pool_cost / Math.max(flock.max_members, 1)
                );

                return (
                  <Card key={flock.id} className="overflow-hidden flex flex-col hover:shadow-lg transition-shadow">
                    <div className="relative h-44 bg-gradient-to-br from-[#005445] to-[#003128]">
                      {flock.cover_image && (
                        <img
                          src={flock.cover_image}
                          alt={flock.title}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <Badge variant="outline" className={badge.className}>
                          {badge.label}
                        </Badge>
                        <Badge className="bg-black/60 text-white border-0">
                          {flock.flock_type === "led" ? "Led Flock" : "Small Flock"}
                        </Badge>
                        {flock.trip_scope && flock.trip_scope !== "outstation" && (
                          <Badge className="bg-white/90 text-[#005445] border-0 capitalize">
                            {flock.trip_scope === "day_trip" ? "Day Trip" : "Local"}
                          </Badge>
                        )}
                        {flock.women_only && (
                          <Badge className="bg-pink-600 text-white border-0">Women-Only</Badge>
                        )}
                      </div>
                      <div className="absolute bottom-3 left-3 right-3 text-white">
                        <h3 className="font-bold text-lg leading-tight line-clamp-1">{flock.title}</h3>
                        <p className="text-xs text-white/85 flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3.5 w-3.5" />
                          {flock.origin_city} → {flock.destination}
                        </p>
                      </div>
                    </div>

                    <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {flock.departure_date} {flock.departure_time ? `· ${flock.departure_time}` : ""} → {flock.return_date}
                          </span>
                          {flock.age_band_restriction && (
                            <Badge variant="outline" className="text-[10px]">
                              Age {flock.age_band_restriction}
                            </Badge>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium">
                              {flock.active_member_count} / {flock.max_members} joined
                            </span>
                            <span className="text-muted-foreground">Min {flock.min_members}</span>
                          </div>
                          <Progress value={progressPct} className="h-2" />
                        </div>

                        <div className="rounded-lg bg-muted/40 p-2.5 text-xs space-y-1">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Current / Max Share</span>
                            <span className="font-bold text-[#005445] text-sm">
                              {formatINR(flock.current_per_person_price || flock.per_person_max_price)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[11px] text-muted-foreground">
                            <span>At full capacity ({flock.max_members})</span>
                            <span>Drops to {formatINR(lowestShare)}/person</span>
                          </div>
                        </div>
                      </div>

                      <Button asChild className="w-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90">
                        <Link to={`/flocks/${flock.id}`}>View Trip &amp; Join</Link>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <Footer />

      {user && (
        <WingPassModal
          open={wingPassOpen}
          onOpenChange={setWingPassOpen}
          userId={user.id}
          existingPass={wingPass}
          defaultName={profile?.full_name || ""}
          defaultPhone={profile?.phone || ""}
          onSubmitted={(saved) => setWingPass(saved)}
        />
      )}
    </div>
  );
}
