import React from "react";
import { useCookieConsent } from "@/contexts/CookieConsentContext";
import { useLocation } from "react-router-dom";
import whatsappConcierge from "@/assets/whatsapp-concierge.png";

const WhatsAppButton = () => {
  const { hasResponded } = useCookieConsent();
  const location = useLocation();

  // Hide the Chat with us widget on admin, traveller dashboard, hub partner, and package detail/booking pages
  if (
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/profile") ||
    location.pathname.startsWith("/hub") ||
    location.pathname.startsWith("/experiences/")
  ) {
    return null;
  }

  return (
    <a
      href="https://wa.me/919492986413?text=Hi%2C%20I%20have%20a%20question%20about%20Xplorwing"
      className={`wa${!hasResponded ? " wa--shifted" : ""}`}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with us on WhatsApp"
      title="Chat with us on WhatsApp"
    >
      <img
        src={whatsappConcierge}
        alt="Chat with Xplorwing on WhatsApp"
        width={64}
        height={64}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-contain block"
      />
      <span className="wa-online-dot" aria-hidden="true" />
    </a>
  );
};

export default WhatsAppButton;

