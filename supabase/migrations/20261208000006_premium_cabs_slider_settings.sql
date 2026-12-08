-- ============================================================================
-- Incremental migration: Premium Cabs Slider Settings
-- Admin control for slider images, linked buttons/pills, CTA labels/links,
-- descriptions, autoplay interval, and visibility toggles.
-- ============================================================================

ALTER TABLE public.cab_fare_settings
  ADD COLUMN IF NOT EXISTS premium_cabs_slider JSONB NOT NULL DEFAULT '{
    "autoplay_enabled": true,
    "autoplay_interval_sec": 5.5,
    "show_service_pills": true,
    "show_thumbnails": true,
    "slides": [
      {
        "id": "slide-airport",
        "enabled": true,
        "service": "airport",
        "pill": "Airport Cabs",
        "imageUrl": "",
        "alt": "Xplorwing Airport Transfer Cabs",
        "headline": "Xplorwing Airport Transfers",
        "subline": "Hyderabad (RGIA) · Bangalore (KIA) · Major Indian Airports",
        "description": "Guaranteed on-time pickups and terminal drops with live flight tracking, transparent 35 km included slabs, and sanitized sedans, MUVs, and SUVs.",
        "ctaLabel": "",
        "ctaLink": ""
      },
      {
        "id": "slide-outstation",
        "enabled": true,
        "service": "outstation",
        "pill": "Outstation",
        "imageUrl": "",
        "alt": "Xplorwing Outstation Highway Cabs",
        "headline": "Xplorwing Intercity Outstation",
        "subline": "Curated Weekend Escapes · Corporate Intercity · Multi-Stop Tours",
        "description": "Travel comfortably across states with verified highway chauffeurs, optional stops in between, and transparent automated per-km billing.",
        "ctaLabel": "",
        "ctaLink": ""
      },
      {
        "id": "slide-local",
        "enabled": true,
        "service": "local",
        "pill": "Local Hourly",
        "imageUrl": "",
        "alt": "Xplorwing Local Hourly Cab Rentals",
        "headline": "Xplorwing City Hourly Rentals",
        "subline": "Flexible 4h / 40km · 8h / 80km · 12h / 120km Packages",
        "description": "Keep a dedicated chauffeur-driven cab at your disposal for meetings, shopping visits, weddings, or city sightseeing without booking separate point trips.",
        "ctaLabel": "",
        "ctaLink": ""
      },
      {
        "id": "slide-p2p",
        "enabled": true,
        "service": "p2p",
        "pill": "P2P Rides",
        "imageUrl": "",
        "alt": "Xplorwing Point-to-Point Direct Transfers",
        "headline": "Xplorwing Point-to-Point Transfers",
        "subline": "Instant Route Pricing · Zero Hidden Surges",
        "description": "Direct A-to-B rides anywhere across city corridors with exact road distance pricing locked upfront before your chauffeur departs.",
        "ctaLabel": "",
        "ctaLink": ""
      },
      {
        "id": "slide-exec",
        "enabled": true,
        "service": "outstation",
        "pill": "Group & Executive",
        "imageUrl": "",
        "alt": "Xplorwing Group Travel & Luxury Fleet",
        "headline": "Executive SUVs, Tempo & Urbania",
        "subline": "Sedans · Ertiga MUVs · Innova Crysta · 12–17 Seat Vans",
        "description": "From solo executive travel to 17-seater Tempo Travellers and Force Urbania vans for retreats and family tours, backed by 24×7 live dispatch support.",
        "ctaLabel": "",
        "ctaLink": ""
      }
    ]
  }'::jsonb;
