import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./useAuth";

export function usePresenzaDemo() {
  const { profilo } = useAuth();
  return useQuery({
    queryKey: ["presenza-demo", profilo?.agenzia_id, profilo?.id],
    enabled: !!profilo?.agenzia_id,
    queryFn: async () => {
      const { data, error } = await supabase.from("polizze").select("id")
        .eq("agenzia_id", profilo!.agenzia_id!).ilike("external_id", "DEMO-%").limit(1);
      if (error) throw error;
      return data.length > 0;
    },
  });
}
