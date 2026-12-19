import { Link } from "react-router-dom";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { type Colonna } from "@/components/Elenco";
import { euro, percento } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Ramo {
  id: number;
  codice: string;
  nome: string;
}
interface Riga {
  id: string;
  ragione_sociale: string;
  atteso: number;
  ricevuto: number;
  residuo: number;
  compagnie_provvigioni: { ramo_id: number; percentuale: number }[];
}

export default function ProvvigioniCompagnie() {
  const rami = useTabella<Ramo>("rami", "id, codice, nome", { colonna: "id" });
  const colonne: Colonna<Riga>[] = [
    {
      titolo: "Compagnia",
      ordina: (r) => r.ragione_sociale,
      cella: (r) => <span className="font-medium">{r.ragione_sociale}</span>,
    },
    {
      titolo: "Estratto",
      cella: (r) => (
        <Link className="font-medium text-primary hover:underline" to={"/estratti-conto?tipo=compagnie&id=" + r.id}>
          Estratto conto
        </Link>
      ),
    },
    { titolo: "Attese", numero: true, ordina: (r) => r.atteso, cella: (r) => euro(r.atteso) },
    { titolo: "Ricevute", numero: true, ordina: (r) => r.ricevuto, cella: (r) => euro(r.ricevuto) },
    { titolo: "Residuo", numero: true, ordina: (r) => r.residuo, cella: (r) => euro(r.residuo) },
    ...(rami.data ?? []).map(
      (ra): Colonna<Riga> => ({
        titolo: ra.nome,
        numero: true,
        cella: (r) => {
          const v = r.compagnie_provvigioni.find((x) => x.ramo_id === ra.id);
          return v ? percento(v.percentuale) : <span className="text-muted-foreground">—</span>;
        },
      }),
    ),
  ];

  return (
    <>
      <PageHeader
        titolo="Provvigioni compagnie"
        sottotitolo="Totali su tutte le quietanze e percentuali per ramo. Ricevute secondo lo stato registrato."
      />
      <Elenco<Riga>
        largo
        remoto={{
          tabella: "totali_compagnie",
          ordine: "ragione_sociale",
          colonne: ["ragione_sociale", "", "atteso", "ricevuto", "residuo"],
          filtri: [],
        }}
        testo={(r) => r.ragione_sociale}
        segnapostoCerca="Compagnia…"
        caricamento={rami.isLoading}
        errore={rami.error}
        chiave={(r) => r.id}
        vuoto="Nessuna compagnia"
        colonne={colonne}
      />
    </>
  );
}
