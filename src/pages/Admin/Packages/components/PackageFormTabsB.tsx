import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, CalendarPlus, Loader2, Upload, Check, X as XIcon } from "lucide-react";
import { toast } from "sonner";
import { uploadImage } from "@/lib/r2-upload";
import { computeDiscountPercent, DEFAULT_CANCELLATION_POLICY, DEFAULT_REFUND_POLICY, DEFAULT_TERMS_NOTES } from "@/lib/package-helpers";
import { PackageFormState } from "./PackageFormTypes";
import { DepartureStatus } from "@/types/tour-packages";
import { DatePickerPopover } from "@/components/ui/date-picker";

interface TabProps {
  state: PackageFormState;
  setState: React.Dispatch<React.SetStateAction<PackageFormState>>;
}

// ─── 6. PRICING & VARIANTS TAB ────────────────────────────────────────────────
export function PricingVariantsTab({ state, setState }: TabProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Pricing & Variants (Group Packages)</CardTitle>
          <CardDescription>Configure variants (e.g. Standard without food, Premium with food) and discounts.</CardDescription>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            setState((p) => ({
              ...p,
              variants: [
                ...p.variants,
                { name: "", has_meals: false, description: "", regular_price: 0, discounted_price: null, badge: "" },
              ],
            }))
          }
        >
          <Plus className="h-3.5 w-3.5 mr-1" /> Add Variant
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {state.variants.map((v, idx) => {
          const regular = Number(v.regular_price) || 0;
          const discounted = v.discounted_price ? Number(v.discounted_price) : 0;
          const hasInvalidDiscount = discounted > 0 && discounted > regular;
          const pct = computeDiscountPercent(regular, discounted);

          return (
            <div key={idx} className="rounded-xl border p-4 space-y-3 bg-muted/10">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">Variant #{idx + 1}</Badge>
                  {pct > 0 && <Badge className="bg-[#E5F76D] text-[#005445]">{pct}% OFF</Badge>}
                </div>
                {state.variants.length > 1 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setState((p) => ({ ...p, variants: p.variants.filter((_, i) => i !== idx) }))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Variant Name *</Label>
                  <Input
                    value={v.name}
                    placeholder="e.g. Standard (without food)"
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        variants: p.variants.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Regular Price / Pax (₹) *</Label>
                  <Input
                    type="number"
                    min={0}
                    value={v.regular_price || ""}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        variants: p.variants.map((item, i) =>
                          i === idx ? { ...item, regular_price: Number(e.target.value) || 0 } : item
                        ),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Discounted Price / Pax (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={v.discounted_price ?? ""}
                    placeholder="Optional"
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        variants: p.variants.map((item, i) =>
                          i === idx
                            ? { ...item, discounted_price: e.target.value ? Number(e.target.value) : null }
                            : item
                        ),
                      }))
                    }
                  />
                  {hasInvalidDiscount && (
                    <p className="text-xs text-destructive font-medium">
                      Discounted price cannot exceed regular price (₹{regular}).
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                <div className="space-y-1">
                  <Label className="text-xs">Promo Badge (optional)</Label>
                  <Input
                    value={v.badge || ""}
                    placeholder="e.g. Christmas Sale"
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        variants: p.variants.map((item, i) => (i === idx ? { ...item, badge: e.target.value } : item)),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1 md:col-span-1">
                  <Label className="text-xs">Short Description</Label>
                  <Input
                    value={v.description || ""}
                    placeholder="What's special about this variant?"
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        variants: p.variants.map((item, i) =>
                          i === idx ? { ...item, description: e.target.value } : item
                        ),
                      }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between border rounded-lg px-3 py-2 bg-white mt-4">
                  <Label className="text-xs">Meals Included</Label>
                  <Switch
                    checked={v.has_meals}
                    onCheckedChange={(checked) =>
                      setState((p) => ({
                        ...p,
                        variants: p.variants.map((item, i) => (i === idx ? { ...item, has_meals: checked } : item)),
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          );
        })}

        {/* Group Discount Tiers */}
        <div className="pt-4 border-t space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="font-semibold text-sm">Group Discount Tiers</h4>
              <p className="text-xs text-muted-foreground">
                Offer automatic group savings or publish a tier as a coupon code (e.g. GROUP4).
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setState((p) => ({
                  ...p,
                  group_discount_tiers: [
                    ...(p.group_discount_tiers || []),
                    {
                      min_pax: 4,
                      discount_type: "percent",
                      discount_value: 10,
                      pax_discount_basis: "total",
                      delivery_mode: "automatic",
                      coupon_code: "",
                      combinable: false,
                      is_active: true,
                    },
                  ],
                }))
              }
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Tier
            </Button>
          </div>

          {(state.group_discount_tiers || []).map((t, tIdx) => (
            <div key={tIdx} className="rounded-xl border p-3.5 space-y-3 bg-muted/10">
              <div className="flex items-center justify-between">
                <Badge variant="outline">Tier #{tIdx + 1} ({t.min_pax}+ pax)</Badge>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-destructive h-7 w-7"
                  onClick={() =>
                    setState((p) => ({
                      ...p,
                      group_discount_tiers: p.group_discount_tiers.filter((_, i) => i !== tIdx),
                    }))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-xs">Min Travelers</Label>
                  <Input
                    type="number"
                    min={2}
                    value={t.min_pax}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        group_discount_tiers: p.group_discount_tiers.map((item, i) =>
                          i === tIdx ? { ...item, min_pax: Math.max(2, Number(e.target.value) || 2) } : item
                        ),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Type</Label>
                  <select
                    value={t.discount_type}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        group_discount_tiers: p.group_discount_tiers.map((item, i) =>
                          i === tIdx ? { ...item, discount_type: e.target.value as "percent" | "flat" } : item
                        ),
                      }))
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="flat">Flat (₹)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Value</Label>
                  <Input
                    type="number"
                    min={1}
                    value={t.discount_value}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        group_discount_tiers: p.group_discount_tiers.map((item, i) =>
                          i === tIdx ? { ...item, discount_value: Number(e.target.value) || 0 } : item
                        ),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Discount Basis</Label>
                  <select
                    value={t.pax_discount_basis}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        group_discount_tiers: p.group_discount_tiers.map((item, i) =>
                          i === tIdx ? { ...item, pax_discount_basis: e.target.value as "total" | "per_pax" } : item
                        ),
                      }))
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="total">Total Booking</option>
                    <option value="per_pax">Per Traveler</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Delivery Mode</Label>
                  <select
                    value={t.delivery_mode}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        group_discount_tiers: p.group_discount_tiers.map((item, i) =>
                          i === tIdx ? { ...item, delivery_mode: e.target.value as "automatic" | "coupon" } : item
                        ),
                      }))
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="automatic">Automatic</option>
                    <option value="coupon">Coupon Code</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {t.delivery_mode === "coupon" && (
                  <div className="w-48 space-y-1">
                    <Label className="text-xs">Suggested Coupon Code</Label>
                    <Input
                      value={t.coupon_code || ""}
                      placeholder={`GROUP${t.min_pax}`}
                      onChange={(e) =>
                        setState((p) => ({
                          ...p,
                          group_discount_tiers: p.group_discount_tiers.map((item, i) =>
                            i === tIdx ? { ...item, coupon_code: e.target.value.toUpperCase() } : item
                          ),
                        }))
                      }
                    />
                  </div>
                )}
                {t.delivery_mode === "automatic" && (
                  <label className="flex items-center gap-2 text-xs pt-2 cursor-pointer">
                    <Switch
                      checked={Boolean(t.combinable)}
                      onCheckedChange={(chk) =>
                        setState((p) => ({
                          ...p,
                          group_discount_tiers: p.group_discount_tiers.map((item, i) =>
                            i === tIdx ? { ...item, combinable: chk } : item
                          ),
                        }))
                      }
                    />
                    <span>Combinable with coupon codes</span>
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const formatLocalYMD = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

// ─── 7. DEPARTURE DATES TAB ──────────────────────────────────────────────────
export function DeparturesTab({ state, setState }: TabProps) {
  const [singleDate, setSingleDate] = useState("");
  const [singleSeats, setSingleSeats] = useState(state.max_capacity || 20);
  const [bulkWeekday, setBulkWeekday] = useState("5"); // Friday
  const [bulkFrom, setBulkFrom] = useState(() => formatLocalYMD(new Date()));
  const [bulkTo, setBulkTo] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return formatLocalYMD(d);
  });
  const [bulkSeats, setBulkSeats] = useState(state.max_capacity || 20);

  const addSingleDate = () => {
    if (!singleDate) return;
    if (state.departures.some((d) => d.departure_date === singleDate)) {
      toast.error("This date already exists");
      return;
    }
    setState((p) => ({
      ...p,
      departures: [
        ...p.departures,
        {
          id: `tmp-${Date.now()}`,
          package_id: "",
          departure_date: singleDate,
          capacity: Number(singleSeats) || 20,
          booked_seats: 0,
          status: "open",
          variant_availability: {},
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ].sort((a, b) => a.departure_date.localeCompare(b.departure_date)),
    }));
    setSingleDate("");
  };

  const handleBulkAdd = () => {
    if (!bulkFrom || !bulkTo || bulkFrom > bulkTo) {
      toast.error("Please select a valid date range");
      return;
    }
    const targetDay = Number(bulkWeekday); // 0=Sun..6=Sat
    const cur = new Date(bulkFrom + "T00:00:00");
    const end = new Date(bulkTo + "T00:00:00");
    const existingDates = new Set(state.departures.map((d) => d.departure_date));
    const added: any[] = [];

    while (cur <= end) {
      if (cur.getDay() === targetDay) {
        const iso = formatLocalYMD(cur);
        if (!existingDates.has(iso)) {
          existingDates.add(iso);
          added.push({
            id: `tmp-${iso}`,
            package_id: "",
            departure_date: iso,
            capacity: Number(bulkSeats) || 20,
            booked_seats: 0,
            status: "open",
            variant_availability: {},
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
        }
      }
      cur.setDate(cur.getDate() + 1);
    }

    if (added.length === 0) {
      toast.info("No new dates found in that range");
      return;
    }

    setState((p) => ({
      ...p,
      departures: [...p.departures, ...added].sort((a, b) => a.departure_date.localeCompare(b.departure_date)),
    }));
    toast.success(`Added ${added.length} departure date(s)`);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Booking Cutoff & Urgency Overrides (Optional)</CardTitle>
          <CardDescription>Leave blank to use global defaults (2 days before departure at 23:59 IST, 5 seats threshold, 70% filling fast).</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Cutoff Days Before</Label>
            <Input
              type="number"
              min={0}
              placeholder="2 (global)"
              value={state.booking_cutoff_days}
              onChange={(e) => setState((p) => ({ ...p, booking_cutoff_days: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Cutoff Time (IST)</Label>
            <Input
              placeholder="23:59"
              value={state.booking_cutoff_time}
              onChange={(e) => setState((p) => ({ ...p, booking_cutoff_time: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Low Seats Threshold</Label>
            <Input
              type="number"
              min={1}
              placeholder="5"
              value={state.seats_urgency_threshold}
              onChange={(e) => setState((p) => ({ ...p, seats_urgency_threshold: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Filling Fast (%)</Label>
            <Input
              type="number"
              min={1}
              max={100}
              placeholder="70"
              value={state.filling_fast_percent}
              onChange={(e) => setState((p) => ({ ...p, filling_fast_percent: e.target.value }))}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Bulk Add Departure Dates</CardTitle>
          <CardDescription>Quickly schedule recurring departures (e.g. every Friday for the next 3 months).</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div className="space-y-1">
            <Label className="text-xs">Weekday</Label>
            <Select value={bulkWeekday} onValueChange={setBulkWeekday}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Sunday</SelectItem>
                <SelectItem value="1">Monday</SelectItem>
                <SelectItem value="2">Tuesday</SelectItem>
                <SelectItem value="3">Wednesday</SelectItem>
                <SelectItem value="4">Thursday</SelectItem>
                <SelectItem value="5">Friday</SelectItem>
                <SelectItem value="6">Saturday</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">From Date</Label>
            <DatePickerPopover value={bulkFrom} onChange={setBulkFrom} placeholder="From date" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">To Date</Label>
            <DatePickerPopover value={bulkTo} onChange={setBulkTo} placeholder="To date" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Seats / Date</Label>
            <Input type="number" min={1} value={bulkSeats} onChange={(e) => setBulkSeats(Number(e.target.value) || 20)} />
          </div>
          <Button type="button" onClick={handleBulkAdd} className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90">
            <CalendarPlus className="h-4 w-4 mr-1.5" /> Bulk Add
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Scheduled Departures ({state.departures.length})</CardTitle>
            <CardDescription>Past dates are hidden automatically on the public page.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <DatePickerPopover value={singleDate} onChange={setSingleDate} minDate={new Date()} placeholder="Select date" />
            </div>
            <Input type="number" className="w-24" placeholder="Seats" value={singleSeats} onChange={(e) => setSingleSeats(Number(e.target.value) || 20)} />
            <Button type="button" variant="outline" onClick={addSingleDate}>
              <Plus className="h-4 w-4 mr-1" /> Add Date
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {state.departures.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">No departure dates added yet.</p>
          ) : (
            <div className="space-y-2">
              {state.departures.map((dep, idx) => (
                <div key={dep.id || dep.departure_date + idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center border rounded-lg p-2.5 text-sm">
                  <div className="sm:col-span-3">
                    <DatePickerPopover
                      value={dep.departure_date}
                      onChange={(newDate) => {
                        if (!newDate || newDate === dep.departure_date) return;
                        if (state.departures.some((d, i) => i !== idx && d.departure_date === newDate)) {
                          toast.error(`Departure date ${newDate} already exists`);
                          return;
                        }
                        setState((p) => ({
                          ...p,
                          departures: p.departures
                            .map((d, i) => (i === idx ? { ...d, departure_date: newDate } : d))
                            .sort((a, b) => a.departure_date.localeCompare(b.departure_date)),
                        }));
                      }}
                      placeholder="Select date"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-1">
                    <span className="text-xs text-muted-foreground">Seats:</span>
                    <Input
                      type="number"
                      className="h-8 w-20 text-xs"
                      value={dep.capacity}
                      onChange={(e) =>
                        setState((p) => ({
                          ...p,
                          departures: p.departures.map((d, i) =>
                            i === idx ? { ...d, capacity: Number(e.target.value) || 1 } : d
                          ),
                        }))
                      }
                    />
                  </div>
                  <div className="sm:col-span-2 text-xs text-muted-foreground">
                    Booked: <span className="font-semibold text-foreground">{dep.booked_seats || 0}</span>
                  </div>
                  <div className="sm:col-span-4">
                    <Select
                      value={dep.status}
                      onValueChange={(val: DepartureStatus) =>
                        setState((p) => ({
                          ...p,
                          departures: p.departures.map((d, i) => (i === idx ? { ...d, status: val } : d)),
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="filling_fast">Filling fast</SelectItem>
                        <SelectItem value="sold_out">Sold out</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-1 text-right">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive"
                      onClick={() => setState((p) => ({ ...p, departures: p.departures.filter((_, i) => i !== idx) }))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── 8. CUSTOM PACKAGE TAB ────────────────────────────────────────────────────
export function CustomPackageTab({ state, setState }: TabProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Custom Private Cab Package</CardTitle>
          <CardDescription>Allow travelers to book this experience privately with fixed vehicle pricing.</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm font-medium">Offer as custom package</Label>
          <Switch
            checked={state.custom_enabled}
            onCheckedChange={(checked) => setState((p) => ({ ...p, custom_enabled: checked }))}
          />
        </div>
      </CardHeader>

      {state.custom_enabled && (
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {state.custom_vehicles.map((v, idx) => (
              <div key={v.vehicle_type} className={`rounded-xl border p-4 space-y-3 ${v.enabled ? "bg-white" : "opacity-60 bg-muted/30"}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-sm">{v.vehicle_type}</p>
                    <p className="text-xs text-muted-foreground">Up to {v.capacity} pax</p>
                  </div>
                  <Switch
                    checked={v.enabled}
                    onCheckedChange={(checked) =>
                      setState((p) => ({
                        ...p,
                        custom_vehicles: p.custom_vehicles.map((item, i) =>
                          i === idx ? { ...item, enabled: checked } : item
                        ),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Package Price (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={v.price || ""}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        custom_vehicles: p.custom_vehicles.map((item, i) =>
                          i === idx ? { ...item, price: Number(e.target.value) || 0 } : item
                        ),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Capacity (pax)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={v.capacity}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        custom_vehicles: p.custom_vehicles.map((item, i) =>
                          i === idx ? { ...item, capacity: Number(e.target.value) || 1 } : item
                        ),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Example Model</Label>
                  <Input
                    value={v.example_model || ""}
                    placeholder="e.g. Innova Crysta"
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        custom_vehicles: p.custom_vehicles.map((item, i) =>
                          i === idx ? { ...item, example_model: e.target.value } : item
                        ),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Notes (Driver/Night/Tolls)</Label>
                  <Textarea
                    rows={2}
                    className="text-xs"
                    value={v.notes || ""}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        custom_vehicles: p.custom_vehicles.map((item, i) =>
                          i === idx ? { ...item, notes: e.target.value } : item
                        ),
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Cab inclusions tick/cross list */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>What's Included in the Cab</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setState((p) => ({
                    ...p,
                    custom_cab_inclusions: [...p.custom_cab_inclusions, { text: "", included: true }],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Item
              </Button>
            </div>
            <div className="space-y-2">
              {state.custom_cab_inclusions.map((inc, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className={inc.included ? "border-emerald-300 text-emerald-700" : "border-red-300 text-red-600"}
                    onClick={() =>
                      setState((p) => ({
                        ...p,
                        custom_cab_inclusions: p.custom_cab_inclusions.map((item, i) =>
                          i === idx ? { ...item, included: !item.included } : item
                        ),
                      }))
                    }
                  >
                    {inc.included ? <Check className="h-3.5 w-3.5 mr-1" /> : <XIcon className="h-3.5 w-3.5 mr-1" />}
                    {inc.included ? "Included" : "Excluded"}
                  </Button>
                  <Input
                    value={inc.text}
                    placeholder="e.g. Fuel charges, Driver allowance, Tolls"
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        custom_cab_inclusions: p.custom_cab_inclusions.map((item, i) =>
                          i === idx ? { ...item, text: e.target.value } : item
                        ),
                      }))
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() =>
                      setState((p) => ({
                        ...p,
                        custom_cab_inclusions: p.custom_cab_inclusions.filter((_, i) => i !== idx),
                      }))
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// ─── 9. LOGISTICS TAB ─────────────────────────────────────────────────────────
export function LogisticsTab({ state, setState }: TabProps) {
  const [uploadingCaptain, setUploadingCaptain] = useState(false);

  const handleCaptainPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCaptain(true);
    try {
      const { publicUrl } = await uploadImage(file, "listing-gallery/captains");
      setState((p) => ({ ...p, captain_photo: publicUrl }));
      toast.success("Captain photo uploaded");
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploadingCaptain(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Pickup & Drop Points</CardTitle>
            <CardDescription>Boarding points with time, landmark, and Google Maps links.</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setState((p) => ({
                  ...p,
                  pickups: [...p.pickups, { point_type: "pickup", name: "", time: "", map_link: "", landmark: "" }],
                }))
              }
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Pickup
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setState((p) => ({
                  ...p,
                  pickups: [...p.pickups, { point_type: "drop", name: "", time: "", map_link: "", landmark: "" }],
                }))
              }
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Drop
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {state.pickups.map((pt, idx) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center border rounded-lg p-2.5">
              <Badge className="md:col-span-1 justify-center" variant={pt.point_type === "pickup" ? "default" : "secondary"}>
                {pt.point_type}
              </Badge>
              <Input
                className="md:col-span-3"
                value={pt.name}
                placeholder="Point Name (e.g. Hebbal)"
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    pickups: p.pickups.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                  }))
                }
              />
              <Input
                className="md:col-span-2"
                value={pt.time || ""}
                placeholder="06:00 AM"
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    pickups: p.pickups.map((x, i) => (i === idx ? { ...x, time: e.target.value } : x)),
                  }))
                }
              />
              <Input
                className="md:col-span-3"
                value={pt.landmark || ""}
                placeholder="Landmark note"
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    pickups: p.pickups.map((x, i) => (i === idx ? { ...x, landmark: e.target.value } : x)),
                  }))
                }
              />
              <Input
                className="md:col-span-2"
                value={pt.map_link || ""}
                placeholder="Maps URL"
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    pickups: p.pickups.map((x, i) => (i === idx ? { ...x, map_link: e.target.value } : x)),
                  }))
                }
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="md:col-span-1 text-destructive"
                onClick={() => setState((p) => ({ ...p, pickups: p.pickups.filter((_, i) => i !== idx) }))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Things to carry */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Things to Carry</CardTitle>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setState((p) => ({ ...p, carry_items: [...p.carry_items, { text: "" }] }))}
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {state.carry_items.map((c, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Input
                  value={c.text}
                  placeholder="e.g. Sunscreen, Power bank"
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      carry_items: p.carry_items.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x)),
                    }))
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setState((p) => ({ ...p, carry_items: p.carry_items.filter((_, i) => i !== idx) }))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Trip Captain */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Trip Captain / Organizer (Optional)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              {state.captain_photo && (
                <img src={state.captain_photo} alt="" className="h-14 w-14 rounded-full object-cover border" />
              )}
              <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-muted">
                {uploadingCaptain ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                Upload Photo
                <input type="file" accept="image/*" className="hidden" onChange={handleCaptainPhoto} />
              </label>
            </div>
            <Input
              value={state.captain_name}
              placeholder="Captain Name"
              onChange={(e) => setState((p) => ({ ...p, captain_name: e.target.value }))}
            />
            <Textarea
              rows={3}
              value={state.captain_bio}
              placeholder="Short bio & experience..."
              onChange={(e) => setState((p) => ({ ...p, captain_bio: e.target.value }))}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── 10. CONTENT & POLICIES TAB ───────────────────────────────────────────────
export function PoliciesTab({ state, setState }: TabProps) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>FAQs</CardTitle>
            <CardDescription>Displayed in an accordion and emitted as FAQPage JSON-LD for SEO.</CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setState((p) => ({ ...p, faqs: [...p.faqs, { question: "", answer: "" }] }))}
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> Add FAQ
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {state.faqs.map((faq, idx) => (
            <div key={idx} className="border rounded-xl p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  value={faq.question}
                  placeholder="Question"
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      faqs: p.faqs.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f)),
                    }))
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setState((p) => ({ ...p, faqs: p.faqs.filter((_, i) => i !== idx) }))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Textarea
                rows={2}
                value={faq.answer}
                placeholder="Answer"
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    faqs: p.faqs.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f)),
                  }))
                }
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cancellation, Refund & Terms</CardTitle>
          <CardDescription>Pre-filled with Xplorwing defaults; customize per package if needed.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <Label>Cancellation Policy</Label>
              <button
                type="button"
                className="text-xs text-primary-text underline"
                onClick={() => setState((p) => ({ ...p, cancellation_policy: DEFAULT_CANCELLATION_POLICY }))}
              >
                Reset to template
              </button>
            </div>
            <Textarea
              rows={4}
              value={state.cancellation_policy}
              onChange={(e) => setState((p) => ({ ...p, cancellation_policy: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <Label>Refund Policy</Label>
              <button
                type="button"
                className="text-xs text-primary-text underline"
                onClick={() => setState((p) => ({ ...p, refund_policy: DEFAULT_REFUND_POLICY }))}
              >
                Reset to template
              </button>
            </div>
            <Textarea
              rows={3}
              value={state.refund_policy}
              onChange={(e) => setState((p) => ({ ...p, refund_policy: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <Label>Terms & Notes</Label>
              <button
                type="button"
                className="text-xs text-primary-text underline"
                onClick={() => setState((p) => ({ ...p, terms_notes: DEFAULT_TERMS_NOTES }))}
              >
                Reset to template
              </button>
            </div>
            <Textarea
              rows={3}
              value={state.terms_notes}
              onChange={(e) => setState((p) => ({ ...p, terms_notes: e.target.value }))}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Why Book With Xplorwing</CardTitle>
            <CardDescription>Global trust points (overridable per package).</CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setState((p) => ({ ...p, why_xplorwing: [...p.why_xplorwing, { title: "", description: "" }] }))}
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> Add Point
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {state.why_xplorwing.map((w, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <Input
                className="sm:col-span-4"
                value={w.title}
                placeholder="Title"
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    why_xplorwing: p.why_xplorwing.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)),
                  }))
                }
              />
              <Input
                className="sm:col-span-7"
                value={w.description}
                placeholder="Description"
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    why_xplorwing: p.why_xplorwing.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item)),
                  }))
                }
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="sm:col-span-1 text-destructive"
                onClick={() => setState((p) => ({ ...p, why_xplorwing: p.why_xplorwing.filter((_, i) => i !== idx) }))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── 11. SEO TAB ──────────────────────────────────────────────────────────────
export function SeoTab({ state, setState }: TabProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>SEO & Social Sharing</CardTitle>
        <CardDescription>Used for meta tags, Open Graph cards, and TouristTrip / Product JSON-LD.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label>Meta Title</Label>
          <Input
            value={state.meta_title}
            placeholder={state.name ? `${state.name} | Xplorwing` : "Meta title"}
            onChange={(e) => setState((p) => ({ ...p, meta_title: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Meta Description</Label>
          <Textarea
            rows={3}
            value={state.meta_description}
            placeholder={state.tagline || "Concise 150-character summary for Google search results..."}
            onChange={(e) => setState((p) => ({ ...p, meta_description: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label>OG Image URL (defaults to cover image if empty)</Label>
          <Input
            value={state.og_image}
            placeholder="https://..."
            onChange={(e) => setState((p) => ({ ...p, og_image: e.target.value }))}
          />
        </div>
      </CardContent>
    </Card>
  );
}
