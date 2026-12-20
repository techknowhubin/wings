import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Bell,
  CalendarCheck,
  CheckCheck,
  Compass,
  RefreshCw,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";

type AdminNotificationCategory =
  | "wing_pass"
  | "flock_proposal"
  | "kyc"
  | "host_request"
  | "booking"
  | "system";

interface AdminNotificationItem {
  id: string;
  category: AdminNotificationCategory;
  title: string;
  description: string;
  createdAt: string;
  to: string;
  isNew?: boolean;
}

function getCategoryMeta(category: AdminNotificationCategory) {
  switch (category) {
    case "wing_pass":
      return {
        label: "Wing Pass",
        icon: ShieldCheck,
        badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      };
    case "flock_proposal":
      return {
        label: "Flock Proposal",
        icon: Users,
        badgeClass: "bg-emerald-100 text-[#005445] border-emerald-200",
      };
    case "kyc":
      return {
        label: "Traveller KYC",
        icon: ShieldCheck,
        badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
      };
    case "host_request":
      return {
        label: "Host Request",
        icon: Store,
        badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
      };
    case "booking":
      return {
        label: "New Booking",
        icon: CalendarCheck,
        badgeClass: "bg-teal-100 text-teal-800 border-teal-200",
      };
    default:
      return {
        label: "Alert",
        icon: Compass,
        badgeClass: "bg-muted text-muted-foreground border-border",
      };
  }
}

export default function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<AdminNotificationItem[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem("xplorwing_admin_seen_notifs");
      return saved ? new Set(JSON.parse(saved) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const persistSeen = (next: Set<string>) => {
    try {
      localStorage.setItem("xplorwing_admin_seen_notifs", JSON.stringify(Array.from(next).slice(-200)));
    } catch {
      // ignore storage errors
    }
  };

  const fetchAdminNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [
        wingPassRes,
        proposalsRes,
        kycRes,
        hostReqRes,
        dbNotifRes,
      ] = await Promise.all([
        (supabase as any)
          .from("flock_wing_pass")
          .select("id, full_name, phone, id_type, status, created_at")
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(20),
        (supabase as any)
          .from("flock_proposals")
          .select("id, title, origin_city, destination, departure_date, status, created_at")
          .eq("status", "submitted")
          .order("created_at", { ascending: false })
          .limit(20),
        (supabase as any)
          .from("user_documents")
          .select("id, doc_type, status, created_at")
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(10),
        supabase
          .from("listing_type_requests")
          .select("id, requested_type, status, created_at")
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(10),
        supabase
          .from("notifications")
          .select("id, title, message, type, is_read, created_at")
          .eq("user_id", user.id)
          .eq("is_read", false)
          .order("created_at", { ascending: false })
          .limit(15),
      ]);

      const collected: AdminNotificationItem[] = [];

      if (Array.isArray(wingPassRes.data)) {
        for (const wp of wingPassRes.data) {
          collected.push({
            id: `wing_pass:${wp.id}`,
            category: "wing_pass",
            title: `Wing Pass Verification: ${wp.full_name || "Explorer"}`,
            description: `${(wp.id_type || "ID").toUpperCase()} submitted · ${wp.phone || "Pending review"}`,
            createdAt: wp.created_at || new Date().toISOString(),
            to: "/admin/flocks?tab=verification",
          });
        }
      }

      if (Array.isArray(proposalsRes.data)) {
        for (const pr of proposalsRes.data) {
          collected.push({
            id: `flock_proposal:${pr.id}`,
            category: "flock_proposal",
            title: `Flock Approval Needed: ${pr.title || "New Proposal"}`,
            description: `${pr.origin_city || "Bengaluru"} → ${pr.destination || "Destination"} · ${pr.departure_date || ""}`,
            createdAt: pr.created_at || new Date().toISOString(),
            to: "/admin/flocks?tab=proposals",
          });
        }
      }

      if (Array.isArray(kycRes.data)) {
        for (const doc of kycRes.data) {
          collected.push({
            id: `kyc:${doc.id}`,
            category: "kyc",
            title: "Traveller KYC Pending",
            description: `${doc.doc_type || "Document"} awaiting verification`,
            createdAt: doc.created_at || new Date().toISOString(),
            to: "/admin/traveller-kyc",
          });
        }
      }

      if (Array.isArray(hostReqRes.data)) {
        for (const req of hostReqRes.data) {
          collected.push({
            id: `host_request:${req.id}`,
            category: "host_request",
            title: "New Host Request",
            description: `Requested listing type: ${req.requested_type || "Partner"}`,
            createdAt: req.created_at || new Date().toISOString(),
            to: "/admin/providers",
          });
        }
      }

      if (Array.isArray(dbNotifRes.data)) {
        for (const n of dbNotifRes.data) {
          collected.push({
            id: `notif:${n.id}`,
            category: "system",
            title: n.title || "Admin Alert",
            description: n.message || "",
            createdAt: n.created_at || new Date().toISOString(),
            to: "/admin",
          });
        }
      }

      collected.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      setItems((prev) => {
        const realtimeOnly = prev.filter((p) => p.id.startsWith("rt:"));
        const merged = [...realtimeOnly, ...collected];
        const seen = new Set<string>();
        return merged.filter((item) => {
          if (seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        });
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void fetchAdminNotifications();

    const interval = window.setInterval(() => {
      void fetchAdminNotifications();
    }, 30_000);

    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    const pushRealtime = (item: AdminNotificationItem, nativeTitle: string, nativeBody: string) => {
      setItems((prev) => [item, ...prev.filter((p) => p.id !== item.id)]);
      if ("Notification" in window && Notification.permission === "granted") {
        const n = new Notification(nativeTitle, {
          body: nativeBody,
          icon: "/icon-192x192.png",
        });
        n.onclick = () => {
          window.focus();
          n.close();
          navigate(item.to);
        };
      }
    };

    const channel = supabase
      .channel("admin_live_notifications")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "flock_wing_pass" },
        () => void fetchAdminNotifications()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "flock_proposals" },
        () => void fetchAdminNotifications()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_documents" },
        () => void fetchAdminNotifications()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "listing_type_requests" },
        () => void fetchAdminNotifications()
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "cab_bookings" },
        (payload) => {
          const b: any = payload.new;
          const amount = Number(b.fare_amount || 0);
          pushRealtime(
            {
              id: `rt:cab:${b.id || Date.now()}`,
              category: "booking",
              title: "New Cab Booking Received",
              description: `Fare: ₹${amount.toLocaleString("en-IN")}`,
              createdAt: b.created_at || new Date().toISOString(),
              to: "/admin/cab-bookings",
              isNew: true,
            },
            "New Cab Booking Received",
            `Amount: ₹${amount.toLocaleString("en-IN")}`
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "bookings" },
        (payload) => {
          const b: any = payload.new;
          const amount = Number(b.total_price || 0);
          pushRealtime(
            {
              id: `rt:booking:${b.id || Date.now()}`,
              category: "booking",
              title: "New Booking Received",
              description: `${b.listing_type || "Stay/Experience"} · ₹${amount.toLocaleString("en-IN")}`,
              createdAt: b.created_at || new Date().toISOString(),
              to: "/admin/bookings",
              isNew: true,
            },
            "New Booking Received",
            `Amount: ₹${amount.toLocaleString("en-IN")}`
          );
        }
      )
      .subscribe();

    return () => {
      window.clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [user, fetchAdminNotifications, navigate]);

  const unreadItems = items.filter((i) => !dismissedIds.has(i.id));
  const unreadCount = unreadItems.length;

  const markAllRead = () => {
    const next = new Set(dismissedIds);
    items.forEach((i) => next.add(i.id));
    setDismissedIds(next);
    persistSeen(next);
  };

  const handleOpenNotification = (item: AdminNotificationItem) => {
    const next = new Set(dismissedIds);
    next.add(item.id);
    setDismissedIds(next);
    persistSeen(next);
    setOpen(false);
    navigate(item.to);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) void fetchAdminNotifications();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Admin notifications"
          className="relative rounded-xl"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center border-2 border-background">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] sm:w-[400px] p-0 rounded-2xl shadow-xl border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#005445]" />
            <span className="text-sm font-bold">Notifications</span>
            {items.length > 0 && (
              <Badge variant="secondary" className="text-[10px] h-5">
                {items.length} pending
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-lg"
              onClick={() => void fetchAdminNotifications()}
              title="Refresh notifications"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px] text-[#005445]"
                onClick={markAllRead}
              >
                <CheckCheck className="h-3.5 w-3.5 mr-1" />
                Mark read
              </Button>
            )}
          </div>
        </div>

        <div className="max-h-[380px] overflow-y-auto divide-y divide-border">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              {loading ? "Loading notifications..." : "No pending user notifications right now."}
            </div>
          ) : (
            items.map((item) => {
              const meta = getCategoryMeta(item.category);
              const Icon = meta.icon;
              const isUnread = !dismissedIds.has(item.id);
              let relTime = "";
              try {
                relTime = formatDistanceToNow(new Date(item.createdAt), { addSuffix: true });
              } catch {
                relTime = "";
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenNotification(item)}
                  className={`w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors flex items-start gap-3 ${
                    isUnread ? "bg-[#005445]/[0.04]" : ""
                  }`}
                >
                  <div className="h-8 w-8 rounded-xl bg-[#005445]/10 text-[#005445] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                      {relTime && (
                        <span className="text-[10px] text-muted-foreground shrink-0">{relTime}</span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-foreground leading-snug line-clamp-1">
                      {item.title}
                    </p>
                    {item.description && (
                      <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">
                        {item.description}
                      </p>
                    )}
                  </div>
                  {isUnread && (
                    <span className="h-2 w-2 rounded-full bg-[#005445] shrink-0 mt-2" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
