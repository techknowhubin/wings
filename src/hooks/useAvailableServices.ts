import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ServiceKey = "stays" | "hotels" | "resorts" | "bikes" | "cars";

export type AvailableServicesMap = Record<ServiceKey, boolean>;

const DEFAULT_SERVICES: AvailableServicesMap = {
  stays: false,
  hotels: false,
  resorts: false,
  bikes: false,
  cars: false,
};

async function fetchAvailableServices(): Promise<AvailableServicesMap> {
  const keys: ServiceKey[] = ["stays", "hotels", "resorts", "bikes", "cars"];

  const results = await Promise.all(
    keys.map(async (table) => {
      try {
        const { count, error } = await supabase
          .from(table as any)
          .select("id", { count: "exact", head: true })
          .eq("availability_status", true)
          .eq("approval_status", "approved");
        if (error) return [table, false] as const;
        return [table, (count ?? 0) > 0] as const;
      } catch {
        return [table, false] as const;
      }
    })
  );

  return Object.fromEntries(results) as AvailableServicesMap;
}

/**
 * Checks which backend service tables currently have at least one listing
 * so empty service pages stay hidden from header and footer navigation.
 */
export function useAvailableServices() {
  const { data = DEFAULT_SERVICES } = useQuery({
    queryKey: ["available-services"],
    queryFn: fetchAvailableServices,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });

  return data;
}
