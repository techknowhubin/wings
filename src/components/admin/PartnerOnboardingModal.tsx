import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { MapPin, Building2, Wallet, Sparkles, ExternalLink } from 'lucide-react';
import LocationAutocomplete from '@/components/LocationAutocomplete';
import indiaLocationsData from '@/constants/indiaLocations.json';
import { PARTNER_TYPES, PARTNER_TYPE_MAP } from '@/lib/referral';

const indianStatesData = indiaLocationsData as { states: { state: string; districts: string[] }[] };

const PLACEMENT_OPTIONS = [
  'Table Tent',
  'Counter Standee',
  'Wall Poster',
  'Menu Card Insert',
  'Entrance Standee',
  'Bill / Receipt QR',
];

const COOKIE_DAY_PRESETS = [
  { value: 'default', label: 'Use Partner Type Rule Default' },
  { value: '7', label: '7 Days' },
  { value: '15', label: '15 Days' },
  { value: '30', label: '30 Days (Standard)' },
  { value: '45', label: '45 Days' },
  { value: '60', label: '60 Days' },
  { value: '90', label: '90 Days' },
];

const CODE_TTL_PRESETS = [
  { value: '30', label: '30 Days' },
  { value: '60', label: '60 Days' },
  { value: '90', label: '90 Days' },
  { value: '180', label: '180 Days' },
  { value: '365', label: '365 Days (1 Year)' },
];

export interface PartnerFormState {
  channel: 'offline' | 'online';
  hub_type: string;
  business_name: string;
  partner_name: string;
  partner_phone: string;
  partner_email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  maps_url: string;
  placement_type: string;
  standee_count: string;
  creator_platform: string;
  creator_handle: string;
  is_trip_organizer: boolean;
  organizer_net_share_pct: string;
  link_in_bio_slug: string;
  commission_rate: string;
  cookie_days_override: string;
  code_ttl_days: string;
  upi_id: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_ifsc: string;
}

interface PartnerOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialPartner?: any;
  rules?: any[];
  isSubmitting?: boolean;
  onSubmit: (form: PartnerFormState, saveAsDraft?: boolean) => Promise<void>;
}

const EMPTY_FORM: PartnerFormState = {
  channel: 'offline',
  hub_type: 'restaurant',
  business_name: '',
  partner_name: '',
  partner_phone: '',
  partner_email: '',
  address: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '',
  latitude: null,
  longitude: null,
  maps_url: '',
  placement_type: 'Table Tent',
  standee_count: '2',
  creator_platform: 'instagram',
  creator_handle: '',
  is_trip_organizer: false,
  organizer_net_share_pct: '40',
  link_in_bio_slug: '',
  commission_rate: '2.5',
  cookie_days_override: 'default',
  code_ttl_days: '30',
  upi_id: '',
  bank_account_name: '',
  bank_account_number: '',
  bank_ifsc: '',
};

export function PartnerOnboardingModal({
  open,
  onClose,
  mode,
  initialPartner,
  rules = [],
  isSubmitting = false,
  onSubmit,
}: PartnerOnboardingModalProps) {
  const [stepTab, setStepTab] = useState<'identity' | 'location' | 'commercials'>('identity');
  const [form, setForm] = useState<PartnerFormState>(EMPTY_FORM);

  useEffect(() => {
    if (!open) return;
    setStepTab('identity');
    if (mode === 'edit' && initialPartner) {
      const pType = initialPartner.partner_type ?? initialPartner.hub_type ?? 'restaurant';
      const typeCfg = PARTNER_TYPE_MAP[pType];
      setForm({
        channel: (initialPartner.channel as 'offline' | 'online') ?? typeCfg?.channel ?? 'offline',
        hub_type: pType,
        business_name: initialPartner.business_name ?? '',
        partner_name: initialPartner.partner_name ?? '',
        partner_phone: initialPartner.partner_phone ?? '',
        partner_email: initialPartner.partner_email ?? '',
        address: initialPartner.address ?? '',
        city: initialPartner.city ?? '',
        state: initialPartner.state ?? 'Karnataka',
        pincode: initialPartner.pincode ?? '',
        latitude: initialPartner.latitude ? Number(initialPartner.latitude) : null,
        longitude: initialPartner.longitude ? Number(initialPartner.longitude) : null,
        maps_url: initialPartner.maps_url ?? '',
        placement_type: initialPartner.placement_type ?? 'Table Tent',
        standee_count: String(initialPartner.standee_count ?? '2'),
        creator_platform: initialPartner.creator_platform ?? 'instagram',
        creator_handle: initialPartner.creator_handle ?? '',
        is_trip_organizer: Boolean(initialPartner.is_trip_organizer),
        organizer_net_share_pct: String(initialPartner.organizer_net_share_pct ?? '40'),
        link_in_bio_slug: initialPartner.link_in_bio_slug ?? '',
        commission_rate: String(initialPartner.commission_rate ?? '2.5'),
        cookie_days_override: initialPartner.attribution_window_days_override
          ? String(initialPartner.attribution_window_days_override)
          : 'default',
        code_ttl_days: String(initialPartner.code_ttl_days ?? '30'),
        upi_id: initialPartner.upi_id ?? '',
        bank_account_name: initialPartner.bank_account_name ?? '',
        bank_account_number: initialPartner.bank_account_number ?? '',
        bank_ifsc: initialPartner.bank_ifsc ?? '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, mode, initialPartner]);

  const availableCities = useMemo(() => {
    const found = indianStatesData.states.find((s) => s.state === form.state);
    return found?.districts ?? [];
  }, [form.state]);

  const filteredTypes = useMemo(
    () => PARTNER_TYPES.filter((pt) => pt.channel === form.channel),
    [form.channel]
  );

  const handleTypeChange = (newType: string) => {
    const rule = rules.find((r) => r.partner_type === newType);
    const cfg = PARTNER_TYPE_MAP[newType];
    setForm((f) => ({
      ...f,
      hub_type: newType,
      commission_rate: String(rule?.default_commission_rate ?? cfg?.defaultRate ?? 2.5),
      code_ttl_days: String(rule?.code_validity_days ?? 30),
    }));
  };

  const handleChannelChange = (ch: 'offline' | 'online') => {
    const defaultType = ch === 'online' ? 'content_creator' : 'restaurant';
    const rule = rules.find((r) => r.partner_type === defaultType);
    const cfg = PARTNER_TYPE_MAP[defaultType];
    setForm((f) => ({
      ...f,
      channel: ch,
      hub_type: defaultType,
      commission_rate: String(rule?.default_commission_rate ?? cfg?.defaultRate ?? 2.5),
    }));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-2xl h-[86vh] sm:h-[580px] max-h-[90vh] flex flex-col p-4 sm:p-5 overflow-hidden">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle className="text-sm sm:text-base font-black truncate">
            {mode === 'create' ? 'Onboard Referral Partner' : `Edit Partner — ${initialPartner?.business_name ?? ''}`}
          </DialogTitle>
        </DialogHeader>

        <Tabs value={stepTab} onValueChange={(v: any) => setStepTab(v)} className="flex-1 flex flex-col min-h-0 mt-0.5">
          <TabsList className="grid grid-cols-3 w-full shrink-0 h-8">
            <TabsTrigger value="identity" className="text-[11px] sm:text-xs gap-1 px-1.5 sm:px-2.5 h-7">
              <Building2 className="h-3 w-3 shrink-0" />
              <span className="sm:hidden">1. Identity</span>
              <span className="hidden sm:inline">1. Identity &amp; Type</span>
            </TabsTrigger>
            <TabsTrigger value="location" className="text-[11px] sm:text-xs gap-1 px-1.5 sm:px-2.5 h-7">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="sm:hidden">2. Location</span>
              <span className="hidden sm:inline">2. Maps &amp; Placement</span>
            </TabsTrigger>
            <TabsTrigger value="commercials" className="text-[11px] sm:text-xs gap-1 px-1.5 sm:px-2.5 h-7">
              <Wallet className="h-3 w-3 shrink-0" />
              <span className="sm:hidden">3. Payouts</span>
              <span className="hidden sm:inline">3. Cookie &amp; Payouts</span>
            </TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto min-h-0 pr-1 pt-2.5 [&_label]:text-[11px] [&_label]:font-semibold [&_input]:h-8 [&_input]:text-xs [&_button[role=combobox]]:h-8 [&_button[role=combobox]]:text-xs">
          {/* ── STEP 1: IDENTITY & TYPE ──────────────────────────────── */}
          <TabsContent value="identity" className="space-y-3 mt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label>Partner Channel *</Label>
                <Select value={form.channel} onValueChange={(v: 'offline' | 'online') => handleChannelChange(v)}>
                  <SelectTrigger><SelectValue placeholder="Select channel" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="offline">Offline Space (Food Court / Cafe / Spot)</SelectItem>
                    <SelectItem value="online">Online (Content Creator / Influencer)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Partner Category *</Label>
                <Select value={form.hub_type} onValueChange={handleTypeChange}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {filteredTypes.map((pt) => (
                      <SelectItem key={pt.type} value={pt.type}>
                        {pt.label} ({pt.prefix}-)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="col-span-1 sm:col-span-2 space-y-1.5">
                <Label>{form.channel === 'online' ? 'Creator / Channel Name *' : 'Business / Food Court / Cafe Name *'}</Label>
                <Input
                  placeholder={form.channel === 'online' ? 'e.g. Namma Bengaluru Vlogs' : 'e.g. Koramangala Social Food Park'}
                  value={form.business_name}
                  onChange={(e) => setForm((f) => ({ ...f, business_name: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Owner / Contact Person *</Label>
                <Input
                  placeholder="Full name"
                  value={form.partner_name}
                  onChange={(e) => setForm((f) => ({ ...f, partner_name: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label>WhatsApp / Phone *</Label>
                <Input
                  placeholder="+91 98765 43210"
                  value={form.partner_phone}
                  onChange={(e) => setForm((f) => ({ ...f, partner_phone: e.target.value }))}
                />
              </div>

              <div className="col-span-1 sm:col-span-2 space-y-1.5">
                <Label>Contact Email</Label>
                <Input
                  type="email"
                  placeholder="partner@example.com"
                  value={form.partner_email}
                  onChange={(e) => setForm((f) => ({ ...f, partner_email: e.target.value }))}
                />
              </div>
            </div>
          </TabsContent>

          {/* ── STEP 2: GOOGLE MAPS LOCATION & PLACEMENT ─────────────── */}
          <TabsContent value="location" className="space-y-2.5 mt-0">
            {form.channel === 'offline' ? (
              <>
                <div className="rounded-lg border border-[#005445]/20 bg-[#005445]/[0.03] p-2.5 space-y-1.5">
                  <LocationAutocomplete
                    label="Search & Pin Venue on Google Maps"
                    value={form.address}
                    allowMapModal={true}
                    showMap={false}
                    selectedCoords={
                      form.latitude && form.longitude
                        ? { lat: form.latitude, lng: form.longitude, address: form.address }
                        : null
                    }
                    placeholder="Search cafe, food court, or street address..."
                    onQueryChange={(txt) => setForm((f) => ({ ...f, address: txt }))}
                    onChange={(loc) => {
                      const mapsLink = `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`;
                      setForm((f) => ({
                        ...f,
                        address: loc.address,
                        latitude: loc.lat,
                        longitude: loc.lng,
                        maps_url: mapsLink,
                      }));
                    }}
                  />
                  {form.latitude && form.longitude && (
                    <div className="flex items-center justify-between text-[11px] text-[#005445] font-medium pt-1">
                      <span>Pinned: {form.latitude.toFixed(5)}, {form.longitude.toFixed(5)}</span>
                      {form.maps_url && (
                        <a href={form.maps_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                          Open in Google Maps <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>State *</Label>
                    <Select
                      value={form.state}
                      onValueChange={(v) => setForm((f) => ({ ...f, state: v, city: '' }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select state" /></SelectTrigger>
                      <SelectContent>
                        {indianStatesData.states.map((s) => (
                          <SelectItem key={s.state} value={s.state}>{s.state}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>City / District *</Label>
                    {availableCities.length > 0 ? (
                      <Select value={form.city} onValueChange={(v) => setForm((f) => ({ ...f, city: v }))}>
                        <SelectTrigger><SelectValue placeholder="Select city" /></SelectTrigger>
                        <SelectContent>
                          {form.city && !availableCities.includes(form.city) && (
                            <SelectItem value={form.city}>{form.city}</SelectItem>
                          )}
                          {availableCities.map((c) => (
                            <SelectItem key={c} value={c}>{c}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input placeholder="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>Pincode</Label>
                    <Input placeholder="560034" value={form.pincode} onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value }))} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>QR Placement Type</Label>
                    <Select value={form.placement_type} onValueChange={(v) => setForm((f) => ({ ...f, placement_type: v }))}>
                      <SelectTrigger><SelectValue placeholder="Select placement" /></SelectTrigger>
                      <SelectContent>
                        {PLACEMENT_OPTIONS.map((p) => (
                          <SelectItem key={p} value={p}>{p}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Standees / QRs Deployed</Label>
                    <Input type="number" min="1" max="500" value={form.standee_count} onChange={(e) => setForm((f) => ({ ...f, standee_count: e.target.value }))} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Google Maps URL (Optional Override)</Label>
                  <Input
                    placeholder="https://maps.google.com/?q=..."
                    value={form.maps_url}
                    onChange={(e) => setForm((f) => ({ ...f, maps_url: e.target.value }))}
                  />
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Creator Platform *</Label>
                  <Select value={form.creator_platform} onValueChange={(v) => setForm((f) => ({ ...f, creator_platform: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select platform" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="instagram">Instagram</SelectItem>
                      <SelectItem value="youtube">YouTube</SelectItem>
                      <SelectItem value="blog">Blog / Website</SelectItem>
                      <SelectItem value="x">X / Twitter</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Creator Handle *</Label>
                  <Input placeholder="@handle" value={form.creator_handle} onChange={(e) => setForm((f) => ({ ...f, creator_handle: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Base State</Label>
                  <Select value={form.state} onValueChange={(v) => setForm((f) => ({ ...f, state: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select state" /></SelectTrigger>
                    <SelectContent>
                      {indianStatesData.states.map((s) => (
                        <SelectItem key={s.state} value={s.state}>{s.state}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Base City *</Label>
                  <Input placeholder="Bengaluru" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
                </div>
              </div>
            )}
          </TabsContent>

          {/* ── STEP 3: COOKIE DAYS, COMMISSION & PAYOUTS ────────────── */}
          <TabsContent value="commercials" className="space-y-2.5 mt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label>Affiliate Commission Rate (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="0"
                  max="25"
                  value={form.commission_rate}
                  onChange={(e) => setForm((f) => ({ ...f, commission_rate: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Cookie Attribution Window (Days)</Label>
                <Select value={form.cookie_days_override} onValueChange={(v) => setForm((f) => ({ ...f, cookie_days_override: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {COOKIE_DAY_PRESETS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {(form.channel === 'online' || form.hub_type === 'content_creator') && (
              <div className="rounded-lg border border-[#005445]/25 p-3 space-y-3 bg-[#005445]/[0.03]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <Label className="text-sm font-semibold">Trip Organizer Opt-In</Label>
                    <p className="text-[11px] text-muted-foreground">
                      Allow this creator to lead Experiences &amp; Flocks on-ground for a net margin share.
                    </p>
                  </div>
                  <Switch
                    checked={form.is_trip_organizer}
                    onCheckedChange={(checked) =>
                      setForm((f) => ({ ...f, is_trip_organizer: checked }))
                    }
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs">Organizer Net Margin Share (%)</Label>
                    <Input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={form.organizer_net_share_pct}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, organizer_net_share_pct: e.target.value }))
                      }
                      disabled={!form.is_trip_organizer}
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Calculated manually on Net Margin after all trip &amp; organizer expenses.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Link-in-Bio Slug (/p/...)</Label>
                    <Input
                      placeholder="e.g. rohan-travels"
                      value={form.link_in_bio_slug}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          link_in_bio_slug: e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9-]/g, '-'),
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-lg border p-2.5 space-y-2 bg-muted/20">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Partner Settlement / Payout Details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="col-span-1 sm:col-span-2 space-y-1">
                  <Label>UPI ID</Label>
                  <Input placeholder="business@okicici" value={form.upi_id} onChange={(e) => setForm((f) => ({ ...f, upi_id: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label>Bank Account Name</Label>
                  <Input placeholder="Account holder name" value={form.bank_account_name} onChange={(e) => setForm((f) => ({ ...f, bank_account_name: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label>Bank IFSC</Label>
                  <Input placeholder="HDFC0001234" value={form.bank_ifsc} onChange={(e) => setForm((f) => ({ ...f, bank_ifsc: e.target.value.toUpperCase() }))} />
                </div>
                <div className="col-span-1 sm:col-span-2 space-y-1">
                  <Label>Bank Account Number</Label>
                  <Input placeholder="Account number" value={form.bank_account_number} onChange={(e) => setForm((f) => ({ ...f, bank_account_number: e.target.value }))} />
                </div>
              </div>
            </div>

            {mode === 'create' && (
              <div className="p-2.5 rounded-lg bg-[#005445]/5 border border-[#005445]/15 text-[11px] text-muted-foreground flex items-start gap-2">
                <Sparkles className="h-4 w-4 text-[#005445] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-foreground">Auto-generated on onboard:</p>
                  <p>Permanent QR code (<span className="font-mono">{PARTNER_TYPE_MAP[form.hub_type]?.prefix ?? 'HUB'}-XXXXXXXX</span>) for printed standees, {form.cookie_days_override === 'default' ? 'rule-default' : `${form.cookie_days_override}-day`} customer cookie window, secret portal token, and printable QR standee.</p>
                </div>
              </div>
            )}
          </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-3 border-t shrink-0">
          <div className="flex items-center justify-between sm:justify-start gap-1.5 w-full sm:w-auto">
            {stepTab !== 'identity' && (
              <Button type="button" variant="outline" size="sm" onClick={() => setStepTab(stepTab === 'commercials' ? 'location' : 'identity')}>
                ← Back
              </Button>
            )}
            {stepTab !== 'commercials' && (
              <Button type="button" variant="secondary" size="sm" className="ml-auto sm:ml-0" onClick={() => setStepTab(stepTab === 'identity' ? 'location' : 'commercials')}>
                Next Step →
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            {(mode === 'create' || initialPartner?.onboarding_status === 'draft') && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onSubmit(form, true)}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving…' : 'Save as Draft'}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => onSubmit(form, false)}
              disabled={isSubmitting}
              className="bg-[#005445] text-white hover:bg-[#005445]/90"
            >
              {isSubmitting
                ? 'Saving…'
                : mode === 'create'
                  ? 'Onboard Partner'
                  : initialPartner?.onboarding_status === 'draft'
                    ? 'Complete Onboarding'
                    : 'Save Changes'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
