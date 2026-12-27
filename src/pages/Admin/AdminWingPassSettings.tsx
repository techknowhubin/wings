import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, Save, RotateCcw, HardDrive, KeyRound, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_WING_PASS_SETTINGS,
  formatWingPassId,
  getWingPassSettings,
  saveWingPassSettings,
  type WingPassDocType,
  type WingPassSettings,
} from "@/lib/wing-pass";

const DOC_TYPE_OPTIONS: Array<{ key: WingPassDocType; label: string }> = [
  { key: "aadhaar", label: "Aadhaar Card" },
  { key: "driving_licence", label: "Driving Licence" },
  { key: "passport", label: "Passport" },
  { key: "voter_id", label: "Voter ID" },
];

export default function AdminWingPassSettings() {
  const [settings, setSettings] = useState<WingPassSettings>(() => getWingPassSettings());

  const previewId =
    formatWingPassId(
      { id: "preview-user-seed", verification_status: "verified" },
      settings
    ) || `${settings.idPrefix}${"48291037".padStart(settings.idDigits, "0").slice(0, settings.idDigits)}`;

  const toggleDocType = (docKey: WingPassDocType, checked: boolean) => {
    setSettings((prev) => {
      const next = checked
        ? Array.from(new Set([...prev.allowedDocTypes, docKey]))
        : prev.allowedDocTypes.filter((d) => d !== docKey);
      if (next.length === 0) {
        toast.error("At least one Government ID type must remain enabled.");
        return prev;
      }
      return { ...prev, allowedDocTypes: next };
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveWingPassSettings(settings);
    setSettings(saved);
    toast.success("Wing Pass settings saved.");
  };

  const handleReset = () => {
    const reset = saveWingPassSettings(DEFAULT_WING_PASS_SETTINGS);
    setSettings(reset);
    toast.success("Wing Pass settings reset to defaults.");
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Wing Pass Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Configure Wing Pass ID format, KYC verification requirements, and Cloudflare R2 document storage.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={handleReset}>
          <RotateCcw className="h-4 w-4 mr-1.5" /> Reset Defaults
        </Button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Live Preview Card */}
        <Card className="border-[#005445]/20 bg-[#005445] text-white">
          <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-white/10 flex items-center justify-center">
                <ShieldCheck className="h-6 w-6 text-[#E5F76D]" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-white/75 font-semibold">
                  Live Wing Pass ID Preview
                </p>
                <p className="text-xl font-black font-mono tracking-wide text-[#E5F76D]">
                  {previewId}
                </p>
              </div>
            </div>
            <Badge className="bg-[#E5F76D] text-[#005445] font-bold border-0">
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Issued Only After KYC Approval
            </Badge>
          </CardContent>
        </Card>

        {/* Wing Pass ID Format */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#005445]" />
              Wing Pass ID Format
            </CardTitle>
            <CardDescription>
              Define the prefix and number of digits used when issuing a verified Wing Pass.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">ID Prefix</Label>
              <Input
                value={settings.idPrefix}
                onChange={(e) => setSettings((p) => ({ ...p, idPrefix: e.target.value.toUpperCase() }))}
                placeholder="XW-PASS"
              />
              <p className="text-[11px] text-muted-foreground">Default: XW-PASS</p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Number of Digits</Label>
              <Select
                value={String(settings.idDigits)}
                onValueChange={(v) => setSettings((p) => ({ ...p, idDigits: Number(v) }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="6">6 Digits</SelectItem>
                  <SelectItem value="8">8 Digits (Default)</SelectItem>
                  <SelectItem value="10">10 Digits</SelectItem>
                  <SelectItem value="12">12 Digits</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* KYC & Cloudflare R2 Rules */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#005445]" />
              KYC Verification &amp; Cloudflare R2 Storage
            </CardTitle>
            <CardDescription>
              Control document upload requirements, accepted ID types, and R2 bucket folder path.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between p-3 rounded-xl border border-border">
              <div>
                <p className="text-sm font-medium">Require Government ID Upload (R2)</p>
                <p className="text-xs text-muted-foreground">
                  Travellers must upload an ID image or PDF to Cloudflare R2 before KYC can be submitted.
                </p>
              </div>
              <Switch
                checked={settings.requireDocUpload}
                onCheckedChange={(v) => setSettings((p) => ({ ...p, requireDocUpload: v }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">R2 Bucket Folder Prefix</Label>
                <Input
                  value={settings.r2FolderPrefix}
                  onChange={(e) => setSettings((p) => ({ ...p, r2FolderPrefix: e.target.value }))}
                  placeholder="kyc"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Minimum Age (Years)</Label>
                <Input
                  type="number"
                  min={13}
                  max={99}
                  value={settings.minAge}
                  onChange={(e) => setSettings((p) => ({ ...p, minAge: Number(e.target.value) || 18 }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Pass Validity (Days)</Label>
                <Input
                  type="number"
                  min={0}
                  value={settings.validityDays}
                  onChange={(e) => setSettings((p) => ({ ...p, validityDays: Math.max(0, Number(e.target.value) || 0) }))}
                />
                <p className="text-[11px] text-muted-foreground">0 = Lifetime validity</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium">Accepted Government ID Documents</Label>
              <div className="grid grid-cols-2 gap-3">
                {DOC_TYPE_OPTIONS.map((doc) => (
                  <div key={doc.key} className="flex items-center justify-between p-2.5 rounded-lg border border-border">
                    <span className="text-xs font-medium">{doc.label}</span>
                    <Switch
                      checked={settings.allowedDocTypes.includes(doc.key)}
                      onCheckedChange={(checked) => toggleDocType(doc.key, checked)}
                    />
                  </div>
                ))}
              </div>
            </div>

            <Button type="submit" className="bg-[#005445] hover:bg-[#005445]/90 text-white">
              <Save className="h-4 w-4 mr-2" /> Save Wing Pass Settings
            </Button>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
