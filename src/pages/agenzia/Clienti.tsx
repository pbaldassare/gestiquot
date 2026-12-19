import { Collegamento } from "@/components/Scheda";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import { ClassePill } from "@/components/StatoPill";
import { tipiCliente as tipi } from "@/lib/stati";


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
  numero_polizze: number;
}


export default function Clienti() {
  return (
    <>
      <PageHeader titolo="Clienti" />
      <Elenco<Riga>
        remoto={{tabella:"clienti",ordine:"denominazione",colonne:["denominazione","","","comune","produttore_nome","numero_polizze"],filtri:Object.keys(tipi).map(tipo=>({tipo}))}}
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
          { titolo: "Polizze", numero: true, ordina: (r) => r.numero_polizze, cella: (r) => r.numero_polizze },
          { titolo: "Classe", cella: (r) => (r.classe ? <ClassePill nome={r.classe.nome} colore={r.classe.colore} /> : "—") },
        ]}
      />
    </>
  );
}
