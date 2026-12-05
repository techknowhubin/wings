import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useCookieConsent } from "@/contexts/CookieConsentContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import {
  buildWhatsAppHref,
  DEFAULT_WHATSAPP_BUTTON_CONFIG,
  fetchWhatsAppButtonSettings,
  normalizeWhatsAppConfig,
  WHATSAPP_CONFIG_UPDATED_EVENT,
  type WhatsAppButtonConfig,
} from "@/lib/whatsappMessages";
import whatsappConcierge from "@/assets/whatsapp-concierge.png";
import waIcon from "@/assets/social/whatsapp.png";

const MOBILE_AUTO_CLOSE_MS = 4000;

const WhatsAppButton = () => {
  const { hasResponded } = useCookieConsent();
  const location = useLocation();
  const isMobileViewport = useIsMobile();
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [waConfig, setWaConfig] = useState<WhatsAppButtonConfig>(
    DEFAULT_WHATSAPP_BUTTON_CONFIG
  );
  const [supportWhatsApp, setSupportWhatsApp] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mql = window.matchMedia("(hover: none), (pointer: coarse)");
    const update = () => setIsTouchDevice(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const result = await fetchWhatsAppButtonSettings();
      if (!active) return;
      setWaConfig(result.config);
      setSupportWhatsApp(result.supportWhatsApp);
    };

    void load();

    const handleLocalUpdate = (event: Event) => {
      const detail = (event as CustomEvent<WhatsAppButtonConfig>).detail;
      if (detail) {
        setWaConfig(normalizeWhatsAppConfig(detail));
      } else {
        void load();
      }
    };

    window.addEventListener(WHATSAPP_CONFIG_UPDATED_EVENT, handleLocalUpdate);

    const channel = supabase
      .channel("whatsapp-button-settings-sync")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "platform_settings" },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (!row) return;
          if (typeof row.support_whatsapp === "string") {
            setSupportWhatsApp(row.support_whatsapp);
          }
          if (row.whatsapp_button_messages && typeof row.whatsapp_button_messages === "object") {
            const raw = row.whatsapp_button_messages as Record<string, unknown>;
            if (Object.keys(raw).length > 0) {
              setWaConfig(normalizeWhatsAppConfig(raw));
            }
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener(WHATSAPP_CONFIG_UPDATED_EVENT, handleLocalUpdate);
      void supabase.removeChannel(channel);
    };
  }, []);

  const isMobileOrTouch = isMobileViewport || isTouchDevice;

  // Auto-close after 4 seconds on mobile / touch devices
  useEffect(() => {
    if (!expanded || !isMobileOrTouch) return;

    const timer = window.setTimeout(() => {
      setExpanded(false);
    }, MOBILE_AUTO_CLOSE_MS);

    return () => window.clearTimeout(timer);
  }, [expanded, isMobileOrTouch]);

  // Close smoothly if user taps/clicks outside while expanded
  useEffect(() => {
    if (!expanded) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown, { passive: true });
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [expanded]);

  // Collapse when route changes
  useEffect(() => {
    setExpanded(false);
  }, [location.pathname]);

  const computeHref = useCallback(
    () => buildWhatsAppHref(waConfig, location.pathname, supportWhatsApp),
    [waConfig, location.pathname, supportWhatsApp]
  );

  // Hide only on internal Admin & Hub Partner dashboards
  if (
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/hub")
  ) {
    return null;
  }

  const waHref = computeHref();

  return (
    <div
      ref={wrapRef}
      className={`wa-wrap${!hasResponded ? " wa--shifted" : ""}`}
      onMouseEnter={() => {
        if (!isMobileOrTouch) setExpanded(true);
      }}
      onMouseLeave={() => {
        if (!isMobileOrTouch) setExpanded(false);
      }}
    >
      <a
        href={waHref}
        target="_blank"
        rel="noreferrer"
        aria-label="Need help? Let's connect on WhatsApp"
        aria-expanded={expanded}
        onMouseEnter={(e) => {
          // Refresh href on hover so dynamic page titles loaded async are reflected
          e.currentTarget.href = computeHref();
        }}
        onClick={(e) => {
          e.currentTarget.href = computeHref();
          if (!expanded) {
            e.preventDefault();
            setExpanded(true);
          } else if (isMobileOrTouch) {
            setExpanded(false);
          }
        }}
        style={{
          transition:
            "box-shadow 360ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="flex items-center h-[50px] sm:h-[56px] p-[3px] rounded-full overflow-hidden bg-[#E5F76D] border border-[#005445]/20 shadow-[0_8px_24px_rgba(0,84,69,0.22)] hover:shadow-[0_10px_28px_rgba(0,84,69,0.28)] active:scale-[0.97] cursor-pointer select-none no-underline"
      >
        {/* Left: Clean Round Character Icon with 3px pill inset */}
        <div
          className={`relative w-[42px] h-[42px] sm:w-[48px] sm:h-[48px] shrink-0 rounded-full overflow-hidden bg-white/60 transition-transform duration-300 ease-out ${
            expanded ? "scale-[1.03]" : "scale-100"
          }`}
        >
          <img
            src={whatsappConcierge}
            alt="Need help?"
            className="w-full h-full rounded-full object-cover block"
          />
        </div>

        {/* Smoothly expanding right portion using CSS Grid track interpolation (0fr <-> 1fr) */}
        <div
          aria-hidden={!expanded}
          style={{
            display: "grid",
            gridTemplateColumns: expanded ? "1fr" : "0fr",
            gridTemplateRows: "minmax(0, 1fr)",
            transition: expanded
              ? "grid-template-columns 420ms cubic-bezier(0.22, 1, 0.36, 1)"
              : "grid-template-columns 400ms cubic-bezier(0.32, 0.72, 0, 1)",
          }}
          className={`items-center h-full shrink-0 overflow-hidden ${
            expanded ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          <div className="min-w-0 min-h-0 overflow-hidden h-full flex items-center">
            <div
              style={{
                transition: expanded
                  ? "opacity 280ms ease-out 70ms, transform 380ms cubic-bezier(0.22, 1, 0.36, 1) 30ms"
                  : "opacity 180ms ease-in, transform 320ms cubic-bezier(0.32, 0.72, 0, 1)",
              }}
              className={`flex items-center h-full pl-3 gap-3 whitespace-nowrap ${
                expanded
                  ? "opacity-100 translate-x-0 scale-100"
                  : "opacity-0 -translate-x-2 scale-95"
              }`}
            >
              <div className="flex flex-col items-center justify-center gap-0.5 h-full py-1 text-center">
                <span className="text-[12px] font-bold text-[#005445] leading-none">
                  Need help?
                </span>
                <span className="text-[11px] font-semibold text-[#005445]/85 leading-none">
                  Let&apos;s connect
                </span>
              </div>

              <div className="w-[42px] h-[42px] sm:w-[48px] sm:h-[48px] shrink-0 rounded-full overflow-hidden flex items-center justify-center">
                <img
                  src={waIcon}
                  alt="WhatsApp"
                  className="w-full h-full rounded-full object-contain block"
                />
              </div>
            </div>
          </div>
        </div>
      </a>
    </div>
  );
};

export default WhatsAppButton;
