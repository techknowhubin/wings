import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  buildWhatsAppMessageForRoute,
  DEFAULT_WHATSAPP_BUTTON_CONFIG,
  fetchWhatsAppButtonSettings,
  matchesRoutePatterns,
  saveWhatsAppButtonConfig,
  type WhatsAppButtonConfig,
  type WhatsAppRouteRule,
} from "@/lib/whatsappMessages";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";

const MIGRATION_SQL = `ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS whatsapp_button_messages jsonb NOT NULL DEFAULT '{}'::jsonb;`;

export function WhatsAppMessagesSection() {
  const { toast } = useToast();
  const [config, setConfig] = useState<WhatsAppButtonConfig>(DEFAULT_WHATSAPP_BUTTON_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [columnMissing, setColumnMissing] = useState(false);
  const [testPath, setTestPath] = useState("/experiences/coorg-escape");

  const loadConfig = useCallback(async () => {
    setLoading(true);
    const res = await fetchWhatsAppButtonSettings();
    setConfig(res.config);
    setColumnMissing(res.columnMissing);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const updateRule = (index: number, patch: Partial<WhatsAppRouteRule>) => {
    setConfig((prev) => ({
      ...prev,
      rules: prev.rules.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    }));
  };

  const moveRule = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= config.rules.length) return;
    setConfig((prev) => {
      const next = [...prev.rules];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, rules: next };
    });
  };

  const removeRule = (index: number) => {
    setConfig((prev) => ({
      ...prev,
      rules: prev.rules.filter((_, i) => i !== index),
    }));
  };

  const addRule = () => {
    const id = `custom-${Date.now()}`;
    setConfig((prev) => ({
      ...prev,
      rules: [
        ...prev.rules,
        {
          id,
          label: "Custom Page Rule",
          pattern: "/custom-path",
          message: "Hi Xplorwing! I have a question about {{title}}.",
          enabled: true,
        },
      ],
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveWhatsAppButtonConfig(config);
      setColumnMissing(res.columnMissing);
      if (res.savedToDb) {
        toast({ title: "Saved", description: "Per-page WhatsApp messages updated." });
      } else {
        toast({
          title: "Saved locally (DB migration pending)",
          description: "Run the SQL snippet shown below in Supabase so all visitors receive these messages.",
        });
      }
    } catch (err: unknown) {
      toast({
        variant: "destructive",
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save WhatsApp messages.",
      });
    } finally {
      setSaving(false);
    }
  };

  const matchedPreviewRule = config.rules.find(
    (r) => r.enabled && matchesRoutePatterns(r.pattern, testPath || "/")
  );
  const previewMessage = buildWhatsAppMessageForRoute(
    config,
    testPath || "/",
    `https://xplorwing.com${testPath.startsWith("/") ? testPath : `/${testPath}`}`
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-[#005445]" />
          Floating WhatsApp Button Messages
        </CardTitle>
        <CardDescription className="text-xs">
          Customize the pre-filled WhatsApp message based on the page the visitor is on. First matching enabled rule wins.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {loading ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : (
          <>
            {columnMissing && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Database Column Pending</AlertTitle>
                <AlertDescription className="space-y-2 text-xs">
                  <p>
                    Run this SQL once in Supabase SQL Editor to persist per-page WhatsApp messages for all visitors:
                  </p>
                  <pre className="bg-muted text-foreground rounded-md p-2.5 overflow-x-auto font-mono text-[11px]">
                    {MIGRATION_SQL}
                  </pre>
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>Supported placeholders:</span>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {"{{title}}"}
              </Badge>
              <span>Page / package / listing title</span>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {"{{url}}"}
              </Badge>
              <span>Current page URL</span>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {"{{path}}"}
              </Badge>
              <span>Route path</span>
            </div>

            <div className="space-y-3 rounded-xl border border-border p-3.5 bg-muted/20">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label className="text-sm font-medium">Auto-append current page URL</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Adds &quot;Page: https://...&quot; at the bottom when {"{{url}}"} is not already in the message.
                  </p>
                </div>
                <Switch
                  checked={config.includePageUrl}
                  onCheckedChange={(checked) =>
                    setConfig((prev) => ({ ...prev, includePageUrl: checked }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Default Fallback Message</Label>
                <p className="text-[11px] text-muted-foreground">
                  Used on pages that do not match any rule below.
                </p>
                <Textarea
                  rows={2}
                  value={config.defaultMessage}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, defaultMessage: e.target.value }))
                  }
                  placeholder="Hi, I need help with my Xplorwing trip."
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">
                  Page-Specific Rules ({config.rules.length})
                </Label>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfig(DEFAULT_WHATSAPP_BUTTON_CONFIG)}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                    Reset Defaults
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={addRule}>
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Add Rule
                  </Button>
                </div>
              </div>

              <div className="space-y-3">
                {config.rules.map((rule, index) => (
                  <div
                    key={rule.id}
                    className={`rounded-xl border p-3.5 space-y-3 transition-opacity ${
                      rule.enabled ? "border-border bg-card" : "border-border/60 bg-muted/30 opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <Switch
                          checked={rule.enabled}
                          onCheckedChange={(checked) => updateRule(index, { enabled: checked })}
                        />
                        <Input
                          value={rule.label}
                          onChange={(e) => updateRule(index, { label: e.target.value })}
                          placeholder="Rule name (e.g. Experience Detail Pages)"
                          className="h-8 text-sm font-medium max-w-xs"
                        />
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={index === 0}
                          onClick={() => moveRule(index, -1)}
                          title="Move up (higher priority)"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={index === config.rules.length - 1}
                          onClick={() => moveRule(index, 1)}
                          title="Move down (lower priority)"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-red-600 hover:bg-red-50"
                          onClick={() => removeRule(index)}
                          title="Delete rule"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">
                          Route Patterns (comma-separated, supports :id and *)
                        </Label>
                        <Input
                          value={rule.pattern}
                          onChange={(e) => updateRule(index, { pattern: e.target.value })}
                          placeholder="/experiences/:id, /tour-packages/:id"
                          className="font-mono text-xs h-9"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">
                          Custom WhatsApp Message
                        </Label>
                        <Textarea
                          rows={2}
                          value={rule.message}
                          onChange={(e) => updateRule(index, { message: e.target.value })}
                          placeholder='Hi Xplorwing! I have a question about "{{title}}".'
                          className="text-xs min-h-[60px]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Route Preview Tester */}
            <div className="rounded-xl border border-dashed border-border p-3.5 space-y-2 bg-muted/15">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs font-semibold">Test Route Preview</Label>
                <Badge variant="outline" className="text-[11px]">
                  Matched: {matchedPreviewRule ? matchedPreviewRule.label : "Default Fallback"}
                </Badge>
              </div>
              <Input
                value={testPath}
                onChange={(e) => setTestPath(e.target.value)}
                placeholder="/ or /experiences/coorg-escape or /outstation-cabs-hyderabad"
                className="font-mono text-xs h-8"
              />
              <pre className="rounded-lg bg-background border border-border p-2.5 text-xs whitespace-pre-wrap font-sans text-foreground">
                {previewMessage}
              </pre>
            </div>

            <Button
              type="button"
              disabled={saving}
              className="bg-[#005445] text-white hover:bg-[#005445]/90"
              onClick={handleSave}
            >
              {saving ? (
                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save WhatsApp Messages
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
