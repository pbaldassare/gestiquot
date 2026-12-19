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
  compagnie_provvigioni: { ramo_id: number; percentuale: number }[];
}

export default function ProvvigioniCompagnie() {
  const rami = useTabella<Ramo>("rami", "id, codice, nome", { colonna: "id" });
  const comp = useTabella<Riga>("compagnie", "id, ragione_sociale, compagnie_provvigioni(ramo_id, percentuale)", { colonna: "ragione_sociale" });

  const totali = useTabella<{id:string;atteso:number;ricevuto:number}>("totali_compagnie","*",{colonna:"id"});
  const perId = new Map(totali.data?.map(x=>[x.id,x]));
  const colonne: Colonna<Riga>[] = [
    { titolo: "Compagnia", cella: (r) => <span className="font-medium">{r.ragione_sociale}</span> },
    { titolo:"Estratto", cella:r=><Link className="font-medium text-primary hover:underline" to={"/estratti-conto?tipo=compagnie&id="+r.id}>Estratto conto</Link> },
    { titolo:"Attese", numero:true, cella:r=>euro(perId.get(r.id)?.atteso ?? 0) },
    { titolo:"Ricevute", numero:true, cella:r=>euro(perId.get(r.id)?.ricevuto ?? 0) },
    { titolo:"Residuo", numero:true, cella:r=>euro((perId.get(r.id)?.atteso ?? 0)-(perId.get(r.id)?.ricevuto ?? 0)) },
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
      <PageHeader titolo="Provvigioni compagnie" sottotitolo="Totali su tutte le quietanze e percentuali per ramo. Ricevute secondo lo stato registrato." />
      <Elenco
          largo
          righe={comp.data}
          caricamento={totali.isLoading || comp.isLoading || rami.isLoading}
          errore={totali.error ?? comp.error ?? rami.error}
          chiave={(r) => r.id}
          vuoto="Nessuna compagnia"
          colonne={colonne}
        />
    </>
  );
}
