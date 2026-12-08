import PageHeader from "@/components/layout/PageHeader";
import Elenco, { type Colonna } from "@/components/Elenco";
import { percento } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Ramo {
  id: number;
  codice: string;
  nome: string;
}
interface Riga {
  id: string;
  ragione_sociale: string;
  compagnie_provvigioni: { ramo_id: number; percentuale: number }[];
}

export default function ProvvigioniCompagnie() {
  const rami = useTabella<Ramo>("rami", "id, codice, nome", { colonna: "id" });
  const comp = useTabella<Riga>("compagnie", "id, ragione_sociale, compagnie_provvigioni(ramo_id, percentuale)", { colonna: "ragione_sociale" });

  const colonne: Colonna<Riga>[] = [
    { titolo: "Compagnia", cella: (r) => <span className="font-medium">{r.ragione_sociale}</span> },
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
      <PageHeader titolo="Provvigioni compagnie" sottotitolo="Percentuale riconosciuta dalla compagnia sul premio netto, per ramo" />
      <Elenco
          largo
          righe={comp.data}
          caricamento={comp.isLoading || rami.isLoading}
          errore={comp.error ?? rami.error}
          chiave={(r) => r.id}
          vuoto="Nessuna compagnia"
          colonne={colonne}
        />
    </>
  );
}
