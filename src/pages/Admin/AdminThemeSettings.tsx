import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useTheme } from '@/components/ThemeProvider';
import {
  applyThemeConfigToDocument,
  DARK_THEME_TEMPLATES,
  DEFAULT_THEME_CONFIG,
  fetchThemeConfig,
  LIGHT_THEME_TEMPLATES,
  saveThemeConfig,
  THEME_FONT_OPTIONS,
  THEME_PRESETS,
  type ThemeConfig,
  type ThemePaletteColors,
} from '@/lib/themeConfig';
import {
  AlertCircle,
  Check,
  Eye,
  Moon,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Type,
} from 'lucide-react';

const COLOR_TOKENS: {
  key: keyof ThemePaletteColors;
  label: string;
  description: string;
}[] = [
  { key: 'background', label: 'Page Background', description: 'Main canvas background color' },
  { key: 'foreground', label: 'Primary Text', description: 'Default body copy color' },
  { key: 'card', label: 'Card Surface', description: 'Elevated containers & panels' },
  { key: 'cardForeground', label: 'Card Text', description: 'Text inside cards & modals' },
  { key: 'primary', label: 'Primary Brand', description: 'Primary buttons & active states' },
  { key: 'primaryForeground', label: 'Primary Button Text', description: 'Text on primary buttons' },
  { key: 'secondary', label: 'Secondary Surface', description: 'Subtle pills & secondary buttons' },
  { key: 'muted', label: 'Muted Surface', description: 'Subtle backgrounds & dividers' },
  { key: 'accent', label: 'Accent Highlight', description: 'Badges, highlights & hover states' },
  { key: 'border', label: 'Border & Divider', description: 'Card outlines and input borders' },
  { key: 'primaryText', label: 'Brand Text Accent', description: 'Highlighted brand links & headings' },
];

const RADIUS_OPTIONS = [
  { label: 'Sharp (0.25rem)', value: '0.25' },
  { label: 'Compact (0.5rem)', value: '0.5' },
  { label: 'Balanced (0.75rem)', value: '0.75' },
  { label: 'Rounded (1rem)', value: '1' },
  { label: 'Pill Soft (1.25rem)', value: '1.25' },
];

export default function AdminThemeSettings() {
  const { toast } = useToast();
  const { theme, setTheme, setThemeConfig } = useTheme();

  const [config, setConfig] = useState<ThemeConfig>(DEFAULT_THEME_CONFIG);
  const [editingMode, setEditingMode] = useState<'light' | 'dark'>(theme);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [columnMissing, setColumnMissing] = useState(false);

  useEffect(() => {
    let active = true;
    fetchThemeConfig()
      .then(({ config: loaded, columnMissing: missing }) => {
        if (!active) return;
        setConfig(loaded);
        setColumnMissing(missing);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activePalette = editingMode === 'dark' ? config.dark : config.light;

  const updateColor = (mode: 'light' | 'dark', key: keyof ThemePaletteColors, value: string) => {
    setConfig((prev) => ({
      ...prev,
      [mode]: {
        ...prev[mode],
        [key]: value,
      },
    }));
  };

  const handleApplyPreset = (presetName: string) => {
    const preset = THEME_PRESETS.find((p) => p.name === presetName);
    if (!preset) return;
    const next: ThemeConfig = {
      ...config,
      light: { ...preset.light },
      dark: { ...preset.dark },
    };
    setConfig(next);
    applyThemeConfigToDocument(next, editingMode);
    toast({
      title: `Preset "${preset.name}" applied`,
      description: 'Both Light & Dark palettes updated live. Click Save Theme to publish.',
    });
  };

  const handleApplyModeTemplate = (mode: 'light' | 'dark', templateName: string) => {
    const templates = mode === 'dark' ? DARK_THEME_TEMPLATES : LIGHT_THEME_TEMPLATES;
    const template = templates.find((t) => t.name === templateName);
    if (!template) return;
    const next: ThemeConfig = {
      ...config,
      [mode]: { ...template.colors },
    };
    setConfig(next);
    setEditingMode(mode);
    setTheme(mode);
    applyThemeConfigToDocument(next, mode);
    toast({
      title: `${mode === 'dark' ? 'Dark' : 'Light'} template "${template.name}" applied`,
      description: 'Preview updated live. Click Save Theme to publish.',
    });
  };

  const handleReset = () => {
    setConfig(DEFAULT_THEME_CONFIG);
    applyThemeConfigToDocument(DEFAULT_THEME_CONFIG, editingMode);
    toast({
      title: 'Reset to defaults',
      description: 'Default light and dark palettes restored. Click Save Theme to publish.',
    });
  };

  const handlePreviewModeSwitch = (mode: 'light' | 'dark') => {
    setEditingMode(mode);
    setTheme(mode);
    applyThemeConfigToDocument(config, mode);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await saveThemeConfig(config);
      setThemeConfig(config);
      const effectiveMode = config.allowUserToggle ? editingMode : config.defaultMode;
      if (!config.allowUserToggle) {
        setEditingMode(config.defaultMode);
      }
      applyThemeConfigToDocument(config, effectiveMode);
      setColumnMissing(result.columnMissing);

      if (result.savedToDb) {
        toast({
          title: 'Theme saved & published',
          description: 'Light/dark colors and typography are now live across the platform.',
        });
      } else {
        toast({
          title: 'Saved locally (DB migration pending)',
          description: 'Applied to this browser. Run the SQL migration to persist across all visitors.',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Failed to save theme',
        description: error instanceof Error ? error.message : 'Unexpected error saving theme settings.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 rounded bg-muted animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-96 rounded-xl bg-muted animate-pulse" />
          <div className="h-96 rounded-xl bg-muted animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Palette className="h-6 w-6 text-[#005445]" />
            Theme &amp; Appearance
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Configure Light &amp; Dark mode color palettes, typography, border radius, and visitor defaults.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleReset} disabled={saving}>
            <RotateCcw className="h-4 w-4 mr-1.5" />
            Reset Defaults
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving}
            className="bg-[#005445] hover:bg-[#005445]/90 text-white"
          >
            <Save className="h-4 w-4 mr-1.5" />
            {saving ? 'Saving...' : 'Save Theme'}
          </Button>
        </div>
      </div>

      {columnMissing && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Database column missing</AlertTitle>
          <AlertDescription>
            <code>platform_settings.theme_settings</code> does not exist yet. Run{' '}
            <code>supabase/migrations/20261205000001_theme_settings.sql</code> in the Supabase SQL Editor to persist
            theme changes for all visitors. Changes are currently cached in your browser.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Left 2 Columns: Controls */}
        <div className="xl:col-span-2 space-y-6">
          {/* Mode & Visitor Behavior */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Sun className="h-4 w-4 text-amber-500" />
                Mode &amp; Visitor Defaults
              </CardTitle>
              <CardDescription>
                Choose the default theme visitors see on first load and whether they can switch modes.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label>Default Visitor Mode</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={config.defaultMode === 'light' ? 'default' : 'outline'}
                    className={
                      config.defaultMode === 'light'
                        ? 'bg-[#005445] hover:bg-[#005445]/90 text-white'
                        : ''
                    }
                    onClick={() => setConfig((prev) => ({ ...prev, defaultMode: 'light' }))}
                  >
                    <Sun className="h-4 w-4 mr-1.5" />
                    Light Mode
                  </Button>
                  <Button
                    type="button"
                    variant={config.defaultMode === 'dark' ? 'default' : 'outline'}
                    className={
                      config.defaultMode === 'dark'
                        ? 'bg-[#005445] hover:bg-[#005445]/90 text-white'
                        : ''
                    }
                    onClick={() => setConfig((prev) => ({ ...prev, defaultMode: 'dark' }))}
                  >
                    <Moon className="h-4 w-4 mr-1.5" />
                    Dark Mode
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border p-3.5">
                <div className="space-y-0.5 pr-3">
                  <Label htmlFor="allow-visitor-toggle" className="text-sm font-medium">
                    Allow Visitor Theme Toggle
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    When disabled, all visitors are locked to the Default Visitor Mode.
                  </p>
                </div>
                <Switch
                  id="allow-visitor-toggle"
                  checked={config.allowUserToggle}
                  onCheckedChange={(checked) =>
                    setConfig((prev) => ({ ...prev, allowUserToggle: checked }))
                  }
                />
              </div>
            </CardContent>
          </Card>

          {/* One-Click Presets */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#005445]" />
                Curated Theme Presets
              </CardTitle>
              <CardDescription>
                Apply a coordinated Light + Dark color palette in one click, then fine-tune individual tokens below.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {THEME_PRESETS.map((preset) => {
                const isSelected =
                  preset.light.primary.toLowerCase() === config.light.primary.toLowerCase() &&
                  preset.dark.background.toLowerCase() === config.dark.background.toLowerCase();
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleApplyPreset(preset.name)}
                    className={`flex items-center justify-between rounded-lg border p-3 text-left transition hover:border-[#005445] ${
                      isSelected ? 'border-[#005445] ring-1 ring-[#005445]' : ''
                    }`}
                  >
                    <div>
                      <div className="text-sm font-medium flex items-center gap-1.5">
                        {preset.name}
                        {isSelected && <Check className="h-3.5 w-3.5 text-[#005445]" />}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                        {preset.description}
                      </p>
                      <div className="flex items-center gap-1.5 mt-2">
                        <span
                          className="h-4 w-4 rounded-full border"
                          style={{ backgroundColor: preset.light.background }}
                          title="Light Background"
                        />
                        <span
                          className="h-4 w-4 rounded-full border"
                          style={{ backgroundColor: preset.light.primary }}
                          title="Light Primary"
                        />
                        <span
                          className="h-4 w-4 rounded-full border"
                          style={{ backgroundColor: preset.dark.background }}
                          title="Dark Background"
                        />
                        <span
                          className="h-4 w-4 rounded-full border"
                          style={{ backgroundColor: preset.dark.primary }}
                          title="Dark Primary"
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Typography & Radius */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Type className="h-4 w-4 text-[#005445]" />
                Typography &amp; Surface Radius
              </CardTitle>
              <CardDescription>
                Configure global body font, heading font, and component corner roundness.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Body Font Family</Label>
                <Select
                  value={config.fontFamily}
                  onValueChange={(value) => setConfig((prev) => ({ ...prev, fontFamily: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select body font" />
                  </SelectTrigger>
                  <SelectContent>
                    {THEME_FONT_OPTIONS.map((font) => (
                      <SelectItem key={font.value} value={font.value}>
                        {font.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Heading Font Family</Label>
                <Select
                  value={config.headingFontFamily}
                  onValueChange={(value) =>
                    setConfig((prev) => ({ ...prev, headingFontFamily: value }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select heading font" />
                  </SelectTrigger>
                  <SelectContent>
                    {THEME_FONT_OPTIONS.map((font) => (
                      <SelectItem key={font.value} value={font.value}>
                        {font.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Border Radius</Label>
                <Select
                  value={String(config.borderRadiusRem)}
                  onValueChange={(value) =>
                    setConfig((prev) => ({ ...prev, borderRadiusRem: Number(value) }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select radius" />
                  </SelectTrigger>
                  <SelectContent>
                    {RADIUS_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Light & Dark Palette Tokens */}
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Color Palette Tokens</CardTitle>
                  <CardDescription>
                    Customize every surface, text, brand, and border color independently for Light and Dark modes.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={editingMode === 'light' ? 'default' : 'outline'}
                    className={
                      editingMode === 'light'
                        ? 'bg-[#005445] hover:bg-[#005445]/90 text-white'
                        : ''
                    }
                    onClick={() => handlePreviewModeSwitch('light')}
                  >
                    <Sun className="h-3.5 w-3.5 mr-1" />
                    Preview Light
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={editingMode === 'dark' ? 'default' : 'outline'}
                    className={
                      editingMode === 'dark'
                        ? 'bg-[#005445] hover:bg-[#005445]/90 text-white'
                        : ''
                    }
                    onClick={() => handlePreviewModeSwitch('dark')}
                  >
                    <Moon className="h-3.5 w-3.5 mr-1" />
                    Preview Dark
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Tabs
                value={editingMode}
                onValueChange={(val) => handlePreviewModeSwitch(val as 'light' | 'dark')}
              >
                <TabsList className="grid w-full grid-cols-2 mb-4">
                  <TabsTrigger value="light" className="flex items-center gap-1.5">
                    <Sun className="h-4 w-4" />
                    Light Mode Colors
                  </TabsTrigger>
                  <TabsTrigger value="dark" className="flex items-center gap-1.5">
                    <Moon className="h-4 w-4" />
                    Dark Mode Colors
                  </TabsTrigger>
                </TabsList>

                {(['light', 'dark'] as const).map((mode) => {
                  const modeTemplates = mode === 'dark' ? DARK_THEME_TEMPLATES : LIGHT_THEME_TEMPLATES;
                  return (
                  <TabsContent key={mode} value={mode} className="mt-0 space-y-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {mode === 'dark' ? 'Dark Mode' : 'Light Mode'} Pre-Configured Templates
                        </Label>
                        <span className="text-[11px] text-muted-foreground">
                          Click a template to apply immediately
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {modeTemplates.map((tpl) => {
                          const isTplActive =
                            tpl.colors.background.toLowerCase() === config[mode].background.toLowerCase() &&
                            tpl.colors.primary.toLowerCase() === config[mode].primary.toLowerCase();
                          return (
                            <button
                              key={tpl.name}
                              type="button"
                              onClick={() => handleApplyModeTemplate(mode, tpl.name)}
                              className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left transition hover:border-[#005445] ${
                                isTplActive ? 'border-[#005445] ring-1 ring-[#005445] bg-[#005445]/5' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold flex items-center gap-1 truncate">
                                  <span className="truncate">{tpl.name}</span>
                                  {isTplActive && <Check className="h-3 w-3 text-[#005445] shrink-0" />}
                                </div>
                                <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                                  {tpl.description}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                                <span
                                  className="h-3.5 w-3.5 rounded-full border"
                                  style={{ backgroundColor: tpl.colors.background }}
                                  title="Background"
                                />
                                <span
                                  className="h-3.5 w-3.5 rounded-full border"
                                  style={{ backgroundColor: tpl.colors.primary }}
                                  title="Primary"
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {COLOR_TOKENS.map((token) => {
                        const hexVal = config[mode][token.key];
                        return (
                          <div
                            key={token.key}
                            className="flex items-center justify-between gap-3 rounded-lg border p-3"
                          >
                            <div className="min-w-0">
                              <Label className="text-sm font-medium block">{token.label}</Label>
                              <p className="text-xs text-muted-foreground truncate">
                                {token.description}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="color"
                                value={hexVal}
                                onChange={(e) => updateColor(mode, token.key, e.target.value)}
                                className="h-9 w-10 cursor-pointer rounded border bg-transparent p-0.5"
                                aria-label={`${mode} ${token.label} color picker`}
                              />
                              <Input
                                value={hexVal}
                                onChange={(e) => updateColor(mode, token.key, e.target.value)}
                                className="w-24 font-mono text-xs uppercase"
                                maxLength={7}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </TabsContent>
                  );
                })}
              </Tabs>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Live Preview Card */}
        <div className="xl:sticky xl:top-6 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Eye className="h-4 w-4 text-[#005445]" />
                  Live Theme Preview
                </CardTitle>
                <Badge variant="outline" className="capitalize">
                  {editingMode} Mode
                </Badge>
              </div>
              <CardDescription>
                Real-time preview of typography, surfaces, and contrast.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div
                className="p-5 border transition-colors"
                style={{
                  backgroundColor: activePalette.background,
                  color: activePalette.foreground,
                  borderColor: activePalette.border,
                  borderRadius: `${config.borderRadiusRem}rem`,
                  fontFamily: config.fontFamily,
                }}
              >
                <div className="flex items-center justify-between mb-4">
                  <span
                    className="text-xs font-semibold px-2.5 py-1"
                    style={{
                      backgroundColor: activePalette.secondary,
                      color: activePalette.foreground,
                      borderRadius: `${config.borderRadiusRem}rem`,
                    }}
                  >
                    Xplorwing Preview
                  </span>
                  <span
                    className="text-xs font-medium"
                    style={{ color: activePalette.primaryText }}
                  >
                    Verified Route
                  </span>
                </div>

                <h3
                  className="text-lg font-bold mb-1.5"
                  style={{ fontFamily: config.headingFontFamily }}
                >
                  Outstation &amp; Startup Travel
                </h3>
                <p
                  className="text-xs leading-relaxed mb-4 opacity-85"
                  style={{ color: activePalette.foreground }}
                >
                  Transparent pricing, reliable drivers, and priority support configured directly from
                  your admin theme studio.
                </p>

                <div
                  className="p-4 border mb-4"
                  style={{
                    backgroundColor: activePalette.card,
                    color: activePalette.cardForeground,
                    borderColor: activePalette.border,
                    borderRadius: `${config.borderRadiusRem}rem`,
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold">Sedan • Pune → Mumbai</span>
                    <span
                      className="text-sm font-bold"
                      style={{ color: activePalette.primaryText }}
                    >
                      ₹2,499
                    </span>
                  </div>
                  <div
                    className="text-xs p-2 mb-3"
                    style={{
                      backgroundColor: activePalette.muted,
                      borderRadius: `calc(${config.borderRadiusRem}rem * 0.6)`,
                    }}
                  >
                    Includes toll estimates &amp; 24/7 concierge
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="flex-1 py-2 px-3 text-xs font-semibold transition"
                      style={{
                        backgroundColor: activePalette.primary,
                        color: activePalette.primaryForeground,
                        borderRadius: `${config.borderRadiusRem}rem`,
                      }}
                    >
                      Book Now
                    </button>
                    <button
                      type="button"
                      className="py-2 px-3 text-xs font-medium border"
                      style={{
                        backgroundColor: activePalette.accent,
                        color: activePalette.foreground,
                        borderColor: activePalette.border,
                        borderRadius: `${config.borderRadiusRem}rem`,
                      }}
                    >
                      Details
                    </button>
                  </div>
                </div>

                <div className="text-[11px] opacity-75 flex items-center justify-between">
                  <span>Body: {config.fontFamily.split(',')[0].replace(/"/g, '')}</span>
                  <span>Radius: {config.borderRadiusRem}rem</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
