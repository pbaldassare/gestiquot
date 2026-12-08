import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { data, euro } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Riga {
  id: string;
  numero: string;
  targa: string | null;
  decorrenza: string;
  scadenza: string;
  premio_lordo: number;
  frazionamento: string;
  stato: string;
  tipo: string;
  cliente: { denominazione: string } | null;
  compagnia: { ragione_sociale: string } | null;
  ramo: { nome: string } | null;
  produttore: { nome: string } | null;
}

export const statiPolizza: Record<string, { label: string; tono: "ok" | "attenzione" | "problema" | "neutro" | "info" }> = {
  attiva: { label: "Attiva", tono: "ok" },
  sospesa: { label: "Sospesa", tono: "attenzione" },
  scaduta: { label: "Scaduta", tono: "neutro" },
  annullata: { label: "Annullata", tono: "problema" },
  sostituita: { label: "Sostituita", tono: "neutro" },
};

export default function Polizze() {
  const q = useTabella<Riga>(
    "polizze",
    "id, numero, targa, decorrenza, scadenza, premio_lordo, frazionamento, stato, tipo, cliente:clienti(denominazione), compagnia:compagnie(ragione_sociale), ramo:rami(nome), produttore:utenti(nome)",
    { colonna: "scadenza" },
  );
  return (
    <>
      <PageHeader titolo="Polizze" />
      <Elenco
        righe={q.data}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(r) => r.id}
        testo={(r) => [r.numero, r.targa, r.cliente?.denominazione, r.compagnia?.ragione_sociale, r.ramo?.nome].join(" ")}
        segnapostoCerca="Numero, targa, cliente…"
        vuoto="Nessuna polizza"
        schede={Object.entries(statiPolizza).map(([k, v]) => ({ etichetta: v.label, filtro: (r: Riga) => r.stato === k }))}
        colonne={[
          { titolo: "Polizza", cella: (r) => <Doppia su={r.numero} giu={r.targa ?? r.ramo?.nome} mono /> },
          { titolo: "Cliente", cella: (r) => <Doppia su={r.cliente?.denominazione ?? "—"} giu={r.produttore?.nome ?? "Diretto agenzia"} /> },
          { titolo: "Ramo", cella: (r) => <Doppia su={r.ramo?.nome ?? "—"} giu={r.compagnia?.ragione_sociale} /> },
          { titolo: "Periodo", cella: (r) => <span className="tabular-nums">{data(r.decorrenza)} – {data(r.scadenza)}</span> },
          { titolo: "Premio lordo", numero: true, cella: (r) => <Doppia su={euro(r.premio_lordo)} giu={r.frazionamento} /> },
          {
            titolo: "Stato",
            cella: (r) => (
              <span className="inline-flex flex-wrap gap-1.5">
                <StatoPill tono={statiPolizza[r.stato]?.tono ?? "neutro"}>{statiPolizza[r.stato]?.label ?? r.stato}</StatoPill>
                {r.tipo === "rinnovo" && <StatoPill tono="info">Rinnovo</StatoPill>}
              </span>
            ),
          },
        ]}
      />
    </>
  );
}
