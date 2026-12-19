import Paginazione from "@/components/Paginazione";
import { useNavigate } from "react-router-dom";
import { centesimi, descriviErrore, giornoRoma, scrivi } from "@/lib/cassa";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { data, euro, normalizza } from "@/lib/formato";

export interface MovimentoDaAbbinare {
  id: string;
  data_operazione: string;
  importo: number;
  ordinante: string | null;
  causale: string | null;
}
interface Rata {
  suggerita: boolean;
  id: string;
  numero_rata: number | null;
  dal: string;
  premio_lordo: number;
  acconto: number;
  polizza: { numero: string };
}

/** Pannello per collegare un accredito al cliente e alle rate che paga. */
export default function AbbinaMovimento({
  movimento,
  onChiudi,
  manuale,
}: {
  movimento: MovimentoDaAbbinare | null;
  onChiudi: () => void;
  manuale?: { cliente?: { id: string; denominazione: string }; rata?: string };
}) {
  const naviga = useNavigate();
  const [metodo, setMetodo] = useState("Contanti");
  const [nota, setNota] = useState("");
  const [quote, setQuote] = useState<Record<string, string>>({});
  const [richiesta, setRichiesta] = useState(() => crypto.randomUUID());
  const qc = useQueryClient();

  const [cerca, setCerca] = useState("");
  const clienti = useQuery({
    queryKey: ["clienti-incasso", cerca.trim(), movimento?.id],
    enabled: !!movimento || !!manuale,
    queryFn: async () => {
      const q = cerca.trim();
      if (!q && !movimento) return [];
      if (q) {
        const { data, error } = await supabase
          .from("elenco_clienti")
          .select("id,denominazione,codice_fiscale,partita_iva")
          .ilike("ricerca", "%" + q.replace(/[\\%_*]/g, " ") + "%")
          .order("denominazione")
          .limit(15);
        if (error) throw error;
        return data;
      }
      const termini = (movimento?.ordinante || movimento?.causale || "")
        .split(/[^\p{L}\p{N}]+/u)
        .filter((x) => x.length > 2)
        .slice(0, 8);
      if (!termini.length) return [];
      const { data, error } = await supabase
        .from("clienti")
        .select("id,denominazione,codice_fiscale,partita_iva")
        .or(termini.map((x) => "denominazione.ilike.*" + x + "*").join(","))
        .limit(100);
      if (error) throw error;
      return data;
    },
  });
  const [cliente, setCliente] = useState<{ id: string; denominazione: string } | null>(null);
  const [pagina, setPagina] = useState(1);
  const [scelte, setScelte] = useState<Map<string, Rata> | null>(null);
  function cambiaCliente(c: typeof cliente) {
    setCliente(c);
    setPagina(1);
    setScelte(null);
    setQuote({});
  }
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  useEffect(() => {
    setCerca("");
    cambiaCliente(manuale?.cliente ?? null);
    setRichiesta(crypto.randomUUID());

    setErrore(null);
  }, [movimento?.id, manuale?.rata]);

  // Senza ricerca: i clienti il cui nome compare per intero nell'ordinante o nella causale.
  const proposti = useMemo(() => {
    if (!clienti.data) return [];
    const q = normalizza(cerca.trim());
    if (q) return clienti.data;
    if (!movimento) return [];
    const testo = normalizza(`${movimento.ordinante ?? ""} ${movimento.causale ?? ""}`);
    return clienti.data
      .filter((c) => {
        const parole = normalizza(c.denominazione)
          .split(/\W+/)
          .filter((p) => p.length > 2);
        return parole.length > 0 && parole.every((p) => testo.includes(p));
      })
      .slice(0, 8);
  }, [movimento, clienti.data, cerca]);

  const rate = useQuery({
    queryKey: ["rate-da-incassare", cliente?.id, pagina, manuale?.rata, movimento?.importo],
    enabled: !!cliente,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("rate_incasso", {
        p_cliente: cliente!.id,
        p_pagina: pagina,
        p_rata: manuale?.rata ?? null,
        p_importo: movimento?.importo ?? null,
      });
      if (error) throw error;
      return data as { righe: Rata[]; totale: number };
    },
  });
  const residuo = (r: Rata) => Math.round((r.premio_lordo - r.acconto) * 100);
  const inserito = (r: Rata) => quote[r.id] ?? (residuo(r) / 100).toFixed(2).replace(".", ",");
  const selezione = scelte ?? new Map(rate.data?.righe.filter((r) => r.suggerita).map((r) => [r.id, r]));
  const selezionate = [...selezione.values()];
  function vai(n: number) {
    setScelte(selezione);
    setPagina(n);
  }
  const voci = selezionate.map((r) => ({ id: r.id, quota: centesimi(inserito(r)) / 100, residuo: residuo(r) / 100 }));
  const valido = rate.isSuccess && voci.length > 0 && voci.every((x) => x.quota > 0 && x.quota <= x.residuo);
  const totale = voci.reduce((t, v) => t + Math.round(v.quota * 100), 0) / 100;
  const differenza = movimento ? Math.round((movimento.importo - totale) * 100) / 100 : 0;
  const resto = valido ? voci.reduce((t, v) => t + v.residuo - v.quota, 0) : 0;
  async function conferma() {
    if (invio || !cliente || !valido || differenza !== 0) return;
    if (
      !window.confirm(
        "Registrare " +
          euro(totale) +
          " per " +
          cliente.denominazione +
          " tramite " +
          (movimento ? "bonifico" : metodo) +
          " per " +
          selezionate.length +
          (selezionate.length === 1 ? " rata" : " rate") +
          "? Residuo sulle rate selezionate " +
          euro(resto) +
          ".",
      )
    )
      return;
    setInvio(true);
    setErrore(null);
    try {
      const id = await scrivi(qc, {
        tipo: "Incasso",
        metodo,
        cliente: cliente.id,
        rate: voci,
        richiesta,
        causale: nota,
        movimento: movimento?.id,
        giorno: giornoRoma(),
      });
      toast.success(
        "Incasso registrato",
        movimento && id ? { action: { label: "Ricevuta", onClick: () => naviga("/prima-nota?ricevuta=" + id) } } : undefined,
      );
      onChiudi();
      if (manuale && id) naviga("/prima-nota?ricevuta=" + id);
    } catch (e) {
      setErrore(descriviErrore(e));
    } finally {
      setInvio(false);
    }
  }
  return (
    <Sheet open={!!movimento || !!manuale} onOpenChange={(o) => !o && !invio && onChiudi()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetTitle className="text-xl font-bold">{manuale ? "Registra incasso" : "Abbina il movimento"}</SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">
          Seleziona le rate e indica quanto hai ricevuto per ciascuna. Le rate parzialmente pagate restano aperte.
        </SheetDescription>
        {(movimento || manuale) && (
          <fieldset disabled={invio} className="mt-6 space-y-5 min-w-0">
            {movimento ? (
              <div className="rounded-lg border bg-muted/60 p-4 text-sm">
                <div className="flex justify-between gap-3">
                  <span>{data(movimento.data_operazione)}</span>
                  <span className="text-base font-bold tabular-nums">{euro(movimento.importo)}</span>
                </div>
                {movimento.ordinante && <div className="mt-1 font-medium">{movimento.ordinante}</div>}
                {movimento.causale && <div className="mt-1 text-[13px] text-muted-foreground">{movimento.causale}</div>}
              </div>
            ) : (
              <div className="grid gap-3">
                <label className="grid gap-2 text-sm">
                  Metodo di pagamento
                  <select
                    className="rounded-lg border bg-card p-2"
                    value={metodo}
                    onChange={(e) => setMetodo(e.target.value)}
                  >
                    <option>Contanti</option>
                    <option>POS</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm">
                  Riferimento interno
                  <Input
                    value={nota}
                    maxLength={500}
                    onChange={(e) => setNota(e.target.value)}
                    placeholder="Es. riferimento POS"
                  />
                </label>
              </div>
            )}
            {!cliente ? (
              <div>
                <label htmlFor="am-cerca" className="eyebrow mb-1.5 block">
                  Cliente
                </label>
                <Input
                  id="am-cerca"
                  value={cerca}
                  onChange={(e) => setCerca(e.target.value)}
                  placeholder="Nome, codice fiscale o P. IVA…"
                />
                {!cerca.trim() && proposti.length > 0 && (
                  <p className="mt-3 text-[13px] text-muted-foreground">Nome trovato nell'ordinante o nella causale:</p>
                )}
                <ul className="mt-2 divide-y rounded-lg border empty:hidden">
                  {proposti.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => cambiaCliente(c)}
                        className="block w-full px-3 py-2.5 text-left text-sm font-medium text-primary hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {c.denominazione}{" "}
                        <small className="text-muted-foreground">{c.codice_fiscale || c.partita_iva}</small>
                      </button>
                    </li>
                  ))}
                </ul>
                {clienti.error ? (
                  <p role="alert">Ricerca non disponibile.</p>
                ) : clienti.isLoading ? (
                  <p>Ricerca…</p>
                ) : (
                  proposti.length === 0 && (
                    <p className="mt-3 text-[13px] text-muted-foreground">
                      {cerca.trim() ? "Nessun cliente con questo nome." : "Cerca il cliente per nome."}
                    </p>
                  )
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold">{cliente.denominazione}</span>
                  <Button variant="outline" size="sm" className="h-9" onClick={() => cambiaCliente(null)}>
                    Cambia cliente
                  </Button>
                </div>
                {rate.isLoading ? (
                  <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground" role="status">
                    <Loader2 className="h-4 w-4 animate-spin" /> Caricamento…
                  </p>
                ) : !rate.data?.totale ? (
                  <p className="mt-4 text-sm text-muted-foreground">
                    {rate.error ? "Impossibile leggere le rate." : "Questo cliente non ha rate da incassare."}
                  </p>
                ) : (
                  <>
                    <ul className="mt-4 divide-y rounded-lg border">
                      {rate.data.righe.map((r) => (
                        <li key={r.id}>
                          <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/60">
                            <input
                              type="checkbox"
                              className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
                              checked={selezione.has(r.id)}
                              onChange={(e) => {
                                const n = new Map(selezione);
                                if (e.target.checked) n.set(r.id, r);
                                else n.delete(r.id);
                                setScelte(n);
                              }}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="font-mono text-[13px]">{r.polizza.numero}</span> · {r.numero_rata == null ? "Titolo Omnia" : "rata " + r.numero_rata}
                              <span className="block text-[13px] text-muted-foreground">dal {data(r.dal)}</span>
                            </span>
                            <span className="font-medium tabular-nums">{euro(residuo(r) / 100)}</span>
                          </label>
                          {selezione.has(r.id) && (
                            <label className="block p-3 pt-0 text-sm">
                              Importo ricevuto (€)
                              <Input
                                inputMode="decimal"
                                value={inserito(r)}
                                onChange={(e) => setQuote({ ...quote, [r.id]: e.target.value })}
                              />
                              <span className="text-xs text-muted-foreground">
                                Premio {euro(r.premio_lordo)} · già pagato {euro(r.acconto)}
                              </span>
                            </label>
                          )}
                        </li>
                      ))}
                    </ul>
                    <Paginazione pagina={pagina} totale={rate.data.totale} vai={vai} />
                    {selezionate.length > 0 && (
                      <details className="mt-2 text-sm">
                        <summary className="cursor-pointer font-medium">Rate selezionate · {selezionate.length}</summary>
                        {selezionate.map((r) => (
                          <div key={r.id}>
                            {r.polizza.numero} · {r.numero_rata == null ? "Titolo Omnia" : "rata " + r.numero_rata} · {inserito(r)} €
                          </div>
                        ))}
                      </details>
                    )}
                    <p className="mt-3 text-sm" aria-live="polite">
                      {valido ? (
                        <>
                          Incasso <b>{euro(totale)}</b> · residuo {euro(resto)}
                        </>
                      ) : selezione.size > 0 ? (
                        "Verifica gli importi. Usa al massimo due decimali e non superare il residuo."
                      ) : (
                        "Seleziona almeno una rata."
                      )}
                      {movimento && valido && differenza !== 0 && (
                        <span className="block text-destructive">
                          Ripartisci esattamente {euro(movimento.importo)}. Differenza {euro(differenza)}.
                        </span>
                      )}
                    </p>
                  </>
                )}
              </div>
            )}

            {errore && (
              <p role="alert" className="text-sm text-destructive">
                {errore}
              </p>
            )}
            <div className="flex gap-3 pt-2">
              <Button className="h-10 px-5" disabled={invio || !cliente || !valido || differenza !== 0} onClick={conferma}>
                {invio && <Loader2 className="animate-spin" />}
                Conferma l'incasso
              </Button>
              <Button variant="outline" className="h-10" onClick={onChiudi}>
                Annulla
              </Button>
            </div>
          </fieldset>
        )}
      </SheetContent>
    </Sheet>
  );
}
