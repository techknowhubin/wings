import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Car,
  CalendarCheck,
  UserCheck,
  Crown,
  Users,
  Snowflake,
  BadgeCheck,
} from "lucide-react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";

import { FLEET_SIZE, MIN_MODEL_YEAR } from "@/constants/fleet";
import {
  CAB_FLEET_UPDATED_EVENT,
  CabFleetConfig,
  fetchCabFleetConfig,
  readCachedCabFleetConfig,
} from "@/lib/cabFleetConfig";
import dzireImg from "@/assets/sedan-dzire.jpeg";
import ertigaImg from "@/assets/MUV-Ertiga.jpeg";
import innovaImg from "@/assets/SUV-Innova.jpeg";
import sedanImg from "@/assets/sedan.png";
import ertigaBurgundyImg from "@/assets/muv.png";
import innovaBlackImg from "@/assets/suv.png";

/* ------------------------------------------------------------------ */
/* Edit these to update the section. Fleet size and model year live in */
/* src/constants/fleet.ts so the FAQ stays in sync.                    */
/* ------------------------------------------------------------------ */

const FLEET_FEATURES = [
  {
    icon: Car,
    eyebrow: "OUR FLEET",
    title: `${FLEET_SIZE} Cars`,
    desc: "Sedans, MUVs and SUVs ready for every group size.",
  },
  {
    icon: CalendarCheck,
    eyebrow: "LATEST MODELS",
    title: `${MIN_MODEL_YEAR}+ Models`,
    desc: `Only ${MIN_MODEL_YEAR} and newer cars. Clean, comfortable, reliable.`,
  },
  {
    icon: UserCheck,
    eyebrow: "ON THE WHEEL",
    title: "Experienced Drivers",
    desc: "Road-smart chauffeurs who know the routes and drive with care.",
  },
  {
    icon: Crown,
    eyebrow: "EVERY TRIP",
    title: "Premium Experience",
    desc: "Spotless interiors, on-time pickups and courteous service.",
  },
];

type FleetCar = {
  name: string;
  tag: string; // category shown as a pill
  seats: number;
  image: string;
  note?: string; // small line under the name
  colorVariants?: string[];
};

const FLEET_CARS: FleetCar[] = [
  { name: "Swift Dzire", tag: "Sedan", seats: 4, image: dzireImg },
  { name: "Maruti Ertiga", tag: "MUV", seats: 6, image: ertigaImg },
  { name: "Toyota Innova Hycross", tag: "SUV", seats: 7, image: innovaImg },
  { name: "Premium Sedan", tag: "Sedan", seats: 4, image: sedanImg },
  { name: "Maruti Ertiga", tag: "MUV", seats: 6, image: ertigaBurgundyImg, note: "Burgundy" },
  { name: "Toyota Innova Hycross", tag: "SUV", seats: 7, image: innovaBlackImg, note: "Black" },
];

/* ------------------------------------------------------------------ */

const FleetShowcaseSection = () => {
  const [api, setApi] = useState<CarouselApi>();
  const [selected, setSelected] = useState(0);
  const [snapCount, setSnapCount] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [fleetConfig, setFleetConfig] = useState<CabFleetConfig>(() =>
    readCachedCabFleetConfig()
  );

  useEffect(() => {
    let mounted = true;
    fetchCabFleetConfig().then(({ config }) => {
      if (mounted) setFleetConfig(config);
    });
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<CabFleetConfig>).detail;
      if (detail) setFleetConfig(detail);
    };
    window.addEventListener(CAB_FLEET_UPDATED_EVENT, onUpdate);
    return () => {
      mounted = false;
      window.removeEventListener(CAB_FLEET_UPDATED_EVENT, onUpdate);
    };
  }, []);

  const dynamicFleetCars: FleetCar[] = (() => {
    const active = fleetConfig.models
      .filter((m) => m.active && m.showInShowcase)
      .map((m) => ({
        name: m.name,
        tag: m.category,
        seats: m.seats,
        image: m.imageUrl,
        note: m.tagline || undefined,
        colorVariants: m.colorVariants,
      }));
    return active.length > 0 ? active : FLEET_CARS;
  })();

  const sync = useCallback((a: NonNullable<CarouselApi>) => {
    setSelected(a.selectedScrollSnap());
    setSnapCount(a.scrollSnapList().length);
    setCanPrev(a.canScrollPrev());
    setCanNext(a.canScrollNext());
  }, []);

  useEffect(() => {
    if (!api) return;
    sync(api);
    api.on("select", sync);
    api.on("reInit", sync);
    return () => {
      api.off("select", sync);
      api.off("reInit", sync);
    };
  }, [api, sync]);

  return (
    <section className="pt-6 md:pt-10 pb-0" aria-labelledby="fleet-heading">
      <div className="container mx-auto px-4">
        {/* Headline + subline */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="text-center mb-8 md:mb-10"
        >
          <h2
            id="fleet-heading"
            className="text-2xl md:text-4xl font-bold text-foreground mb-2 leading-tight"
          >
            A fleet built for premium journeys
          </h2>
          <p className="text-sm md:text-base text-muted-foreground max-w-3xl mx-auto">
            Late-model cars and experienced drivers, so every ride feels premium from pickup to drop.
          </p>
        </motion.div>

        {/* Feature cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-10 md:mb-12">
          {FLEET_FEATURES.map((f, i) => {
            const isDark = i % 2 === 0;
            return (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35, delay: i * 0.06 }}
                className={`rounded-2xl p-4 md:p-5 border shadow-md hover:shadow-xl hover:-translate-y-1 transition-all duration-300 dark:ring-1 dark:ring-white/5 flex flex-col gap-3 ${
                  isDark
                    ? "bg-[#005445]/90 border-[#005445]/90 text-white"
                    : "bg-[#dffb5f]/90 border-[#005445]/10 text-[#005445]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[9px] md:text-[10px] font-bold uppercase tracking-wider truncate ${
                      isDark ? "text-white/75" : "text-[#005445]/75"
                    }`}
                  >
                    {f.eyebrow}
                  </span>
                  <f.icon
                    className={`h-4 w-4 md:h-5 md:w-5 shrink-0 ${
                      isDark ? "text-[#E5F76D]" : "text-[#005445]"
                    }`}
                  />
                </div>
                <div>
                  <h3
                    className={`text-lg md:text-2xl font-extrabold leading-tight mb-1 ${
                      isDark ? "text-[#E5F76D]" : "text-[#005445]"
                    }`}
                  >
                    {f.title}
                  </h3>
                  <p
                    className={`text-[11px] md:text-sm leading-snug ${
                      isDark ? "text-white/80" : "text-[#005445]/80"
                    }`}
                  >
                    {f.desc}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Car slider: one row, five columns on desktop */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="relative"
        >
          <Carousel
            setApi={setApi}
            opts={{ align: "start", slidesToScroll: 1, containScroll: "trimSnaps" }}
            aria-label="Our fleet"
          >
            <CarouselContent className="-ml-4 md:-ml-5 py-2">
              {dynamicFleetCars.map((car, i) => (
                <CarouselItem
                  key={`${car.name}-${car.note ?? i}`}
                  className="pl-4 md:pl-5 basis-[84%] sm:basis-[58%] md:basis-1/2 lg:basis-1/3"
                >
                  <article className="group h-full rounded-3xl border border-border bg-card shadow-sm hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 overflow-hidden flex flex-col">
                    {/* Photo panel stays white in dark mode so the car photos blend in */}
                    <div className="relative bg-gradient-to-b from-white to-[#f3f7ee] px-5 pt-11 pb-5">
                      <span className="absolute top-3.5 left-3.5 rounded-full bg-[#005445] text-[#E5F76D] text-[11px] font-bold px-3 py-1">
                        {car.tag}
                      </span>
                      <span className="absolute top-3.5 right-3.5 inline-flex items-center gap-1 rounded-full bg-[#dffb5f] text-[#005445] text-[11px] font-bold px-2.5 py-1">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        {MIN_MODEL_YEAR}+
                      </span>
                      <img
                        src={car.image}
                        alt={`${car.name}${car.note ? ` (${car.note})` : ""}`}
                        loading="lazy"
                        draggable={false}
                        className="w-full aspect-[16/10] object-contain mix-blend-multiply transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>

                    <div className="p-5 flex flex-col gap-3.5 flex-1">
                      <div>
                        <h3 className="text-base md:text-lg font-extrabold text-foreground leading-tight">
                          {car.name}
                        </h3>
                        <p className="text-xs md:text-sm text-muted-foreground mt-1 min-h-[1.25rem]">
                          {car.note ?? "Chauffeur driven"}
                        </p>
                      </div>

                      <div className="mt-auto flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary text-secondary-foreground text-xs font-semibold px-3 py-1">
                          <Users className="h-3.5 w-3.5" />
                          {car.seats} seats
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary text-secondary-foreground text-xs font-semibold px-3 py-1">
                          <Snowflake className="h-3.5 w-3.5" />
                          AC
                        </span>
                        {car.colorVariants && car.colorVariants.length > 0 && (
                          <div
                            className="inline-flex items-center gap-1.5 ml-auto"
                            aria-label="Available color variants"
                          >
                            {car.colorVariants.slice(0, 5).map((hex, idx) => (
                              <span
                                key={`${car.name}-c-${idx}`}
                                className="h-3 w-3 rounded-full border border-black/15 dark:border-white/25"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>

          {/* Arrows (desktop) */}
          <button
            type="button"
            aria-label="Previous cars"
            onClick={() => api?.scrollPrev()}
            disabled={!canPrev}
            className="hidden md:flex absolute -left-3 lg:-left-5 top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full bg-background border border-border shadow-lg text-[#005445] dark:text-[#E5F76D] hover:bg-[#dffb5f] dark:hover:text-[#005445] disabled:opacity-0 disabled:pointer-events-none transition-all"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next cars"
            onClick={() => api?.scrollNext()}
            disabled={!canNext}
            className="hidden md:flex absolute -right-3 lg:-right-5 top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full bg-background border border-border shadow-lg text-[#005445] dark:text-[#E5F76D] hover:bg-[#dffb5f] dark:hover:text-[#005445] disabled:opacity-0 disabled:pointer-events-none transition-all"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Dots */}
          {snapCount > 1 && (
            <div className="flex justify-center gap-2 mt-5" role="tablist" aria-label="Fleet slides">
              {Array.from({ length: snapCount }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === selected}
                  aria-label={`Go to slide ${i + 1}`}
                  onClick={() => api?.scrollTo(i)}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    i === selected ? "w-6 bg-[#005445] dark:bg-[#E5F76D]" : "w-2 bg-[#005445]/25 dark:bg-white/30"
                  }`}
                />
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </section>
  );
};

export default FleetShowcaseSection;
