import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, AlertCircle, Eye, Copy, Save, Send, Loader2, ArrowLeft, FileUp, FileDown } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { exportPackageAsDoc, exportPackageAsPdf } from "@/lib/package-export";
import { PackageFormState, createInitialPackageFormState } from "./PackageFormTypes";
import { ImportPackageModal } from "./ImportPackageModal";
import {
  duplicatePackage,
  getPublishChecklist,
  loadPackageFormState,
  savePackageFormState,
} from "./packagePersistence";
import { BasicsTab, MediaTab, OverviewTab, ItineraryTab, InclusionsTab } from "./PackageFormTabsA";
import {
  PricingVariantsTab,
  DeparturesTab,
  CustomPackageTab,
  LogisticsTab,
  PoliciesTab,
  SeoTab,
} from "./PackageFormTabsB";

interface PackageFormEditorProps {
  packageId?: string;
}

const TABS = [
  { id: "basics", label: "1. Basics" },
  { id: "media", label: "2. Media" },
  { id: "overview", label: "3. Overview" },
  { id: "itinerary", label: "4. Itinerary" },
  { id: "inclusions", label: "5. Inclusions" },
  { id: "pricing", label: "6. Pricing" },
  { id: "departures", label: "7. Departures" },
  { id: "custom", label: "8. Custom Cab" },
  { id: "logistics", label: "9. Logistics" },
  { id: "policies", label: "10. Policies" },
  { id: "seo", label: "11. SEO" },
];

export default function PackageFormEditor({ packageId: initialPackageId }: PackageFormEditorProps) {
  const navigate = useNavigate();
  const [packageId, setPackageId] = useState<string | null>(initialPackageId || null);
  const [state, setState] = useState<PackageFormState>(() => createInitialPackageFormState());
  const [loading, setLoading] = useState(Boolean(initialPackageId));
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [activeTab, setActiveTab] = useState("basics");
  const [importOpen, setImportOpen] = useState(false);
  const [lastSavedText, setLastSavedText] = useState<string>("");
  const isDirty = useRef(false);
  const autosaveKey = `xplorwing_pkg_draft_${packageId || "new"}`;

  // Load existing package or restore local draft
  useEffect(() => {
    if (initialPackageId) {
      setLoading(true);
      loadPackageFormState(initialPackageId)
        .then((loaded) => {
          setState(loaded);
          setPackageId(initialPackageId);
        })
        .catch((err) => {
          toast.error("Failed to load package: " + err.message);
        })
        .finally(() => setLoading(false));
    } else {
      const cached = localStorage.getItem(autosaveKey);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (parsed?.name || parsed?.destination) {
            setState((prev) => ({ ...prev, ...parsed }));
            setLastSavedText("Restored unsaved local draft");
          }
        } catch {
          /* ignore */
        }
      }
    }
  }, [initialPackageId]);

  // Track changes & debounced autosave (localStorage + DB draft when editing)
  const setStateWithDirty: React.Dispatch<React.SetStateAction<PackageFormState>> = (updater) => {
    isDirty.current = true;
    setState(updater);
  };

  useEffect(() => {
    if (loading || !isDirty.current) return;
    const timer = setTimeout(async () => {
      try {
        localStorage.setItem(autosaveKey, JSON.stringify(state));
        if (packageId && state.status === "draft") {
          const { data: userData } = await supabase.auth.getUser();
          if (userData.user) {
            await savePackageFormState(packageId, state, userData.user.id, "draft");
            setLastSavedText(`Autosaved draft at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
            isDirty.current = false;
            return;
          }
        }
        setLastSavedText(`Draft cached locally (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`);
      } catch {
        /* ignore autosave errors silently */
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [state, packageId, loading]);

  const checklist = useMemo(() => getPublishChecklist(state), [state]);
  const allChecksPassed = checklist.every((c) => c.passed);

  const handleSave = async (targetStatus?: "draft" | "published" | "archived") => {
    if (!state.name.trim()) {
      toast.error("Package Title is required");
      setActiveTab("basics");
      return;
    }

    if (targetStatus === "published" && !allChecksPassed) {
      const missing = checklist.filter((c) => !c.passed).map((c) => c.label).join(", ");
      toast.error(`Cannot publish yet. Missing: ${missing}`);
      return;
    }

    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Not authenticated");

      const savedId = await savePackageFormState(packageId, state, userData.user.id, targetStatus);
      localStorage.removeItem(autosaveKey);
      isDirty.current = false;

      if (targetStatus) {
        setState((p) => ({ ...p, status: targetStatus }));
      }
      setLastSavedText(`Saved at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);

      toast.success(
        targetStatus === "published"
          ? "Package published successfully!"
          : targetStatus === "draft"
            ? "Saved as draft"
            : "Package saved"
      );

      if (!packageId && savedId) {
        setPackageId(savedId);
        navigate(`/admin/experiences/edit/${savedId}`, { replace: true });
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to save package");
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!packageId) return;
    setDuplicating(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Not authenticated");
      const newId = await duplicatePackage(packageId, userData.user.id);
      toast.success("Package duplicated as draft");
      navigate(`/admin/experiences/edit/${newId}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to duplicate");
    } finally {
      setDuplicating(false);
    }
  };

  const handleApplyImport = (patch: Partial<PackageFormState>, mode: "replace" | "merge") => {
    setStateWithDirty((prev) => {
      if (mode === "replace") {
        return { ...prev, ...patch };
      }
      const next = { ...prev };
      (Object.keys(patch) as (keyof PackageFormState)[]).forEach((k) => {
        const curVal = prev[k];
        const newVal = patch[k];
        const isEmpty =
          curVal === "" ||
          curVal === null ||
          curVal === undefined ||
          (Array.isArray(curVal) && curVal.length === 0);
        if (isEmpty && newVal !== undefined) {
          (next as any)[k] = newVal;
        }
      });
      return next;
    });
    toast.success("Imported package details into form!");
  };

  const handlePreview = async () => {
    // Save current changes as draft if not saved yet so preview reflects latest state
    if (!packageId) {
      toast.info("Saving draft first so preview loads...");
      await handleSave("draft");
      return;
    }
    window.open(`/experiences/${state.slug || packageId}?preview=1`, "_blank");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-[#005445]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Top Sticky Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card border rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Button type="button" variant="ghost" size="icon" onClick={() => navigate("/admin/experiences")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight">
                {packageId ? state.name || "Edit Experience" : "Create New Experience"}
              </h1>
              <Badge
                variant="outline"
                className={
                  state.status === "published"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                    : state.status === "archived"
                      ? "bg-amber-100 text-amber-800 border-amber-300"
                      : "bg-gray-100 text-gray-800"
                }
              >
                {state.status.toUpperCase()}
              </Badge>
            </div>
            {lastSavedText && <p className="text-xs text-muted-foreground mt-0.5">{lastSavedText}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <FileUp className="h-3.5 w-3.5 mr-1.5" />
            Import Doc / PDF
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              exportPackageAsDoc(state);
              toast.success("Exported as .doc");
            }}
          >
            <FileDown className="h-3.5 w-3.5 mr-1.5" />
            Export Doc
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              exportPackageAsPdf(state);
              toast.success("Exported as .pdf");
            }}
          >
            <FileDown className="h-3.5 w-3.5 mr-1.5" />
            Export PDF
          </Button>
          {packageId && (
            <Button type="button" variant="outline" size="sm" onClick={handleDuplicate} disabled={duplicating}>
              {duplicating ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Copy className="h-3.5 w-3.5 mr-1.5" />}
              Duplicate
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={handlePreview}>
            <Eye className="h-3.5 w-3.5 mr-1.5" />
            Preview
          </Button>
          {state.status === "published" ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSave("draft")}
                disabled={saving}
              >
                Unpublish
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 font-semibold"
                onClick={() => handleSave("published")}
                disabled={saving}
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1.5" />}
                Update Experience
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => handleSave("draft")} disabled={saving}>
                {saving ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1.5" />}
                Save Draft
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 font-semibold"
                onClick={() => handleSave("published")}
                disabled={saving}
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                Publish Experience
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Validation Checklist before Publish */}
      <Card className="border-dashed bg-muted/20">
        <CardContent className="py-3 px-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="font-semibold text-foreground">Publish Checklist:</span>
          {checklist.map((item) => (
            <span
              key={item.key}
              className={`inline-flex items-center gap-1.5 ${item.passed ? "text-emerald-700" : "text-muted-foreground"}`}
            >
              {item.passed ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
              )}
              {item.label}
            </span>
          ))}
        </CardContent>
      </Card>

      {/* 11-Tab Editor */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto flex-nowrap gap-1 bg-muted/60 p-1 rounded-xl">
            {TABS.map((t) => (
              <TabsTrigger
                key={t.id}
                value={t.id}
                className="text-xs px-3 py-1.5 rounded-lg whitespace-nowrap data-[state=active]:bg-[#005445] data-[state=active]:text-[#E5F76D]"
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="basics"><BasicsTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="media"><MediaTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="overview"><OverviewTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="itinerary"><ItineraryTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="inclusions"><InclusionsTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="pricing"><PricingVariantsTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="departures"><DeparturesTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="custom"><CustomPackageTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="logistics"><LogisticsTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="policies"><PoliciesTab state={state} setState={setStateWithDirty} /></TabsContent>
        <TabsContent value="seo"><SeoTab state={state} setState={setStateWithDirty} /></TabsContent>
      </Tabs>

      <ImportPackageModal
        open={importOpen}
        onOpenChange={setImportOpen}
        onApply={handleApplyImport}
      />
    </div>
  );
}
