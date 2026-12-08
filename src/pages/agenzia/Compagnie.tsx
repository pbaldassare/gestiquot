import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { useTabella } from "@/lib/useTabella";

interface Riga {
  id: string;
  ragione_sociale: string;
  codice: string | null;
  partita_iva: string | null;
  email: string | null;
  telefono: string | null;
  attiva: boolean;
  polizze: { count: number }[];
}

export default function Compagnie() {
  const q = useTabella<Riga>("compagnie", "id, ragione_sociale, codice, partita_iva, email, telefono, attiva, polizze(count)", { colonna: "ragione_sociale" });
  return (
    <>
      <PageHeader titolo="Compagnie" />
      <Elenco
        righe={q.data}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(r) => r.id}
        testo={(r) => [r.ragione_sociale, r.codice, r.partita_iva].join(" ")}
        segnapostoCerca="Nome, codice, P.IVA…"
        vuoto="Nessuna compagnia"
        colonne={[
          { titolo: "Compagnia", cella: (r) => <Doppia su={r.ragione_sociale} giu={r.codice} /> },
          { titolo: "P.IVA", cella: (r) => <span className="font-mono text-[13px]">{r.partita_iva ?? "—"}</span> },
          { titolo: "Contatti", cella: (r) => <Doppia su={r.telefono ?? "—"} giu={r.email} /> },
          { titolo: "Polizze", numero: true, cella: (r) => r.polizze[0]?.count ?? 0 },
          { titolo: "Stato", cella: (r) => (r.attiva ? <StatoPill tono="ok">Attiva</StatoPill> : <StatoPill tono="neutro">Non attiva</StatoPill>) },
        ]}
      />
    </>
  );
}
