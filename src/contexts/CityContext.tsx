import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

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
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [cityLoading, setCityLoading] = useState(true);

  // Load enabled cities from service_cities (falls back to defaults if table not migrated yet)
  useEffect(() => {
    supabase
      .from('service_cities' as any)
      .select('slug, name, tagline, image_url, is_enabled')
      .eq('is_enabled', true)
      .order('sort_order', { ascending: true })
      .then(({ data, error }) => {
        if (!error && data && data.length > 0) {
          setEnabledCities(data as any);
        }
      });
  }, []);

  useEffect(() => {
    if (authLoading) return;

    const stored = localStorage.getItem(CITY_KEY) as City | null;

    if (!user) {
      setSelectedCity(stored);
      setShowCityPicker(!stored);
      setCityLoading(false);
      return;
    }

    setCityLoading(true);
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
          setShowCityPicker(false);
        } else if (stored) {
          setSelectedCity(stored);
          setShowCityPicker(false);
          supabase
            .from('profiles')
            .update({ selected_city: stored } as any)
            .eq('id', user.id);
        } else {
          setSelectedCity(null);
          setShowCityPicker(true);
        }
        setCityLoading(false);
      });
  }, [user?.id, authLoading]);

  // If the currently selected city was disabled in Admin, prompt user to pick an enabled city
  useEffect(() => {
    if (!cityLoading && selectedCity && enabledCities.length > 0) {
      const stillEnabled = enabledCities.some((c) => c.slug === selectedCity);
      if (!stillEnabled) {
        setSelectedCity(null);
        localStorage.removeItem(CITY_KEY);
        setShowCityPicker(true);
      }
    }
  }, [enabledCities, selectedCity, cityLoading]);

  const setCity = async (city: City) => {
    setSelectedCity(city);
    setShowCityPicker(false);
    localStorage.setItem(CITY_KEY, city);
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
