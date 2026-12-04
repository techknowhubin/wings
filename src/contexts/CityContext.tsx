import { createContext, useCallback, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { SERVICE_CITIES_UPDATED_EVENT } from '@/lib/cityPickerConfig';

export type City = string;

export interface ServiceCityOption {
  slug: string;
  name: string;
  tagline?: string | null;
  image_url?: string | null;
}

const DEFAULT_CITIES: ServiceCityOption[] = [
  { slug: 'hyderabad', name: 'Hyderabad', tagline: 'City of Pearls' },
  { slug: 'bangalore', name: 'Bangalore', tagline: 'Garden City' },
];

const CITY_KEY = 'xplorwing_city';
const CITY_PROMPT_COOKIE = 'xplorwing_city_prompted';
const ONE_WEEK_SECONDS = 7 * 24 * 60 * 60;

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1] || '') : null;
}

function setSevenDayCookie(name: string, value: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${ONE_WEEK_SECONDS}; path=/; SameSite=Lax`;
}

interface CityContextValue {
  selectedCity: City | null;
  enabledCities: ServiceCityOption[];
  setCity: (city: City) => Promise<void>;
  showCityPicker: boolean;
  setShowCityPicker: (show: boolean) => void;
  cityLoading: boolean;
}

const CityContext = createContext<CityContextValue>({
  selectedCity: null,
  enabledCities: DEFAULT_CITIES,
  setCity: async () => {},
  showCityPicker: false,
  setShowCityPicker: () => {},
  cityLoading: true,
});

export function CityProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [selectedCity, setSelectedCity] = useState<City | null>(null);
  const [enabledCities, setEnabledCities] = useState<ServiceCityOption[]>(DEFAULT_CITIES);
  const [citiesLoaded, setCitiesLoaded] = useState(false);
  const [showCityPicker, setShowCityPickerState] = useState(false);
  const [userCityLoaded, setUserCityLoaded] = useState(false);
  const hasAutoPromptedRef = useRef(false);

  const setShowCityPicker = useCallback((show: boolean) => {
    setShowCityPickerState((prev) => {
      if (prev && !show) {
        setSevenDayCookie(CITY_PROMPT_COOKIE, '1');
      }
      return show;
    });
  }, []);

  // Load enabled cities from service_cities (falls back to defaults if table not migrated yet)
  useEffect(() => {
    const loadEnabledCities = () => {
      supabase
        .from('service_cities' as any)
        .select('slug, name, tagline, image_url, is_enabled')
        .eq('is_enabled', true)
        .order('sort_order', { ascending: true })
        .then(({ data, error }) => {
          if (!error && data && data.length > 0) {
            setEnabledCities(data as any);
          }
          setCitiesLoaded(true);
        });
    };

    loadEnabledCities();
    window.addEventListener(SERVICE_CITIES_UPDATED_EVENT, loadEnabledCities);
    return () => window.removeEventListener(SERVICE_CITIES_UPDATED_EVENT, loadEnabledCities);
  }, []);

  useEffect(() => {
    if (authLoading) return;

    const stored = (localStorage.getItem(CITY_KEY) || getCookie(CITY_KEY)) as City | null;

    if (!user) {
      setSelectedCity(stored);
      if (!stored && !getCookie(CITY_PROMPT_COOKIE) && !hasAutoPromptedRef.current) {
        hasAutoPromptedRef.current = true;
        setShowCityPickerState(true);
      } else if (stored) {
        setShowCityPickerState(false);
      }
      setUserCityLoaded(true);
      return;
    }

    setUserCityLoaded(false);
    supabase
      .from('profiles')
      .select('selected_city')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        const profileCity = (data as any)?.selected_city as City | null;
        if (profileCity) {
          setSelectedCity(profileCity);
          localStorage.setItem(CITY_KEY, profileCity);
          setSevenDayCookie(CITY_KEY, profileCity);
          setShowCityPickerState(false);
        } else if (stored) {
          setSelectedCity(stored);
          setSevenDayCookie(CITY_KEY, stored);
          setShowCityPickerState(false);
          supabase
            .from('profiles')
            .update({ selected_city: stored } as any)
            .eq('id', user.id);
        } else {
          // Signed-in user without a saved city: don't force-open popup on load
          setSelectedCity(null);
          setShowCityPickerState(false);
        }
        setUserCityLoaded(true);
      });
  }, [user?.id, authLoading]);

  const cityLoading = !citiesLoaded || !userCityLoaded;

  // If the currently selected city was disabled in Admin, prompt user to pick an enabled city
  useEffect(() => {
    if (!cityLoading && selectedCity && enabledCities.length > 0) {
      const stillEnabled = enabledCities.some((c) => c.slug === selectedCity);
      if (!stillEnabled) {
        setSelectedCity(null);
        localStorage.removeItem(CITY_KEY);
        setShowCityPickerState(true);
      }
    }
  }, [enabledCities, selectedCity, cityLoading]);

  const setCity = async (city: City) => {
    setSelectedCity(city);
    setShowCityPickerState(false);
    localStorage.setItem(CITY_KEY, city);
    setSevenDayCookie(CITY_KEY, city);
    setSevenDayCookie(CITY_PROMPT_COOKIE, '1');
    if (user) {
      await supabase
        .from('profiles')
        .update({ selected_city: city } as any)
        .eq('id', user.id);
    }
  };

  return (
    <CityContext.Provider value={{ selectedCity, enabledCities, setCity, showCityPicker, setShowCityPicker, cityLoading }}>
      {children}
    </CityContext.Provider>
  );
}

export function useCity() {
  return useContext(CityContext);
}
