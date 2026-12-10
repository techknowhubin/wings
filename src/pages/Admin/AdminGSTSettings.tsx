import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CheckCircle2, Save, Percent, ShieldCheck, FileText, Download, Hash } from "lucide-react";
import { generateInvoicePDF } from "@/lib/invoice";
import {
  DEFAULT_ORDER_NUMBER_CONFIG,
  DEFAULT_INVOICE_NUMBER_CONFIG,
  OrderNumberConfig,
  InvoiceNumberConfig,
  NumberDateFormat,
  formatOrderNumber,
  formatInvoiceNumber,
  mergeOrderNumberConfig,
  mergeInvoiceNumberConfig,
} from "@/lib/orderNumber";

interface GSTSetting {
  id: string;
  listing_type: string;
  gst_percentage: number;
  is_enabled: boolean;
  gst_inclusive?: boolean;
}

export default function AdminGSTSettings() {
  const [settings, setSettings] = useState<GSTSetting[]>([]);
  const [globalEnabled, setGlobalEnabled] = useState(true);
  const [companyGstNumber, setCompanyGstNumber] = useState("");
  const [companyState, setCompanyState] = useState("Karnataka");
  const [defaultSupplyType, setDefaultSupplyType] = useState<"auto" | "intra_state" | "inter_state">("auto");
  const [companyLegalName, setCompanyLegalName] = useState("Xplorwing");
  const [invoicePrefix, setInvoicePrefix] = useState("XW-INV-");
  const [companyAddress, setCompanyAddress] = useState("");
  const [sacCode, setSacCode] = useState("998552");
  const [invoiceFooterNote, setInvoiceFooterNote] = useState(
    "This is a computer-generated GST Tax Invoice."
  );
  const [orderNumberConfig, setOrderNumberConfig] = useState<OrderNumberConfig>(DEFAULT_ORDER_NUMBER_CONFIG);
  const [invoiceNumberConfig, setInvoiceNumberConfig] = useState<InvoiceNumberConfig>(DEFAULT_INVOICE_NUMBER_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from("gst_settings")
        .select("*")
        .order("listing_type");

      if (error) throw error;

      if (data) {
        const globalSetting: any = data.find(s => s.listing_type === 'GLOBAL');
        if (globalSetting) {
          setGlobalEnabled(globalSetting.is_enabled);
          setCompanyGstNumber(String(globalSetting.company_gst_number || ""));
          setCompanyState(String(globalSetting.company_state || "Karnataka"));
          setDefaultSupplyType((globalSetting.default_supply_type as any) || "auto");
          setCompanyLegalName(String(globalSetting.company_legal_name || "Xplorwing"));
          setInvoicePrefix(String(globalSetting.invoice_prefix || "XW-INV-"));
          setCompanyAddress(String(globalSetting.company_address || ""));
          setSacCode(String(globalSetting.sac_code || "998552"));
          if (globalSetting.invoice_footer_note) {
            setInvoiceFooterNote(String(globalSetting.invoice_footer_note));
          }
          if (globalSetting.order_number_config) {
            setOrderNumberConfig(mergeOrderNumberConfig(globalSetting.order_number_config));
          }
          if (globalSetting.invoice_number_config) {
            setInvoiceNumberConfig(mergeInvoiceNumberConfig(globalSetting.invoice_number_config));
          }
        }
        const loaded = data
          .filter(s => s.listing_type !== 'GLOBAL')
          .map((s: any) => ({ ...s, gst_inclusive: Boolean(s.gst_inclusive) }));
        const existingTypes = new Set(loaded.map((s: any) => String(s.listing_type).toLowerCase()));
        const ensureCategories = [
          { listing_type: "cab_packages", gst_percentage: 5, is_enabled: true, gst_inclusive: false },
          { listing_type: "flocks", gst_percentage: 5, is_enabled: true, gst_inclusive: false },
        ];
        for (const extra of ensureCategories) {
          if (!existingTypes.has(extra.listing_type)) {
            loaded.push({ id: `virtual-${extra.listing_type}`, ...extra });
          }
        }
        setSettings(loaded);
      }
    } catch (error) {
      console.error("Error fetching GST settings:", error);
      toast({
        title: "Error",
        description: "Failed to load GST configuration.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGlobalToggle = async (enabled: boolean) => {
    setGlobalEnabled(enabled);
    try {
      const { error } = await supabase
        .from("gst_settings")
        .update({ is_enabled: enabled })
        .eq("listing_type", "GLOBAL");

      if (error) throw error;

      toast({
        title: enabled ? "Global GST Enabled" : "Global GST Disabled",
        description: enabled ? "GST will now be collected on all enabled categories." : "GST collection has been suspended across the entire platform.",
      });
    } catch (error) {
      console.error("Error updating global GST:", error);
      toast({ title: "Error", description: "Failed to update global GST settings.", variant: "destructive" });
    }
  };

  const handleSettingChange = (
    id: string,
    field: "gst_percentage" | "is_enabled" | "gst_inclusive",
    value: number | boolean
  ) => {
    setSettings(settings.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      const { error: globalErr } = await supabase
        .from("gst_settings")
        .update({
          company_gst_number: companyGstNumber.trim().toUpperCase(),
          company_state: companyState.trim() || "Karnataka",
          default_supply_type: defaultSupplyType,
          company_legal_name: companyLegalName.trim() || "Xplorwing",
          invoice_prefix: invoicePrefix.trim() || "XW-INV-",
          company_address: companyAddress.trim(),
          sac_code: sacCode.trim() || "998552",
          invoice_footer_note: invoiceFooterNote.trim(),
          order_number_config: mergeOrderNumberConfig(orderNumberConfig),
          invoice_number_config: mergeInvoiceNumberConfig({ ...invoiceNumberConfig, prefix: invoiceNumberConfig.prefix || invoicePrefix.replace(/-+$/, "") }),
        } as any)
        .eq("listing_type", "GLOBAL");
      if (globalErr) throw globalErr;

      for (const setting of settings) {
        if (String(setting.id).startsWith("virtual-")) {
          const { error } = await supabase
            .from("gst_settings")
            .upsert(
              {
                listing_type: setting.listing_type,
                gst_percentage: setting.gst_percentage,
                is_enabled: setting.is_enabled,
                gst_inclusive: Boolean(setting.gst_inclusive),
              } as any,
              { onConflict: "listing_type" }
            );
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("gst_settings")
            .update({
              gst_percentage: setting.gst_percentage,
              is_enabled: setting.is_enabled,
              gst_inclusive: Boolean(setting.gst_inclusive),
            } as any)
            .eq("id", setting.id);

          if (error) throw error;
        }
      }

      toast({
        title: "Settings Saved",
        description: "GST configuration has been successfully updated.",
      });
    } catch (error) {
      console.error("Error saving GST settings:", error);
      toast({ title: "Error", description: "Failed to save GST settings.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const formatListingType = (type: string) => {
    return type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Tax & GST Management</h1>
        <p className="text-muted-foreground mt-1">Configure GST rates and enable/disable tax collection per listing type.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Global Settings */}
        <Card className="rounded-2xl border-border/50 shadow-sm overflow-hidden border-l-4 border-l-primary">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary-text" />
              Global GST Toggle
            </CardTitle>
            <CardDescription>Enable or completely disable GST across the entire XplorWing platform.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between p-4 bg-muted/50 rounded-xl border border-border/50">
              <div>
                <p className="font-semibold text-foreground">Collect GST on Checkout</p>
                <p className="text-xs text-muted-foreground">When disabled, no tax is charged regardless of category settings.</p>
              </div>
              <Switch 
                checked={globalEnabled} 
                onCheckedChange={handleGlobalToggle}
                className="data-[state=checked]:bg-primary"
              />
            </div>
          </CardContent>
        </Card>

        {/* Info Card */}
        <Card className="rounded-2xl border-border/50 shadow-sm bg-gradient-to-br from-primary/5 to-accent/5">
          <CardContent className="p-6 flex items-start gap-4 h-full">
            <div className="bg-primary/10 p-3 rounded-xl shrink-0">
              <FileText className="h-6 w-6 text-primary-text" />
            </div>
            <div>
              <h3 className="font-semibold mb-1">How it works</h3>
              <p className="text-sm text-muted-foreground">
                Under Section 15 of the CGST Act, coupons &amp; Wing Credits reduce the taxable value before GST.
                Intra-state bookings split GST into CGST + SGST; inter-state bookings apply IGST.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Company GSTIN & Intra/Inter-State Configuration */}
      <Card className="rounded-2xl border-border/50 shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Company GSTIN &amp; Intra/Inter-State Rules</CardTitle>
          <CardDescription>
            Configure your registered GST number, home state, and how CGST/SGST vs IGST is determined at checkout and on tax invoices.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Company GST Number (GSTIN)</label>
              <Input
                placeholder="e.g. 29ABCDE1234F1Z5"
                value={companyGstNumber}
                onChange={(e) => setCompanyGstNumber(e.target.value.toUpperCase())}
                maxLength={15}
                className="uppercase font-mono rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Company Home State (Place of Supply)</label>
              <Input
                placeholder="e.g. Karnataka"
                value={companyState}
                onChange={(e) => setCompanyState(e.target.value)}
                className="rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Intra-State vs Inter-State Mode</label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/40 p-1">
                <button
                  type="button"
                  onClick={() => setDefaultSupplyType("auto")}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                    defaultSupplyType === "auto"
                      ? "bg-[#005445] text-[#E5F76D] shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Auto (State)
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultSupplyType("intra_state")}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                    defaultSupplyType === "intra_state"
                      ? "bg-[#005445] text-[#E5F76D] shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Intra (CGST+SGST)
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultSupplyType("inter_state")}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                    defaultSupplyType === "inter_state"
                      ? "bg-[#005445] text-[#E5F76D] shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Inter (IGST)
                </button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* GST Invoice Template & Sample Download */}
      <Card className="rounded-2xl border-border/50 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
          <div>
            <CardTitle className="text-lg">GST Invoice Template</CardTitle>
            <CardDescription>
              Customize the tax invoice header, prefix, SAC code, and footer note, or download a sample invoice PDF.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            className="gap-2 rounded-xl shrink-0"
            onClick={async () => {
              try {
                const sampleExp = settings.find((s) => s.listing_type === "experiences") || settings[0];
                const pct = Number(sampleExp?.gst_percentage ?? 5);
                const inclusive = Boolean(sampleExp?.gst_inclusive);
                await generateInvoicePDF({
                  id: "SAMPLE-001",
                  booking_ref: "SAMPLE-001",
                  service_title: "Sample Curated Experience (Coorg & Belur)",
                  customer_name: "Aarav Sharma",
                  customer_phone: "+91 98765 43210",
                  customer_email: "aarav@example.com",
                  customer_state: defaultSupplyType === "inter_state" ? "Maharashtra" : companyState || "Karnataka",
                  base_amount: 2000,
                  coupon_discount: 200,
                  wing_credits_used: 180,
                  gst_percentage: pct,
                  gst_inclusive: inclusive,
                  is_inter_state: defaultSupplyType === "inter_state",
                  company_gst_number: companyGstNumber,
                  company_state: companyState,
                  default_supply_type: defaultSupplyType,
                  company_legal_name: companyLegalName,
                  invoice_prefix: invoicePrefix,
                  company_address: companyAddress,
                  sac_code: sacCode,
                  invoice_footer_note: invoiceFooterNote,
                  order_number_config: orderNumberConfig,
                  invoice_number_config: invoiceNumberConfig,
                });
              } catch (err: any) {
                console.error("Failed to generate sample PDF:", err);
                toast({
                  title: "PDF Generation Failed",
                  description: err?.message || "Could not generate sample invoice PDF.",
                  variant: "destructive",
                });
              }
            }}
          >
            <Download className="h-4 w-4" />
            Download Sample Template
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Company Legal Name</label>
              <Input
                placeholder="e.g. Xplorwing Travel Pvt Ltd"
                value={companyLegalName}
                onChange={(e) => setCompanyLegalName(e.target.value)}
                className="rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Invoice Number Prefix</label>
              <Input
                placeholder="e.g. XW-INV"
                value={invoiceNumberConfig.prefix}
                onChange={(e) => {
                  const v = e.target.value.toUpperCase();
                  setInvoicePrefix(v);
                  setInvoiceNumberConfig((prev) => ({ ...prev, prefix: v }));
                }}
                className="rounded-lg font-mono uppercase"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">SAC / HSN Code</label>
              <Input
                placeholder="e.g. 998552"
                value={sacCode}
                onChange={(e) => setSacCode(e.target.value)}
                className="rounded-lg font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Invoice Year / Month</label>
              <select
                value={invoiceNumberConfig.dateFormat}
                onChange={(e) =>
                  setInvoiceNumberConfig((prev) => ({ ...prev, dateFormat: e.target.value as NumberDateFormat }))
                }
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="YYYYMM">YYYYMM (202611)</option>
                <option value="YYMM">YYMM (2611)</option>
                <option value="YYYY">YYYY (2026)</option>
                <option value="YY">YY (26)</option>
                <option value="none">None</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Invoice Series Start</label>
              <Input
                type="number"
                min={1}
                value={invoiceNumberConfig.seriesStart}
                onChange={(e) =>
                  setInvoiceNumberConfig((prev) => ({ ...prev, seriesStart: Math.max(1, Number(e.target.value) || 1) }))
                }
                className="rounded-lg font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Series Digits &amp; Preview</label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={3}
                  max={8}
                  value={invoiceNumberConfig.seriesDigits}
                  onChange={(e) =>
                    setInvoiceNumberConfig((prev) => ({
                      ...prev,
                      seriesDigits: Math.min(8, Math.max(3, Number(e.target.value) || 4)),
                    }))
                  }
                  className="w-20 rounded-lg font-mono"
                />
                <span className="px-2.5 py-1.5 rounded-lg bg-muted border border-border text-[11px] font-mono truncate">
                  {formatInvoiceNumber({ sequence_number: 1 }, invoiceNumberConfig)}
                </span>
              </div>
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-semibold text-foreground">Registered Office Address</label>
              <Input
                placeholder="e.g. Indiranagar, Bengaluru, Karnataka - 560038"
                value={companyAddress}
                onChange={(e) => setCompanyAddress(e.target.value)}
                className="rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Invoice Footer Note</label>
              <Input
                placeholder="Section 15 CGST Act note..."
                value={invoiceFooterNote}
                onChange={(e) => setInvoiceFooterNote(e.target.value)}
                className="rounded-lg"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Order Number Format Configuration */}
      <Card className="rounded-2xl border-border/50 shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Hash className="h-4 w-4 text-primary-text" />
                Order Number Format
              </CardTitle>
              <CardDescription>
                Customize the prefix, channel codes (Marketplace vs Link-in-Bio), and service codes used on bookings &amp; invoices.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
              <span className="px-2.5 py-1 rounded-full bg-muted border border-border">
                {formatOrderNumber({ sequence_number: 1, is_package_booking: true, booking_channel: "marketplace" }, orderNumberConfig)}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-muted border border-border">
                {formatOrderNumber({ sequence_number: 2, listing_type: "cab_package", booking_channel: "marketplace" }, orderNumberConfig)}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-muted border border-border">
                {formatOrderNumber({ sequence_number: 3, listing_type: "outstation", booking_channel: "marketplace" }, orderNumberConfig)}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-muted border border-border">
                {formatOrderNumber({ sequence_number: 4, listing_type: "flock", booking_channel: "marketplace" }, orderNumberConfig)}
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Order Prefix</label>
              <Input
                value={orderNumberConfig.prefix}
                onChange={(e) =>
                  setOrderNumberConfig((prev) => ({ ...prev, prefix: e.target.value.toUpperCase() }))
                }
                maxLength={6}
                placeholder="XW"
                className="rounded-lg font-mono uppercase"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Separator</label>
              <Input
                value={orderNumberConfig.separator}
                onChange={(e) =>
                  setOrderNumberConfig((prev) => ({ ...prev, separator: e.target.value.slice(0, 1) || "-" }))
                }
                maxLength={1}
                placeholder="-"
                className="rounded-lg font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Year / Month</label>
              <select
                value={orderNumberConfig.dateFormat}
                onChange={(e) =>
                  setOrderNumberConfig((prev) => ({ ...prev, dateFormat: e.target.value as NumberDateFormat }))
                }
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="YYYYMM">YYYYMM (202611)</option>
                <option value="YYMM">YYMM (2611)</option>
                <option value="YYYY">YYYY (2026)</option>
                <option value="YY">YY (26)</option>
                <option value="none">None</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Series Start &amp; Digits</label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={1}
                  value={orderNumberConfig.seriesStart}
                  onChange={(e) =>
                    setOrderNumberConfig((prev) => ({ ...prev, seriesStart: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  placeholder="1001"
                  className="rounded-lg font-mono"
                />
                <Input
                  type="number"
                  min={3}
                  max={8}
                  value={orderNumberConfig.seriesDigits}
                  onChange={(e) =>
                    setOrderNumberConfig((prev) => ({
                      ...prev,
                      seriesDigits: Math.min(8, Math.max(3, Number(e.target.value) || 4)),
                    }))
                  }
                  className="w-16 rounded-lg font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Marketplace Code</label>
              <Input
                value={orderNumberConfig.channels.marketplace}
                onChange={(e) =>
                  setOrderNumberConfig((prev) => ({
                    ...prev,
                    channels: { ...prev.channels, marketplace: e.target.value.toUpperCase() },
                  }))
                }
                maxLength={5}
                className="rounded-lg font-mono uppercase"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Link-in-Bio Code</label>
              <Input
                value={orderNumberConfig.channels.link_in_bio}
                onChange={(e) =>
                  setOrderNumberConfig((prev) => ({
                    ...prev,
                    channels: { ...prev.channels, link_in_bio: e.target.value.toUpperCase() },
                  }))
                }
                maxLength={5}
                className="rounded-lg font-mono uppercase"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Hub Partner Code</label>
              <Input
                value={orderNumberConfig.channels.hub}
                onChange={(e) =>
                  setOrderNumberConfig((prev) => ({
                    ...prev,
                    channels: { ...prev.channels, hub: e.target.value.toUpperCase() },
                  }))
                }
                maxLength={5}
                className="rounded-lg font-mono uppercase"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-border/50">
            <p className="text-xs font-semibold text-muted-foreground mb-3">Service Type Codes</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {(
                [
                  ["stay", "Homestays"],
                  ["hotel", "Hotels"],
                  ["resort", "Resorts"],
                  ["car", "Car Rentals"],
                  ["bike", "Bike Rentals"],
                  ["cab", "Airport/Local Cabs"],
                  ["outstation", "Outstation Cabs"],
                  ["cab_package", "Cab Packages"],
                  ["package", "Experiences"],
                  ["experience", "3P Tour Packages"],
                  ["flock", "Flock Trips"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">{label}</label>
                  <Input
                    value={orderNumberConfig.services[key]}
                    onChange={(e) =>
                      setOrderNumberConfig((prev) => ({
                        ...prev,
                        services: { ...prev.services, [key]: e.target.value.toUpperCase() },
                      }))
                    }
                    maxLength={5}
                    className="h-9 rounded-lg font-mono uppercase text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Configuration Table */}
      <Card className="rounded-2xl border-border/50 shadow-sm">
        <CardHeader>
          <CardTitle>Category GST Configuration</CardTitle>
          <CardDescription>Set tax brackets and Includes/Excludes GST mode for specific services.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-xl border border-border/50 overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="font-semibold">Listing Type</TableHead>
                  <TableHead className="font-semibold w-[150px]">GST Percentage</TableHead>
                  <TableHead className="font-semibold w-[210px]">Tax Mode</TableHead>
                  <TableHead className="font-semibold text-right">Status</TableHead>
                  <TableHead className="font-semibold text-right w-[100px]">Toggle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">Loading settings...</TableCell>
                  </TableRow>
                ) : settings.map((setting) => (
                  <TableRow key={setting.id}>
                    <TableCell className="font-medium">
                      {formatListingType(setting.listing_type)}
                    </TableCell>
                    <TableCell>
                      <div className="relative">
                        <Input 
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={setting.gst_percentage}
                          onChange={(e) => handleSettingChange(setting.id, "gst_percentage", parseFloat(e.target.value) || 0)}
                          className="pr-8 rounded-lg"
                        />
                        <Percent className="absolute right-3 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
                        <button
                          type="button"
                          onClick={() => handleSettingChange(setting.id, "gst_inclusive", true)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                            setting.gst_inclusive
                              ? "bg-[#005445] text-[#E5F76D] shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Includes GST
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSettingChange(setting.id, "gst_inclusive", false)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                            !setting.gst_inclusive
                              ? "bg-[#005445] text-[#E5F76D] shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Excludes GST
                        </button>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {setting.is_enabled ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600 bg-green-500/10 px-2.5 py-1 rounded-full">
                          <CheckCircle2 className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
                          Disabled
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Switch 
                        checked={setting.is_enabled}
                        onCheckedChange={(checked) => handleSettingChange(setting.id, "is_enabled", checked)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Bottom Save Action Bar */}
      <div className="flex items-center justify-end gap-3 pt-2 pb-6">
        <Button onClick={saveSettings} disabled={saving} size="lg" className="gap-2 rounded-xl px-8 shadow-sm">
          {saving ? <div className="h-4 w-4 rounded-full border-2 border-background border-t-transparent animate-spin" /> : <Save className="h-4 w-4" />}
          Save Changes
        </Button>
      </div>
    </div>
  );
}
