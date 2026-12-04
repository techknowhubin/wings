import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, Check, X } from 'lucide-react';
import { useCity, City, ServiceCityOption } from '@/contexts/CityContext';
import { useRole, isNonTravelerRole } from '@/hooks/useRole';
import { supabase } from '@/integrations/supabase/client';
import {
  CITY_PICKER_CONFIG_UPDATED_EVENT,
  fetchCityPickerConfig,
  getCachedCityPickerConfig,
  normalizeCityPickerConfig,
  resolveCityImage,
  type CityPickerConfig,
} from '@/lib/cityPickerConfig';

const SIZE_CLASSES: Record<CityPickerConfig['size'], string> = {
  compact: 'max-w-[300px] sm:max-w-[330px] p-3.5 sm:p-4',
  medium: 'max-w-[340px] sm:max-w-[400px] p-4 sm:p-5',
  large: 'max-w-[380px] sm:max-w-[460px] p-5 sm:p-6',
};

const OVERLAY_CLASSES: Record<CityPickerConfig['overlayOpacity'], string> = {
  light: 'bg-black/20 backdrop-blur-[1px]',
  medium: 'bg-black/35 backdrop-blur-[2px]',
  dark: 'bg-black/55 backdrop-blur-[4px]',
};

const IMAGE_BUTTON_HEIGHTS: Record<CityPickerConfig['size'], string> = {
  compact: 'h-20 sm:h-24',
  medium: 'h-24 sm:h-28',
  large: 'h-28 sm:h-32',
};

const OVERLAY_TEXT_SIZES: Record<CityPickerConfig['textSize'], string> = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-base sm:text-lg',
  xl: 'text-lg sm:text-xl',
};

const LIST_TEXT_SIZES: Record<CityPickerConfig['textSize'], string> = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-sm sm:text-base',
  xl: 'text-base',
};

const SUBTITLE_TEXT_SIZES: Record<CityPickerConfig['subtitleSize'], string> = {
  xs: 'text-[11px]',
  sm: 'text-xs',
  md: 'text-sm',
};

interface CityPickerCardProps {
  cities: ServiceCityOption[];
  selected: City | null;
  config: CityPickerConfig;
  confirming?: boolean;
  onSelect: (city: City) => void;
  onClose?: () => void;
}

export function CityPickerCard({
  cities,
  selected,
  config,
  confirming = false,
  onSelect,
  onClose,
}: CityPickerCardProps) {
  const effectiveCols = config.columns === 1 || cities.length <= 1 ? 'grid-cols-1' : 'grid-cols-2';
  const sizeClass = SIZE_CLASSES[config.size];
  const imgBtnHeight = IMAGE_BUTTON_HEIGHTS[config.size];
  const overlayTextClass = OVERLAY_TEXT_SIZES[config.textSize];
  const listTextClass = LIST_TEXT_SIZES[config.textSize];
  const subtitleTextClass = SUBTITLE_TEXT_SIZES[config.subtitleSize];
  const customSurfaceTextColor =
    config.textColor && config.textColor.toUpperCase() !== '#FFFFFF'
      ? config.textColor
      : undefined;

  return (
    <div
      className={`relative w-full mx-auto rounded-2xl bg-card/95 backdrop-blur-md border border-border shadow-2xl text-foreground ${sizeClass}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-7 w-7 rounded-full bg-[#005445] text-[#E5F76D] flex items-center justify-center shrink-0">
            <MapPin className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold leading-tight tracking-tight truncate">
              {config.title}
            </h2>
            {config.showSubtitle && config.subtitle && (
              <p
                style={config.subtitleColor ? { color: config.subtitleColor } : undefined}
                className={`${subtitleTextClass} text-muted-foreground leading-tight truncate`}
              >
                {config.subtitle}
              </p>
            )}
          </div>
        </div>

        {config.showCloseButton && onClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={confirming}
            aria-label="Close city selector"
            className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* City Options */}
      <div className={`grid gap-2.5 ${effectiveCols}`}>
        {cities.map((city) => {
          const isSel = selected === city.slug;
          const imgSrc = resolveCityImage(city);
          const tagline = city.tagline || 'Available now';

          if (config.style === 'card') {
            return (
              <button
                key={city.slug}
                type="button"
                onClick={() => onSelect(city.slug)}
                disabled={confirming}
                className={`group relative rounded-xl overflow-hidden cursor-pointer border-2 bg-[#005445] transition-all duration-150 active:scale-[0.97] text-center shadow-sm hover:shadow-md ${
                  config.size === 'large' ? 'aspect-square' : 'aspect-[4/3]'
                } ${isSel ? 'border-[#005445] ring-2 ring-[#E5F76D]' : 'border-border/60 hover:border-[#005445]/50'}`}
              >
                {config.showImages ? (
                  <img
                    src={imgSrc}
                    alt={city.name}
                    loading="eager"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#005445] to-[#00352b]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
                <div className="relative z-10 h-full w-full p-2.5 flex flex-col justify-end items-center gap-1">
                  <span
                    style={{ color: config.textColor }}
                    className={`font-bold leading-tight drop-shadow ${overlayTextClass}`}
                  >
                    {city.name}
                  </span>
                  {config.showTagline && (
                    <span className="text-[11px] text-white/85 leading-tight line-clamp-1">
                      {tagline}
                    </span>
                  )}
                  <span
                    className={`mt-1 inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold w-full transition-colors ${
                      isSel
                        ? 'bg-[#E5F76D] text-[#005445]'
                        : 'bg-white/20 text-white group-hover:bg-white/30 backdrop-blur-sm'
                    }`}
                  >
                    {isSel ? (
                      <>
                        {config.selectedButtonText} <Check className="h-3 w-3" strokeWidth={3} />
                      </>
                    ) : (
                      config.selectButtonText
                    )}
                  </span>
                </div>
              </button>
            );
          }

          if (config.style === 'pill') {
            return (
              <button
                key={city.slug}
                type="button"
                onClick={() => onSelect(city.slug)}
                disabled={confirming}
                className={`flex items-center gap-2 p-1.5 pr-2.5 rounded-xl border text-left transition-all duration-150 active:scale-[0.97] ${
                  isSel
                    ? 'border-[#005445] bg-[#005445]/10 text-foreground shadow-sm'
                    : 'border-border bg-background/70 hover:border-[#005445]/50 hover:bg-muted/60 text-foreground'
                }`}
              >
                {config.showImages && (
                  <img
                    src={imgSrc}
                    alt={city.name}
                    loading="eager"
                    decoding="async"
                    className="w-8 h-8 rounded-lg object-cover shrink-0 bg-muted"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <span
                    style={customSurfaceTextColor ? { color: customSurfaceTextColor } : undefined}
                    className={`block font-semibold truncate ${listTextClass}`}
                  >
                    {city.name}
                  </span>
                  {config.showTagline && (
                    <span className="block text-[11px] text-muted-foreground truncate">
                      {tagline}
                    </span>
                  )}
                </div>
                {isSel && (
                  <span className="h-4 w-4 rounded-full bg-[#005445] text-[#E5F76D] flex items-center justify-center shrink-0">
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          }

          if (config.style === 'minimal_list') {
            return (
              <button
                key={city.slug}
                type="button"
                onClick={() => onSelect(city.slug)}
                disabled={confirming}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all duration-150 active:scale-[0.97] ${
                  isSel
                    ? 'border-[#005445] bg-[#005445] text-[#E5F76D] shadow-sm'
                    : 'border-border bg-background/70 hover:border-[#005445]/50 hover:bg-muted/60 text-foreground'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {config.showImages ? (
                    <img
                      src={imgSrc}
                      alt={city.name}
                      loading="eager"
                      decoding="async"
                      className="w-5 h-5 rounded-full object-cover shrink-0 bg-muted"
                    />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  )}
                  <div className="min-w-0">
                    <span
                      style={!isSel && customSurfaceTextColor ? { color: customSurfaceTextColor } : undefined}
                      className={`block font-semibold truncate ${listTextClass}`}
                    >
                      {city.name}
                    </span>
                    {config.showTagline && (
                      <span className="block text-[11px] opacity-75 truncate">{tagline}</span>
                    )}
                  </div>
                </div>
                {isSel && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />}
              </button>
            );
          }

          // Default: 'image_button' (full-bleed city image with text overlaid on top)
          return (
            <button
              key={city.slug}
              type="button"
              onClick={() => onSelect(city.slug)}
              disabled={confirming}
              className={`group relative ${imgBtnHeight} w-full rounded-xl overflow-hidden border-2 bg-[#005445] text-center transition-all duration-150 active:scale-[0.97] shadow-sm hover:shadow-md ${
                isSel
                  ? 'border-[#005445] ring-2 ring-[#E5F76D]'
                  : 'border-white/20 hover:border-white/50'
              }`}
            >
              {config.showImages ? (
                <img
                  src={imgSrc}
                  alt={city.name}
                  loading="eager"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#005445] to-[#00352b]" />
              )}
              <div
                className={`absolute inset-0 transition-colors duration-150 ${
                  isSel
                    ? 'bg-[#005445]/55'
                    : 'bg-black/45 group-hover:bg-black/35'
                }`}
              />
              <div className="relative z-10 h-full w-full flex flex-col items-center justify-center px-2">
                <span
                  style={{ color: config.textColor }}
                  className={`font-bold tracking-tight drop-shadow-md leading-tight ${overlayTextClass}`}
                >
                  {city.name}
                </span>
                {config.showTagline && (
                  <span className="text-[11px] text-white/85 drop-shadow mt-0.5 line-clamp-1">
                    {tagline}
                  </span>
                )}
              </div>
              {isSel && (
                <span className="absolute top-1.5 right-1.5 z-10 h-4 w-4 rounded-full bg-[#E5F76D] text-[#005445] flex items-center justify-center shadow">
                  <Check className="h-2.5 w-2.5" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CitySelectionModal() {
  const location = useLocation();
  const { showCityPicker, setCity, setShowCityPicker, cityLoading, selectedCity, enabledCities } = useCity();
  const { role, isLoading: roleLoading } = useRole();
  const [selected, setSelected] = useState<City | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pickerConfig, setPickerConfig] = useState<CityPickerConfig>(() => getCachedCityPickerConfig());
  const [configReady, setConfigReady] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCityPickerConfig()
      .then(({ config }) => {
        if (active) setPickerConfig(config);
      })
      .finally(() => {
        if (active) setConfigReady(true);
      });

    const onLocalUpdate = (e: Event) => {
      const detail = (e as CustomEvent<CityPickerConfig>).detail;
      if (detail) setPickerConfig(normalizeCityPickerConfig(detail));
    };
    window.addEventListener(CITY_PICKER_CONFIG_UPDATED_EVENT, onLocalUpdate);

    const channel = supabase
      .channel('city-picker-config-sync')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'platform_settings' },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (row?.city_picker_config && typeof row.city_picker_config === 'object') {
            const raw = row.city_picker_config as Record<string, unknown>;
            if (Object.keys(raw).length > 0) {
              setPickerConfig(normalizeCityPickerConfig(raw));
            }
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener(CITY_PICKER_CONFIG_UPDATED_EVENT, onLocalUpdate);
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (showCityPicker) {
      setSelected(selectedCity);
      setConfirming(false);
    }
  }, [showCityPicker, selectedCity]);

  // Preload enabled city images as soon as cities load so the pop-up renders them instantly
  useEffect(() => {
    if (!pickerConfig.showImages || enabledCities.length === 0) return;
    enabledCities.forEach((city) => {
      const preloader = new Image();
      preloader.decoding = 'async';
      preloader.src = resolveCityImage(city);
    });
  }, [enabledCities, pickerConfig.showImages]);

  const close = useCallback(() => setShowCityPicker(false), [setShowCityPicker]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [close]);

  const isInternalDashboard =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/hub');

  if (isInternalDashboard || roleLoading || isNonTravelerRole(role) || cityLoading || !configReady) {
    return null;
  }

  const pick = async (city: City) => {
    if (confirming) return;
    setSelected(city);
    setConfirming(true);
    await new Promise((res) => setTimeout(res, 160));
    await setCity(city);
    setConfirming(false);
  };

  return (
    <AnimatePresence>
      {showCityPicker && (
        <motion.div
          key="city-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.target === e.currentTarget && !confirming && close()}
          className={`fixed inset-0 z-[110] flex items-center justify-center p-4 ${OVERLAY_CLASSES[pickerConfig.overlayOpacity]}`}
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label={pickerConfig.title}
            className="w-full flex justify-center"
          >
            <CityPickerCard
              cities={enabledCities}
              selected={selected}
              config={pickerConfig}
              confirming={confirming}
              onSelect={pick}
              onClose={close}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
