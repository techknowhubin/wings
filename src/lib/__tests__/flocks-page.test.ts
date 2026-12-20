import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyGroupPreferenceToInclusions,
  buildDepartureBookingReference,
  buildDestinationOptions,
  buildFlockTermsMetadata,
  calculateAgeFromDob,
  computeCurrentPerPersonShare,
  computeEffectivePoolCost,
  extractDepartureDateFromReference,
  extractIncludedMiscCost,
  filterAndSortFlocks,
  flockMatchesDateRange,
  generateBulkDepartureBundles,
  getDateRangeBounds,
  isMenOnlyFlock,
  isUserCreatedFlock,
  MEN_ONLY_INCLUSION_TAG,
  parseDeparturesBackup,
  parseVehicleTiers,
  resolveVehicleCostForHeadcount,
  serializeDeparturesBackup,
  summarizeFlockDepartures,
  validateWingPassInput,
  type FilterableFlock,
} from "../flock-utils";

function makeFlock(overrides: Partial<FilterableFlock> = {}): FilterableFlock {
  return {
    id: "flk-1",
    slug: "coorg-weekend",
    title: "Coorg Weekend",
    destination: "Coorg",
    origin_city: "Bengaluru",
    status: "forming",
    visibility: "public",
    women_only: false,
    flock_type: "small",
    departure_date: "2026-12-26",
    min_members: 3,
    max_members: 7,
    active_member_count: 2,
    vehicle_included: true,
    vehicle_cost: 12000,
    stay_included: true,
    stay_cost: 4500,
    platform_fee: 1500,
    organizer_cost: 0,
    total_pool_cost: 18000,
    current_per_person_price: 6000,
    per_person_max_price: 6000,
    creator_user_id: null,
    proposal_id: null,
    ...overrides,
  };
}

describe("isUserCreatedFlock", () => {
  it("returns false for in-house admin flock", () => {
    assert.equal(isUserCreatedFlock({ creator_user_id: null, proposal_id: null }), false);
  });

  it("returns true when proposal_id is present", () => {
    assert.equal(isUserCreatedFlock({ creator_user_id: null, proposal_id: "prop-1" }), true);
  });

  it("returns true when creator_user_id is present even without proposal_id", () => {
    assert.equal(isUserCreatedFlock({ creator_user_id: "user-1", proposal_id: null }), true);
  });
});

describe("computeEffectivePoolCost", () => {
  it("excludes separate platform_fee and sums active components", () => {
    assert.equal(
      computeEffectivePoolCost(
        makeFlock({
          total_pool_cost: 17273,
          vehicle_included: true,
          vehicle_cost: 10773,
          stay_included: true,
          stay_cost: 5000,
          platform_fee: 1500,
          flock_type: "small",
          organizer_cost: 0,
        })
      ),
      15773
    );
  });

  it("includes parsed Entry Ticket / Activity costs from inclusions", () => {
    assert.equal(
      extractIncludedMiscCost([
        "Verified Xplorwing vehicle & driver",
        "Entry Ticket: Zoo (₹100)",
        "Activity: Boating (₹1,200)",
      ]),
      1300
    );
    assert.equal(
      computeEffectivePoolCost(
        makeFlock({
          total_pool_cost: 17273,
          vehicle_included: true,
          vehicle_cost: 10773,
          stay_included: true,
          stay_cost: 5000,
          platform_fee: 1500,
          inclusions: ["Entry Ticket: Zoo (₹100)"],
        })
      ),
      15873
    );
  });

  it("excludes disabled stay and includes organizer_cost only for led flocks", () => {
    assert.equal(
      computeEffectivePoolCost(
        makeFlock({
          total_pool_cost: 0,
          vehicle_included: true,
          vehicle_cost: 10000,
          stay_included: false,
          stay_cost: 5000,
          platform_fee: 1200,
          flock_type: "small",
          organizer_cost: 3000,
        })
      ),
      10000
    );

    assert.equal(
      computeEffectivePoolCost(
        makeFlock({
          total_pool_cost: 0,
          vehicle_cost: 10000,
          stay_cost: 5000,
          platform_fee: 1500,
          flock_type: "led",
          organizer_cost: 3500,
        })
      ),
      18500
    );
  });

  it("falls back to total_pool_cost minus platform_fee when components are 0", () => {
    assert.equal(
      computeEffectivePoolCost(
        makeFlock({
          total_pool_cost: 12000,
          vehicle_cost: 0,
          stay_cost: 0,
          platform_fee: 1500,
          organizer_cost: 0,
        })
      ),
      10500
    );
  });
});

describe("computeCurrentPerPersonShare", () => {
  it("clamps headcount up to min_members when fewer joined", () => {
    const flock = makeFlock({ total_pool_cost: 18000, vehicle_cost: 12000, stay_cost: 6000, platform_fee: 0, min_members: 3, max_members: 7 });
    assert.equal(computeCurrentPerPersonShare(flock, 0), 6000);
    assert.equal(computeCurrentPerPersonShare(flock, 1), 6000);
    assert.equal(computeCurrentPerPersonShare(flock, 3), 6000);
  });

  it("drops dynamically as more members join", () => {
    const flock = makeFlock({ total_pool_cost: 18000, vehicle_cost: 12000, stay_cost: 6000, platform_fee: 0, min_members: 3, max_members: 7 });
    assert.equal(computeCurrentPerPersonShare(flock, 4), 4500);
    assert.equal(computeCurrentPerPersonShare(flock, 6), 3000);
    assert.equal(computeCurrentPerPersonShare(flock, 7), Math.round(18000 / 7));
  });

  it("clamps headcount at max_members when waitlisted members push count above max", () => {
    const flock = makeFlock({ total_pool_cost: 18000, vehicle_cost: 12000, stay_cost: 6000, platform_fee: 0, min_members: 3, max_members: 6 });
    assert.equal(computeCurrentPerPersonShare(flock, 9), 3000);
  });

  it("falls back to stored per-person prices when effective pool is 0", () => {
    const flock = makeFlock({
      total_pool_cost: 0,
      vehicle_cost: 0,
      stay_cost: 0,
      platform_fee: 0,
      current_per_person_price: 2499,
      per_person_max_price: 3000,
    });
    assert.equal(computeCurrentPerPersonShare(flock, 3), 2499);
  });

  it("supports min/max overrides for departure-scoped capacity", () => {
    const flock = makeFlock({ total_pool_cost: 20000, vehicle_cost: 15000, stay_cost: 5000, platform_fee: 0, min_members: 3, max_members: 7 });
    assert.equal(computeCurrentPerPersonShare(flock, 5, 4, 5), 4000);
  });
});

describe("filterAndSortFlocks", () => {
  const sample: FilterableFlock[] = [
    makeFlock({
      id: "inhouse-1",
      title: "Mysuru Heritage",
      destination: "Mysuru",
      departure_date: "2026-12-28",
      status: "forming",
      total_pool_cost: 12000,
      vehicle_cost: 12000,
      stay_cost: 0,
      platform_fee: 0,
      min_members: 3,
      max_members: 7,
      active_member_count: 1,
    }),
    makeFlock({
      id: "user-1",
      title: "Ooty & Coonoor (2D/1N)",
      destination: "Ooty",
      departure_date: "2026-12-22",
      status: "confirming",
      flock_type: "led",
      women_only: true,
      creator_user_id: "u-9",
      total_pool_cost: 45000,
      vehicle_cost: 30000,
      stay_cost: 15000,
      platform_fee: 0,
      min_members: 15,
      max_members: 20,
      active_member_count: 18,
    }),
    makeFlock({
      id: "private-1",
      title: "Secret Coorg Trip",
      destination: "Coorg",
      visibility: "private",
      creator_user_id: "u-9",
      status: "forming",
    }),
    makeFlock({
      id: "null-safe",
      title: null,
      destination: null,
      origin_city: null,
      slug: null,
      departure_date: "2027-01-05",
      status: "confirmed",
      total_pool_cost: 9000,
      vehicle_cost: 9000,
      stay_cost: 0,
      platform_fee: 0,
      min_members: 3,
      max_members: 4,
      active_member_count: 4,
    }),
  ];

  it("never exposes private flocks under any filter or search", () => {
    const all = filterAndSortFlocks(sample, {
      category: "all",
      type: "all",
      status: "all",
      womenOnly: false,
      search: "Secret",
      sortBy: "departure_asc",
    });
    assert.equal(all.length, 0);

    const userCreated = filterAndSortFlocks(sample, {
      category: "user_created",
      type: "all",
      status: "all",
      womenOnly: false,
      search: "",
      sortBy: "departure_asc",
    });
    assert.deepEqual(
      userCreated.map((f) => f.id),
      ["user-1"]
    );
  });

  it("filters by category, type, status, groupFilter (all/women/men), and special-character search", () => {
    const withMen = [
      ...sample,
      makeFlock({
        id: "men-1",
        title: "Gokarna Boys Trek (Men Only)",
        destination: "Gokarna",
        status: "forming",
      }),
    ];

    const res = filterAndSortFlocks(withMen, {
      category: "user_created",
      type: "led",
      status: "confirming",
      groupFilter: "women",
      search: "(2D/1N)",
      sortBy: "departure_asc",
    });
    assert.deepEqual(
      res.map((f) => f.id),
      ["user-1"]
    );

    const menOnly = filterAndSortFlocks(withMen, {
      category: "all",
      type: "all",
      status: "all",
      groupFilter: "men",
      search: "",
      sortBy: "departure_asc",
    });
    assert.deepEqual(
      menOnly.map((f) => f.id),
      ["men-1"]
    );

    assert.equal(isMenOnlyFlock({ men_only: true }), true);
    assert.equal(isMenOnlyFlock({ inclusions: ["Men-only trip"] }), true);
    assert.equal(isMenOnlyFlock({ title: "Women Only Escape" }), false);
  });

  it("handles null fields safely during search and sorts accurately", () => {
    const bySeats = filterAndSortFlocks(sample, {
      category: "all",
      type: "all",
      status: "all",
      womenOnly: false,
      search: "",
      sortBy: "seats_asc",
    });
    assert.deepEqual(
      bySeats.map((f) => f.id),
      ["null-safe", "user-1", "inhouse-1"]
    );

    const byPriceAsc = filterAndSortFlocks(sample, {
      category: "all",
      type: "all",
      status: "all",
      womenOnly: false,
      search: "",
      sortBy: "price_asc",
    });
    assert.equal(byPriceAsc[0].id, "null-safe"); // 9000 / 4 = 2250
    assert.equal(byPriceAsc[1].id, "user-1"); // 45000 / 18 = 2500
    assert.equal(byPriceAsc[2].id, "inhouse-1"); // 12000 / 3 = 4000

    const byDepDesc = filterAndSortFlocks(sample, {
      category: "all",
      type: "all",
      status: "all",
      womenOnly: false,
      search: "",
      sortBy: "departure_desc",
    });
    assert.deepEqual(
      byDepDesc.map((f) => f.id),
      ["null-safe", "inhouse-1", "user-1"]
    );
  });
});

describe("validateWingPassInput", () => {
  const valid = {
    fullName: "Asha Rao",
    dob: "1998-05-10",
    phone: "+91 9876543210",
    govtIdLast4: "4321",
    emergencyName: "Ravi Rao",
    emergencyPhone: "9123456789",
  };

  it("accepts valid 18+ explorer data", () => {
    assert.equal(validateWingPassInput(valid), null);
  });

  it("accepts exact 18th birthday boundary and rejects 17yo", () => {
    const today = new Date();
    const y18 = `${today.getFullYear() - 18}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    assert.equal(calculateAgeFromDob(y18), 18);
    assert.equal(validateWingPassInput({ ...valid, dob: y18 }), null);

    const y17 = `${today.getFullYear() - 17}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    assert.match(validateWingPassInput({ ...valid, dob: y17 }) ?? "", /18 or older/);
  });

  it("rejects empty/invalid DOB and bogus ages > 110", () => {
    assert.match(validateWingPassInput({ ...valid, dob: "" }) ?? "", /required/);
    assert.match(validateWingPassInput({ ...valid, dob: "not-a-date" }) ?? "", /valid date/);
    assert.match(validateWingPassInput({ ...valid, dob: "1850-01-01" }) ?? "", /110/);
  });

  it("rejects invalid phone, emergency phone, and govt ID last 4 digits", () => {
    assert.match(validateWingPassInput({ ...valid, phone: "12345" }) ?? "", /10 digits/);
    assert.match(validateWingPassInput({ ...valid, emergencyPhone: "999" }) ?? "", /10 digits/);
    assert.match(validateWingPassInput({ ...valid, govtIdLast4: "12A4" }) ?? "", /last 4 digits/);
  });
});

describe("serializeDeparturesBackup / parseDeparturesBackup", () => {
  it("round-trips scheduled departures and computes available_capacity", () => {
    const serialized = serializeDeparturesBackup([
      {
        id: "dep-1",
        flock_id: "flk-ooty",
        itinerary_id: "bengaluru-ooty",
        departure_date: "2026-12-21",
        return_date: "2026-12-22",
        max_capacity: 4,
        joined_members: 4,
        pricing: 3968,
        departure_status: "Full",
        vehicle_allocation: "1 × Dzire (Sedan)",
        booking_status: "closed",
      },
      {
        id: "dep-2",
        flock_id: "flk-ooty",
        itinerary_id: "bengaluru-ooty",
        departure_date: "2026-12-28",
        return_date: "2026-12-29",
        max_capacity: 4,
        joined_members: 1,
        pricing: 5291,
        departure_status: "Open",
        vehicle_allocation: "1 × Dzire (Sedan)",
        booking_status: "open",
      },
    ]);

    assert.ok(serialized.startsWith("v0.1|DEPS:"));
    const parsed = parseDeparturesBackup(serialized, "flk-ooty");
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].departure_date, "2026-12-21");
    assert.equal(parsed[0].available_capacity, 0);
    assert.equal(parsed[0].departure_status, "Full");
    assert.equal(parsed[1].departure_date, "2026-12-28");
    assert.equal(parsed[1].available_capacity, 3);
    assert.equal(parsed[1].booking_status, "open");
  });

  it("handles empty list, plain version string, malformed JSON, and null/undefined", () => {
    const emptySerialized = serializeDeparturesBackup([]);
    assert.equal(emptySerialized, "v0.1|DEPS:[]");
    assert.deepEqual(parseDeparturesBackup(emptySerialized, "flk-1"), []);
    assert.deepEqual(parseDeparturesBackup("v0.1", "flk-1"), []);
    assert.deepEqual(parseDeparturesBackup("v0.1|DEPS:{not-json", "flk-1"), []);
    assert.deepEqual(parseDeparturesBackup(null, "flk-1"), []);
    assert.deepEqual(parseDeparturesBackup(undefined, "flk-1"), []);
  });
});

describe("buildDestinationOptions & multi-select / ageGroup filtering", () => {
  it("deduplicates, normalizes aliases, splits comma-separated destinations, and sorts", () => {
    const options = buildDestinationOptions(
      [
        { city: "Mysore", name: "Mysuru Palace" },
        { city: "Ooty", name: "Ooty Lake" },
        { city: "Coorg", name: "Dubare Camp" },
        { city: "Bangalore", name: "ISKCON" },
        { city: "", name: "Hampi" },
      ],
      [
        { origin_city: "Bengaluru", destination: "Coorg, Chikmagalur" },
        { origin_city: "Bengaluru", destination: "Mysuru" },
      ]
    );

    assert.deepEqual(options, [
      "Bengaluru",
      "Chikmagalur",
      "Coorg",
      "Hampi",
      "Mysuru",
      "Ooty",
    ]);
  });

  it("filters by multiple selected destinations with alias matching", () => {
    const list: FilterableFlock[] = [
      makeFlock({ id: "f-mys", origin_city: "Bangalore", destination: "Mysore", title: "Royal Trip" }),
      makeFlock({ id: "f-ooty", origin_city: "Bengaluru", destination: "Ooty", title: "Nilgiris" }),
      makeFlock({ id: "f-coorg", origin_city: "Bengaluru", destination: "Coorg", title: "Coffee Hills" }),
    ];

    const res = filterAndSortFlocks(list, {
      category: "all",
      type: "all",
      status: "all",
      destinations: ["Mysuru", "Ooty"],
      search: "",
      sortBy: "departure_asc",
    });
    assert.deepEqual(
      res.map((f) => f.id),
      ["f-mys", "f-ooty"]
    );
  });

  it("filters by ageGroup including en-dash normalization", () => {
    const list: FilterableFlock[] = [
      makeFlock({ id: "age-open", age_band_restriction: null }),
      makeFlock({ id: "age-18", age_band_restriction: "18–24" }),
      makeFlock({ id: "age-25", age_band_restriction: "25-34" }),
      makeFlock({ id: "age-45", age_band_restriction: "45+" }),
    ];

    const resAll = filterAndSortFlocks(list, {
      category: "all",
      type: "all",
      status: "all",
      ageGroup: "all",
      search: "",
      sortBy: "departure_asc",
    });
    assert.equal(resAll.length, 4);

    const res18 = filterAndSortFlocks(list, {
      category: "all",
      type: "all",
      status: "all",
      ageGroup: "18-24",
      search: "",
      sortBy: "departure_asc",
    });
    assert.deepEqual(
      res18.map((f) => f.id),
      ["age-18"]
    );

    const res45 = filterAndSortFlocks(list, {
      category: "all",
      type: "all",
      status: "all",
      ageGroup: "45+",
      search: "",
      sortBy: "departure_asc",
    });
    assert.deepEqual(
      res45.map((f) => f.id),
      ["age-45"]
    );
  });
});

describe("getDateRangeBounds & flockMatchesDateRange", () => {
  // Saturday, 19 Dec 2026
  const refDate = new Date(2026, 11, 19);

  it("computes exact Monday–Sunday week, weekend, and month bounds across year boundary", () => {
    assert.deepEqual(getDateRangeBounds("all", refDate), null);
    assert.equal(getDateRangeBounds("this_week", refDate)?.start, "2026-12-14");
    assert.equal(getDateRangeBounds("this_week", refDate)?.end, "2026-12-20");
    assert.equal(getDateRangeBounds("this_weekend", refDate)?.start, "2026-12-19");
    assert.equal(getDateRangeBounds("this_weekend", refDate)?.end, "2026-12-20");
    assert.equal(getDateRangeBounds("next_week", refDate)?.start, "2026-12-21");
    assert.equal(getDateRangeBounds("next_week", refDate)?.end, "2026-12-27");
    assert.equal(getDateRangeBounds("next_weekend", refDate)?.start, "2026-12-26");
    assert.equal(getDateRangeBounds("next_weekend", refDate)?.end, "2026-12-27");
    assert.equal(getDateRangeBounds("this_month", refDate)?.start, "2026-12-01");
    assert.equal(getDateRangeBounds("this_month", refDate)?.end, "2026-12-31");
    assert.equal(getDateRangeBounds("next_month", refDate)?.start, "2027-01-01");
    assert.equal(getDateRangeBounds("next_month", refDate)?.end, "2027-01-31");
  });

  it("matches flocks by primary departure_date or any scheduled departure_dates", () => {
    const ooty = makeFlock({
      id: "ooty",
      departure_date: "2026-12-21",
      departure_dates: ["2026-12-21", "2026-12-28", "2027-01-04"],
    });
    const isha = makeFlock({
      id: "isha",
      departure_date: "2026-12-26",
    });
    const coorg = makeFlock({
      id: "coorg",
      departure_date: "2026-12-19",
    });

    assert.equal(flockMatchesDateRange(coorg, "this_weekend", refDate), true);
    assert.equal(flockMatchesDateRange(isha, "this_weekend", refDate), false);
    assert.equal(flockMatchesDateRange(isha, "next_weekend", refDate), true);
    assert.equal(flockMatchesDateRange(ooty, "next_week", refDate), true);
    assert.equal(flockMatchesDateRange(ooty, "next_month", refDate), true);
    assert.equal(flockMatchesDateRange(isha, "next_month", refDate), false);

    const nextMonthResults = filterAndSortFlocks([ooty, isha, coorg], {
      category: "all",
      type: "all",
      status: "all",
      dateRange: "next_month",
      referenceDate: refDate,
      search: "",
      sortBy: "departure_asc",
    });
    assert.deepEqual(
      nextMonthResults.map((f) => f.id),
      ["ooty"]
    );
  });
});

describe("summarizeFlockDepartures", () => {
  it("picks the next open departure when the earliest date is full and reports counts accurately", () => {
    const summary = summarizeFlockDepartures(
      [
        { id: "d1", departure_date: "2026-12-21", return_date: "2026-12-22", max_capacity: 4, joined_members: 4, departure_status: "Full" },
        { id: "d2", departure_date: "2026-12-28", return_date: "2026-12-29", max_capacity: 4, joined_members: 1, departure_status: "Open" },
        { id: "d3", departure_date: "2027-01-04", return_date: "2027-01-05", max_capacity: 4, joined_members: 0, departure_status: "Open" },
        { id: "d-old", departure_date: "2026-12-10", return_date: "2026-12-11", max_capacity: 4, joined_members: 4, departure_status: "Completed" },
      ],
      [{ departure_id: "d2" }, { departure_id: "d2" }],
      4,
      "2026-12-19"
    );

    assert.equal(summary.totalCount, 3);
    assert.equal(summary.openCount, 2);
    assert.equal(summary.fullCount, 1);
    assert.equal(summary.hasFullBeforeOpen, true);
    assert.equal(summary.allFull, false);
    assert.equal(summary.nextOpen?.id, "d2");
    assert.equal(summary.displayDeparture?.id, "d2");
    assert.equal(summary.displayDeparture?.joined, 2);
    assert.equal(summary.displayDeparture?.seatsLeft, 2);
    assert.equal(summary.items[0].label, "21 Dec");
    assert.equal(summary.items[0].isFull, true);
    assert.equal(summary.items[1].label, "28 Dec");
    assert.equal(summary.items[1].isFull, false);
  });

  it("reports allFull when every upcoming departure is full", () => {
    const summary = summarizeFlockDepartures(
      [
        { id: "d1", departure_date: "2026-12-21", max_capacity: 4, joined_members: 4, departure_status: "Full" },
        { id: "d2", departure_date: "2026-12-28", max_capacity: 4, joined_members: 4, departure_status: "Open" },
      ],
      [],
      4,
      "2026-12-19"
    );

    assert.equal(summary.totalCount, 2);
    assert.equal(summary.openCount, 0);
    assert.equal(summary.fullCount, 2);
    assert.equal(summary.allFull, true);
    assert.equal(summary.nextOpen, null);
    assert.equal(summary.displayDeparture?.id, "d1");
  });
});

describe("vehicle tier pricing by headcount (Sedan 3-4, Ertiga 5-6, Innova 7)", () => {
  it("preserves both |TIERS and |DEPS inside terms_version without data loss", () => {
    const termsWithTiers = buildFlockTermsMetadata({
      tiers: { sedan: 4089, muv: 5296, suv: 6871 },
    });
    const combined = serializeDeparturesBackup(
      [
        {
          id: "d1",
          flock_id: "flk-1",
          departure_date: "2026-12-21",
          max_capacity: 7,
          joined_members: 0,
          pricing: 1000,
          departure_status: "Open",
          vehicle_allocation: "1 × Dzire (Sedan)",
          booking_status: "open",
        },
      ],
      termsWithTiers
    );

    assert.deepEqual(parseVehicleTiers(combined), { sedan: 4089, muv: 5296, suv: 6871 });
    assert.equal(parseDeparturesBackup(combined, "flk-1").length, 1);
  });

  it("scales vehicle cost dynamically: Sedan (<=4), Ertiga (5-6), Innova (7)", () => {
    const terms = buildFlockTermsMetadata({
      tiers: { sedan: 4089, muv: 5296, suv: 6871 },
    });
    const smallFlock = makeFlock({
      flock_type: "small",
      min_members: 3,
      max_members: 7,
      vehicle_included: true,
      vehicle_cost: 6871,
      stay_included: false,
      stay_cost: 0,
      platform_fee: 0,
      terms_version: terms,
    });

    assert.equal(resolveVehicleCostForHeadcount(smallFlock, 3), 4089);
    assert.equal(resolveVehicleCostForHeadcount(smallFlock, 4), 4089);
    assert.equal(resolveVehicleCostForHeadcount(smallFlock, 5), 5296);
    assert.equal(resolveVehicleCostForHeadcount(smallFlock, 6), 5296);
    assert.equal(resolveVehicleCostForHeadcount(smallFlock, 7), 6871);

    assert.equal(computeCurrentPerPersonShare(smallFlock, 1), Math.round(4089 / 3));
    assert.equal(computeCurrentPerPersonShare(smallFlock, 3), Math.round(4089 / 3));
    assert.equal(computeCurrentPerPersonShare(smallFlock, 4), Math.round(4089 / 4));
    assert.equal(computeCurrentPerPersonShare(smallFlock, 5), Math.round(5296 / 5));
    assert.equal(computeCurrentPerPersonShare(smallFlock, 6), Math.round(5296 / 6));
    assert.equal(computeCurrentPerPersonShare(smallFlock, 7), Math.round(6871 / 7));
  });
});

describe("generateBulkDepartureBundles (One-Day & Multi-Day)", () => {
  it("generates single-day departures in one_day mode", () => {
    const bundles = generateBulkDepartureBundles({
      mode: "one_day",
      weekdays: [0], // Sunday
      fromDate: "2026-12-20",
      toDate: "2027-01-03",
    });

    assert.deepEqual(bundles, [
      { departureDate: "2026-12-20", returnDate: "2026-12-20", days: 1 },
      { departureDate: "2026-12-27", returnDate: "2026-12-27", days: 1 },
      { departureDate: "2027-01-03", returnDate: "2027-01-03", days: 1 },
    ]);
  });

  it("groups contiguous selected weekdays (e.g. Mon–Thu) into recurring multi-day bundles across months", () => {
    const bundles = generateBulkDepartureBundles({
      mode: "multi_day",
      weekdays: [1, 2, 3, 4], // Mon, Tue, Wed, Thu
      fromDate: "2026-12-21",
      toDate: "2027-01-14",
    });

    assert.deepEqual(bundles, [
      { departureDate: "2026-12-21", returnDate: "2026-12-24", days: 4 },
      { departureDate: "2026-12-28", returnDate: "2026-12-31", days: 4 },
      { departureDate: "2027-01-04", returnDate: "2027-01-07", days: 4 },
      { departureDate: "2027-01-11", returnDate: "2027-01-14", days: 4 },
    ]);
  });
});

describe("applyGroupPreferenceToInclusions", () => {
  it("appends Men-only tag without dropping other inclusions", () => {
    const base = [
      "Verified Xplorwing vehicle & driver",
      "Entry Ticket: Zoo (₹100)",
      "Activity: Kayaking (₹500)",
    ];
    const result = applyGroupPreferenceToInclusions(base, "men");
    assert.deepEqual(result, [...base, MEN_ONLY_INCLUSION_TAG]);
  });

  it("removes existing Men-only tags when switching back to open or women while preserving misc lines", () => {
    const withTag = [
      "Verified Xplorwing vehicle & driver",
      "Men-only group",
      "Men Only",
      "Entry Ticket: Palace (₹150)",
    ];
    assert.deepEqual(applyGroupPreferenceToInclusions(withTag, "open"), [
      "Verified Xplorwing vehicle & driver",
      "Entry Ticket: Palace (₹150)",
    ]);
    assert.deepEqual(applyGroupPreferenceToInclusions(withTag, "women"), [
      "Verified Xplorwing vehicle & driver",
      "Entry Ticket: Palace (₹150)",
    ]);
  });
});

describe("buildDepartureBookingReference / extractDepartureDateFromReference", () => {
  it("encodes and extracts YYYY-MM-DD departure dates cleanly", () => {
    const ref = buildDepartureBookingReference("2026-12-22");
    assert.match(ref, /^FLK-20261222-[A-Z0-9]{4}$/);
    assert.equal(extractDepartureDateFromReference(ref), "2026-12-22");
  });

  it("returns unprefixed ref without date and rejects malformed dates", () => {
    const ref = buildDepartureBookingReference(null);
    assert.match(ref, /^FLK-[A-Z0-9]{4}$/);
    assert.equal(extractDepartureDateFromReference(ref), null);
    assert.equal(extractDepartureDateFromReference("FLK-20261301-AB12"), null);
    assert.equal(extractDepartureDateFromReference("FLK-20261232-AB12"), null);
  });
});
