import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./useAuth";

export function usePortafoglioOmnia() {
  const { profilo } = useAuth();
  const agenzia = profilo?.agenzia_id;
  return useQuery({
    queryKey: ["portafoglio-omnia", agenzia],
    enabled: !!agenzia,
    queryFn: async () => {
      const { data, error } = await supabase.from("portafogli_omnia")
        .select("agenzia_id").eq("agenzia_id", agenzia!).maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
}
