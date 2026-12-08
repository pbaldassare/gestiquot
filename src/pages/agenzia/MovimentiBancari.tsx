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
  cliente: { denominazione: string } | null;
}

const stati: Record<string, { label: string; tono: "ok" | "attenzione" | "neutro" | "info" }> = {
  importato: { label: "Da abbinare", tono: "attenzione" },
  abbinato: { label: "Abbinato", tono: "info" },
  ricongiunto: { label: "Ricongiunto", tono: "ok" },
  contabilizzato: { label: "Contabilizzato", tono: "neutro" },
};

export default function MovimentiBancari() {
  const q = useTabella<Riga>(
    "movimenti_bancari",
    "id, data_operazione, data_valuta, importo, ordinante, causale, stato, cliente:clienti(denominazione)",
    { colonna: "data_operazione", crescente: false },
  );
  return (
    <>
      <PageHeader titolo="Movimenti bancari" />
      <Elenco
        righe={q.data}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(r) => r.id}
        testo={(r) => [r.ordinante, r.causale, r.cliente?.denominazione].join(" ")}
        segnapostoCerca="Ordinante, causale…"
        vuoto="Nessun movimento"
        schede={Object.entries(stati).map(([k, v]) => ({ etichetta: v.label, filtro: (r: Riga) => r.stato === k }))}
        colonne={[
          { titolo: "Data", cella: (r) => <Doppia su={data(r.data_operazione)} giu={r.data_valuta ? `Valuta ${data(r.data_valuta)}` : undefined} /> },
          { titolo: "Ordinante", cella: (r) => <Doppia su={r.ordinante ?? "—"} giu={r.cliente ? `Cliente: ${r.cliente.denominazione}` : undefined} /> },
          { titolo: "Causale", className: "md:max-w-[22rem]", cella: (r) => <span className="text-[13px] text-muted-foreground md:line-clamp-2">{r.causale}</span> },
          { titolo: "Importo", numero: true, cella: (r) => <span className="font-medium">{euro(r.importo)}</span> },
          { titolo: "Stato", cella: (r) => <StatoPill tono={stati[r.stato]?.tono ?? "neutro"}>{stati[r.stato]?.label ?? r.stato}</StatoPill> },
        ]}
      />
    </>
  );
}
