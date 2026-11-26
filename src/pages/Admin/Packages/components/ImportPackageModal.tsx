import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, FileUp, Loader2, CheckCircle2, FileText } from "lucide-react";
import { toast } from "sonner";
import {
  downloadPackageTemplateDoc,
  downloadPackageTemplatePdf,
  extractTextFromFile,
  parsePackageDocument,
  ParsedPackageResult,
} from "./packageDocumentImporter";
import { PackageFormState } from "./PackageFormTypes";

interface ImportPackageModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (patch: Partial<PackageFormState>, mode: "replace" | "merge") => void;
}

export function ImportPackageModal({ open, onOpenChange, onApply }: ImportPackageModalProps) {
  const [parsing, setParsing] = useState(false);
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedPackageResult | null>(null);
  const [applyMode, setApplyMode] = useState<"replace" | "merge">("replace");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setFileName(file.name);
    setParsed(null);
    try {
      const text = await extractTextFromFile(file);
      if (!text.trim()) {
        throw new Error("Could not extract readable text from this file. Please try .docx or a text-based .pdf.");
      }
      const result = parsePackageDocument(text);
      setParsed(result);
      toast.success("Document parsed! Review the summary below before importing.");
    } catch (err: any) {
      toast.error(err.message || "Failed to parse document");
    } finally {
      setParsing(false);
      e.target.value = "";
    }
  };

  const handleApply = () => {
    if (!parsed) return;
    onApply(parsed.patch, applyMode);
    onOpenChange(false);
    setParsed(null);
    setFileName("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import Package from Doc / PDF</DialogTitle>
          <DialogDescription>
            Upload a `.docx`, `.doc`, or `.pdf` file to auto-fill package details using our rule-based parser, or download the predefined template first.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Download Predefined Template */}
          <div className="rounded-xl border bg-muted/30 p-3.5 space-y-2">
            <p className="text-xs font-semibold text-foreground">Need the structured format? Download a predefined template:</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={downloadPackageTemplateDoc} className="h-8 text-xs">
                <Download className="h-3.5 w-3.5 mr-1.5" /> Word Template (.doc)
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={downloadPackageTemplatePdf} className="h-8 text-xs">
                <Download className="h-3.5 w-3.5 mr-1.5" /> PDF Template (.pdf)
              </Button>
            </div>
          </div>

          {/* File Upload */}
          <label className="flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-6 cursor-pointer hover:border-[#0d2318]/50 hover:bg-muted/20 transition-colors">
            {parsing ? (
              <Loader2 className="h-7 w-7 animate-spin text-[#0d2318] mb-2" />
            ) : (
              <FileUp className="h-7 w-7 text-[#0d2318] mb-2" />
            )}
            <span className="text-sm font-medium text-foreground">
              {parsing ? "Extracting package details..." : fileName || "Click to upload .docx, .doc, or .pdf"}
            </span>
            <span className="text-xs text-muted-foreground mt-1">No AI — deterministic section & regex parsing</span>
            <input
              type="file"
              accept=".docx,.doc,.pdf,.txt"
              className="hidden"
              onChange={handleFileChange}
              disabled={parsing}
            />
          </label>

          {/* Parsed Preview */}
          {parsed && (
            <div className="rounded-xl border bg-emerald-50/50 border-emerald-200 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> Extracted Details Preview
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-foreground">
                <div><span className="text-muted-foreground">Title:</span> <strong>{parsed.summary.title || "—"}</strong></div>
                <div><span className="text-muted-foreground">Destination:</span> <strong>{parsed.summary.destination || "—"}</strong></div>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <Badge variant="outline"><FileText className="h-3 w-3 mr-1" /> {parsed.summary.daysCount} Days</Badge>
                <Badge variant="outline">{parsed.summary.highlightsCount} Highlights</Badge>
                <Badge variant="outline">{parsed.summary.inclusionsCount} Inclusions</Badge>
                <Badge variant="outline">{parsed.summary.exclusionsCount} Exclusions</Badge>
                <Badge variant="outline">{parsed.summary.pickupsCount} Pickups/Drops</Badge>
                <Badge variant="outline">{parsed.summary.carryCount} Carry Items</Badge>
                <Badge variant="outline">{parsed.summary.faqsCount} FAQs</Badge>
                <Badge variant="outline">{parsed.summary.variantsCount} Variants</Badge>
              </div>

              <div className="flex items-center gap-4 pt-1 border-t border-emerald-200/70">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={applyMode === "replace"}
                    onChange={() => setApplyMode("replace")}
                  />
                  <span>Overwrite matching sections</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={applyMode === "merge"}
                    onChange={() => setApplyMode("merge")}
                  />
                  <span>Fill empty fields only</span>
                </label>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!parsed || parsing}
            onClick={handleApply}
            className="bg-[#0d2318] text-[#E5F76D] hover:bg-[#0d2318]/90 font-semibold"
          >
            Apply to Package Form
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
