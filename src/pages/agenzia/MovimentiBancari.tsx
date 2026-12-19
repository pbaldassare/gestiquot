import { aggiorna, descriviErrore } from "@/lib/cassa";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import AbbinaMovimento from "@/components/AbbinaMovimento";
import CaricaEstratto from "@/components/CaricaEstratto";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { Collegamento } from "@/components/Scheda";
import { stato, statiMovimento } from "@/lib/stati";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { data, euro } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Riga {
  id: string;
  data_operazione: string;
  data_valuta: string | null;
  importo: number;
  ordinante: string | null;
  causale: string | null;
  stato: string;
  cliente: { id: string; denominazione: string } | null;
  conto: { id: string; nome: string } | null;
}

export default function MovimentiBancari() {
  const { profilo } = useAuth();
  const [params, setParams] = useSearchParams();
  const conto = params.get("conto") ?? "";
  const qc = useQueryClient();
  const [carica, setCarica] = useState(false);
  const [daAbbinare, setDaAbbinare] = useState<Riga | null>(null);

  async function annulla(r: Riga) {
    if (
      !window.confirm(
        "Annullare l'abbinamento? Sarà ripristinato il residuo delle rate. Per i nuovi incassi verrà registrato uno storno in prima nota.",
      )
    )
      return;
    const { error } = await supabase.rpc("annulla_abbinamento", { p_movimento: r.id });
    if (error) return void toast.error(descriviErrore(error));
    await aggiorna(qc);
    toast.success("Abbinamento annullato");
  }
  const elenco = useTabella<{ id: string; nome: string; attivo: boolean }>("conti_correnti", "id,nome,attivo", { colonna: "nome" });
  if (elenco.isLoading) return <p role="status">Caricamento conti…</p>;
  if (elenco.error) return <p role="alert">Impossibile caricare i conti. Ricarica la pagina.</p>;
  const conti = elenco.data ?? [];
  const disattivati = conti.filter(c => !c.attivo).map(c => c.id);
  const mostraDisattivati = params.get("disattivati") === "1" || disattivati.includes(conto);
  const visibili = mostraDisattivati ? conti : conti.filter(c => c.attivo);

  return (
    <>
      <PageHeader titolo="Movimenti bancari">
        {disattivati.length > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mostraDisattivati}
              onChange={(e) => {
                const p = new URLSearchParams(params);
                p.delete("pagina");
                if (e.target.checked) p.set("disattivati", "1");
                else {
                  p.delete("disattivati");
                  if (disattivati.includes(conto)) p.delete("conto");
                }
                setParams(p, { replace: true });
              }}
            />
            Includi conti disattivati
          </label>
        )}
        {conti.length > 1 && (
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Conto</span>
            <select
              value={conto}
              onChange={(e) => {
                const id = e.target.value;
                setParams((p) => {
                  p.delete("pagina");
                  if (id) p.set("conto", id);
                  else p.delete("conto");
                  return p;
                });
              }}
              className="h-10 rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{disattivati.length && !mostraDisattivati ? "Conti attivi" : "Tutti i conti"}</option>
              {visibili.map(({ id, nome, attivo }) => (
                <option key={id} value={id}>
                  {nome}{!attivo && " (disattivato)"}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button className="h-10 px-5" onClick={() => setCarica(true)}>
          <Upload /> Carica estratto conto
        </Button>
        {profilo?.ruolo === "admin_agenzia" && (
          <Link
            to="/impostazioni?scheda=conti"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Gestisci i conti
          </Link>
        )}
      </PageHeader>
      <Elenco<Riga>
        remoto={{
          tabella: "movimenti_bancari",
          ordine: "data_operazione",
          discendente: true,
          colonne: ["data_operazione", "", "ordinante", "", "importo"],
          filtri: Object.keys(statiMovimento).map((stato) => ({ stato })),
          base: conto ? { conto_id: conto } : undefined,
          escludiConti: mostraDisattivati ? undefined : disattivati,
        }}
        chiave={(r) => r.id}
        testo={(r) => [r.ordinante, r.causale, r.cliente?.denominazione].join(" ")}
        segnapostoCerca="Ordinante, causale…"
        vuoto="Nessun movimento"
        tutti="Tutti"
        schede={Object.entries(statiMovimento).map(([k, v]) => ({ etichetta: v.label, filtro: (r: Riga) => r.stato === k }))}
        colonne={[
          {
            titolo: "Data",
            ordina: (r) => r.data_operazione,
            cella: (r) => (
              <Doppia su={data(r.data_operazione)} giu={r.data_valuta ? `Valuta ${data(r.data_valuta)}` : undefined} />
            ),
          },
          { titolo: "Conto", cella: (r) => r.conto?.nome ?? <span className="text-muted-foreground">—</span> },
          {
            titolo: "Ordinante",
            ordina: (r) => r.ordinante,
            cella: (r) => (
              <Doppia
                su={r.ordinante ?? "—"}
                giu={
                  r.cliente ? (
                    <Collegamento a={`/clienti/${r.cliente.id}`}>{r.cliente.denominazione}</Collegamento>
                  ) : undefined
                }
              />
            ),
          },
          {
            titolo: "Causale",
            className: "md:max-w-[22rem]",
            cella: (r) => <span className="text-[13px] text-muted-foreground md:line-clamp-2">{r.causale}</span>,
          },
          {
            titolo: "Importo",
            numero: true,
            ordina: (r) => Number(r.importo),
            cella: (r) => <span className="font-medium">{euro(r.importo)}</span>,
          },
          {
            titolo: "Stato",
            cella: (r) => (
              <StatoPill tono={stato(statiMovimento, r.stato).tono}>{stato(statiMovimento, r.stato).label}</StatoPill>
            ),
          },
          {
            titolo: "Azioni",
            numero: true,
            cella: (r) =>
              r.stato === "importato" && r.importo > 0 ? (
                <Button variant="outline" size="sm" className="h-9" onClick={() => setDaAbbinare(r)}>
                  <Link2 /> Abbina
                </Button>
              ) : r.stato === "abbinato" ? (
                <Button variant="outline" size="sm" className="h-9" onClick={() => annulla(r)}>
                  <Undo2 /> Annulla
                </Button>
              ) : null,
          },
        ]}
      />
      <CaricaEstratto aperto={carica} onChiudi={() => setCarica(false)} />
      <AbbinaMovimento movimento={daAbbinare} onChiudi={() => setDaAbbinare(null)} />
    </>
  );
}
