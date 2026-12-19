import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { intervallo, leggiPagina, numeroPagine } from "./paginazione";
import { supabase } from "./supabase";

type Filtro = Record<string, string | boolean | number>;
export interface Pagina {
  tabella: string;
  ordine: string;
  discendente?: boolean;
  colonne: string[];
  filtri: Filtro[];
  base?: Filtro;
  escludiConti?: string[];
  iniziale?: number;
  riepilogoPolizze?: boolean;
}

export function usePagina<T>(config: Pagina | undefined, ord: { i: number; su: boolean } | null) {
  const [params, setParams] = useSearchParams();
  const raw = params.get("q")?.trim() ?? "";
  const [testo, setTesto] = useState(raw);
  useEffect(() => {
    const t = setTimeout(() => setTesto(raw), 250);
    return () => clearTimeout(t);
  }, [raw]);
  const pagina = leggiPagina(params.get("pagina"));
  const stato = params.has("stato") ? Number(params.get("stato")) : (config?.iniziale ?? 0);
  const filtro = config?.filtri[stato - 1] ?? {};
  const nome = config?.tabella;
  const base = config?.base ?? {};
  const esclusi = config?.escludiConti;
  function query(soloNumero: boolean, f: Filtro) {
    let q = supabase
      .from("elenco_" + nome)
      .select(soloNumero ? "id" : "*", { count: "exact", head: soloNumero })
      .match({ ...base, ...f });
    // Conserva i movimenti storici privi di conto. Gli ID arrivano dall'elenco dei conti dell'agenzia.
    if (esclusi?.length) q = q.or(`conto_id.is.null,conto_id.not.in.(${esclusi.join(",")})`);
    if (testo) q = q.ilike("ricerca", "%" + testo.replace(/[\\%_*]/g, " ") + "%");
    return q;
  }
  const numeri = useQuery({
    queryKey: [nome, "conteggi", base, testo, config?.filtri, esclusi],
    enabled: !!config?.filtri.length && !config.riepilogoPolizze,
    queryFn: () =>
      Promise.all(
        [{}, ...config!.filtri].map(async (f) => {
          const { count, error } = await query(true, f);
          if (error) throw error;
          return count ?? 0;
        }),
      ),
  });
  const righe = useQuery({
    queryKey: [
      nome,
      "pagina",
      base,
      testo,
      filtro,
      pagina,
      ord,
      config?.ordine,
      config?.discendente,
      config?.riepilogoPolizze,
      esclusi,
    ],
    enabled: !!config,
    queryFn: async () => {
      if (config!.riepilogoPolizze) {
        const { data, error } = await supabase.rpc("cerca_polizze", {
          filtri: base,
          cerca: testo,
          scheda: filtro.imminente ? "imminente" : (filtro.stato ?? ""),
          pagina,
          ordine: ord ? config!.colonne[ord.i]! : config!.ordine,
          crescente: ord ? ord.su : !config!.discendente,
        });
        if (error) throw error;
        const conteggi = [{}, ...config!.filtri].map(
          (f: Filtro) => data.conteggi[f.imminente ? "imminente" : String(f.stato ?? "")] ?? 0,
        );
        return { righe: data.righe as T[], totale: Number(data.totale), premi: Number(data.premi), conteggi };
      }
      const limiti = intervallo(pagina);
      const { data, count, error } = await query(false, filtro)
        .order(ord ? config!.colonne[ord.i]! : config!.ordine, { ascending: ord ? ord.su : !config!.discendente })
        .order("id")
        .range(...limiti);
      if (error?.code === "PGRST103" && pagina > 1) {
        const aggiornato = await query(true, filtro);
        if (aggiornato.error) throw aggiornato.error;
        return { righe: [] as T[], totale: aggiornato.count ?? 0 };
      }
      if (error) throw error;
      return { righe: data as unknown as T[], totale: count ?? 0 };
    },
  });
  function vai(n: number) {
    const p = new URLSearchParams(params);
    p.set("pagina", String(n));
    setParams(p, { replace: true });
  }
  const totale = righe.data?.totale ?? 0;
  return {
    pagina,
    vai,
    totale,
    pagine: numeroPagine(totale),
    righe: righe.data?.righe,
    numeri: righe.data?.conteggi ?? numeri.data,
    premi: righe.data?.premi,
    errore: righe.error ?? numeri.error,
    attesa: righe.isLoading || testo !== raw,
  };
}
