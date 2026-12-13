import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

const PAGINA = 1000;

/** Legge una tabella dello schema gestiquot; la RLS limita già all'agenzia (e ai propri dati per i produttori). */
export function useTabella<T>(tabella: string, select: string, ordina: { colonna: string; crescente?: boolean }) {
  return useQuery({
    queryKey: [tabella, select],
    queryFn: async () => {
      // shortcut: tutto in memoria, va bene fino a qualche migliaio di righe; poi paginare e filtrare sul server
      const righe: T[] = [];
      for (;;) {
        // PostgREST restituisce al massimo 1000 righe per richiesta; "id" rende stabile l'ordine tra le pagine
        const { data, error } = await supabase
          .from(tabella)
          .select(select)
          .order(ordina.colonna, { ascending: ordina.crescente ?? true })
          .order("id")
          .range(righe.length, righe.length + PAGINA - 1);
        if (error) throw error;
        righe.push(...(data as unknown as T[]));
        if (data.length < PAGINA) return righe;
      }
    },
  });
}
