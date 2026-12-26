import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, Download, Trash2, AlertTriangle, Cookie, MailCheck, ExternalLink } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useCookieConsent } from "@/contexts/CookieConsentContext";
import { eraseMyDpdpAccount, exportMyDpdpData, recordUserConsent } from "@/lib/dpdp";

export function DpdpDataRightsCard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { consent, updateConsent } = useCookieConsent();

  const [exporting, setExporting] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    const res = await exportMyDpdpData();
    setExporting(false);
    if (res.ok) {
      toast({
        title: "Data Exported",
        description: "Your DPDP personal data summary has been downloaded as JSON.",
      });
    } else {
      toast({
        variant: "destructive",
        title: "Export Failed",
        description: res.error || "Could not export your data.",
      });
    }
  };

  const handleMarketingToggle = async (checked: boolean) => {
    if (!user) return;
    setMarketingOptIn(checked);
    setSavingConsent(true);
    await recordUserConsent({
      userId: user.id,
      purpose: "marketing_newsletter",
      granted: checked,
      source: "profile_settings",
    });
    setSavingConsent(false);
    toast({
      title: checked ? "Marketing Consent Granted" : "Marketing Consent Withdrawn",
      description: checked
        ? "You opted in to receive travel updates and offers."
        : "Your consent for promotional emails has been withdrawn.",
    });
  };

  const handleAnalyticsToggle = async (checked: boolean) => {
    updateConsent({ analytics: checked });
    if (user) {
      await recordUserConsent({
        userId: user.id,
        purpose: "analytics_cookies",
        granted: checked,
        source: "profile_settings",
      });
    }
    toast({
      title: checked ? "Analytics Cookies Enabled" : "Analytics Consent Withdrawn",
      description: "Your cookie preference has been updated.",
    });
  };

  const handleDeleteAccount = async () => {
    if (confirmText.trim().toUpperCase() !== "DELETE") return;
    setDeleting(true);
    const res = await eraseMyDpdpAccount();
    setDeleting(false);
    if (res.ok) {
      setDeleteDialogOpen(false);
      toast({
        title: "Account & Personal Data Erased",
        description: "Your personal data has been erased/anonymized under the DPDP Act, 2023.",
      });
      navigate("/", { replace: true });
    } else {
      toast({
        variant: "destructive",
        title: "Deletion Failed",
        description: res.error || "Could not complete account deletion.",
      });
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            Privacy &amp; DPDP Data Rights
          </CardTitle>
          <CardDescription>
            Manage your rights under India&apos;s Digital Personal Data Protection (DPDP) Act, 2023.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Consent Withdrawal Toggles */}
          <div className="space-y-3 rounded-xl border border-border p-4 bg-muted/20">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Manage &amp; Withdraw Consent (Section 6)
            </p>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <MailCheck className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">Promotional &amp; Newsletter Emails</p>
                  <p className="text-xs text-muted-foreground">
                    Optional updates and offers. Withdraw anytime without affecting bookings.
                  </p>
                </div>
              </div>
              <Switch
                checked={marketingOptIn}
                disabled={savingConsent}
                onCheckedChange={handleMarketingToggle}
              />
            </div>
            <div className="flex items-center justify-between gap-4 pt-2 border-t border-border/60">
              <div className="flex items-start gap-2.5">
                <Cookie className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">Analytics Cookies</p>
                  <p className="text-xs text-muted-foreground">
                    Helps us improve performance. Essential cookies remain active for login/security.
                  </p>
                </div>
              </div>
              <Switch
                checked={Boolean(consent?.analytics)}
                onCheckedChange={handleAnalyticsToggle}
              />
            </div>
          </div>

          {/* Right to Access (Download Data) & Grievance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-border p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Download My Data</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Export a copy of your profile, consent history, bookings, and third-party processors (Section 11).
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExport}
                disabled={exporting}
                className="w-full"
              >
                <Download className="h-4 w-4 mr-2" />
                {exporting ? "Preparing JSON…" : "Download My Data"}
              </Button>
            </div>

            <div className="rounded-xl border border-border p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Grievance Redressal</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Submit a privacy concern or escalate to our Grievance Officer (Section 13).
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" asChild className="w-full">
                <Link to="/privacy#grievance">
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Open Grievance Form
                </Link>
              </Button>
            </div>
          </div>

          {/* Right to Erasure (Single-User Delete) */}
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-destructive flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Delete Account &amp; Erase Personal Data (Section 12)
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Permanently erases/anonymizes only your own personal data and removes your login. Statutory GST/tax records are retained for 7 years without your PII.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                setConfirmText("");
                setDeleteDialogOpen(true);
              }}
              className="shrink-0"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete Account
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Confirm Account Deletion
            </DialogTitle>
            <DialogDescription className="space-y-2 pt-2">
              <span className="block">
                This will permanently erase/anonymize your personal profile, phone mapping, and consent records, and delete your Xplorwing login.
              </span>
              <span className="block text-xs">
                Type <strong>DELETE</strong> below to confirm. This action cannot be undone.
              </span>
            </DialogDescription>
          </DialogHeader>
          <Input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Type DELETE to confirm"
            autoComplete="off"
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteDialogOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting || confirmText.trim().toUpperCase() !== "DELETE"}
              onClick={handleDeleteAccount}
            >
              {deleting ? "Deleting…" : "Permanently Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
