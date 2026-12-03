import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useCookieConsent } from "@/contexts/CookieConsentContext";
import whatsappConcierge from "@/assets/whatsapp-concierge.png";
import waIcon from "@/assets/social/whatsapp.png";

const WhatsAppButton = () => {
  const { hasResponded } = useCookieConsent();
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);

  // Hide only on internal Admin & Hub Partner dashboards
  if (
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/hub")
  ) {
    return null;
  }

  const waHref =
    "https://wa.me/919492986413?text=Hi%2C%20I%20need%20help%20with%20my%20Xplorwing%20trip";

  return (
    <>
      {expanded && (
        <div
          className="fixed inset-0 z-[84] md:hidden"
          onClick={() => setExpanded(false)}
          aria-hidden="true"
        />
      )}

      <div
        className={`wa-wrap${!hasResponded ? " wa--shifted" : ""}`}
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
      >
        <a
          href={waHref}
          target="_blank"
          rel="noreferrer"
          aria-label="Need help? Let's connect on WhatsApp"
          onClick={(e) => {
            if (!expanded) {
              e.preventDefault();
              setExpanded(true);
            }
          }}
          style={{
            transition:
              "box-shadow 300ms ease, transform 250ms ease",
          }}
          className="flex items-center h-[50px] sm:h-[56px] p-[3px] rounded-full bg-[#E5F76D] border border-[#005445]/20 shadow-[0_8px_24px_rgba(0,84,69,0.22)] hover:shadow-[0_10px_28px_rgba(0,84,69,0.28)] cursor-pointer select-none no-underline"
        >
          {/* Left: Clean Round Character Icon with 3px pill inset */}
          <div className="relative w-[44px] h-[44px] sm:w-[50px] sm:h-[50px] shrink-0 rounded-full overflow-hidden bg-white/60">
            <img
              src={whatsappConcierge}
              alt="Need help?"
              width={50}
              height={50}
              className="w-full h-full rounded-full object-cover block"
            />
          </div>

          {/* Smoothly expanding right portion: Text + same-size WhatsApp icon */}
          <div
            style={{
              transition:
                "max-width 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms cubic-bezier(0.22, 1, 0.36, 1), padding 360ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className={`flex items-center h-full overflow-hidden whitespace-nowrap ${
              expanded
                ? "max-w-[270px] opacity-100 pl-3 gap-3"
                : "max-w-0 opacity-0 pl-0 gap-0"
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

            <div className="w-[44px] h-[44px] sm:w-[50px] sm:h-[50px] shrink-0 rounded-full flex items-center justify-center">
              <img
                src={waIcon}
                alt="WhatsApp"
                width={50}
                height={50}
                className="w-full h-full object-contain block"
              />
            </div>
          </div>
        </a>
      </div>
    </>
  );
};

export default WhatsAppButton;
