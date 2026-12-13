import { Collegamento } from "@/components/Scheda";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import { ClassePill } from "@/components/StatoPill";
import { tipiCliente as tipi } from "@/lib/stati";
import { useTabella } from "@/lib/useTabella";

interface Riga {
  id: string;
  tipo: string;
  denominazione: string;
  codice_fiscale: string | null;
  partita_iva: string | null;
  email: string | null;
  telefono: string | null;
  comune: string | null;
  provincia: string | null;
  classe: { nome: string; colore: string } | null;
  produttore: { nome: string } | null;
  polizze: { count: number }[];
}


export default function Clienti() {
  const q = useTabella<Riga>(
    "clienti",
    "id, tipo, denominazione, codice_fiscale, partita_iva, email, telefono, comune, provincia, classe:classi_clienti(nome, colore), produttore:produttori(nome), polizze(count)",
    { colonna: "denominazione" },
  );
  return (
    <>
      <PageHeader titolo="Clienti" />
      <Elenco
        righe={q.data}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(r) => r.id}
        testo={(r) => [r.denominazione, r.codice_fiscale, r.partita_iva, r.email, r.comune].join(" ")}
        segnapostoCerca="Nome, CF, P.IVA, comune…"
        vuoto="Nessun cliente"
        tutti="Tutti"
        a={(r) => `/clienti/${r.id}`}
        schede={Object.entries(tipi).map(([k, v]) => ({ etichetta: v, filtro: (r: Riga) => r.tipo === k }))}
        colonne={[
          { titolo: "Cliente", ordina: (r) => r.denominazione, cella: (r) => <Doppia su={<Collegamento a={`/clienti/${r.id}`}>{r.denominazione}</Collegamento>} giu={tipi[r.tipo]} /> },
          { titolo: "CF / P.IVA", cella: (r) => <span className="font-mono text-[13px]">{r.codice_fiscale ?? r.partita_iva ?? "—"}</span> },
          { titolo: "Contatti", cella: (r) => <Doppia su={r.telefono ?? "—"} giu={r.email} /> },
          { titolo: "Comune", ordina: (r) => r.comune, cella: (r) => (r.comune ? (r.provincia ? `${r.comune} (${r.provincia})` : r.comune) : "—") },
          { titolo: "Produttore", ordina: (r) => r.produttore?.nome, cella: (r) => r.produttore?.nome ?? <span className="text-muted-foreground">Diretto agenzia</span> },
          { titolo: "Polizze", numero: true, ordina: (r) => r.polizze[0]?.count ?? 0, cella: (r) => r.polizze[0]?.count ?? 0 },
          { titolo: "Classe", cella: (r) => (r.classe ? <ClassePill nome={r.classe.nome} colore={r.classe.colore} /> : "—") },
        ]}
      />
    </>
  );
}
