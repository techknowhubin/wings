import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  reconfigureTracking,
  trackOutboundClick,
  trackPageView,
} from "@/lib/trafficTracker";

export function TrafficTracker() {
  const location = useLocation();
  const { user } = useAuth();
  const lastTrackedRef = useRef<string>("");
  const [configReady, setConfigReady] = useState(false);

  useEffect(() => {
    const loadTrackingConfig = async () => {
      try {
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
          reconfigureTracking({
            ga_measurement_id: d.ga_measurement_id || import.meta.env.VITE_GA_MEASUREMENT_ID || "",
            ga_enabled: d.ga_enabled !== false,
            track_logged_in_users: d.track_logged_in_users !== false,
            track_outbound_clicks: d.track_outbound_clicks !== false,
            anonymize_ip: d.anonymize_ip !== false,
            debug_mode: Boolean(d.debug_mode),
          });
        } else {
          reconfigureTracking({
            ga_measurement_id: import.meta.env.VITE_GA_MEASUREMENT_ID || "",
          });
        }
      } finally {
        setConfigReady(true);
      }
    };

    void loadTrackingConfig();

    const channel = supabase
      .channel("platform-ga-settings-sync")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "platform_settings" },
        (payload) => {
          const d: any = payload.new;
          if (!d) return;
          reconfigureTracking({
            ga_measurement_id: d.ga_measurement_id || "",
            ga_enabled: d.ga_enabled !== false,
            track_logged_in_users: d.track_logged_in_users !== false,
            track_outbound_clicks: d.track_outbound_clicks !== false,
            anonymize_ip: d.anonymize_ip !== false,
            debug_mode: Boolean(d.debug_mode),
          });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("/")) return;
      try {
        const url = new URL(href, window.location.origin);
        if (url.hostname !== window.location.hostname) {
          trackOutboundClick(url.href);
        }
      } catch {
        // Ignore invalid URLs
      }
    };
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  useEffect(() => {
    if (!configReady) return;
    const key = `${location.pathname}${location.search}`;
    if (lastTrackedRef.current === key) return;
    lastTrackedRef.current = key;
    void trackPageView(location.pathname, location.search, Boolean(user));
  }, [configReady, location.pathname, location.search, user]);

  return null;
}
