import PageHeader from "@/components/layout/PageHeader";
import Elenco from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { euro } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Riga {
  id: string;
  nome: string;
  regola: string | null;
  soglia: number | null;
  ordine: number;
  clienti: { count: number }[];
}

const toni: Record<string, "ok" | "info" | "neutro"> = { Top: "ok", Standard: "info" };

export default function Classi() {
  const q = useTabella<Riga>("classi_clienti", "id, nome, regola, soglia, ordine, clienti(count)", { colonna: "ordine" });
  return (
    <>
      <PageHeader titolo="Classificazione clienti" />
      <Elenco
        righe={q.data}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(r) => r.id}
        vuoto="Nessuna classe"
        colonne={[
          { titolo: "Classe", cella: (r) => <StatoPill tono={toni[r.nome] ?? "neutro"}>{r.nome}</StatoPill> },
          { titolo: "Regola", cella: (r) => r.regola ?? <span className="text-muted-foreground">Assegnata a mano</span> },
          { titolo: "Soglia", numero: true, cella: (r) => (r.soglia == null ? "—" : euro(r.soglia)) },
          { titolo: "Clienti", numero: true, cella: (r) => r.clienti[0]?.count ?? 0 },
        ]}
      />
    </>
  );
}
