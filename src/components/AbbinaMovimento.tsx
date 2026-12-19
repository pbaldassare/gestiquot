import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { data, euro, normalizza } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

export interface MovimentoDaAbbinare {
  id: string;
  data_operazione: string;
  importo: number;
  ordinante: string | null;
  causale: string | null;
}
interface Rata {
  id: string;
  numero_rata: number;
  dal: string;
  premio_lordo: number;
  polizza: { numero: string };
}

/** Pannello per collegare un accredito al cliente e alle rate che paga. */
export default function AbbinaMovimento({ movimento, onChiudi }: { movimento: MovimentoDaAbbinare | null; onChiudi: () => void }) {
  const qc = useQueryClient();
  const clienti = useTabella<{ id: string; denominazione: string }>("clienti", "id, denominazione", { colonna: "denominazione" });
  const [cerca, setCerca] = useState("");
  const [cliente, setCliente] = useState<{ id: string; denominazione: string } | null>(null);
  const [scelte, setScelte] = useState<Set<string>>(new Set());
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  useEffect(() => {
    setCerca("");
    setCliente(null);
    setErrore(null);
  }, [movimento?.id]);

  // Senza ricerca: i clienti il cui nome compare per intero nell'ordinante o nella causale.
  const proposti = useMemo(() => {
    if (!movimento || !clienti.data) return [];
    const q = normalizza(cerca.trim());
    if (q) return clienti.data.filter((c) => normalizza(c.denominazione).includes(q)).slice(0, 8);
    const testo = normalizza(`${movimento.ordinante ?? ""} ${movimento.causale ?? ""}`);
    return clienti.data
      .filter((c) => {
        const parole = normalizza(c.denominazione).split(/\W+/).filter((p) => p.length > 2);
        return parole.length > 0 && parole.every((p) => testo.includes(p));
      })
      .slice(0, 8);
  }, [movimento, clienti.data, cerca]);

  const rate = useQuery({
    queryKey: ["rate-da-incassare", cliente?.id],
    enabled: !!cliente,
    queryFn: async () => {
      const { data: r, error } = await supabase
        .from("quietanze")
        .select("id, numero_rata, dal, premio_lordo, polizza:polizze!inner(numero, cliente_id)")
        .eq("polizza.cliente_id", cliente!.id)
        .eq("stato", "da_incassare")
        .order("dal");
      if (error) throw error;
      return r as unknown as Rata[];
    },
  });

  // Proposta iniziale: l'unica rata con lo stesso importo del movimento.
  useEffect(() => {
    const uguali = rate.data?.filter((r) => Number(r.premio_lordo) === Number(movimento?.importo)) ?? [];
    setScelte(new Set(uguali.length === 1 ? [uguali[0]!.id] : []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate.data]);

  const totale = rate.data?.filter((r) => scelte.has(r.id)).reduce((t, r) => t + Number(r.premio_lordo), 0) ?? 0;
  const differenza = movimento ? Math.round((Number(movimento.importo) - totale) * 100) / 100 : 0;

  async function conferma() {
    if (differenza !== 0 || totale <= 0 || invio) return;
    setInvio(true);
    setErrore(null);
    const { error } = await supabase.rpc("abbina_movimento", { p_movimento: movimento!.id, p_cliente: cliente!.id, p_quietanze: [...scelte] });
    setInvio(false);
    if (error) return setErrore("Abbinamento non riuscito: una delle rate potrebbe essere già stata incassata. Riapri il pannello e riprova.");
    await Promise.all(["scadenze","movimenti_bancari", "rate-da-incassare", "panoramica", "scheda-cliente", "scheda-polizza"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
    toast.success(scelte.size === 1 ? "Rata incassata" : `${scelte.size} rate incassate`);
    onChiudi();
  }

  return (
    <Sheet open={!!movimento} onOpenChange={(o) => !o && onChiudi()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetTitle className="text-xl font-bold">Abbina il movimento</SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">Scegli il cliente e le rate pagate con questo accredito: alla conferma risultano incassate.</SheetDescription>
        {movimento && (
          <div className="mt-6 space-y-5">
            <div className="rounded-lg border bg-muted/60 p-4 text-sm">
              <div className="flex justify-between gap-3">
                <span>{data(movimento.data_operazione)}</span>
                <span className="text-base font-bold tabular-nums">{euro(movimento.importo)}</span>
              </div>
              {movimento.ordinante && <div className="mt-1 font-medium">{movimento.ordinante}</div>}
              {movimento.causale && <div className="mt-1 text-[13px] text-muted-foreground">{movimento.causale}</div>}
            </div>

            {!cliente ? (
              <div>
                <label htmlFor="am-cerca" className="eyebrow mb-1.5 block">
                  Cliente
                </label>
                <Input id="am-cerca" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca per nome…" />
                {!cerca.trim() && proposti.length > 0 && <p className="mt-3 text-[13px] text-muted-foreground">Nome trovato nell'ordinante o nella causale:</p>}
                <ul className="mt-2 divide-y rounded-lg border empty:hidden">
                  {proposti.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => setCliente(c)} className="block w-full px-3 py-2.5 text-left text-sm font-medium text-primary hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {c.denominazione}
                      </button>
                    </li>
                  ))}
                </ul>
                {proposti.length === 0 && <p className="mt-3 text-[13px] text-muted-foreground">{cerca.trim() ? "Nessun cliente con questo nome." : "Nessun cliente riconosciuto dal testo: cercalo per nome."}</p>}
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold">{cliente.denominazione}</span>
                  <Button variant="outline" size="sm" className="h-9" onClick={() => setCliente(null)}>
                    Cambia cliente
                  </Button>
                </div>
                {rate.isLoading ? (
                  <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground" role="status">
                    <Loader2 className="h-4 w-4 animate-spin" /> Caricamento…
                  </p>
                ) : !rate.data?.length ? (
                  <p className="mt-4 text-sm text-muted-foreground">{rate.error ? "Impossibile leggere le rate." : "Questo cliente non ha rate da incassare."}</p>
                ) : (
                  <>
                    <ul className="mt-4 divide-y rounded-lg border">
                      {rate.data.map((r) => (
                        <li key={r.id}>
                          <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/60">
                            <input
                              type="checkbox"
                              className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
                              checked={scelte.has(r.id)}
                              onChange={(e) => {
                                const n = new Set(scelte);
                                if (e.target.checked) n.add(r.id);
                                else n.delete(r.id);
                                setScelte(n);
                              }}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="font-mono text-[13px]">{r.polizza.numero}</span> · rata {r.numero_rata}
                              <span className="block text-[13px] text-muted-foreground">dal {data(r.dal)}</span>
                            </span>
                            <span className="font-medium tabular-nums">{euro(r.premio_lordo)}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-sm" aria-live="polite">
                      Selezionato <span className="font-semibold tabular-nums">{euro(totale)}</span> su {euro(movimento.importo)}.
                      {scelte.size > 0 && differenza !== 0 && (
                        <span className="mt-1 block font-medium text-destructive">
                          {differenza > 0 ? `Il movimento supera le rate di ${euro(differenza)}.` : `Mancano ${euro(-differenza)} per coprire le rate.`} Per confermare, gli importi devono coincidere.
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
              <Button className="h-10 px-5" disabled={invio || !cliente || scelte.size === 0 || differenza !== 0 || totale <= 0} onClick={conferma}>
                {invio && <Loader2 className="animate-spin" />}
                Conferma l'incasso
              </Button>
              <Button variant="outline" className="h-10" onClick={onChiudi}>
                Annulla
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
