import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_CAB_INCLUSIONS,
  DEFAULT_CANCELLATION_POLICY,
  DEFAULT_CUSTOM_VEHICLES,
  DEFAULT_REFUND_POLICY,
  DEFAULT_TERMS_NOTES,
  DEFAULT_VARIANTS,
  DEFAULT_WHY_XPLORWING,
  slugifyTitle,
} from "@/lib/package-helpers";
import { PackageFormState, createInitialPackageFormState } from "./PackageFormTypes";
import { PackageItineraryDayFull } from "@/types/tour-packages";

export interface PublishChecklistItem {
  key: string;
  label: string;
  passed: boolean;
}

export function getPublishChecklist(state: PackageFormState): PublishChecklistItem[] {
  const hasHero = state.images.length > 0;
  const hasDay = state.days.length > 0 && state.days.some((d) => d.title.trim().length > 0);
  const hasValidGroupPrice = state.variants.some((v) => Number(v.regular_price) > 0);
  const hasValidCustomPrice =
    state.custom_enabled && state.custom_vehicles.some((v) => v.enabled && Number(v.price) > 0);
  const hasPrice = hasValidGroupPrice || hasValidCustomPrice;
  const today = new Date().toISOString().split("T")[0];
  const hasUpcomingDate = state.departures.some(
    (d) => d.departure_date >= today && d.status !== "closed" && d.status !== "cancelled"
  );
  const hasScheduleOrCustom = hasUpcomingDate || state.custom_enabled || state.enquiry_only;

  return [
    { key: "title", label: "Package title & destination", passed: Boolean(state.name.trim() && state.destination.trim()) },
    { key: "hero", label: "At least 1 hero image", passed: hasHero },
    { key: "day", label: "At least 1 itinerary day", passed: hasDay },
    { key: "price", label: "Valid price (> 0)", passed: hasPrice },
    { key: "schedule", label: "1+ upcoming departure date, custom option, or enquiry-only", passed: hasScheduleOrCustom },
  ];
}

export async function loadPackageFormState(packageId: string): Promise<PackageFormState> {
  const base = createInitialPackageFormState();

  const [
    pkgRes,
    galleryRes,
    daysRes,
    highlightsRes,
    factsRes,
    inclusionsRes,
    variantsRes,
    departuresRes,
    vehiclesRes,
    pickupsRes,
    carryRes,
    faqsRes,
    tiersRes,
  ] = await Promise.all([
    supabase.from("tour_packages").select("*").eq("id", packageId).single(),
    supabase.from("package_gallery").select("*").eq("package_id", packageId),
    supabase.from("package_itinerary_days").select("*").eq("package_id", packageId).order("day_number", { ascending: true }),
    supabase.from("package_highlights" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
    supabase.from("package_facts" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
    supabase.from("package_inclusions" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
    supabase.from("package_variants" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
    supabase.from("package_departures").select("*").eq("package_id", packageId).order("departure_date", { ascending: true }),
    supabase.from("package_custom_vehicles" as any).select("*").eq("package_id", packageId),
    supabase.from("package_pickups" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
    supabase.from("package_carry_items" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
    supabase.from("package_faqs" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
    supabase.from("package_group_discount_tiers" as any).select("*").eq("package_id", packageId).order("min_pax", { ascending: true }),
  ]);

  if (pkgRes.error || !pkgRes.data) {
    throw pkgRes.error || new Error("Package not found");
  }

  const pkg: any = pkgRes.data;

  // Load day items and places if days exist
  const dayRows: any[] = daysRes.data || [];
  const dayIds = dayRows.map((d) => d.id);
  let dayItemsMap = new Map<string, any[]>();
  let dayPlacesMap = new Map<string, any[]>();

  if (dayIds.length > 0) {
    const [itemsRes, placesRes] = await Promise.all([
      supabase.from("package_day_items" as any).select("*").in("day_id", dayIds).order("sort_order", { ascending: true }),
      supabase.from("package_places" as any).select("*").in("day_id", dayIds).order("sort_order", { ascending: true }),
    ]);

    (itemsRes.data || []).forEach((item: any) => {
      const list = dayItemsMap.get(item.day_id) || [];
      list.push(item);
      dayItemsMap.set(item.day_id, list);
    });
    (placesRes.data || []).forEach((place: any) => {
      const list = dayPlacesMap.get(place.day_id) || [];
      list.push(place);
      dayPlacesMap.set(place.day_id, list);
    });
  }

  // Media: combine cover_image + package_gallery
  const galleryRows: any[] = galleryRes.data || [];
  const images = galleryRows.map((g) => ({
    url: g.image_url,
    isCover: Boolean(g.is_cover),
    caption: g.caption || "",
  }));
  if (pkg.cover_image && !images.some((img) => img.url === pkg.cover_image)) {
    images.unshift({ url: pkg.cover_image, isCover: true, caption: "" });
  }
  if (images.length > 0 && !images.some((i) => i.isCover)) {
    images[0].isCover = true;
  }

  // Days
  const days: PackageItineraryDayFull[] = dayRows.map((d) => ({
    id: d.id,
    day_number: d.day_number,
    title: d.title || "",
    description: d.description || "",
    meals: d.meals || [],
    stay_details: d.stay_details || "",
    images: d.images || [],
    items: (dayItemsMap.get(d.id) || []).map((i: any) => ({
      id: i.id,
      time: i.time || "",
      text: i.text || "",
      self_sponsored: Boolean(i.self_sponsored),
      sort_order: i.sort_order ?? 0,
    })),
    places: (dayPlacesMap.get(d.id) || []).map((p: any) => ({
      id: p.id,
      name: p.name || "",
      image: p.image || "",
      note: p.note || "",
      sort_order: p.sort_order ?? 0,
    })),
  }));

  // Inclusions: prefer normalized package_inclusions, fallback to legacy string[] on tour_packages
  let inclusions = (inclusionsRes.data || []).map((inc: any) => ({
    id: inc.id,
    type: inc.type as "include" | "exclude",
    text: inc.text,
    icon: inc.icon || "check",
    sort_order: inc.sort_order ?? 0,
  }));
  if (inclusions.length === 0) {
    const legacyInc = Array.isArray(pkg.inclusions)
      ? pkg.inclusions.map((t: string, idx: number) => ({ type: "include" as const, text: t, icon: "check", sort_order: idx }))
      : [];
    const legacyExc = Array.isArray(pkg.exclusions)
      ? pkg.exclusions.map((t: string, idx: number) => ({ type: "exclude" as const, text: t, icon: "check", sort_order: idx }))
      : [];
    inclusions = [...legacyInc, ...legacyExc];
  }

  // Variants: prefer package_variants, fallback to legacy adult_price
  let variants = (variantsRes.data || []).map((v: any) => ({
    id: v.id,
    name: v.name,
    has_meals: Boolean(v.has_meals),
    description: v.description || "",
    inclusions_override: v.inclusions_override || [],
    regular_price: Number(v.regular_price) || 0,
    discounted_price: v.discounted_price != null ? Number(v.discounted_price) : null,
    badge: v.badge || "",
    sort_order: v.sort_order ?? 0,
  }));
  if (variants.length === 0) {
    variants = DEFAULT_VARIANTS.map((v, i) => ({
      ...v,
      regular_price: i === 0 ? Number(pkg.adult_price || 0) : 0,
    }));
  }

  // Custom vehicles
  let customVehicles = (vehiclesRes.data || []).map((v: any) => ({
    id: v.id,
    vehicle_type: v.vehicle_type,
    capacity: Number(v.capacity),
    example_model: v.example_model || "",
    price: Number(v.price) || 0,
    notes: v.notes || "",
    enabled: Boolean(v.enabled),
  }));
  if (customVehicles.length === 0) {
    customVehicles = DEFAULT_CUSTOM_VEHICLES.map((v) => ({ ...v }));
  }

  return {
    ...base,
    name: pkg.name || "",
    slug: pkg.slug || slugifyTitle(pkg.name || ""),
    destination: pkg.destination || "",
    state: pkg.state || "Karnataka",
    departure_city: pkg.departure_city || "Bangalore",
    duration: pkg.duration || "",
    distance_km: pkg.distance_km != null ? String(pkg.distance_km) : "",
    min_age: pkg.min_age != null ? String(pkg.min_age) : "5",
    category: pkg.category || "Weekend Getaway",
    tags: Array.isArray(pkg.tags) ? pkg.tags : [],
    difficulty: pkg.difficulty || "Easy",
    best_time: pkg.best_time || "",
    status: (pkg.status as any) || "draft",
    enquiry_only: Boolean(pkg.enquiry_only),
    start_date: pkg.start_date || base.start_date,
    end_date: pkg.end_date || base.end_date,
    min_capacity: pkg.min_capacity ?? 1,
    max_capacity: pkg.max_capacity ?? 20,

    images,
    video_url: pkg.video_url || "",
    brochure_url: pkg.brochure_url || "",

    tagline: pkg.tagline || "",
    description: pkg.description || "",
    highlights: (highlightsRes.data || []).map((h: any) => ({ id: h.id, text: h.text, sort_order: h.sort_order })),
    facts: (factsRes.data || []).map((f: any) => ({
      id: f.id,
      label: f.label,
      value: f.value,
      icon: f.icon || "info",
      sort_order: f.sort_order,
    })),

    days: days.length > 0 ? days : base.days,
    inclusions,
    variants,
    group_discount_tiers: (tiersRes.data || []) as any,
    departures: Array.from(
      new Map(
        ((departuresRes.data || []) as any[]).map((d) => [d.departure_date, d])
      ).values()
    ) as any,
    booking_cutoff_days: pkg.booking_cutoff_days != null ? String(pkg.booking_cutoff_days) : "",
    booking_cutoff_time: pkg.booking_cutoff_time || "",
    seats_urgency_threshold: pkg.seats_urgency_threshold != null ? String(pkg.seats_urgency_threshold) : "",
    filling_fast_percent: pkg.filling_fast_percent != null ? String(pkg.filling_fast_percent) : "",

    custom_enabled: Boolean(pkg.custom_enabled),
    custom_vehicles: customVehicles,
    custom_cab_inclusions:
      Array.isArray(pkg.custom_cab_inclusions) && pkg.custom_cab_inclusions.length > 0
        ? pkg.custom_cab_inclusions
        : DEFAULT_CAB_INCLUSIONS.map((c) => ({ ...c })),

    pickups: (pickupsRes.data || []) as any,
    carry_items: (carryRes.data || []) as any,
    captain_name: pkg.captain_name || "",
    captain_photo: pkg.captain_photo || "",
    captain_bio: pkg.captain_bio || "",

    faqs: (faqsRes.data || []) as any,
    cancellation_policy: pkg.cancellation_policy || DEFAULT_CANCELLATION_POLICY,
    refund_policy: pkg.refund_policy || DEFAULT_REFUND_POLICY,
    terms_notes: pkg.terms_notes || DEFAULT_TERMS_NOTES,
    why_xplorwing:
      Array.isArray(pkg.why_xplorwing) && pkg.why_xplorwing.length > 0
        ? pkg.why_xplorwing
        : DEFAULT_WHY_XPLORWING.map((w) => ({ ...w })),

    meta_title: pkg.meta_title || "",
    meta_description: pkg.meta_description || "",
    og_image: pkg.og_image || "",
  };
}

export async function savePackageFormState(
  existingId: string | null,
  state: PackageFormState,
  userId: string,
  overrideStatus?: "draft" | "published" | "archived"
): Promise<string> {
  // Validate variant pricing: discounted cannot exceed regular
  for (const v of state.variants) {
    if (v.discounted_price && Number(v.discounted_price) > Number(v.regular_price)) {
      throw new Error(`Variant "${v.name}": Discounted price cannot be greater than regular price.`);
    }
  }

  const finalStatus = overrideStatus || state.status || "draft";
  const coverImg = state.images.find((i) => i.isCover)?.url || state.images[0]?.url || null;

  // Compute representative adult_price for legacy compatibility
  const pricedVariants = state.variants.filter((v) => Number(v.regular_price) > 0);
  const lowestPrice =
    pricedVariants.length > 0
      ? Math.min(
          ...pricedVariants.map((v) =>
            v.discounted_price && v.discounted_price > 0 ? Number(v.discounted_price) : Number(v.regular_price)
          )
        )
      : 0;

  // Ensure unique slug
  let finalSlug = (state.slug || slugifyTitle(state.name || "package")).trim();
  if (!finalSlug) finalSlug = `package-${Date.now()}`;

  // Sync legacy inclusions[] & exclusions[] arrays on tour_packages
  const legacyInclusions = state.inclusions.filter((i) => i.type === "include" && i.text.trim()).map((i) => i.text.trim());
  const legacyExclusions = state.inclusions.filter((i) => i.type === "exclude" && i.text.trim()).map((i) => i.text.trim());

  const upcomingDates = state.departures
    .map((d) => d.departure_date)
    .filter(Boolean)
    .sort();
  const startDate = state.start_date || upcomingDates[0] || new Date().toISOString().split("T")[0];
  const endDate = state.end_date || upcomingDates[upcomingDates.length - 1] || startDate;

  const pkgPayload: any = {
    name: state.name.trim() || "Untitled Experience",
    slug: finalSlug,
    category: state.category || "Weekend Getaway",
    destination: state.destination.trim() || "TBD",
    state: state.state || null,
    departure_city: state.departure_city.trim() || "Bangalore",
    start_date: startDate,
    end_date: endDate,
    duration: state.duration.trim() || "1 Day",
    distance_km: state.distance_km ? Number(state.distance_km) : null,
    min_age: state.min_age ? Number(state.min_age) : 5,
    tags: state.tags,
    difficulty: state.difficulty || null,
    best_time: state.best_time || null,
    enquiry_only: state.enquiry_only,
    tagline: state.tagline || null,
    description: state.description || null,
    video_url: state.video_url || null,
    brochure_url: state.brochure_url || null,
    min_capacity: Number(state.min_capacity) || 1,
    max_capacity: Number(state.max_capacity) || 20,
    adult_price: lowestPrice,
    inclusions: legacyInclusions,
    exclusions: legacyExclusions,
    cover_image: coverImg,
    custom_enabled: state.custom_enabled,
    custom_cab_inclusions: state.custom_cab_inclusions,
    captain_name: state.captain_name || null,
    captain_photo: state.captain_photo || null,
    captain_bio: state.captain_bio || null,
    cancellation_policy: state.cancellation_policy || null,
    refund_policy: state.refund_policy || null,
    terms_notes: state.terms_notes || null,
    why_xplorwing: state.why_xplorwing,
    meta_title: state.meta_title || null,
    meta_description: state.meta_description || null,
    og_image: state.og_image || coverImg || null,
    booking_cutoff_days: state.booking_cutoff_days ? Number(state.booking_cutoff_days) : null,
    booking_cutoff_time: state.booking_cutoff_time || null,
    seats_urgency_threshold: state.seats_urgency_threshold ? Number(state.seats_urgency_threshold) : null,
    filling_fast_percent: state.filling_fast_percent ? Number(state.filling_fast_percent) : null,
    status: finalStatus,
  };

  const isSchemaError = (err: any) =>
    err?.code === "42703" ||
    err?.code === "PGRST204" ||
    err?.code === "PGRST205" ||
    /column .* does not exist|schema cache/i.test(err?.message || "");

  const legacyPayload: any = {
    name: pkgPayload.name,
    category: pkgPayload.category,
    destination: pkgPayload.destination,
    departure_city: pkgPayload.departure_city,
    start_date: pkgPayload.start_date,
    end_date: pkgPayload.end_date,
    duration: pkgPayload.duration,
    min_capacity: pkgPayload.min_capacity,
    max_capacity: pkgPayload.max_capacity,
    adult_price: pkgPayload.adult_price,
    inclusions: pkgPayload.inclusions,
    exclusions: pkgPayload.exclusions,
    cover_image: pkgPayload.cover_image,
    status: pkgPayload.status,
  };

  let packageId = existingId;
  let schemaNeedsMigration = false;
  if (packageId) {
    const { error } = await supabase.from("tour_packages").update(pkgPayload).eq("id", packageId);
    if (error) {
      if (isSchemaError(error)) {
        schemaNeedsMigration = true;
        const { error: legacyErr } = await supabase.from("tour_packages").update(legacyPayload).eq("id", packageId);
        if (legacyErr) throw legacyErr;
      } else {
        throw error;
      }
    }
  } else {
    pkgPayload.created_by = userId;
    legacyPayload.created_by = userId;
    const { data: inserted, error } = await supabase.from("tour_packages").insert(pkgPayload).select("id").single();
    if (error) {
      if (isSchemaError(error)) {
        schemaNeedsMigration = true;
        const { data: legIns, error: legErr } = await supabase
          .from("tour_packages")
          .insert(legacyPayload)
          .select("id")
          .single();
        if (legErr) throw legErr;
        packageId = legIns.id;
      } else {
        throw error;
      }
    } else {
      packageId = inserted.id;
    }
  }

  if (schemaNeedsMigration) {
    throw new Error(
      "Saved basic package fields only: your Supabase database is missing the new columns/tables. Please run supabase/migrations/20261126000000_upgrade_packages_module.sql in your Supabase SQL Editor."
    );
  }

  // Sync gallery
  await supabase.from("package_gallery").delete().eq("package_id", packageId);
  if (state.images.length > 0) {
    await supabase.from("package_gallery").insert(
      state.images.map((img, idx) => ({
        package_id: packageId,
        image_url: img.url,
        is_cover: img.isCover,
        is_banner: false,
        sort_order: idx,
        caption: img.caption || null,
      }))
    );
  }

  // Sync brochure into package_itineraries if present
  if (state.brochure_url) {
    await supabase.from("package_itineraries").delete().eq("package_id", packageId).eq("file_type", "application/pdf");
    await supabase.from("package_itineraries").insert({
      package_id: packageId,
      file_url: state.brochure_url,
      file_type: "application/pdf",
      uploaded_by: userId,
      version: 1,
    });
  }

  // Sync highlights
  await supabase.from("package_highlights" as any).delete().eq("package_id", packageId);
  const validHighlights = state.highlights.filter((h) => h.text.trim());
  if (validHighlights.length > 0) {
    await supabase.from("package_highlights" as any).insert(
      validHighlights.map((h, idx) => ({ package_id: packageId, text: h.text.trim(), sort_order: idx }))
    );
  }

  // Sync facts
  await supabase.from("package_facts" as any).delete().eq("package_id", packageId);
  const validFacts = state.facts.filter((f) => f.label.trim() && f.value.trim());
  if (validFacts.length > 0) {
    await supabase.from("package_facts" as any).insert(
      validFacts.map((f, idx) => ({
        package_id: packageId,
        label: f.label.trim(),
        value: f.value.trim(),
        icon: f.icon || "info",
        sort_order: idx,
      }))
    );
  }

  // Sync itinerary days (and cascading day items + places)
  await supabase.from("package_itinerary_days").delete().eq("package_id", packageId);
  for (let dIdx = 0; dIdx < state.days.length; dIdx++) {
    const day = state.days[dIdx];
    const { data: insertedDay, error: dayErr } = await supabase
      .from("package_itinerary_days")
      .insert({
        package_id: packageId,
        day_number: Number(day.day_number),
        title: day.title.trim() || `Day ${day.day_number}`,
        description: day.description || "",
        meals: day.meals || [],
        stay_details: day.stay_details || "",
        images: day.images || [],
        sort_order: dIdx,
      } as any)
      .select("id")
      .single();

    if (dayErr) throw dayErr;

    const validItems = (day.items || []).filter((i) => i.text.trim());
    if (validItems.length > 0) {
      await supabase.from("package_day_items" as any).insert(
        validItems.map((item, iIdx) => ({
          day_id: insertedDay.id,
          time: item.time.trim(),
          text: item.text.trim(),
          self_sponsored: Boolean(item.self_sponsored),
          sort_order: iIdx,
        }))
      );
    }

    const validPlaces = (day.places || []).filter((p) => p.name.trim());
    if (validPlaces.length > 0) {
      await supabase.from("package_places" as any).insert(
        validPlaces.map((place, pIdx) => ({
          day_id: insertedDay.id,
          name: place.name.trim(),
          image: place.image || null,
          note: place.note || null,
          sort_order: pIdx,
        }))
      );
    }
  }

  // Sync inclusions
  await supabase.from("package_inclusions" as any).delete().eq("package_id", packageId);
  const validInclusions = state.inclusions.filter((i) => i.text.trim());
  if (validInclusions.length > 0) {
    await supabase.from("package_inclusions" as any).insert(
      validInclusions.map((inc, idx) => ({
        package_id: packageId,
        type: inc.type,
        text: inc.text.trim(),
        icon: inc.icon || "check",
        sort_order: idx,
      }))
    );
  }

  // Sync variants
  await supabase.from("package_variants" as any).delete().eq("package_id", packageId);
  const validVariants = state.variants.filter((v) => v.name.trim());
  if (validVariants.length > 0) {
    await supabase.from("package_variants" as any).insert(
      validVariants.map((v, idx) => ({
        package_id: packageId,
        name: v.name.trim(),
        has_meals: Boolean(v.has_meals),
        description: v.description || null,
        inclusions_override: v.inclusions_override || [],
        regular_price: Number(v.regular_price) || 0,
        discounted_price: v.discounted_price && Number(v.discounted_price) > 0 ? Number(v.discounted_price) : null,
        badge: v.badge || null,
        sort_order: idx,
      }))
    );
  }

  // Sync group discount tiers
  await supabase.from("package_group_discount_tiers" as any).delete().eq("package_id", packageId);
  const validTiers = (state.group_discount_tiers || []).filter((t) => Number(t.min_pax) >= 2 && Number(t.discount_value) > 0);
  if (validTiers.length > 0) {
    await supabase.from("package_group_discount_tiers" as any).insert(
      validTiers.map((t) => ({
        package_id: packageId,
        min_pax: Number(t.min_pax),
        discount_type: t.discount_type || "percent",
        discount_value: Number(t.discount_value),
        pax_discount_basis: t.pax_discount_basis || "total",
        delivery_mode: t.delivery_mode || "automatic",
        coupon_code: t.delivery_mode === "coupon" && t.coupon_code ? t.coupon_code.trim().toUpperCase() : null,
        combinable: Boolean(t.combinable),
        is_active: t.is_active !== false,
      }))
    );
  }

  // Sync custom vehicles
  await supabase.from("package_custom_vehicles" as any).delete().eq("package_id", packageId);
  if (state.custom_vehicles.length > 0) {
    await supabase.from("package_custom_vehicles" as any).insert(
      state.custom_vehicles.map((v) => ({
        package_id: packageId,
        vehicle_type: v.vehicle_type,
        capacity: Number(v.capacity),
        example_model: v.example_model || null,
        price: Number(v.price) || 0,
        notes: v.notes || null,
        enabled: Boolean(v.enabled),
      }))
    );
  }

  // Sync departures cleanly by departure_date (update existing, insert new, delete removed unbooked)
  const { data: existingDeps } = await supabase
    .from("package_departures")
    .select("id, departure_date, booked_seats")
    .eq("package_id", packageId);

  const existingById = new Map<string, { id: string; booked_seats: number }>();
  const existingByDate = new Map<string, { id: string; booked_seats: number }>();
  for (const row of existingDeps || []) {
    const entry = {
      id: row.id,
      booked_seats: Number(row.booked_seats || 0),
    };
    existingById.set(row.id, entry);
    if (!existingByDate.has(row.departure_date)) {
      existingByDate.set(row.departure_date, entry);
    }
  }

  // Deduplicate incoming departures by departure_date
  const uniqueDepartures = Array.from(
    new Map(state.departures.map((d) => [d.departure_date, d])).values()
  );

  const toInsert: any[] = [];
  const keptIds = new Set<string>();
  for (const d of uniqueDepartures) {
    const match = (d.id ? existingById.get(d.id) : undefined) || existingByDate.get(d.departure_date);
    if (match) {
      keptIds.add(match.id);
      await supabase
        .from("package_departures")
        .update({
          departure_date: d.departure_date,
          capacity: Number(d.capacity) || 20,
          status: d.status || "open",
          variant_availability: d.variant_availability || {},
        })
        .eq("id", match.id);
    } else {
      toInsert.push({
        package_id: packageId,
        departure_date: d.departure_date,
        capacity: Number(d.capacity) || 20,
        booked_seats: Number(d.booked_seats) || 0,
        status: d.status || "open",
        variant_availability: d.variant_availability || {},
      });
    }
  }

  if (toInsert.length > 0) {
    await supabase.from("package_departures").insert(toInsert);
  }

  const idsToDelete = (existingDeps || [])
    .filter((row: any) => !keptIds.has(row.id) && Number(row.booked_seats || 0) === 0)
    .map((row: any) => row.id);
  if (idsToDelete.length > 0) {
    const { error: delErr } = await supabase.from("package_departures").delete().in("id", idsToDelete);
    if (delErr) {
      await supabase.from("package_departures").update({ status: "cancelled" }).in("id", idsToDelete);
    }
  }

  // Sync pickups & drops
  await supabase.from("package_pickups" as any).delete().eq("package_id", packageId);
  const validPickups = state.pickups.filter((p) => p.name.trim());
  if (validPickups.length > 0) {
    await supabase.from("package_pickups" as any).insert(
      validPickups.map((p, idx) => ({
        package_id: packageId,
        point_type: p.point_type || "pickup",
        name: p.name.trim(),
        time: p.time || null,
        map_link: p.map_link || null,
        landmark: p.landmark || null,
        sort_order: idx,
      }))
    );
  }

  // Sync carry items
  await supabase.from("package_carry_items" as any).delete().eq("package_id", packageId);
  const validCarry = state.carry_items.filter((c) => c.text.trim());
  if (validCarry.length > 0) {
    await supabase.from("package_carry_items" as any).insert(
      validCarry.map((c, idx) => ({
        package_id: packageId,
        text: c.text.trim(),
        sort_order: idx,
      }))
    );
  }

  // Sync FAQs
  await supabase.from("package_faqs" as any).delete().eq("package_id", packageId);
  const validFaqs = state.faqs.filter((f) => f.question.trim() && f.answer.trim());
  if (validFaqs.length > 0) {
    await supabase.from("package_faqs" as any).insert(
      validFaqs.map((f, idx) => ({
        package_id: packageId,
        question: f.question.trim(),
        answer: f.answer.trim(),
        sort_order: idx,
      }))
    );
  }

  return packageId!;
}

export async function duplicatePackage(sourcePackageId: string, userId: string): Promise<string> {
  const state = await loadPackageFormState(sourcePackageId);
  state.name = `${state.name} (Copy)`;
  state.slug = `${slugifyTitle(state.name)}-${Math.random().toString(36).slice(2, 6)}`;
  state.status = "draft";
  state.departures = state.departures.map((d) => ({ ...d, booked_seats: 0 }));
  return await savePackageFormState(null, state, userId, "draft");
}
