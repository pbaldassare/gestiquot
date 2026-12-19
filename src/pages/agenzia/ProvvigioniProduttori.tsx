import { Link } from "react-router-dom";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import { euro, percento } from "@/lib/formato";
import { usePortafoglioOmnia } from "@/hooks/usePortafoglioOmnia";
import { Button } from "@/components/ui/button";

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
  const omnia = usePortafoglioOmnia();
  return (
    <>
      <PageHeader titolo="Provvigioni produttori">
        {omnia.data && <Button asChild><Link to="/produttori?vista=rete">Provvigioni rete Omnia</Link></Button>}
      </PageHeader>
      {omnia.data && <p className="mb-4 text-sm text-muted-foreground">
        Qui trovi le registrazioni per singola rata. I totali mensili di Omnia sono disponibili in Provvigioni rete Omnia.
      </p>}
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
          { titolo: "Maturato", numero: true, cella: (r) => euro(omnia.data && !r.quietanze ? null : r.maturato) },
          { titolo: "Pagato", numero: true, cella: (r) => euro(omnia.data && !r.quietanze ? null : r.pagato) },
          {
            titolo: "Da pagare",
            numero: true,
            ordina: (r) => r.maturato - r.pagato,
            cella: (r) => <span className="font-semibold">{euro(omnia.data && !r.quietanze ? null : r.maturato - r.pagato)}</span>,
          },
        ]}
      />
    </>
  );
}
