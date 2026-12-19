import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "./supabase";

type Filtro = Record<string, string | boolean | number>;
export interface Pagina {
  tabella: string;
  ordine: string;
  discendente?: boolean;
  colonne: string[];
  filtri: Filtro[];
  base?: Filtro;
  iniziale?: number;
}
const dimensione = 40;

export function usePagina<T>(config: Pagina | undefined, ord: { i: number; su: boolean } | null) {
  const [params, setParams] = useSearchParams();
  const raw = params.get("q")?.trim() ?? "";
  const [testo, setTesto] = useState(raw);
  useEffect(() => {
    const t = setTimeout(() => setTesto(raw), 250);
    return () => clearTimeout(t);
  }, [raw]);
  const pagina = Math.max(1, Math.min(1000000, parseInt(params.get("pagina") ?? "") || 1));
  const stato = params.has("stato") ? Number(params.get("stato")) : (config?.iniziale ?? 0);
  const filtro = config?.filtri[stato - 1] ?? {};
  const nome = config?.tabella;
  const base = config?.base ?? {};
  function query(soloNumero: boolean, f: Filtro) {
    let q = supabase
      .from("elenco_" + nome)
      .select(soloNumero ? "id" : "*", { count: "exact", head: soloNumero })
      .match({ ...base, ...f });
    if (testo) q = q.ilike("ricerca", "%" + testo.replace(/[\\%_*]/g, " ") + "%");
    return q;
  }
  const numeri = useQuery({
    queryKey: [nome, "conteggi", base, testo, config?.filtri],
    enabled: !!config,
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
    queryKey: [nome, "pagina", base, testo, filtro, pagina, ord],
    enabled: !!config,
    queryFn: async () => {
      const inizio = (pagina - 1) * dimensione;
      const { data, count, error } = await query(false, filtro)
        .order(ord ? config!.colonne[ord.i]! : config!.ordine, { ascending: ord ? ord.su : !config!.discendente })
        .order("id")
        .range(inizio, inizio + dimensione - 1);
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
    pagine: Math.max(1, Math.ceil(totale / dimensione)),
    righe: righe.data?.righe,
    numeri: numeri.data,
    errore: righe.error ?? numeri.error,
    attesa: righe.isLoading || testo !== raw,
  };
}
