import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

/** Legge una tabella dello schema gestiquot; la RLS limita già all'agenzia (e ai propri dati per i produttori). */
export function useTabella<T>(tabella: string, select: string, ordina: { colonna: string; crescente?: boolean }) {
  return useQuery({
    queryKey: [tabella, select],
    queryFn: async () => {
      const { data, error } = await supabase
        .from(tabella)
        .select(select)
        .order(ordina.colonna, { ascending: ordina.crescente ?? true })
        .limit(5000); // shortcut: tutto in memoria, va bene fino a qualche migliaio di righe; poi paginare sul server
      if (error) throw error;
      return data as unknown as T[];
    },
  });
}
