import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Activity,
  CalendarCheck,
  Car,
  CheckCircle2,
  Compass,
  MapPin,
  MessageCircle,
  Phone,
  PlusCircle,
  RefreshCw,
  ChevronRight,
  Clock,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { formatOrderNumber } from "@/lib/orderNumber";

interface OpsItem {
  id: string;
  kind: "cab" | "experience";
  orderNo: string;
  title: string;
  subtitle: string;
  dateStr: string;
  amount: number;
  bookingStatus: string;
  paymentStatus: string;
  phone?: string;
  detailPath: string;
  createdAt: string;
}

export default function AdminMobileOps() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<"all" | "pending" | "today">("all");
  const [stats, setStats] = useState({
    pendingCabs: 0,
    pendingExp: 0,
    todayTrips: 0,
    liveVisitors: 0,
  });
  const [items, setItems] = useState<OpsItem[]>([]);

  const todayStr = new Date().toISOString().split("T")[0];

  const loadOps = async () => {
    setLoading(true);
    try {
      const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const [cabRes, expRes, trafficRes] = await Promise.all([
        supabase
          .from("cab_bookings")
          .select("id, booking_id, pickup_location, drop_location, travel_date, pickup_time, cab_type, booking_source, fare_amount, booking_status, payment_status, customer_name, customer_phone, created_at, bookings(notes)")
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("package_bookings")
          .select("id, booking_ref, total_amount, booking_status, payment_status, travel_date, pax_count, created_at, tour_packages(name, destination), package_travellers(name, mobile)")
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("site_traffic_events" as any)
          .select("session_id")
          .gte("created_at", fiveMinAgo),
      ]);

      const cabRows = (cabRes.data as any[]) || [];
      const expRows = (expRes.data as any[]) || [];
      const trafficRows = (trafficRes.data as any[]) || [];

      const liveSet = new Set(trafficRows.map((r) => r.session_id));

      const mappedCabs: OpsItem[] = cabRows.map((c) => {
        let parsedNotes: any = {};
        try {
          if (c.bookings?.notes) {
            parsedNotes = typeof c.bookings.notes === "string" ? JSON.parse(c.bookings.notes) : c.bookings.notes;
          }
        } catch {}
        const name = c.customer_name || parsedNotes?.primaryGuest?.name || "Cab Guest";
        const phone = c.customer_phone || parsedNotes?.primaryGuest?.phone || "";
        const isOutstation = c.booking_source === "outstation_cab";
        return {
          id: c.id,
          kind: "cab",
          orderNo: formatOrderNumber({ id: c.booking_id || c.id, listing_type: c.booking_source || "cab" }),
          title: `${name} · ${c.cab_type || "Cab"}`,
          subtitle: `${c.pickup_location || "—"} → ${c.drop_location || "—"}`,
          dateStr: String(c.travel_date || "").slice(0, 10),
          amount: Number(c.fare_amount || 0),
          bookingStatus: c.booking_status || "pending",
          paymentStatus: c.payment_status || "pending",
          phone,
          detailPath: isOutstation ? `/admin/outstation-cabs/${c.booking_id}` : `/admin/cab-bookings/${c.booking_id}`,
          createdAt: c.created_at,
        };
      });

      const mappedExp: OpsItem[] = expRows.map((e) => {
        const primary = e.package_travellers?.[0];
        return {
          id: e.id,
          kind: "experience",
          orderNo: formatOrderNumber({ booking_ref: e.booking_ref, is_package_booking: true }),
          title: `${primary?.name || "Guest"} · ${e.tour_packages?.name || "Experience"}`,
          subtitle: `${e.pax_count || 1} Pax · ${e.tour_packages?.destination || ""}`,
          dateStr: String(e.travel_date || "").slice(0, 10),
          amount: Number(e.total_amount || 0),
          bookingStatus: e.booking_status || "pending",
          paymentStatus: e.payment_status || "pending",
          phone: primary?.mobile || "",
          detailPath: `/admin/package-bookings/${e.id}`,
          createdAt: e.created_at,
        };
      });

      const combined = [...mappedCabs, ...mappedExp].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      setStats({
        pendingCabs: mappedCabs.filter((c) => c.bookingStatus === "pending").length,
        pendingExp: mappedExp.filter((e) => e.bookingStatus === "pending").length,
        todayTrips: combined.filter((i) => i.dateStr === todayStr).length,
        liveVisitors: liveSet.size,
      });
      setItems(combined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOps();
  }, []);

  const handleQuickConfirm = async (item: OpsItem) => {
    setConfirmingId(item.id);
    try {
      if (item.kind === "experience") {
        const { error } = await supabase
          .from("package_bookings")
          .update({ booking_status: "confirmed" } as any)
          .eq("id", item.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("cab_bookings")
          .update({ booking_status: "confirmed" } as any)
          .eq("id", item.id);
        if (error) throw error;
      }
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, bookingStatus: "confirmed" } : x))
      );
      toast.success(`${item.orderNo} confirmed`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to confirm booking");
    } finally {
      setConfirmingId(null);
    }
  };

  const visibleItems = items.filter((i) => {
    if (activeFilter === "pending") return i.bookingStatus === "pending";
    if (activeFilter === "today") return i.dateStr === todayStr;
    return true;
  });

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#005445]">
            Daily Operations
          </h1>
          <p className="text-xs text-muted-foreground">
            Mobile-first command center for bookings, calls &amp; live traffic
          </p>
        </div>
        <Button variant="outline" size="sm" className="rounded-xl gap-1.5 h-9" onClick={loadOps}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Sync
        </Button>
      </div>

      {/* 2x2 Compact Pulse Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => setActiveFilter("pending")}
          className="text-left rounded-2xl border bg-card p-3.5 shadow-sm active:scale-[0.98] transition-transform"
        >
          <p className="text-[11px] text-muted-foreground font-medium">Pending Cabs</p>
          <p className="text-2xl font-black text-amber-600 mt-0.5">{stats.pendingCabs}</p>
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter("pending")}
          className="text-left rounded-2xl border bg-card p-3.5 shadow-sm active:scale-[0.98] transition-transform"
        >
          <p className="text-[11px] text-muted-foreground font-medium">Pending Exp</p>
          <p className="text-2xl font-black text-amber-600 mt-0.5">{stats.pendingExp}</p>
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter("today")}
          className="text-left rounded-2xl border bg-card p-3.5 shadow-sm active:scale-[0.98] transition-transform"
        >
          <p className="text-[11px] text-muted-foreground font-medium">Today&apos;s Trips</p>
          <p className="text-2xl font-black text-[#005445] mt-0.5">{stats.todayTrips}</p>
        </button>
        <button
          type="button"
          onClick={() => navigate("/admin/live-traffic")}
          className="text-left rounded-2xl border bg-card p-3.5 shadow-sm active:scale-[0.98] transition-transform"
        >
          <p className="text-[11px] text-muted-foreground font-medium flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live Visitors
          </p>
          <p className="text-2xl font-black text-emerald-700 mt-0.5">{stats.liveVisitors}</p>
        </button>
      </div>

      {/* Quick Actions Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <Button
          type="button"
          onClick={() => navigate("/admin/manual-bookings")}
          className="h-12 rounded-2xl bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 justify-start gap-2.5 px-3.5 text-xs font-bold"
        >
          <PlusCircle className="h-4 w-4 shrink-0" />
          New Cab Booking
        </Button>
        <Button
          type="button"
          onClick={() => navigate("/admin/experiences/manual-bookings")}
          className="h-12 rounded-2xl bg-[#E5F76D] text-[#005445] hover:bg-[#d7eb58] justify-start gap-2.5 px-3.5 text-xs font-bold"
        >
          <Compass className="h-4 w-4 shrink-0" />
          New Experience
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate("/admin/cab-bookings")}
          className="h-12 rounded-2xl justify-start gap-2.5 px-3.5 text-xs font-semibold"
        >
          <Car className="h-4 w-4 text-[#005445] shrink-0" />
          Airport &amp; Local
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate("/admin/outstation-cabs")}
          className="h-12 rounded-2xl justify-start gap-2.5 px-3.5 text-xs font-semibold"
        >
          <MapPin className="h-4 w-4 text-[#005445] shrink-0" />
          Outstation Cabs
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate("/admin/package-bookings")}
          className="h-12 rounded-2xl justify-start gap-2.5 px-3.5 text-xs font-semibold"
        >
          <CalendarCheck className="h-4 w-4 text-[#005445] shrink-0" />
          All Experiences
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate("/admin/live-traffic")}
          className="h-12 rounded-2xl justify-start gap-2.5 px-3.5 text-xs font-semibold"
        >
          <Activity className="h-4 w-4 text-emerald-600 shrink-0" />
          Live Traffic
        </Button>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2">
        {(
          [
            { key: "all", label: `All Recent (${items.length})` },
            { key: "pending", label: "Pending Action" },
            { key: "today", label: "Today's Travel" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveFilter(tab.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              activeFilter === tab.key
                ? "bg-[#005445] text-white"
                : "bg-card border text-muted-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Mobile-First Booking Cards */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            No bookings match this filter right now.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleItems.slice(0, 25).map((item) => {
            const cleanPhone = String(item.phone || "").replace(/\D/g, "");
            const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
            return (
              <Card key={`${item.kind}-${item.id}`} className="rounded-2xl shadow-sm overflow-hidden">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {item.kind === "cab" ? "Cab" : "Experience"}
                        </Badge>
                        <code className="text-[11px] font-mono text-muted-foreground">
                          {item.orderNo}
                        </code>
                      </div>
                      <p className="font-bold text-sm text-foreground mt-1 truncate">{item.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-black text-base text-[#005445]">
                        ₹{item.amount.toLocaleString("en-IN")}
                      </p>
                      {item.dateStr && (
                        <p className="text-[11px] text-muted-foreground flex items-center justify-end gap-1 mt-0.5">
                          <Clock className="h-3 w-3" /> {item.dateStr}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={`text-[10px] capitalize ${
                          item.bookingStatus === "confirmed"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : item.bookingStatus === "completed"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {item.bookingStatus}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] capitalize ${
                          item.paymentStatus === "completed"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-50 text-slate-700 border-slate-200"
                        }`}
                      >
                        Pay: {item.paymentStatus}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {cleanPhone && (
                        <>
                          <a
                            href={`tel:${cleanPhone}`}
                            className="h-8 w-8 rounded-xl border flex items-center justify-center text-[#005445] hover:bg-muted"
                            title="Call customer"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                          <a
                            href={`https://wa.me/${waPhone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="h-8 w-8 rounded-xl border border-green-200 bg-green-50 flex items-center justify-center text-green-700 hover:bg-green-100"
                            title="WhatsApp customer"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        </>
                      )}
                      {item.bookingStatus === "pending" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={confirmingId === item.id}
                          onClick={() => handleQuickConfirm(item)}
                          className="h-8 text-xs rounded-xl gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Confirm
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => navigate(item.detailPath)}
                        className="h-8 text-xs rounded-xl bg-[#005445] text-white hover:bg-[#005445]/90 gap-1"
                      >
                        Manage <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
