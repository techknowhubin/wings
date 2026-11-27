import mammoth from "mammoth";
import * as pdfjs from "pdfjs-dist";
import { parseItineraryPaste, slugifyTitle } from "@/lib/package-helpers";
import { exportPackageAsDoc, exportPackageAsPdf } from "@/lib/package-export";
import { createInitialPackageFormState, PackageFormState } from "./PackageFormTypes";
import {
  PackageCarryItem,
  PackageFactItem,
  PackageFaqItem,
  PackageHighlightItem,
  PackageInclusionItem,
  PackageItineraryDayFull,
  PackagePickupItem,
  PackageVariantItem,
} from "@/types/tour-packages";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export async function extractTextFromFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (name.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return result.value || "";
  }

  if (name.endsWith(".pdf")) {
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
    const allLines: string[] = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const rowMap = new Map<number, { x: number; str: string }[]>();

      for (const item of tc.items as any[]) {
        const str = (item.str || "").trim();
        if (!str) continue;
        const y = Math.round(item.transform[5] / 3) * 3;
        const x = item.transform[4];
        const arr = rowMap.get(y) || [];
        arr.push({ x, str });
        rowMap.set(y, arr);
      }

      const sortedYs = Array.from(rowMap.keys()).sort((a, b) => b - a);
      for (const y of sortedYs) {
        const parts = rowMap.get(y)!.sort((a, b) => a.x - b.x).map((i) => i.str);
        allLines.push(parts.join(" "));
      }
    }
    return allLines.join("\n");
  }

  // Fallback for .txt, .md, or HTML-based .doc
  const text = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
  if (text.includes("<html") || text.includes("<body")) {
    const doc = new DOMParser().parseFromString(text, "text/html");
    return doc.body?.innerText || text;
  }
  return text;
}

function inferInclusionIcon(text: string): string {
  const t = text.toLowerCase();
  if (/(breakfast|lunch|dinner|meal|food|snack|tea|coffee)/.test(t)) return "meal";
  if (/(bus|cab|tempo|traveller|transport|pickup|drop|vehicle|travel)/.test(t)) return "transport";
  if (/(stay|hotel|resort|homestay|tent|camp|accommodation|room)/.test(t)) return "stay";
  if (/(guide|captain|coordinator|instructor|lead)/.test(t)) return "guide";
  if (/(permit|ticket|entry|pass|fee|forest)/.test(t)) return "permit";
  if (/(campfire|bonfire|fire)/.test(t)) return "campfire";
  if (/(photo|camera|drone)/.test(t)) return "camera";
  if (/(first aid|medical|safety|kit)/.test(t)) return "safety";
  return "check";
}

function stripBullet(line: string): string {
  // Strip bullet symbols or numbered list prefixes like "1. " / "2) ",
  // without stripping leading digits of times like "06:30 AM".
  return line.replace(/^(?:[\s•\-–—*✓✔✗✘]+|\d+[.)]\s+)/, "").trim();
}

export interface ParsedPackageResult {
  patch: Partial<PackageFormState>;
  summary: {
    title?: string;
    destination?: string;
    daysCount: number;
    highlightsCount: number;
    inclusionsCount: number;
    exclusionsCount: number;
    pickupsCount: number;
    carryCount: number;
    faqsCount: number;
    variantsCount: number;
  };
}

export function parsePackageDocument(rawText: string): ParsedPackageResult {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim());
  const patch: Partial<PackageFormState> = {};

  type Section =
    | "header"
    | "overview"
    | "highlights"
    | "facts"
    | "itinerary"
    | "inclusions"
    | "exclusions"
    | "pickups"
    | "drops"
    | "carry"
    | "faqs"
    | "pricing";

  let currentSection: Section = "header";

  const overviewLines: string[] = [];
  const highlights: PackageHighlightItem[] = [];
  const facts: PackageFactItem[] = [];
  const inclusions: PackageInclusionItem[] = [];
  const pickups: PackagePickupItem[] = [];
  const carryItems: PackageCarryItem[] = [];
  const faqs: PackageFaqItem[] = [];
  const daysMap: { dayNo: number; title: string; rawLines: string[]; places: string[] }[] = [];
  let activeDay: { dayNo: number; title: string; rawLines: string[]; places: string[] } | null = null;
  let pendingFaqQ = "";

  let stdReg = 0;
  let stdDisc = 0;
  let premReg = 0;
  let premDisc = 0;

  const sectionMatchers: { pattern: RegExp; section: Section }[] = [
    { pattern: /^(?:package\s+overview|overview|about(?:\s+this\s+trip)?|description)\s*:?$/i, section: "overview" },
    { pattern: /^(?:highlights|trip\s+highlights)\s*:?$/i, section: "highlights" },
    { pattern: /^(?:quick\s+facts|key\s+facts)\s*:?$/i, section: "facts" },
    { pattern: /^(?:itinerary|day[- ]wise\s+itinerary|schedule)\s*:?$/i, section: "itinerary" },
    { pattern: /^(?:package\s+inclusions|inclusions|what'?s\s+included|included)\s*:?$/i, section: "inclusions" },
    { pattern: /^(?:exclusions(?:\s*\/\s*important\s+conditions)?|important\s+conditions|what'?s\s+excluded|excluded)\s*:?$/i, section: "exclusions" },
    { pattern: /^(?:pickup\s+points|boarding\s+points|pickups)\s*:?$/i, section: "pickups" },
    { pattern: /^(?:drop\s+points|drop-off\s+points|drops)\s*:?$/i, section: "drops" },
    { pattern: /^(?:things\s+to\s+carry|packing\s+list)\s*:?$/i, section: "carry" },
    { pattern: /^(?:faqs|frequently\s+asked\s+questions)\s*:?$/i, section: "faqs" },
    { pattern: /^(?:package\s+cost(?:\s*&\s*quotation)?|pricing|variants|package\s+pricing)\s*:?$/i, section: "pricing" },
  ];

  const kvRegex = /^([A-Za-z][A-Za-z0-9 /()_-]{1,35})\s*(?::|\|)\s*(.+)$/;
  const dayHeadingRegex = /^Day\s*(\d+)\s*(?:[-–—:|]\s*(.+))?$/i;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (!line) continue;

    // Support XPLORWING banner header format:
    // Line 1: XPLORWING -> Line 2: PACKAGE TITLE -> Line 3: 2 DAYS / 1 NIGHT | GROUP TOUR QUOTATION
    if (currentSection === "header" && /^XPLORWING$/i.test(line)) {
      const nextLine = lines[idx + 1] || "";
      if (nextLine && !/^(quotation|tour\s+details|package)/i.test(nextLine)) {
        patch.name = nextLine.trim();
        patch.slug = slugifyTitle(nextLine);
        idx++;
        const subLine = lines[idx + 1] || "";
        const durMatch = subLine.match(/(\d+\s*DAYS?\s*\/\s*\d+\s*NIGHTS?)/i);
        if (durMatch) {
          patch.duration = durMatch[1];
          idx++;
        }
      }
      continue;
    }

    // Skip table header rows from quotation tables
    if (/^(?:quotation\s+details|time\s*\|?\s*duration\s*\|?\s*plan|cost\s+details)/i.test(line)) {
      continue;
    }

    // Check section header transitions
    const matchedSection = sectionMatchers.find((m) => m.pattern.test(line));
    if (matchedSection) {
      currentSection = matchedSection.section;
      continue;
    }

    // Check key: value or pipe-delimited table cells in header or pricing
    if (currentSection === "header" || currentSection === "pricing") {
      // Handle 4-column table row like "Destination | Coimbatore, Tamil Nadu | Group Size | Up to 25 guests"
      const pipeParts = line.split("|").map((s) => s.trim()).filter(Boolean);
      if (pipeParts.length >= 2) {
        let handledPipe = false;
        for (let p = 0; p + 1 < pipeParts.length; p += 2) {
          const k = pipeParts[p].toLowerCase();
          const v = pipeParts[p + 1];
          if (/^destination$/.test(k)) { patch.destination = v; handledPipe = true; }
          else if (/^(departure|start\s*city|origin)$/.test(k)) { patch.departure_city = v; handledPipe = true; }
          else if (/^group\s*size$/.test(k)) {
            const n = v.match(/\d+/);
            if (n) patch.max_capacity = Number(n[0]);
            handledPipe = true;
          } else if (/^category$/.test(k)) { patch.category = v; handledPipe = true; }
          else if (/^difficulty$/.test(k)) { patch.difficulty = v; handledPipe = true; }
          else if (/^(package\s*cost(?:\s*per\s*person|\s*\([^)]+\))?)$/.test(k)) {
            const n = v.replace(/,/g, "").match(/\d+/);
            if (n && stdReg === 0) stdReg = Number(n[0]);
            handledPipe = true;
          }
        }
        if (handledPipe) continue;
      }

      const kv = line.match(kvRegex);
      if (kv) {
        const key = kv[1].trim().toLowerCase();
        const val = kv[2].trim();

        if (/^(title|package\s*name|name)$/.test(key)) {
          patch.name = val;
          patch.slug = slugifyTitle(val);
          continue;
        }
        if (/^slug$/.test(key)) { patch.slug = slugifyTitle(val); continue; }
        if (/^destination$/.test(key)) { patch.destination = val; continue; }
        if (/^state$/.test(key)) { patch.state = val; continue; }
        if (/^(start\s*city|departure\s*city|origin)$/.test(key)) { patch.departure_city = val; continue; }
        if (/^duration$/.test(key)) { patch.duration = val; continue; }
        if (/^(distance|distance\s*\(?km\)?)$/.test(key)) {
          const n = val.match(/\d+/);
          if (n) patch.distance_km = n[0];
          continue;
        }
        if (/^(min\s*age|minimum\s*age)$/.test(key)) {
          const n = val.match(/\d+/);
          if (n) patch.min_age = n[0];
          continue;
        }
        if (/^category$/.test(key)) { patch.category = val; continue; }
        if (/^difficulty$/.test(key)) { patch.difficulty = val; continue; }
        if (/^(best\s*time|best\s*time\s*to\s*visit)$/.test(key)) { patch.best_time = val; continue; }
        if (/^tags$/.test(key)) {
          patch.tags = val.split(",").map((s) => s.trim()).filter(Boolean);
          continue;
        }
        if (/^tagline$/.test(key)) { patch.tagline = val; continue; }
        if (/^(max\s*capacity|group\s*size|capacity)$/.test(key)) {
          const n = val.match(/\d+/);
          if (n) patch.max_capacity = Number(n[0]);
          continue;
        }
        if (/^(standard\s*price|price|base\s*price|regular\s*price)$/.test(key)) {
          const n = val.replace(/,/g, "").match(/\d+/);
          if (n) stdReg = Number(n[0]);
          continue;
        }
        if (/^(standard\s*discounted|discounted\s*price|offer\s*price)$/.test(key)) {
          const n = val.replace(/,/g, "").match(/\d+/);
          if (n) stdDisc = Number(n[0]);
          continue;
        }
        if (/^(premium\s*price|with\s*food\s*price)$/.test(key)) {
          const n = val.replace(/,/g, "").match(/\d+/);
          if (n) premReg = Number(n[0]);
          continue;
        }
        if (/^(premium\s*discounted)$/.test(key)) {
          const n = val.replace(/,/g, "").match(/\d+/);
          if (n) premDisc = Number(n[0]);
          continue;
        }
      }
    }

    // Also allow Day X heading anywhere to switch into itinerary
    const dayMatch = line.match(dayHeadingRegex);
    if (dayMatch && (currentSection === "itinerary" || currentSection === "header" || currentSection === "overview")) {
      currentSection = "itinerary";
      activeDay = {
        dayNo: Number(dayMatch[1]),
        title: (dayMatch[2] || `Day ${dayMatch[1]}`).trim(),
        rawLines: [],
        places: [],
      };
      daysMap.push(activeDay);
      continue;
    }

    switch (currentSection) {
      case "overview":
        overviewLines.push(line);
        break;

      case "highlights": {
        const text = stripBullet(line);
        if (text) highlights.push({ text, sort_order: highlights.length });
        break;
      }

      case "facts": {
        const kv = stripBullet(line).match(/^([^:]+):\s*(.+)$/);
        if (kv) {
          facts.push({ label: kv[1].trim(), value: kv[2].trim(), icon: "info", sort_order: facts.length });
        }
        break;
      }

      case "itinerary":
        if (!activeDay) {
          activeDay = { dayNo: 1, title: "Day 1", rawLines: [], places: [] };
          daysMap.push(activeDay);
        }
        if (/^places(?:\s+covered)?\s*:/i.test(line)) {
          const list = line.replace(/^places(?:\s+covered)?\s*:/i, "").split(",").map((s) => s.trim()).filter(Boolean);
          activeDay.places.push(...list);
        } else if (line.includes("|")) {
          // Support quotation itinerary table rows: "8:00 PM – 8:30 PM | 30 mins | Guest boarding..."
          const cols = line.split("|").map((c) => c.trim()).filter(Boolean);
          if (cols.length >= 2) {
            const startTime = cols[0].split(/[–—-]/)[0].trim();
            const planText = cols[cols.length - 1];
            activeDay.rawLines.push(`${startTime} - ${planText}`);
          }
        } else {
          activeDay.rawLines.push(stripBullet(line));
        }
        break;

      case "inclusions": {
        const text = stripBullet(line);
        if (text) inclusions.push({ type: "include", text, icon: inferInclusionIcon(text), sort_order: inclusions.length });
        break;
      }

      case "exclusions": {
        const text = stripBullet(line);
        if (text) inclusions.push({ type: "exclude", text, icon: "check", sort_order: inclusions.length });
        break;
      }

      case "pickups":
      case "drops": {
        const clean = stripBullet(line);
        const parts = clean.split("|").map((s) => s.trim());
        const pointType = currentSection === "pickups" ? "pickup" : "drop";
        if (parts.length >= 2) {
          pickups.push({
            point_type: pointType,
            name: parts[0],
            time: parts[1] || "",
            landmark: parts[2] || "",
            map_link: parts[3] || "",
            sort_order: pickups.length,
          });
        } else {
          const tm = clean.match(/^(\d{1,2}:\d{2}(?:\s*[APap][Mm])?)\s*[-–—]\s*(.+)$/);
          pickups.push({
            point_type: pointType,
            name: tm ? tm[2].trim() : clean,
            time: tm ? tm[1].trim() : "",
            sort_order: pickups.length,
          });
        }
        break;
      }

      case "carry": {
        const text = stripBullet(line);
        if (text) carryItems.push({ text, sort_order: carryItems.length });
        break;
      }

      case "faqs": {
        if (/^q\s*[:.]/i.test(line)) {
          pendingFaqQ = line.replace(/^q\s*[:.]\s*/i, "").trim();
        } else if (/^a\s*[:.]/i.test(line) && pendingFaqQ) {
          faqs.push({
            question: pendingFaqQ,
            answer: line.replace(/^a\s*[:.]\s*/i, "").trim(),
            sort_order: faqs.length,
          });
          pendingFaqQ = "";
        }
        break;
      }
    }
  }

  if (overviewLines.length > 0) patch.description = overviewLines.join("\n");
  if (highlights.length > 0) patch.highlights = highlights;
  if (facts.length > 0) patch.facts = facts;
  if (inclusions.length > 0) patch.inclusions = inclusions;
  if (pickups.length > 0) patch.pickups = pickups;
  if (carryItems.length > 0) patch.carry_items = carryItems;
  if (faqs.length > 0) patch.faqs = faqs;

  if (daysMap.length > 0) {
    const parsedDays: PackageItineraryDayFull[] = daysMap.map((d) => ({
      day_number: d.dayNo,
      title: d.title,
      description: "",
      images: [],
      items: parseItineraryPaste(d.rawLines.join("\n")),
      places: d.places.map((name, idx) => ({ name, sort_order: idx })),
    }));
    patch.days = parsedDays;
  }

  const variants: PackageVariantItem[] = [];
  if (stdReg > 0) {
    variants.push({
      name: "Standard (without food)",
      has_meals: false,
      description: "Transport, stays, sightseeing & trip captain included.",
      regular_price: stdReg,
      discounted_price: stdDisc > 0 && stdDisc <= stdReg ? stdDisc : null,
      sort_order: 0,
    });
  }
  if (premReg > 0) {
    variants.push({
      name: "Premium (with food)",
      has_meals: true,
      description: "Includes everything in Standard plus curated meals.",
      regular_price: premReg,
      discounted_price: premDisc > 0 && premDisc <= premReg ? premDisc : null,
      sort_order: 1,
    });
  }
  if (variants.length > 0) patch.variants = variants;

  return {
    patch,
    summary: {
      title: patch.name,
      destination: patch.destination,
      daysCount: patch.days?.length || 0,
      highlightsCount: highlights.length,
      inclusionsCount: inclusions.filter((i) => i.type === "include").length,
      exclusionsCount: inclusions.filter((i) => i.type === "exclude").length,
      pickupsCount: pickups.length,
      carryCount: carryItems.length,
      faqsCount: faqs.length,
      variantsCount: variants.length,
    },
  };
}

// ─── PREDEFINED TEMPLATE TEXT & DOWNLOADERS ──────────────────────────────────
export const PREDEFINED_TEMPLATE_LINES = [
  "Title: Coorg Misty Weekend Getaway",
  "Destination: Coorg",
  "State: Karnataka",
  "Start City: Bangalore",
  "Duration: 2 Days / 1 Night",
  "Distance: 265 km",
  "Min Age: 5",
  "Category: Weekend Getaway",
  "Difficulty: Easy",
  "Best Time: October - March",
  "Tags: Waterfall, Coffee Estate, Sunrise, Weekend",
  "Max Capacity: 20",
  "Tagline: Wake up amidst coffee plantations and misty hills of Kodagu",
  "",
  "PRICING",
  "Standard Price: 4999",
  "Standard Discounted: 4499",
  "Premium Price: 5999",
  "Premium Discounted: 5499",
  "",
  "OVERVIEW",
  "Escape the city for a refreshing 2-day curated trip from Bangalore to Coorg. Explore Abbey Falls, Raja's Seat sunset point, Dubare Elephant Camp, and Mandalpatti jeep viewpoint with an experienced Xplorwing Trip Captain.",
  "",
  "HIGHLIGHTS",
  "- Sunrise jeep ride to Mandalpatti Peak",
  "- Guided coffee plantation walk & tasting",
  "- Golden hour views from Raja's Seat",
  "- Bonfire & community music night at homestay",
  "",
  "QUICK FACTS",
  "- Starting Day: Friday Night",
  "- Distance: 265 km one-way",
  "- Stay Type: Verified Estate Homestay",
  "",
  "ITINERARY",
  "Day 0: Overnight Departure from Bangalore",
  "09:30 PM - Pickup from Hebbal & Majestic",
  "11:00 PM - Quick tea stop on Mysore highway (self-sponsored)",
  "",
  "Day 1: Coffee Estates, Abbey Falls & Raja's Seat",
  "06:30 AM - Reach Coorg homestay, freshen up & breakfast",
  "09:30 AM - Guided coffee plantation walk",
  "12:30 PM - Traditional Kodava lunch (self-sponsored)",
  "02:30 PM - Visit Abbey Falls & Omkareshwara Temple",
  "05:30 PM - Sunset at Raja's Seat",
  "08:00 PM - Campfire & group icebreakers",
  "Places: Abbey Falls, Raja's Seat, Omkareshwara Temple",
  "",
  "Day 2: Mandalpatti Sunrise & Return",
  "05:30 AM - 4x4 Jeep ride to Mandalpatti Peak",
  "09:00 AM - Breakfast & checkout",
  "11:30 AM - Visit Dubare Elephant Camp / Golden Temple",
  "10:00 PM - Arrive back in Bangalore",
  "Places: Mandalpatti Peak, Namdroling Monastery",
  "",
  "INCLUSIONS",
  "- AC Tempo Traveller / Mini Bus round-trip from Bangalore",
  "- 1 Night sharing accommodation at verified homestay",
  "- 2 Breakfasts & 1 Dinner",
  "- Experienced Xplorwing Trip Captain",
  "- Bonfire & group activities",
  "",
  "EXCLUSIONS",
  "- Mandalpatti 4x4 jeep charges & entry tickets",
  "- Lunches & personal snacks",
  "- Personal expenses & tips",
  "",
  "PICKUP POINTS",
  "- Hebbal Flyover | 09:30 PM | Opposite Esteem Mall",
  "- Silk Board | 10:15 PM | Near Central Silk Board Bus Stop",
  "",
  "DROP POINTS",
  "- Hebbal Flyover | 10:00 PM | Main Bus Bay",
  "",
  "THINGS TO CARRY",
  "- Original Government Photo ID",
  "- Comfortable trekking/walking shoes",
  "- Light jacket & raincoat",
  "- Personal water bottle & power bank",
  "",
  "FAQS",
  "Q: Is this trip suitable for solo travelers?",
  "A: Yes, over 60% of our travelers join solo and love the group vibe.",
  "Q: Are rooms shared?",
  "A: Yes, twin/triple sharing rooms are provided; separate rooms for solo women.",
];

function buildSampleTemplateState(): PackageFormState {
  const base = createInitialPackageFormState();
  return {
    ...base,
    name: "Coorg Misty Weekend Getaway",
    destination: "Coorg",
    state: "Karnataka",
    departure_city: "Bengaluru",
    duration: "2 Days / 1 Night",
    category: "Group Tour Quotation",
    max_capacity: 25,
    tagline: "Wake up amidst coffee plantations and misty hills of Kodagu",
    description:
      "A comfortable group trip covering Abbey Falls, Raja's Seat, Dubare Elephant Camp, and Mandalpatti Peak. The group travels overnight from Bengaluru, freshens up at a verified homestay, and returns after Day 2 sightseeing.",
    variants: [
      { name: "Standard (without food)", has_meals: false, regular_price: 4999, discounted_price: 4499, sort_order: 0 },
      { name: "Premium (with food)", has_meals: true, regular_price: 5999, discounted_price: 5499, sort_order: 1 },
    ],
    days: [
      {
        day_number: 0,
        title: "Overnight Journey | Bengaluru to Coorg",
        images: [],
        places: [],
        items: [
          { time: "09:30 PM", text: "Guest boarding and pickup in Bengaluru", self_sponsored: false, sort_order: 0 },
          { time: "10:30 PM", text: "Overnight journey to Coorg with en-route comfort stops", self_sponsored: false, sort_order: 1 },
        ],
      },
      {
        day_number: 1,
        title: "Coffee Estates, Abbey Falls & Raja's Seat",
        images: [],
        places: [{ name: "Abbey Falls" }, { name: "Raja's Seat" }],
        items: [
          { time: "06:30 AM", text: "Early check-in, freshen up and breakfast", self_sponsored: false, sort_order: 0 },
          { time: "09:30 AM", text: "Guided coffee plantation walk & Abbey Falls visit", self_sponsored: false, sort_order: 1 },
          { time: "05:30 PM", text: "Sunset at Raja's Seat & campfire", self_sponsored: false, sort_order: 2 },
        ],
      },
    ],
  };
}

export function downloadPackageTemplateDoc() {
  exportPackageAsDoc(buildSampleTemplateState(), "Xplorwing_Package_Template.doc");
}

export function downloadPackageTemplatePdf() {
  exportPackageAsPdf(buildSampleTemplateState(), "Xplorwing_Package_Template.pdf");
}
