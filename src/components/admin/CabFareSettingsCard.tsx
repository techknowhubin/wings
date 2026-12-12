import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MapPin,
  RefreshCw,
  Save,
  Settings2,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  CabFareSettings,
  DEFAULT_CAB_FARE_SETTINGS,
  LocalCabCategory,
  OlaMapsStatus,
  OutstationCabCategory,
  PlatformFeeModule,
  PlatformFeeRule,
  checkOlaMapsStatus,
  fetchCabFareSettings,
  fetchOlaMapsCredentialsMask,
  saveCabFareSettings,
  saveOlaMapsCredentials,
} from "@/lib/olaMaps";
import CabSliderSettingsSection from "@/components/admin/CabSliderSettingsSection";

const PLATFORM_FEE_MODULES: Array<{
  key: PlatformFeeModule;
  label: string;
  hint: string;
}> = [
  { key: "outstation", label: "Outstation Cabs", hint: "Multi-day & one-way highway trips" },
  { key: "local", label: "Local / Hourly Cabs", hint: "4h / 8h / 12h & Point-to-Point rentals" },
  { key: "airport", label: "Airport Transfers", hint: "Airport pickup & drop rides" },
];

const OUTSTATION_CATEGORIES: OutstationCabCategory[] = [
  "Sedan",
  "MUV",
  "SUV",
  "Tempo Traveller",
  "Urbania",
];

const LOCAL_CATEGORIES: LocalCabCategory[] = ["Sedan", "MUV", "SUV"];

export type CabFareSettingsSection =
  | "all"
  | "outstation"
  | "airport"
  | "local"
  | "fees_api"
  | "slider";

export default function CabFareSettingsCard({
  section = "all",
}: {
  section?: CabFareSettingsSection;
} = {}) {
  const [loading, setLoading] = useState(true);
  const [savingRates, setSavingRates] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  const [testingStatus, setTestingStatus] = useState(false);

  const [settings, setSettings] = useState<CabFareSettings>(
    DEFAULT_CAB_FARE_SETTINGS
  );
  const [apiKey, setApiKey] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [showSecrets, setShowSecrets] = useState(false);
  const [status, setStatus] = useState<OlaMapsStatus | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCabFareSettings(true),
      fetchOlaMapsCredentialsMask().catch(() => ({
        apiKey: "",
        clientId: "",
        clientSecret: "",
      })),
      checkOlaMapsStatus(),
    ])
      .then(([loadedSettings, creds, olaStatus]) => {
        if (!active) return;
        setSettings(loadedSettings);
        setApiKey(creds.apiKey);
        setClientId(creds.clientId);
        setClientSecret(creds.clientSecret);
        setStatus(olaStatus);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleTestConnection = async () => {
    setTestingStatus(true);
    try {
      const next = await checkOlaMapsStatus();
      setStatus(next);
      if (next.configured) {
        toast.success(`Ola Maps connected (${next.authMode.toUpperCase()})`);
      } else {
        toast.warning(
          next.error || "Ola Maps is not configured yet. Add an API Key or OAuth Client ID/Secret."
        );
      }
    } finally {
      setTestingStatus(false);
    }
  };

  const handleSaveCredentials = async () => {
    setSavingCreds(true);
    try {
      await saveOlaMapsCredentials({ apiKey, clientId, clientSecret });
      const nextStatus = await checkOlaMapsStatus();
      setStatus(nextStatus);
      toast.success("Ola Maps credentials saved securely.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save Ola Maps credentials"
      );
    } finally {
      setSavingCreds(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingRates(true);
    try {
      const saved = await saveCabFareSettings(settings);
      setSettings(saved);
      toast.success("Automated Outstation & Local taxi rate card saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save rate card");
    } finally {
      setSavingRates(false);
    }
  };

  const updateOutstationRate = (
    cat: OutstationCabCategory,
    field:
      | "round_trip_per_km"
      | "standard_round_trip_per_km"
      | "one_way_per_km"
      | "standard_one_way_per_km"
      | "base_min_fare"
      | "one_way_enabled",
    value: number | boolean
  ) => {
    setSettings((prev) => ({
      ...prev,
      outstation_rates: {
        ...prev.outstation_rates,
        [cat]: {
          ...prev.outstation_rates[cat],
          [field]:
            typeof value === "boolean"
              ? value
              : Number.isFinite(value)
              ? value
              : 0,
        },
      },
    }));
  };

  const updatePlatformFeeRule = (
    mod: PlatformFeeModule,
    patch: Partial<PlatformFeeRule>
  ) => {
    setSettings((prev) => ({
      ...prev,
      platform_fees: {
        ...prev.platform_fees,
        [mod]: {
          ...prev.platform_fees[mod],
          ...patch,
        },
      },
    }));
  };

  const updateAirportMeta = (
    field:
      | "included_distance_km"
      | "pickup_parking_charge"
      | "early_morning_charge"
      | "evening_night_charge"
      | "late_night_charge",
    value: number
  ) => {
    setSettings((prev) => ({
      ...prev,
      airport_rates: {
        ...prev.airport_rates,
        [field]: Number.isFinite(value) ? value : 0,
      },
    }));
  };

  const updateAirportRate = (
    cat: LocalCabCategory,
    field: "base_fare" | "extra_km_rate",
    value: number
  ) => {
    setSettings((prev) => ({
      ...prev,
      airport_rates: {
        ...prev.airport_rates,
        rates: {
          ...prev.airport_rates.rates,
          [cat]: {
            ...prev.airport_rates.rates[cat],
            [field]: Number.isFinite(value) ? value : 0,
          },
        },
      },
    }));
  };

  const updateOutstationTimeCharge = (
    field: "early_morning_charge" | "evening_night_charge" | "late_night_charge",
    value: number
  ) => {
    setSettings((prev) => ({
      ...prev,
      outstation_time_charges: {
        ...prev.outstation_time_charges,
        [field]: Number.isFinite(value) ? value : 0,
      },
    }));
  };

  const updateLocalTimeCharge = (
    field: "early_morning_charge" | "evening_night_charge" | "late_night_charge",
    value: number
  ) => {
    setSettings((prev) => ({
      ...prev,
      local_time_charges: {
        ...prev.local_time_charges,
        [field]: Number.isFinite(value) ? value : 0,
      },
    }));
  };

  const updateLocalRate = (
    cat: LocalCabCategory,
    field:
      | "pkg_4h_40km"
      | "pkg_8h_80km"
      | "pkg_12h_120km"
      | "extra_km_rate"
      | "extra_hr_rate"
      | "p2p_base"
      | "p2p_included_km"
      | "p2p_per_km",
    value: number
  ) => {
    setSettings((prev) => ({
      ...prev,
      local_rates: {
        ...prev.local_rates,
        [cat]: {
          ...prev.local_rates[cat],
          [field]: Number.isFinite(value) ? value : 0,
        },
      },
    }));
  };

  if (loading) {
    return (
      <Card className="p-6 flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-[#005445]" />
        Loading Ola Maps integration & automated fare settings...
      </Card>
    );
  }

  const showApiCard = section === "all" || section === "fees_api";
  const showRateCard = section !== "slider";
  const showGlobalAndFees = section === "all" || section === "fees_api";
  const showOutstation = section === "all" || section === "outstation";
  const showLocal = section === "all" || section === "local";
  const showAirport = section === "all" || section === "airport";
  const showSlider = section === "all" || section === "slider";

  const rateCardTitle =
    section === "outstation"
      ? "Outstation Cab Rates, Rules & Night Allowance"
      : section === "airport"
      ? "Airport Transfer Rates & Pickup Parking"
      : section === "local"
      ? "Local Hourly & Point-to-Point Taxi Rates"
      : section === "fees_api"
      ? "Platform Fees & Automated Engine Toggles"
      : "Automated Outstation & Local Taxi Rate Card";

  return (
    <div className="space-y-6">
      {/* Ola Maps API Credentials Card */}
      {showApiCard && (
      <Card className="p-5 sm:p-6 space-y-5 border-[#005445]/20">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
              <MapPin className="h-5 w-5 text-[#005445]" />
              Ola Maps Integration & Location Engine
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Powers automated road distance calculation, Outstation & Local taxi pricing, and Flock location search.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {status?.configured ? (
              <Badge className="bg-emerald-600 text-white gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected ({status.authMode})
              </Badge>
            ) : (
              <Badge variant="outline" className="border-amber-500 text-amber-700 gap-1">
                <ShieldAlert className="h-3.5 w-3.5" />
                Not Configured
              </Badge>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleTestConnection}
              disabled={testingStatus}
            >
              {testingStatus ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              )}
              Test Status
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-[#005445]" />
              Ola Maps API Key (Recommended)
            </Label>
            <div className="relative">
              <Input
                type={showSecrets ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Paste Ola Maps API key"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowSecrets((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                title={showSecrets ? "Hide keys" : "Show keys"}
              >
                {showSecrets ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">OAuth Client ID (Optional)</Label>
            <Input
              type={showSecrets ? "text" : "password"}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="Ola Maps OAuth client_id"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">OAuth Client Secret (Optional)</Label>
            <Input
              type={showSecrets ? "text" : "password"}
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder="Ola Maps OAuth client_secret"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-border">
          <p className="text-[11px] text-muted-foreground">
            Saved securely in <code>ola_maps_credentials</code> (admin-only RLS) and read by the{" "}
            <code>ola-maps</code> Edge Function.
          </p>
          <Button
            type="button"
            onClick={handleSaveCredentials}
            disabled={savingCreds}
            className="bg-[#005445] hover:bg-[#004438] text-white"
          >
            {savingCreds ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <Save className="h-4 w-4 mr-1.5" />
            )}
            Save Ola Maps Credentials
          </Button>
        </div>
      </Card>
      )}

      {/* Automated Cab Fare Engine Card */}
      {showRateCard && (
      <Card className="p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
              <Settings2 className="h-5 w-5 text-[#005445]" />
              {rateCardTitle}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure automated taxi pricing rules used across Outstation Cabs, Local Rentals, and Flock proposals.
            </p>
          </div>
          <Button
            type="button"
            onClick={handleSaveSettings}
            disabled={savingRates}
            className="bg-[#005445] hover:bg-[#004438] text-white"
          >
            {savingRates ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <Save className="h-4 w-4 mr-1.5" />
            )}
            Save Rate Card
          </Button>
        </div>

        {/* Toggles + Global Pricing Rules */}
        {showGlobalAndFees && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-2xl bg-muted/40 border border-border">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label className="font-semibold text-sm">Enable Automated Search & Routing</Label>
              <p className="text-xs text-muted-foreground">
                Use live maps engine across Cabs, Flocks, and Pickup/Drop fields.
              </p>
            </div>
            <Switch
              checked={settings.ola_maps_enabled}
              onCheckedChange={(checked) =>
                setSettings((prev) => ({ ...prev, ola_maps_enabled: checked }))
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <Label className="font-semibold text-sm">Automated Outstation Fares Primary</Label>
              <p className="text-xs text-muted-foreground">
                Use automated live distance calculations instead of manual sheet edits.
              </p>
            </div>
            <Switch
              checked={settings.prefer_automated_outstation_fares}
              onCheckedChange={(checked) =>
                setSettings((prev) => ({
                  ...prev,
                  prefer_automated_outstation_fares: checked,
                }))
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <Label className="font-semibold text-sm">Allow One-Way Outstation Trips</Label>
              <p className="text-xs text-muted-foreground">
                Turn off to disable One-Way across all Outstation calculators & cards (Round Trip only).
              </p>
            </div>
            <Switch
              checked={settings.outstation_one_way_enabled}
              onCheckedChange={(checked) =>
                setSettings((prev) => ({
                  ...prev,
                  outstation_one_way_enabled: checked,
                }))
              }
            />
          </div>
        </div>
        )}

        {/* Platform Fee Configuration (Per Trip Type) */}
        {showGlobalAndFees && (
        <div className="p-4 rounded-2xl border border-[#005445]/20 bg-[#005445]/5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Platform Fee by Trip Type
              </h4>
              <p className="text-xs text-muted-foreground">
                Configure independent percentage (%) or flat (₹) platform fees separately for Outstation, Local Hourly, and Airport Transfers.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs font-semibold">Enable Platform Fee</Label>
              <Switch
                checked={settings.platform_fee_enabled}
                onCheckedChange={(checked) =>
                  setSettings((prev) => ({ ...prev, platform_fee_enabled: checked }))
                }
              />
            </div>
          </div>

          {settings.platform_fee_enabled && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {PLATFORM_FEE_MODULES.map((mod) => {
                const rule = settings.platform_fees[mod.key];
                return (
                  <div
                    key={mod.key}
                    className={`p-3.5 rounded-xl bg-background border space-y-3 transition-opacity ${
                      rule.enabled ? "opacity-100" : "opacity-65"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-foreground">{mod.label}</p>
                        <p className="text-[11px] text-muted-foreground">{mod.hint}</p>
                      </div>
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(checked) =>
                          updatePlatformFeeRule(mod.key, { enabled: checked })
                        }
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted/50 border">
                      <button
                        type="button"
                        disabled={!rule.enabled}
                        onClick={() =>
                          updatePlatformFeeRule(mod.key, { mode: "percent" })
                        }
                        className={`py-1 rounded text-xs font-semibold transition ${
                          rule.mode === "percent"
                            ? "bg-[#005445] text-white"
                            : "text-muted-foreground"
                        }`}
                      >
                        Percentage (%)
                      </button>
                      <button
                        type="button"
                        disabled={!rule.enabled}
                        onClick={() =>
                          updatePlatformFeeRule(mod.key, { mode: "flat" })
                        }
                        className={`py-1 rounded text-xs font-semibold transition ${
                          rule.mode === "flat"
                            ? "bg-[#005445] text-white"
                            : "text-muted-foreground"
                        }`}
                      >
                        Flat (₹)
                      </button>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-semibold">
                        {rule.mode === "percent"
                          ? `${mod.label} Fee (%)`
                          : `${mod.label} Flat Fee (₹)`}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="0.5"
                        disabled={!rule.enabled}
                        value={rule.value}
                        onChange={(e) =>
                          updatePlatformFeeRule(mod.key, {
                            value: Number.isFinite(Number(e.target.value))
                              ? Number(e.target.value)
                              : 0,
                          })
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )}

        {showOutstation && (
        <>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-7 gap-3">
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Min KM / Day</Label>
            <Input
              type="number"
              value={settings.min_km_per_day}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  min_km_per_day: Number(e.target.value),
                }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Included Hrs / Day</Label>
            <Input
              type="number"
              min={1}
              max={24}
              value={
                settings.outstation_included_hours_per_day ??
                settings.outstation_rates?.Sedan?.included_hours_per_day ??
                12
              }
              onChange={(e) => {
                const hrs = Math.max(1, Math.min(24, Number(e.target.value) || 12));
                setSettings((prev) => ({
                  ...prev,
                  outstation_included_hours_per_day: hrs,
                  outstation_rates: {
                    ...prev.outstation_rates,
                    Sedan: {
                      ...prev.outstation_rates.Sedan,
                      included_hours_per_day: hrs,
                    },
                  },
                }));
              }}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Driver Bata / Day (₹)</Label>
            <Input
              type="number"
              value={settings.driver_bata_per_day}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  driver_bata_per_day: Number(e.target.value),
                }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Night Allowance (₹)</Label>
            <Input
              type="number"
              value={settings.night_charge}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  night_charge: Number(e.target.value),
                }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Night Start Hr (0-23)</Label>
            <Input
              type="number"
              min={0}
              max={23}
              value={settings.night_start_hour}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  night_start_hour: Number(e.target.value),
                }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Night End Hr (0-23)</Label>
            <Input
              type="number"
              min={0}
              max={23}
              value={settings.night_end_hour}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  night_end_hour: Number(e.target.value),
                }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Early Morning (6 AM–8 AM) (₹)</Label>
            <Input
              type="number"
              min={0}
              value={settings.outstation_time_charges?.early_morning_charge ?? 150}
              onChange={(e) =>
                updateOutstationTimeCharge("early_morning_charge", Number(e.target.value))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Evening (6 PM–9 PM) (₹)</Label>
            <Input
              type="number"
              min={0}
              value={settings.outstation_time_charges?.evening_night_charge ?? 150}
              onChange={(e) =>
                updateOutstationTimeCharge("evening_night_charge", Number(e.target.value))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Night Pickup (9 PM–6 AM) (₹)</Label>
            <Input
              type="number"
              min={0}
              value={settings.outstation_time_charges?.late_night_charge ?? 300}
              onChange={(e) =>
                updateOutstationTimeCharge("late_night_charge", Number(e.target.value))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Buffer Distance (KM)</Label>
            <Input
              type="number"
              value={settings.outstation_buffer_km}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  outstation_buffer_km: Number(e.target.value),
                }))
              }
            />
          </div>
        </div>

        {/* Outstation Minimum Distance & Unused-KM Discount Rules */}
        <div className="rounded-xl border border-[#005445]/15 bg-[#005445]/[0.03] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Unused-KM Discount &amp; Outstation Minimum Distance
              </h4>
              <p className="text-xs text-muted-foreground">
                Default 50% discount on unused balance km for multi-day round trips (calculated against {settings.min_outstation_round_trip_km || 250} km/day), plus minimum outstation distance thresholds.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Label className="text-xs font-semibold">Unused-KM Discount</Label>
              <Switch
                checked={settings.unused_km_discount_enabled}
                onCheckedChange={(checked) =>
                  setSettings((prev) => ({
                    ...prev,
                    unused_km_discount_enabled: checked,
                  }))
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Unused-KM Discount (%)</Label>
              <Input
                type="number"
                min={0}
                max={60}
                disabled={!settings.unused_km_discount_enabled}
                value={settings.unused_km_discount_percent}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    unused_km_discount_percent: Number(e.target.value),
                  }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Low-Usage Notice (KM/Day)</Label>
              <Input
                type="number"
                min={50}
                value={settings.low_utilization_threshold_km_per_day}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    low_utilization_threshold_km_per_day: Number(e.target.value),
                  }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Min Round-Trip (KM)</Label>
              <Input
                type="number"
                min={50}
                value={settings.min_outstation_round_trip_km}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    min_outstation_round_trip_km: Number(e.target.value),
                  }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Min One-Way (KM)</Label>
              <Input
                type="number"
                min={50}
                value={settings.min_outstation_one_way_km}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    min_outstation_one_way_km: Number(e.target.value),
                  }))
                }
              />
            </div>
          </div>
        </div>

        {/* Outstation Rates Table */}
        <div className="space-y-2">
          <h4 className="text-sm font-bold text-foreground">
            Outstation Per-KM, Extra Hour / Waiting &amp; Minimum Base Rates
          </h4>
          <div className="overflow-x-auto border rounded-xl">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-muted/60 text-left">
                <tr>
                  <th className="p-2.5 font-semibold">Cab Category</th>
                  <th className="p-2.5 font-semibold">Std Round Trip (₹/km)</th>
                  <th className="p-2.5 font-semibold">Disc Round Trip (₹/km)</th>
                  <th className="p-2.5 font-semibold">One Way Allowed</th>
                  <th className="p-2.5 font-semibold">Std One Way (₹/km)</th>
                  <th className="p-2.5 font-semibold">Disc One Way (₹/km)</th>
                  <th className="p-2.5 font-semibold">Extra / Waiting (₹/hr)</th>
                  <th className="p-2.5 font-semibold">Base Min Fare (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {OUTSTATION_CATEGORIES.map((cat) => {
                  const rule = settings.outstation_rates[cat];
                  const oneWayOn =
                    typeof rule.one_way_enabled === "boolean"
                      ? rule.one_way_enabled
                      : cat !== "Tempo Traveller" && cat !== "Urbania";
                  return (
                    <tr key={cat}>
                      <td className="p-2.5 font-semibold">{cat}</td>
                      <td className="p-2">
                        <Input
                          type="number"
                          placeholder="e.g. 14"
                          value={rule.standard_round_trip_per_km ?? ""}
                          onChange={(e) =>
                            updateOutstationRate(
                              cat,
                              "standard_round_trip_per_km",
                              e.target.value ? Number(e.target.value) : 0
                            )
                          }
                          className="h-8 w-24"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          value={rule.round_trip_per_km}
                          onChange={(e) =>
                            updateOutstationRate(
                              cat,
                              "round_trip_per_km",
                              Number(e.target.value)
                            )
                          }
                          className="h-8 w-24"
                        />
                      </td>
                      <td className="p-2">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={oneWayOn}
                            disabled={!settings.outstation_one_way_enabled}
                            onCheckedChange={(checked) =>
                              updateOutstationRate(cat, "one_way_enabled", checked)
                            }
                          />
                          <span className="text-[11px] text-muted-foreground">
                            {settings.outstation_one_way_enabled && oneWayOn
                              ? "Enabled"
                              : "Round Trip Only"}
                          </span>
                        </div>
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          placeholder="e.g. 16"
                          disabled={!settings.outstation_one_way_enabled || !oneWayOn}
                          value={rule.standard_one_way_per_km ?? ""}
                          onChange={(e) =>
                            updateOutstationRate(
                              cat,
                              "standard_one_way_per_km",
                              e.target.value ? Number(e.target.value) : 0
                            )
                          }
                          className="h-8 w-24 disabled:opacity-50"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          disabled={!settings.outstation_one_way_enabled || !oneWayOn}
                          value={rule.one_way_per_km}
                          onChange={(e) =>
                            updateOutstationRate(
                              cat,
                              "one_way_per_km",
                              Number(e.target.value)
                            )
                          }
                          className="h-8 w-24 disabled:opacity-50"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          min={0}
                          value={
                            rule.extra_hr_rate ??
                            (cat === "Sedan"
                              ? 150
                              : cat === "MUV"
                              ? 200
                              : cat === "SUV"
                              ? 250
                              : cat === "Tempo Traveller"
                              ? 350
                              : 450)
                          }
                          onChange={(e) =>
                            updateOutstationRate(
                              cat,
                              "extra_hr_rate",
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="h-8 w-28"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          value={rule.base_min_fare}
                          onChange={(e) =>
                            updateOutstationRate(
                              cat,
                              "base_min_fare",
                              Number(e.target.value)
                            )
                          }
                          className="h-8 w-32"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
        )}

        {/* Local Hourly & P2P Rates Table */}
        {showLocal && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Local Hourly &amp; Point-to-Point Taxi Rates
              </h4>
              <p className="text-xs text-muted-foreground">
                Configure Local package base fares and driver time-window allowances (6 AM–8 AM, 6 PM–9 PM, 9 PM–6 AM).
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Early Morning (6 AM–8 AM) (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={settings.local_time_charges?.early_morning_charge ?? 150}
                  onChange={(e) =>
                    updateLocalTimeCharge("early_morning_charge", Number(e.target.value))
                  }
                  className="h-8 w-32"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Evening (6 PM–9 PM) (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={settings.local_time_charges?.evening_night_charge ?? 150}
                  onChange={(e) =>
                    updateLocalTimeCharge("evening_night_charge", Number(e.target.value))
                  }
                  className="h-8 w-32"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Night (9 PM–6 AM) (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={settings.local_time_charges?.late_night_charge ?? 300}
                  onChange={(e) =>
                    updateLocalTimeCharge("late_night_charge", Number(e.target.value))
                  }
                  className="h-8 w-32"
                />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto border rounded-xl">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-muted/60 text-left">
                <tr>
                  <th className="p-2.5 font-semibold">Category</th>
                  <th className="p-2.5 font-semibold">4h/40km (₹)</th>
                  <th className="p-2.5 font-semibold">8h/80km (₹)</th>
                  <th className="p-2.5 font-semibold">12h/120km (₹)</th>
                  <th className="p-2.5 font-semibold">Extra ₹/km</th>
                  <th className="p-2.5 font-semibold">Extra ₹/hr</th>
                  <th className="p-2.5 font-semibold">P2P Base (₹)</th>
                  <th className="p-2.5 font-semibold">P2P Incl KM</th>
                  <th className="p-2.5 font-semibold">P2P ₹/km</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {LOCAL_CATEGORIES.map((cat) => {
                  const rule = settings.local_rates[cat];
                  return (
                    <tr key={cat}>
                      <td className="p-2.5 font-semibold">{cat}</td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={rule.pkg_4h_40km}
                          onChange={(e) =>
                            updateLocalRate(cat, "pkg_4h_40km", Number(e.target.value))
                          }
                          className="h-8 w-20"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={rule.pkg_8h_80km}
                          onChange={(e) =>
                            updateLocalRate(cat, "pkg_8h_80km", Number(e.target.value))
                          }
                          className="h-8 w-20"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={rule.pkg_12h_120km}
                          onChange={(e) =>
                            updateLocalRate(cat, "pkg_12h_120km", Number(e.target.value))
                          }
                          className="h-8 w-20"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={rule.extra_km_rate}
                          onChange={(e) =>
                            updateLocalRate(cat, "extra_km_rate", Number(e.target.value))
                          }
                          className="h-8 w-16"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={rule.extra_hr_rate}
                          onChange={(e) =>
                            updateLocalRate(cat, "extra_hr_rate", Number(e.target.value))
                          }
                          className="h-8 w-16"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={rule.p2p_base}
                          onChange={(e) =>
                            updateLocalRate(cat, "p2p_base", Number(e.target.value))
                          }
                          className="h-8 w-20"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={rule.p2p_included_km}
                          onChange={(e) =>
                            updateLocalRate(
                              cat,
                              "p2p_included_km",
                              Number(e.target.value)
                            )
                          }
                          className="h-8 w-16"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={rule.p2p_per_km}
                          onChange={(e) =>
                            updateLocalRate(cat, "p2p_per_km", Number(e.target.value))
                          }
                          className="h-8 w-16"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {/* Airport Transfer Rates Table */}
        {showAirport && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Airport Transfer Fares &amp; Pickup Parking
              </h4>
              <p className="text-xs text-muted-foreground">
                Unified Airport Pickup &amp; Drop base transfer rates (incl. toll, parking &amp; GST), included distance, pickup parking fee, and time-based night charges.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Included KM</Label>
                <Input
                  type="number"
                  min={1}
                  value={settings.airport_rates.included_distance_km}
                  onChange={(e) =>
                    updateAirportMeta("included_distance_km", Number(e.target.value))
                  }
                  className="h-8 w-24"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Pickup Parking Fee (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={settings.airport_rates.pickup_parking_charge}
                  onChange={(e) =>
                    updateAirportMeta("pickup_parking_charge", Number(e.target.value))
                  }
                  className="h-8 w-28"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Early Morning (6 AM–8 AM) (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={settings.airport_rates.early_morning_charge ?? 150}
                  onChange={(e) =>
                    updateAirportMeta("early_morning_charge", Number(e.target.value))
                  }
                  className="h-8 w-32"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Evening Charge (6 PM–9 PM) (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={settings.airport_rates.evening_night_charge ?? 150}
                  onChange={(e) =>
                    updateAirportMeta("evening_night_charge", Number(e.target.value))
                  }
                  className="h-8 w-32"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Night Charge (9 PM–6 AM) (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={settings.airport_rates.late_night_charge ?? 300}
                  onChange={(e) =>
                    updateAirportMeta("late_night_charge", Number(e.target.value))
                  }
                  className="h-8 w-32"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border rounded-xl">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-muted/60 text-left">
                <tr>
                  <th className="p-2.5 font-semibold">Category</th>
                  <th className="p-2.5 font-semibold">
                    Base Transfer Fare (₹ / {settings.airport_rates.included_distance_km} km)
                  </th>
                  <th className="p-2.5 font-semibold">Extra Distance Rate (₹/km)</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {LOCAL_CATEGORIES.map((cat) => {
                  const rule = settings.airport_rates.rates[cat];
                  return (
                    <tr key={`airport-${cat}`}>
                      <td className="p-2.5 font-semibold">{cat}</td>
                      <td className="p-2">
                        <Input
                          type="number"
                          value={rule.base_fare}
                          onChange={(e) =>
                            updateAirportRate(cat, "base_fare", Number(e.target.value))
                          }
                          className="h-8 w-32"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          value={rule.extra_km_rate}
                          onChange={(e) =>
                            updateAirportRate(cat, "extra_km_rate", Number(e.target.value))
                          }
                          className="h-8 w-28"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        )}
      </Card>
      )}

      {showSlider && (
      <CabSliderSettingsSection
        sliderConfig={settings.premium_cabs_slider}
        onChange={(nextSlider) =>
          setSettings((prev) => ({ ...prev, premium_cabs_slider: nextSlider }))
        }
        onSave={handleSaveSettings}
        saving={savingRates}
      />
      )}
    </div>
  );
}
