import { Link } from "react-router-dom";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import { euro, percento } from "@/lib/formato";

interface Utente {
  id: string;
  nome: string;
  email: string | null;
  provvigione_pct: number | null;
}
interface Riga extends Utente {
  quietanze: number;
  maturato: number;
  pagato: number;
}
export default function ProvvigioniProduttori() {
  return (
    <>
      <PageHeader titolo="Provvigioni produttori" />
      <Elenco<Riga>
        remoto={{
          tabella: "totali_produttori",
          ordine: "nome",
          colonne: ["nome", "", "provvigione_pct", "quietanze", "maturato", "pagato", "residuo"],
          filtri: [],
        }}
        testo={(r) => r.nome}
        segnapostoCerca="Produttore, email…"
        chiave={(r) => r.id}
        vuoto="Nessun produttore. Aggiungine uno da Produttori."
        a={(r) => `/produttori/${r.id}`}
        colonne={[
          { titolo: "Produttore", ordina: (r) => r.nome, cella: (r) => <Doppia su={r.nome} giu={r.email} /> },
          {
            titolo: "Estratto",
            cella: (r) => (
              <Link className="font-medium text-primary hover:underline" to={"/estratti-conto?tipo=produttori&id=" + r.id}>
                Estratto conto
              </Link>
            ),
          },
          { titolo: "Percentuale", numero: true, cella: (r) => percento(r.provvigione_pct) },
          { titolo: "Quietanze", numero: true, cella: (r) => r.quietanze },
          { titolo: "Maturato", numero: true, cella: (r) => euro(r.maturato) },
          { titolo: "Pagato", numero: true, cella: (r) => euro(r.pagato) },
          {
            titolo: "Da pagare",
            numero: true,
            ordina: (r) => r.maturato - r.pagato,
            cella: (r) => <span className="font-semibold">{euro(r.maturato - r.pagato)}</span>,
          },
        ]}
      />
    </>
  );
}
