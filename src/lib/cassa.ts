import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";

export const giornoRoma = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date());
export function centesimi(v: string) {
  const t = v.trim().replace(",", ".");
  if (!/^-?\d{1,12}(?:\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
}
export function descriviErrore(e: unknown) {
  const m = (e as { message?: string })?.message;
  return m &&
    /^(Richiesta già registrata|Accesso riservato|Data o causale|Giornata|Chiudi prima|Il registro|Importi di|Specifica la|La data|Indica la|Operazione assente|Movimento non|Verifica cliente|Rata |Cliente non|Importo rata|Residuo |Il totale)/.test(
      m,
    )
    ? m
    : "Registrazione non confermata. Controlla la prima nota prima di riprovare.";
}
export async function scrivi(qc: QueryClient, d: Record<string, unknown>) {
  const { data, error } = await supabase.rpc("registra_cassa", { d });
  if (error) throw error;
  await aggiorna(qc);
  return data as string | null;
}
export async function aggiorna(qc: QueryClient) {
  await Promise.all(
    [
      "giornale",
      "estratto-conto",
      "ricevuta",
      "scadenze",
      "movimenti_bancari",
      "rate-da-incassare",
      "panoramica",
      "scheda-cliente",
      "scheda-polizza",
    ].map((k) => qc.invalidateQueries({ queryKey: [k] })),
  );
}
