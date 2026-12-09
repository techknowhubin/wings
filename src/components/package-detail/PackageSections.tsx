import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { addDays, format } from "date-fns";
import { getDepartureCutoffMs, getServerNowMs } from "@/lib/server-time";
import {
  EXPERIENCE_URGENCY_UPDATED_EVENT,
  ExperienceUrgencyConfig,
  computeDisplaySeatUrgency,
  fetchExperienceUrgencyConfig,
  readCachedExperienceUrgencyConfig,
} from "@/lib/experienceUrgency";
import { PublicCoupon } from "@/hooks/usePricing";
import { Copy, Tag } from "lucide-react";
import {
  Check,
  X as XIcon,
  MapPin,
  Clock,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Star,
  ShieldCheck,
  MessageCircle,
  Sparkles,
  Loader2,
  UserCheck,
  Car,
  Users,
  Info,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getFactIcon, getInclusionIcon } from "@/lib/package-helpers";
import {
  PackageCarryItem,
  PackageCustomVehicleItem,
  PackageDeparture,
  PackageFactItem,
  PackageFaqItem,
  PackageHighlightItem,
  PackageInclusionItem,
  PackageItineraryDayFull,
  PackagePickupItem,
  PackageReview,
  WhyXplorwingItem,
} from "@/types/tour-packages";

export function parseTripDaysCount(duration?: string, days?: PackageItineraryDayFull[]): number {
  if (duration) {
    const match = duration.match(/(\d+)\s*d(?:ays?)?/i);
    if (match) return Math.max(1, parseInt(match[1], 10));
  }
  if (days && days.length > 0) {
    const nonZero = days.filter((d) => Number(d.day_number) >= 1).length;
    return Math.max(1, nonZero || days.length);
  }
  return 1;
}

export function parseTripNightsCount(duration?: string): number {
  if (!duration) return 0;
  const match = duration.match(/(\d+)\s*n(?:ights?)?/i);
  return match ? Math.max(0, parseInt(match[1], 10)) : 0;
}

// ─── 1. UPCOMING DEPARTURES STRIP ─────────────────────────────────────────────
export function UpcomingDeparturesStrip({
  departures,
  selectedDepartureId,
  onSelect,
  onEnquire,
  tripDays = 1,
  tripNights = 0,
  cutoffDays = 2,
  cutoffTime = "23:59",
  urgencyThreshold = 5,
  fillingFastPercent = 70,
}: {
  departures: PackageDeparture[];
  selectedDepartureId: string;
  onSelect: (id: string) => void;
  onEnquire: () => void;
  tripDays?: number;
  tripNights?: number;
  cutoffDays?: number;
  cutoffTime?: string;
  urgencyThreshold?: number;
  fillingFastPercent?: number;
}) {
  const formatYmd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const today = formatYmd(new Date());
  const threeMonths = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return formatYmd(d);
  }, []);

  const upcoming = useMemo(
    () =>
      departures.filter(
        (d) =>
          d.departure_date >= today &&
          d.departure_date <= threeMonths &&
          d.status !== "cancelled"
      ),
    [departures, today, threeMonths]
  );

  const months = useMemo(() => {
    const set = new Set<string>();
    upcoming.forEach((d) => {
      set.add(format(new Date(d.departure_date + "T00:00:00"), "MMM").toUpperCase());
    });
    return Array.from(set);
  }, [upcoming]);

  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [urgencyConfig, setUrgencyConfig] = useState<ExperienceUrgencyConfig>(() =>
    readCachedExperienceUrgencyConfig()
  );

  useEffect(() => {
    let active = true;
    fetchExperienceUrgencyConfig().then((cfg) => {
      if (active) setUrgencyConfig(cfg);
    });
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<ExperienceUrgencyConfig>).detail;
      if (detail) setUrgencyConfig(detail);
    };
    window.addEventListener(EXPERIENCE_URGENCY_UPDATED_EVENT, onUpdate);
    return () => {
      active = false;
      window.removeEventListener(EXPERIENCE_URGENCY_UPDATED_EVENT, onUpdate);
    };
  }, []);

  const visible = useMemo(() => {
    if (monthFilter === "ALL") return upcoming;
    return upcoming.filter(
      (d) => format(new Date(d.departure_date + "T00:00:00"), "MMM").toUpperCase() === monthFilter
    );
  }, [upcoming, monthFilter]);

  const hasPriorNightJourney = tripNights > 0 && tripNights >= tripDays;
  const selectedDep = visible.find((d) => d.id === selectedDepartureId) || visible[0];
  const priorNightDate =
    hasPriorNightJourney && selectedDep
      ? addDays(new Date(selectedDep.departure_date + "T00:00:00"), -1)
      : null;

  return (
    <div className="bg-card border border-[#005445]/10 rounded-2xl p-3 md:p-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-bold text-sm md:text-base text-[#005445]">
            Upcoming Departures
          </h2>
          {hasPriorNightJourney && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
              🌙 Night journey starts evening before Day 1
            </span>
          )}
        </div>
        {months.length > 1 && (
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setMonthFilter("ALL")}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors ${
                monthFilter === "ALL" ? "bg-[#005445] text-[#E5F76D]" : "bg-muted text-muted-foreground"
              }`}
            >
              All
            </button>
            {months.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMonthFilter(m)}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors ${
                  monthFilter === m ? "bg-[#005445] text-[#E5F76D]" : "bg-muted text-muted-foreground"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-xs text-muted-foreground">
          <span>No scheduled group dates yet — send an enquiry for custom dates.</span>
          <Button type="button" size="sm" variant="outline" onClick={onEnquire} className="rounded-xl h-7 text-xs">
            Enquire Now
          </Button>
        </div>
      ) : (
        <div className="flex items-start overflow-x-auto pb-1 pt-0.5 px-0.5">
          {visible.map((dep, idx) => {
            const startDt = new Date(dep.departure_date + "T00:00:00");
            const cap = Math.max(1, Number(dep.capacity) || 1);
            const booked = Number(dep.booked_seats || 0);
            const realLeft = Math.max(0, cap - booked);
            const cutoffMs = getDepartureCutoffMs(dep.departure_date, cutoffDays, cutoffTime, (dep as any).booking_closes_at);
            const nowMs = getServerNowMs();
            const msUntilClose = cutoffMs - nowMs;
            const isCutoffPassed = dep.status === "closed" || msUntilClose <= 0;
            const soldOut = dep.status === "sold_out" || realLeft <= 0;
            const isDisabled = soldOut || isCutoffPassed;
            const urgency = computeDisplaySeatUrgency({
              departureId: dep.id,
              departureDate: dep.departure_date,
              capacity: cap,
              realBookedSeats: booked,
              cutoffMs,
              nowMs,
              config: urgencyConfig,
            });
            const fillingFast =
              !isDisabled &&
              (dep.status === "filling_fast" ||
                urgency.displaySeatsLeft <= urgencyThreshold ||
                urgency.displayBookedPct >= fillingFastPercent);
            const daysToClose = Math.max(0, Math.floor(msUntilClose / 86400_000));
            const active = dep.id === selectedDepartureId;

            const startDay = format(startDt, "dd");
            const startMon = format(startDt, "MMM").toUpperCase();
            const startWeekday = format(startDt, "EEE").toUpperCase();

            // 2-day trip: render two individual tiles side by side; 3+ days: range like 21-23
            const isTwoDay = tripDays === 2;
            const isRange = tripDays >= 3;
            const endDt = addDays(startDt, Math.max(0, tripDays - 1));
            const endDay = format(endDt, "dd");
            const endMon = format(endDt, "MMM").toUpperCase();
            const endWeekday = format(endDt, "EEE").toUpperCase();
            const rangeMonthLabel = startMon === endMon ? startMon : `${startMon}–${endMon}`;
            const rangeWeekdayLabel = isRange ? `${startWeekday}–${endWeekday}` : startWeekday;

            const tileBase =
              "w-[52px] h-[52px] rounded-xl bg-gradient-to-br from-[#EEFF9A] to-[#D4F558] shadow-[0_4px_10px_rgba(13,35,24,0.12)] flex flex-col items-center justify-center select-none transition-transform";

            return (
              <div key={dep.id} className="flex items-center shrink-0">
                {idx > 0 && (
                  <div
                    className="w-px h-14 bg-[#005445]/15 mx-2.5 shrink-0"
                    aria-hidden="true"
                  />
                )}

                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onSelect(dep.id)}
                  className={`flex flex-col items-center gap-1 rounded-2xl px-1.5 py-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5F76D] ${
                    isDisabled
                      ? "opacity-45 grayscale cursor-not-allowed"
                      : active
                        ? "bg-[#E5F76D]/25 shadow-sm"
                        : "hover:bg-muted/40"
                  }`}
                >
                  {isTwoDay ? (
                    <div className="flex items-center gap-1.5">
                      <div className="flex flex-col items-center">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#005445]/70">
                          {startWeekday}
                        </span>
                        <div className="h-px w-full bg-[#005445]/15 my-0.5" />
                        <div className={tileBase}>
                          <span className="text-lg font-extrabold leading-none text-[#063722] tracking-tight">
                            {startDay}
                          </span>
                          <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#063722] mt-0.5">
                            {startMon}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col items-center">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#005445]/70">
                          {endWeekday}
                        </span>
                        <div className="h-px w-full bg-[#005445]/15 my-0.5" />
                        <div className={tileBase}>
                          <span className="text-lg font-extrabold leading-none text-[#063722] tracking-tight">
                            {endDay}
                          </span>
                          <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#063722] mt-0.5">
                            {endMon}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : isRange ? (
                    <div className="flex flex-col items-center">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#005445]/70">
                        {rangeWeekdayLabel}
                      </span>
                      <div className="h-px w-full bg-[#005445]/15 my-0.5" />
                      <div className={`${tileBase} w-[68px] px-1`}>
                        <span className="text-base font-extrabold leading-none text-[#063722] tracking-tight whitespace-nowrap">
                          {startDay}-{endDay}
                        </span>
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#063722] mt-0.5">
                          {rangeMonthLabel}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#005445]/70">
                        {startWeekday}
                      </span>
                      <div className="h-px w-full bg-[#005445]/15 my-0.5" />
                      <div className={tileBase}>
                        <span className="text-lg font-extrabold leading-none text-[#063722] tracking-tight">
                          {startDay}
                        </span>
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#063722] mt-0.5">
                          {startMon}
                        </span>
                      </div>
                    </div>
                  )}

                  <span
                    className={`text-[9px] font-bold px-1.5 py-0 rounded-full leading-tight ${
                      isCutoffPassed
                        ? "bg-gray-200 text-gray-700"
                        : soldOut
                          ? "bg-red-100 text-red-700"
                          : fillingFast
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {isCutoffPassed ? "Closed" : soldOut ? "Sold out" : fillingFast ? "Filling fast" : "Open"}
                  </span>
                  {!isDisabled && (
                    <span className="text-[8px] text-muted-foreground leading-none">
                      {daysToClose === 0 ? "closes today" : `closes in ${daysToClose}d`}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {hasPriorNightJourney && priorNightDate && selectedDep && (
        <div className="mt-2.5 rounded-xl bg-indigo-50/80 border border-indigo-200/80 px-3 py-2 text-xs text-indigo-900 flex items-center gap-2">
          <span>🌙</span>
          <span>
            <strong>Overnight Journey ({tripDays}D / {tripNights}N):</strong> Boarding begins on{" "}
            <strong>{format(priorNightDate, "EEE, dd MMM yyyy")}</strong> night (the evening prior to Day 1 on{" "}
            {format(new Date(selectedDep.departure_date + "T00:00:00"), "EEE, dd MMM")}).
          </span>
        </div>
      )}
    </div>
  );
}

// ─── 2. STICKY SECTION NAVIGATION (SCROLL-SPY) ────────────────────────────────
export interface NavTabItem {
  id: string;
  label: string;
}

export function StickySectionNav({ tabs }: { tabs: NavTabItem[] }) {
  const [activeId, setActiveId] = useState<string>(tabs[0]?.id || "");
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (tabs.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length > 0) {
          visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          const id = visible[0].target.id;
          setActiveId(id);
          btnRefs.current[id]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        }
      },
      { rootMargin: "-170px 0px -55% 0px", threshold: 0.05 }
    );

    tabs.forEach((t) => {
      const el = document.getElementById(t.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [tabs]);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 168;
    window.scrollTo({ top: y, behavior: "smooth" });
    setActiveId(id);
  };

  if (tabs.length === 0) return null;

  return (
    <nav
      aria-label="Package sections"
      className="sticky top-[104px] z-30 bg-[#005445] text-white border-b border-[#E5F76D]/20 shadow-sm"
    >
      <div className="container mx-auto px-4 flex items-center gap-1 overflow-x-auto hide-scrollbar">
        {tabs.map((t) => {
          const active = activeId === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => (btnRefs.current[t.id] = el)}
              type="button"
              onClick={() => scrollTo(t.id)}
              className={`relative px-3.5 py-3 text-xs md:text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5F76D] ${
                active ? "text-[#E5F76D] font-bold" : "text-white/75 hover:text-white"
              }`}
            >
              {t.label}
              {active && <span className="absolute bottom-0 inset-x-2 h-[3px] rounded-full bg-[#E5F76D]" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// ─── 3. OVERVIEW & QUICK FACTS ────────────────────────────────────────────────
export function OverviewSection({
  tagline,
  description,
  facts,
}: {
  tagline?: string;
  description?: string;
  facts: PackageFactItem[];
}) {
  const longText = description || "";

  return (
    <section id="overview" className="scroll-mt-44 space-y-5">
      <h2 className="font-bold text-2xl text-[#005445]">Overview</h2>
      {tagline && <p className="text-base md:text-lg font-medium text-[#005445]/90">{tagline}</p>}

      {facts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {facts.map((f, idx) => {
            const Icon = getFactIcon(f.icon, f.label);
            return (
              <div key={idx} className="rounded-2xl border bg-card p-3.5 flex items-start gap-3 shadow-sm">
                <div className="w-9 h-9 rounded-xl bg-[#005445] text-[#E5F76D] flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-muted-foreground">{f.label}</p>
                  <p className="text-sm font-bold text-[#005445] break-words">{f.value}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {longText && (
        <div className="bg-card border rounded-2xl p-5 shadow-sm">
          <p className="text-sm md:text-base text-muted-foreground leading-relaxed whitespace-pre-line">
            {longText}
          </p>
        </div>
      )}
    </section>
  );
}

// ─── 4. HIGHLIGHTS ────────────────────────────────────────────────────────────
export function HighlightsSection({ highlights }: { highlights: PackageHighlightItem[] }) {
  if (highlights.length === 0) return null;
  return (
    <section id="highlights" className="scroll-mt-32 space-y-4">
      <h2 className="font-bold text-2xl text-[#005445]">Trip Highlights</h2>
      <div className="bg-card border rounded-2xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-3">
        {highlights.map((h, i) => (
          <div key={i} className="flex items-start gap-2.5 text-sm">
            <span className="w-5 h-5 rounded-full bg-[#E5F76D] text-[#005445] flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="h-3 w-3" />
            </span>
            <span className="text-foreground/90">{h.text}</span>
          </div>
        ))}
      </div>
    </section>
  );
}


// ─── 5. ITINERARY (EXPAND/COLLAPSE, SUMMARY/DETAILED, TIMELINE & PLACES) ──────
export function ItinerarySection({ days }: { days: PackageItineraryDayFull[] }) {
  const [openDays, setOpenDays] = useState<Record<number, boolean>>(() =>
    days.length > 0 ? { [days[0].day_number]: true } : {}
  );
  const [viewMode, setViewMode] = useState<"detailed" | "summary">("detailed");

  if (days.length === 0) return null;

  const allOpen = days.every((d) => openDays[d.day_number]);
  const toggleAll = () => {
    const next: Record<number, boolean> = {};
    days.forEach((d) => {
      next[d.day_number] = !allOpen;
    });
    setOpenDays(next);
  };

  return (
    <section id="itinerary" className="scroll-mt-32 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-2xl text-[#005445]">Itinerary</h2>
        <div className="flex items-center gap-2">
          {viewMode === "detailed" && (
            <Button type="button" size="sm" variant="outline" onClick={toggleAll} className="rounded-xl text-xs h-8">
              {allOpen ? "Collapse all" : "Expand all"}
            </Button>
          )}
          <div className="inline-flex rounded-xl border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("detailed")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                viewMode === "detailed" ? "bg-[#005445] text-[#E5F76D]" : "text-muted-foreground"
              }`}
            >
              Detailed
            </button>
            <button
              type="button"
              onClick={() => setViewMode("summary")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                viewMode === "summary" ? "bg-[#005445] text-[#E5F76D]" : "text-muted-foreground"
              }`}
            >
              Summary
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {days.map((day) => {
          const isOpen = viewMode === "detailed" && Boolean(openDays[day.day_number]);
          return (
            <div key={day.day_number} className="bg-card border rounded-2xl overflow-hidden shadow-sm">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() =>
                  viewMode === "detailed" &&
                  setOpenDays((p) => ({ ...p, [day.day_number]: !p[day.day_number] }))
                }
                className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-muted/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5F76D]"
              >
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-1 rounded-lg bg-[#005445] text-[#E5F76D] font-bold text-xs shrink-0">
                    DAY {day.day_number}
                  </span>
                  <h3 className="font-bold text-base text-[#005445]">{day.title}</h3>
                </div>
                {viewMode === "detailed" &&
                  (isOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />)}
              </button>

              {isOpen && (
                <div className="px-4 pb-5 pt-2 border-t space-y-5">
                  {day.description && (
                    <p className="text-sm text-muted-foreground whitespace-pre-line">{day.description}</p>
                  )}

                  {/* Vertical timeline */}
                  {day.items && day.items.length > 0 && (
                    <div className="relative border-l-2 border-[#005445]/20 pl-5 ml-2 space-y-4">
                      {day.items.map((item, idx) => (
                        <div key={idx} className="relative">
                          <span className="absolute -left-[27px] top-1 w-3 h-3 rounded-full bg-[#E5F76D] border-2 border-[#005445]" />
                          <div className="flex items-start gap-3">
                            {item.time && (
                              <span className="w-[76px] shrink-0 text-center tabular-nums text-[11px] font-bold px-2 py-0.5 rounded bg-[#005445]/10 text-[#005445] mt-0.5">
                                {item.time}
                              </span>
                            )}
                            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
                              <span className="text-sm text-foreground">{item.text}</span>
                              {item.self_sponsored && (
                                <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-800 bg-amber-50">
                                  Self-sponsored
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Places covered carousel */}
                  {day.places && day.places.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Places You'll Cover
                      </p>
                      <div className="flex gap-3 overflow-x-auto pb-1">
                        {day.places.map((pl, pi) => (
                          <div key={pi} className="shrink-0 w-44 rounded-xl border overflow-hidden bg-muted/10">
                            {pl.image && (
                              <img
                                src={pl.image}
                                alt={pl.name}
                                loading="lazy"
                                className="w-full h-24 object-cover"
                              />
                            )}
                            <div className="p-2.5">
                              <p className="font-bold text-xs text-[#005445] line-clamp-1">{pl.name}</p>
                              {pl.note && <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">{pl.note}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Day photos carousel */}
                  {day.images && day.images.length > 0 && (
                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                      {day.images.map((url, ui) => (
                        <img
                          key={ui}
                          src={url}
                          alt={`Day ${day.day_number} photo ${ui + 1}`}
                          loading="lazy"
                          className="h-28 w-40 rounded-xl object-cover shrink-0 border"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}


// ─── 6. INCLUSIONS & EXCLUSIONS ───────────────────────────────────────────────
export function InclusionsExclusionsSection({ items }: { items: PackageInclusionItem[] }) {
  const included = items.filter((i) => i.type === "include");
  const excluded = items.filter((i) => i.type === "exclude");
  if (included.length === 0 && excluded.length === 0) return null;

  return (
    <section id="inclusions" className="scroll-mt-32 space-y-4">
      <h2 className="font-bold text-2xl text-[#005445]">Inclusions & Exclusions</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-card border rounded-2xl p-5 shadow-sm space-y-3">
          <h3 className="font-bold text-base text-[#005445] flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Check className="h-3.5 w-3.5" />
            </span>
            What's Included
          </h3>
          <ul className="space-y-2.5">
            {included.map((inc, i) => {
              const Icon = getInclusionIcon(inc.icon);
              return (
                <li key={i} className="flex items-start gap-2.5 text-sm">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="h-3 w-3" />
                  </span>
                  <span>{inc.text}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="bg-card border rounded-2xl p-5 shadow-sm space-y-3">
          <h3 className="font-bold text-base text-[#005445] flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <XIcon className="h-3.5 w-3.5" />
            </span>
            What's Excluded
          </h3>
          <ul className="space-y-2.5">
            {excluded.map((exc, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                <span className="w-5 h-5 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0 mt-0.5">
                  <XIcon className="h-3 w-3" />
                </span>
                <span>{exc.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}


// ─── 7. PICKUP & DROP POINTS ──────────────────────────────────────────────────
export function PickupsSection({ pickups }: { pickups: PackagePickupItem[] }) {
  if (pickups.length === 0) return null;
  return (
    <section id="pickups" className="scroll-mt-32 space-y-4">
      <h2 className="font-bold text-2xl text-[#005445]">Pickup & Drop Points</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {pickups.map((pt, i) => (
          <div key={i} className="bg-card border rounded-2xl p-4 shadow-sm flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[10px] uppercase">
                  {pt.point_type}
                </Badge>
                {pt.time && (
                  <span className="text-xs font-bold text-[#005445] flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {pt.time}
                  </span>
                )}
              </div>
              <p className="font-bold text-sm text-[#005445]">{pt.name}</p>
              {pt.landmark && <p className="text-xs text-muted-foreground">{pt.landmark}</p>}
            </div>
            {pt.map_link && (
              <a
                href={pt.map_link}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#005445] bg-[#E5F76D] px-2.5 py-1.5 rounded-lg hover:opacity-90"
              >
                Maps <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}


// ─── 8. THINGS TO CARRY ───────────────────────────────────────────────────────
export function ThingsToCarrySection({ items }: { items: PackageCarryItem[] }) {
  if (items.length === 0) return null;
  return (
    <section id="carry" className="scroll-mt-32 space-y-4">
      <h2 className="font-bold text-2xl text-[#005445]">Things to Carry</h2>
      <div className="bg-card border rounded-2xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {items.map((c, i) => (
          <div key={i} className="flex items-center gap-2.5 text-sm">
            <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Check className="h-3 w-3" />
            </span>
            <span>{c.text}</span>
          </div>
        ))}
      </div>
    </section>
  );
}


// ─── 9. TRIP CAPTAIN CARD ─────────────────────────────────────────────────────
export function TripCaptainSection({
  name,
  photo,
  bio,
}: {
  name?: string;
  photo?: string;
  bio?: string;
}) {
  if (!name) return null;
  return (
    <section className="bg-card border rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-4">
      {photo ? (
        <img src={photo} alt={name} loading="lazy" className="w-16 h-16 rounded-full object-cover border-2 border-[#E5F76D]" />
      ) : (
        <div className="w-16 h-16 rounded-full bg-[#005445] text-[#E5F76D] flex items-center justify-center shrink-0">
          <UserCheck className="h-7 w-7" />
        </div>
      )}
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Your Trip Captain</span>
        <h3 className="font-bold text-lg text-[#005445]">{name}</h3>
        {bio && <p className="text-sm text-muted-foreground mt-1">{bio}</p>}
      </div>
    </section>
  );
}


// ─── 10. REVIEWS SECTION ──────────────────────────────────────────────────────
export function ReviewsSection({
  packageId,
  reviews,
  onReviewAdded,
}: {
  packageId: string;
  reviews: PackageReview[];
  onReviewAdded: (r: PackageReview) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const avg =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length).toFixed(1)
      : "0.0";

  const breakdown = [5, 4, 3, 2, 1].map((star) => {
    const count = reviews.filter((r) => Number(r.rating) === star).length;
    const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
    return { star, count, pct };
  });

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return;
    setSubmitting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Please sign in to submit a review.");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

      const { data: bookingMatch } = await supabase
        .from("package_bookings")
        .select("id")
        .eq("package_id", packageId)
        .eq("user_id", user.id)
        .in("booking_status", ["confirmed", "completed"])
        .limit(1)
        .maybeSingle();

      const { data: inserted, error } = await supabase
        .from("package_reviews" as any)
        .insert({
          package_id: packageId,
          user_id: user.id,
          author_name: profile?.full_name || "Xplorwing Traveler",
          rating,
          comment: comment.trim(),
          verified_booking: Boolean(bookingMatch),
        })
        .select()
        .single();

      if (error) throw error;
      onReviewAdded(inserted as any);
      setComment("");
      setShowForm(false);
      toast.success("Thank you for your review!");
    } catch (err: any) {
      toast.error(err.message || "Failed to submit review");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="reviews" className="scroll-mt-32 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-2xl text-[#005445]">Traveler Reviews</h2>
        <Button type="button" size="sm" variant="outline" onClick={() => setShowForm(!showForm)} className="rounded-xl">
          Add Review
        </Button>
      </div>

      {showForm && (
        <form onSubmit={handleAddReview} className="bg-card border rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Label className="text-xs">Rating:</Label>
            {[1, 2, 3, 4, 5].map((s) => (
              <button key={s} type="button" onClick={() => setRating(s)}>
                <Star className={`h-5 w-5 ${s <= rating ? "fill-[#005445] text-[#005445]" : "text-muted-foreground"}`} />
              </button>
            ))}
          </div>
          <Textarea
            rows={3}
            value={comment}
            placeholder="Share your experience..."
            onChange={(e) => setComment(e.target.value)}
            required
          />
          <Button type="submit" size="sm" disabled={submitting} className="bg-[#005445] text-[#E5F76D]">
            {submitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
            Submit Review
          </Button>
        </form>
      )}

      {reviews.length === 0 ? (
        <div className="bg-card border rounded-2xl p-6 text-center text-sm text-muted-foreground">
          No reviews yet. Be the first traveler to review this experience!
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-card border rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-6 items-center">
            <div className="text-center sm:border-r sm:pr-4">
              <div className="font-bold text-4xl text-[#005445]">{avg}</div>
              <div className="flex justify-center gap-1 my-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star key={s} className={`h-4 w-4 ${s <= Math.round(Number(avg)) ? "fill-[#005445] text-[#005445]" : "text-muted-foreground"}`} />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{reviews.length} review(s)</p>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              {breakdown.map((b) => (
                <div key={b.star} className="flex items-center gap-2 text-xs">
                  <span className="w-8 font-medium">{b.star} ★</span>
                  <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-[#005445]" style={{ width: `${b.pct}%` }} />
                  </div>
                  <span className="w-8 text-right text-muted-foreground">{b.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {reviews.map((r) => (
              <div key={r.id} className="bg-card border rounded-2xl p-4 space-y-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-sm text-[#005445]">{r.author_name}</p>
                    {r.verified_booking && (
                      <span className="text-[10px] font-semibold text-emerald-700">✓ Verified Traveler</span>
                    )}
                  </div>
                  <Badge variant="outline" className="font-bold">★ {r.rating}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{r.comment}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// ─── 11. FAQs & POLICIES ──────────────────────────────────────────────────────
export function FaqsSection({ faqs }: { faqs: PackageFaqItem[] }) {
  if (faqs.length === 0) return null;
  return (
    <section id="faqs" className="scroll-mt-32 space-y-4">
      <h2 className="font-bold text-2xl text-[#005445]">Frequently Asked Questions</h2>
      <Accordion type="single" collapsible className="bg-card border rounded-2xl px-4 shadow-sm">
        {faqs.map((faq, i) => (
          <AccordionItem key={i} value={`faq-${i}`}>
            <AccordionTrigger className="text-left font-semibold text-sm text-[#005445]">
              {faq.question}
            </AccordionTrigger>
            <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
              {faq.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

export function PoliciesSection({
  cancellation,
  refund,
  terms,
}: {
  cancellation?: string;
  refund?: string;
  terms?: string;
}) {
  if (!cancellation && !refund && !terms) return null;
  return (
    <section id="policies" className="scroll-mt-32 space-y-4">
      <h2 className="font-bold text-2xl text-[#005445]">Policies & Terms</h2>
      <Accordion type="single" collapsible className="bg-card border rounded-2xl px-4 shadow-sm">
        {cancellation && (
          <AccordionItem value="cancellation">
            <AccordionTrigger className="font-semibold text-sm text-[#005445]">Cancellation Policy</AccordionTrigger>
            <AccordionContent className="text-sm text-muted-foreground whitespace-pre-line">{cancellation}</AccordionContent>
          </AccordionItem>
        )}
        {refund && (
          <AccordionItem value="refund">
            <AccordionTrigger className="font-semibold text-sm text-[#005445]">Refund Policy</AccordionTrigger>
            <AccordionContent className="text-sm text-muted-foreground whitespace-pre-line">{refund}</AccordionContent>
          </AccordionItem>
        )}
        {terms && (
          <AccordionItem value="terms">
            <AccordionTrigger className="font-semibold text-sm text-[#005445]">Terms & Notes</AccordionTrigger>
            <AccordionContent className="text-sm text-muted-foreground whitespace-pre-line">{terms}</AccordionContent>
          </AccordionItem>
        )}
      </Accordion>
    </section>
  );
}

// ─── 12. WHY BOOK WITH XPLORWING ──────────────────────────────────────────────
export function WhyXplorwingSection({ items }: { items: WhyXplorwingItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="rounded-3xl bg-[#005445] text-white p-6 md:p-8 space-y-5 shadow-md">
      <h2 className="font-bold text-2xl text-[#E5F76D]">Why Book With Xplorwing</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {items.map((w, i) => (
          <div key={i} className="rounded-2xl bg-white/5 border border-white/10 p-4 flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-[#E5F76D] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-sm text-white">{w.title}</h3>
              <p className="text-xs text-white/75 mt-1 leading-relaxed">{w.description}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}


// ─── 13. ENQUIRY FORM ─────────────────────────────────────────────────────────
export function EnquirySection({ packageId, packageName }: { packageId: string; packageName: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [travelDate, setTravelDate] = useState("");
  const [groupSize, setGroupSize] = useState(2);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || phone.trim().length < 6) {
      toast.error("Please enter your name and valid phone number.");
      return;
    }
    setSending(true);
    try {
      const { error } = await supabase.from("package_enquiries" as any).insert({
        package_id: packageId,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        travel_date: travelDate || null,
        group_size: Number(groupSize) || 1,
        message: message.trim() || null,
      });
      if (error) throw error;
      toast.success("Enquiry submitted! Our team will contact you shortly.");
      setName("");
      setPhone("");
      setEmail("");
      setMessage("");
    } catch (err: any) {
      toast.error(err.message || "Failed to send enquiry");
    } finally {
      setSending(false);
    }
  };

  const whatsappHref = `https://wa.me/919492986413?text=${encodeURIComponent(
    `Hi Xplorwing! I have an enquiry about "${packageName}".`
  )}`;

  return (
    <section id="enquiry" className="scroll-mt-32 bg-card border rounded-3xl p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold text-2xl text-[#005445]">Have Questions? Send an Enquiry</h2>
          <p className="text-sm text-muted-foreground">Custom group sizes, corporate outings, or date requests.</p>
        </div>
        <Button type="button" variant="outline" asChild className="rounded-xl border-[#25D366] text-[#15803d]">
          <a href={whatsappHref} target="_blank" rel="noreferrer">
            <MessageCircle className="h-4 w-4 mr-1.5" /> Chat on WhatsApp
          </a>
        </Button>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input required placeholder="Your Name *" value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl" />
        <Input required placeholder="Phone / WhatsApp *" value={phone} onChange={(e) => setPhone(e.target.value)} className="rounded-xl" />
        <Input type="email" placeholder="Email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-xl" />
        <div className="grid grid-cols-2 gap-2">
          <DatePickerPopover value={travelDate} onChange={setTravelDate} minDate={new Date()} placeholder="Travel date" className="text-xs" />
          <Input type="number" min={1} placeholder="Group size" value={groupSize} onChange={(e) => setGroupSize(Number(e.target.value) || 1)} className="rounded-xl" />
        </div>
        <Textarea
          rows={3}
          className="sm:col-span-2 rounded-xl"
          placeholder="Message or custom requirements..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <Button
          type="submit"
          disabled={sending}
          className="sm:col-span-2 h-11 rounded-xl bg-[#005445] text-[#E5F76D] font-bold"
        >
          {sending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
          Submit Enquiry
        </Button>
      </form>
    </section>
  );
}

// ─── 14. RELATED PACKAGES ─────────────────────────────────────────────────────
export function RelatedPackagesSection({ packages }: { packages: any[] }) {
  if (packages.length === 0) return null;
  return (
    <section className="space-y-4 pt-4">
      <h2 className="font-bold text-2xl text-[#005445]">Similar Experiences</h2>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {packages.map((p) => (
          <Link
            key={p.id}
            to={`/experiences/${p.slug || p.id}`}
            className="shrink-0 w-64 bg-card border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow group"
          >
            <div className="aspect-[4/3] bg-muted overflow-hidden">
              {p.cover_image ? (
                <img
                  src={p.cover_image}
                  alt={p.name}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              ) : null}
            </div>
            <div className="p-3.5 space-y-1">
              <p className="font-bold text-sm text-[#005445] line-clamp-1">{p.name}</p>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {p.destination} • {p.duration}
              </p>
              <p className="font-bold text-sm text-[#005445] pt-1">
                ₹{Number(p.adult_price || 0).toLocaleString("en-IN")}{" "}
                <span className="font-normal text-xs text-muted-foreground">/ person</span>
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}


// ─── 8B. TRANSPORT FLEET BY GROUP SIZE ────────────────────────────────────────
const DEFAULT_GROUP_FLEET = [
  { name: "Sedan", pax: "1–4 Pax", tier: "Standard", desc: "Comfortable AC sedan for small groups & couples" },
  { name: "Ertiga", pax: "5–6 Pax", tier: "Comfort", desc: "Spacious MUV for family & friends" },
  { name: "Innova", pax: "6–7 Pax", tier: "Executive", desc: "Innova / Crysta for smooth highway & hill drives" },
  { name: "Tempo Traveller", pax: "8–12 Pax", tier: "Group", desc: "Push-back seats with generous luggage space" },
  { name: "Urbania", pax: "10–17 Pax", tier: "Premium", desc: "Force Urbania luxury van with plush captain seating" },
];

export function TransportFleetSection({
  customVehicles = [],
}: {
  customVehicles?: PackageCustomVehicleItem[];
}) {
  const enabledCustom = customVehicles.filter((v) => v.is_enabled !== false);
  const fleet =
    enabledCustom.length > 0
      ? enabledCustom.map((v) => {
          const isUrbania = v.vehicle_type.toLowerCase().includes("urbania");
          return {
            name: v.vehicle_type,
            pax: `Up to ${v.capacity} Pax`,
            tier: isUrbania ? "Premium" : Number(v.capacity) >= 10 ? "Group" : "Standard",
            desc: v.notes || (v.price ? `₹${Number(v.price).toLocaleString("en-IN")} vehicle rate` : "Chauffeur-driven AC vehicle"),
          };
        })
      : DEFAULT_GROUP_FLEET;

  return (
    <section id="transport" className="scroll-mt-44 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Car className="h-5 w-5 text-[#005445]" />
          <h2 className="font-bold text-xl md:text-2xl text-[#005445]">Transport by Group Size</h2>
        </div>
        <span className="text-xs text-muted-foreground hidden sm:inline">Chauffeur-driven AC fleet</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {fleet.map((v) => {
          const isPremium = v.tier.toLowerCase() === "premium" || v.name.toLowerCase().includes("urbania");
          return (
            <div
              key={v.name}
              className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                isPremium
                  ? "border-[#005445]/35 bg-gradient-to-br from-[#005445]/5 to-[#E5F76D]/20"
                  : "border-border bg-card"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-sm text-[#005445] leading-tight">{v.name}</span>
                  {isPremium && (
                    <Badge className="bg-[#005445] text-[#E5F76D] text-[9px] px-1.5 py-0 font-bold">
                      Premium
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Users className="h-3 w-3 shrink-0" />
                  {v.pax}
                </p>
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug">{v.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ─── 15. OFFERS / COUPONS SECTION (MINIMAL + POPUP) ───────────────────────────
export function OffersSection({
  eligibleCoupons,
  appliedCode,
  onApplyCoupon,
  packageName,
}: {
  eligibleCoupons: { coupon: PublicCoupon; saving: number }[];
  appliedCode?: string;
  onApplyCoupon: (code: string) => void;
  packageName: string;
}) {
  const [selectedOffer, setSelectedOffer] = useState<{ coupon: PublicCoupon; saving: number } | null>(null);

  if (eligibleCoupons.length === 0) return null;

  const formatExpiry = (validTo: string) => {
    const diff = new Date(validTo).getTime() - getServerNowMs();
    if (diff <= 0) return "Expired";
    const threeDays = 3 * 86400_000;
    if (diff > threeDays) return `Valid till ${format(new Date(validTo), "dd MMM yyyy")}`;
    const d = Math.floor(diff / 86400_000);
    const h = Math.floor((diff % 86400_000) / 3600_000);
    return `Ends in ${d}d ${h}h`;
  };

  const getBenefitLine = (coupon: PublicCoupon, saving: number) => {
    const isCredits = coupon.reward_type === "wing_credits";
    const isBoth = coupon.reward_type === "both";
    const bonus = Number(coupon.bonus_wing_credits || 0);
    if (isCredits) return `Earn ₹${saving.toLocaleString("en-IN")} Wing Credits`;
    if (isBoth && bonus > 0) return `Save ₹${saving.toLocaleString("en-IN")} + ${bonus.toLocaleString("en-IN")} Credits`;
    return `Save ₹${saving.toLocaleString("en-IN")} OFF`;
  };

  const getKeyPoints = (coupon: PublicCoupon, saving: number) => {
    const pts: string[] = [getBenefitLine(coupon, saving)];
    if (coupon.min_pax && Number(coupon.min_pax) > 1) {
      pts.push(`Applicable for ${coupon.min_pax}+ travelers`);
    }
    if (coupon.min_booking_amount && Number(coupon.min_booking_amount) > 0) {
      pts.push(`Minimum booking value: ₹${Number(coupon.min_booking_amount).toLocaleString("en-IN")}`);
    }
    if (coupon.departure_date_from || coupon.departure_date_to) {
      pts.push(
        `Valid for departures ${coupon.departure_date_from ? `from ${coupon.departure_date_from}` : ""}${
          coupon.departure_date_to ? ` up to ${coupon.departure_date_to}` : ""
        }`.trim()
      );
    }
    if (coupon.first_booking_only) pts.push("Valid on first package booking only");
    if (coupon.terms_text) {
      String(coupon.terms_text)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .forEach((line) => pts.push(line));
    }
    return pts;
  };

  return (
    <section id="offers" className="scroll-mt-44 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-[#005445]" />
          <h2 className="font-bold text-lg text-[#005445]">Available Offers</h2>
        </div>
        <span className="text-[11px] text-muted-foreground">Tap any offer for key terms</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {eligibleCoupons.map(({ coupon, saving }) => {
          const isApplied = appliedCode?.toUpperCase() === coupon.code.toUpperCase();
          return (
            <div
              key={coupon.id}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-all ${
                isApplied
                  ? "border-[#005445] bg-[#E5F76D]/30 text-[#005445]"
                  : "border-[#005445]/15 bg-white text-[#005445] hover:border-[#005445]/40"
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedOffer({ coupon, saving })}
                className="flex items-center gap-2 text-left"
              >
                <span className="px-2 py-0.5 rounded-md bg-[#E5F76D]/60 font-extrabold tracking-wider text-[11px]">
                  {coupon.code}
                </span>
                <span className="font-semibold">{getBenefitLine(coupon, saving)}</span>
                <Info className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </button>
              <Button
                type="button"
                size="sm"
                onClick={() => onApplyCoupon(coupon.code)}
                className="h-6 px-2.5 text-[11px] bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 font-bold rounded-lg"
              >
                {isApplied ? "Applied ✓" : "Apply"}
              </Button>
            </div>
          );
        })}
      </div>

      <Dialog open={!!selectedOffer} onOpenChange={(open) => !open && setSelectedOffer(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          {selectedOffer && (() => {
            const { coupon, saving } = selectedOffer;
            const isApplied = appliedCode?.toUpperCase() === coupon.code.toUpperCase();
            const shareText = `Use code ${coupon.code} on Xplorwing for "${packageName}"! ${window.location.href}`;
            return (
              <>
                <DialogHeader>
                  <div className="flex items-center justify-between gap-2 pr-6">
                    <span className="px-2.5 py-1 rounded-lg bg-[#E5F76D]/60 border border-[#005445]/15 text-[#005445] font-extrabold text-xs tracking-wider">
                      {coupon.code}
                    </span>
                    <span className="text-xs text-muted-foreground font-medium">
                      {formatExpiry(coupon.valid_to)}
                    </span>
                  </div>
                  <DialogTitle className="text-lg font-bold text-[#005445] pt-2">
                    {coupon.title || getBenefitLine(coupon, saving)}
                  </DialogTitle>
                  {coupon.short_description && (
                    <DialogDescription className="text-xs">
                      {coupon.short_description}
                    </DialogDescription>
                  )}
                </DialogHeader>

                <div className="space-y-2 py-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Key Points &amp; Terms
                  </p>
                  <ul className="space-y-1.5 text-xs text-foreground">
                    {getKeyPoints(coupon, saving).map((pt, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(coupon.code);
                      toast.success(`Copied ${coupon.code}`);
                    }}
                    className="h-8 text-xs"
                  >
                    <Copy className="h-3 w-3 mr-1" /> Copy
                  </Button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#005445] hover:underline font-medium px-2"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Share
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onApplyCoupon(coupon.code);
                      setSelectedOffer(null);
                    }}
                    className="ml-auto h-8 text-xs bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 font-bold"
                  >
                    {isApplied ? "Applied ✓" : "Apply Offer"}
                  </Button>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </section>
  );
}
