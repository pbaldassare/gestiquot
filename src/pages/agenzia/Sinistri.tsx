import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { data, euro } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Riga {
  id: string;
  numero: string;
  tipo: string;
  stato: string;
  data_accadimento: string;
  data_denuncia: string;
  riserva: number;
  liquidato: number;
  polizza: { numero: string; targa: string | null; cliente: { denominazione: string } | null } | null;
}

const stati: Record<string, { label: string; tono: "ok" | "attenzione" | "problema" | "neutro" | "info" }> = {
  aperto: { label: "Aperto", tono: "info" },
  in_istruttoria: { label: "In istruttoria", tono: "attenzione" },
  liquidato: { label: "Liquidato", tono: "ok" },
  respinto: { label: "Respinto", tono: "problema" },
  chiuso_senza_seguito: { label: "Chiuso senza seguito", tono: "neutro" },
};

export default function Sinistri() {
  const q = useTabella<Riga>(
    "sinistri",
    "id, numero, tipo, stato, data_accadimento, data_denuncia, riserva, liquidato, polizza:polizze(numero, targa, cliente:clienti(denominazione))",
    { colonna: "data_denuncia", crescente: false },
  );
  return (
    <>
      <PageHeader titolo="Sinistri" />
      <Elenco
        righe={q.data}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(r) => r.id}
        testo={(r) => [r.numero, r.tipo, r.polizza?.numero, r.polizza?.targa, r.polizza?.cliente?.denominazione].join(" ")}
        segnapostoCerca="Numero, targa, cliente…"
        vuoto="Nessun sinistro"
        schede={Object.entries(stati).map(([k, v]) => ({ etichetta: v.label, filtro: (r: Riga) => r.stato === k }))}
        colonne={[
          { titolo: "Sinistro", cella: (r) => <Doppia su={r.numero} giu={r.tipo} mono /> },
          { titolo: "Cliente", cella: (r) => <Doppia su={r.polizza?.cliente?.denominazione ?? "—"} giu={`Polizza ${r.polizza?.numero ?? "—"}${r.polizza?.targa ? ` · ${r.polizza.targa}` : ""}`} /> },
          { titolo: "Accaduto", cella: (r) => <Doppia su={data(r.data_accadimento)} giu={`Denunciato ${data(r.data_denuncia)}`} /> },
          { titolo: "Riserva", numero: true, cella: (r) => euro(r.riserva) },
          { titolo: "Liquidato", numero: true, cella: (r) => euro(r.liquidato) },
          { titolo: "Stato", cella: (r) => <StatoPill tono={stati[r.stato]?.tono ?? "neutro"}>{stati[r.stato]?.label ?? r.stato}</StatoPill> },
        ]}
      />
    </>
  );
}
