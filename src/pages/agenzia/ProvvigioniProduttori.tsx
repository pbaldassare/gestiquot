import { useMemo } from "react";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import { euro, percento } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Utente {
  id: string;
  nome: string;
  email: string;
  ruolo: string;
  provvigione_pct: number | null;
}
interface Provvigione {
  produttore_id: string | null;
  importo_compagnia: number;
  importo_produttore: number;
  stato_produttore: string;
}
interface Riga extends Utente {
  quietanze: number;
  maturato: number;
  pagato: number;
  daPagare: number;
}

export default function ProvvigioniProduttori() {
  const u = useTabella<Utente>("utenti", "id, nome, email, ruolo, provvigione_pct", { colonna: "nome" });
  const p = useTabella<Provvigione>("provvigioni", "produttore_id, importo_compagnia, importo_produttore, stato_produttore", { colonna: "id" });

  const righe = useMemo(() => {
    if (!u.data || !p.data) return undefined;
    return u.data
      .filter((x) => x.ruolo === "produttore")
      .map((x): Riga => {
        const sue = p.data!.filter((v) => v.produttore_id === x.id);
        const somma = (l: Provvigione[]) => l.reduce((t, v) => t + Number(v.importo_produttore), 0);
        return {
          ...x,
          quietanze: sue.length,
          maturato: somma(sue),
          pagato: somma(sue.filter((v) => v.stato_produttore === "pagata")),
          daPagare: somma(sue.filter((v) => v.stato_produttore !== "pagata")),
        };
      });
  }, [u.data, p.data]);

  return (
    <>
      <PageHeader titolo="Provvigioni produttori" />
      <Elenco
        righe={righe}
        caricamento={u.isLoading || p.isLoading}
        errore={u.error ?? p.error}
        chiave={(r) => r.id}
        vuoto="Nessun produttore. Invitane uno da Utenti."
        colonne={[
          { titolo: "Produttore", ordina: (r) => r.nome || r.email, cella: (r) => <Doppia su={r.nome || r.email} giu={r.email} /> },
          { titolo: "Percentuale", numero: true, cella: (r) => percento(r.provvigione_pct) },
          { titolo: "Quietanze", numero: true, cella: (r) => r.quietanze },
          { titolo: "Maturato", numero: true, cella: (r) => euro(r.maturato) },
          { titolo: "Pagato", numero: true, cella: (r) => euro(r.pagato) },
          { titolo: "Da pagare", numero: true, ordina: (r) => r.daPagare, cella: (r) => <span className="font-semibold">{euro(r.daPagare)}</span> },
        ]}
      />
    </>
  );
}
