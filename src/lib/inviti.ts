import { supabase } from "@/lib/supabase";

export interface Invito {
  email: string;
  /** Link di attivazione da inoltrare; null se l'account esisteva già (entra con la sua password). */
  link: string | null;
  esistente: boolean;
}

/** Chiama la funzione server gestiquot-utenti e restituisce l'errore in italiano se fallisce. */
export async function chiamaUtenti<T>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("gestiquot-utenti", { body: corpo });
  if (error) {
    const dettaglio = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(dettaglio?.errore ?? "Operazione non riuscita. Riprova tra poco.");
  }
  return data as T;
}
