import { Collegamento } from "@/components/Scheda";
import { stato, statiSinistro } from "@/lib/stati";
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
  polizza: { id: string; numero: string; targa: string | null; cliente: { id: string; denominazione: string } | null } | null;
}

export default function Sinistri() {
  const q = useTabella<Riga>(
    "sinistri",
    "id, numero, tipo, stato, data_accadimento, data_denuncia, riserva, liquidato, polizza:polizze(id, numero, targa, cliente:clienti(id, denominazione))",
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
        tutti="Tutti"
        a={(r) => `/sinistri/${r.id}`}
        schede={Object.entries(statiSinistro).map(([k, v]) => ({ etichetta: v.label, filtro: (r: Riga) => r.stato === k }))}
        colonne={[
          { titolo: "Sinistro", ordina: (r) => r.numero, cella: (r) => <Doppia su={<Collegamento a={`/sinistri/${r.id}`} mono>{r.numero}</Collegamento>} giu={r.tipo} /> },
          { titolo: "Cliente", ordina: (r) => r.polizza?.cliente?.denominazione, cella: (r) => <Doppia
                su={r.polizza?.cliente ? <Collegamento a={`/clienti/${r.polizza.cliente.id}`}>{r.polizza.cliente.denominazione}</Collegamento> : "—"}
                giu={r.polizza ? <Collegamento a={`/polizze/${r.polizza.id}`}>{`Polizza ${r.polizza.numero}${r.polizza.targa ? ` · ${r.polizza.targa}` : ""}`}</Collegamento> : undefined}
              /> },
          { titolo: "Accaduto", ordina: (r) => r.data_accadimento, cella: (r) => <Doppia su={data(r.data_accadimento)} giu={`Denunciato ${data(r.data_denuncia)}`} /> },
          { titolo: "Riserva", numero: true, ordina: (r) => Number(r.riserva), cella: (r) => euro(r.riserva) },
          { titolo: "Liquidato", numero: true, ordina: (r) => Number(r.liquidato), cella: (r) => euro(r.liquidato) },
          { titolo: "Stato", cella: (r) => <StatoPill tono={stato(statiSinistro, r.stato).tono}>{stato(statiSinistro, r.stato).label}</StatoPill> },
        ]}
      />
    </>
  );
}
