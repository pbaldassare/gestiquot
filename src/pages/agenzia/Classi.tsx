import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import PageHeader from "@/components/layout/PageHeader";
import Elenco from "@/components/Elenco";
import ModuloLaterale, { type Valori } from "@/components/ModuloLaterale";
import { ClassePill } from "@/components/StatoPill";
import { Button } from "@/components/ui/button";
import { euro } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Riga {
  id: string;
  nome: string;
  colore: string;
  regola: string;
  soglia: number | null;
  ordine: number;
  clienti: { count: number }[];
}

const regole: Record<string, string> = { manuale: "Assegnata a mano", premio: "Automatica per premio", numero_polizze: "Automatica per numero di polizze" };

export default function Classi() {
  const qc = useQueryClient();
  const q = useTabella<Riga>("classi_clienti", "id, nome, colore, regola, soglia, ordine, clienti(count)", { colonna: "ordine" });
  const [bozza, setBozza] = useState<(Valori & { id?: string }) | null>(null);

  async function salva(v: Valori) {
    const nome = String(v.nome).trim();
    if (!nome) throw new Error("Dai un nome alla classe.");
    const soglia = v.regola === "manuale" ? null : Number(String(v.soglia).replace(",", "."));
    if (soglia != null && !(soglia > 0)) throw new Error("Inserisci una soglia maggiore di zero.");
    const riga = { nome, colore: v.colore, regola: v.regola, soglia };
    const r = bozza?.id
      ? await supabase.from("classi_clienti").update(riga).eq("id", bozza.id).select("id")
      : await supabase.from("classi_clienti").insert({ ...riga, ordine: Math.max(0, ...(q.data ?? []).map((x) => x.ordine)) + 1 }).select("id");
    if (r.error || !r.data?.length) throw new Error("Salvataggio non riuscito. Riprova.");
    await qc.invalidateQueries({ queryKey: ["classi_clienti"] });
  }

  return (
    <>
      <PageHeader titolo="Classificazione clienti">
        <Button className="h-10 px-5" onClick={() => setBozza({ nome: "", colore: "#64748b", regola: "manuale", soglia: "" })}>
          <Plus /> Nuova classe
        </Button>
      </PageHeader>
      <Elenco
        righe={q.data}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(r) => r.id}
        vuoto="Nessuna classe"
        colonne={[
          { titolo: "Classe", cella: (r) => <ClassePill nome={r.nome} colore={r.colore} /> },
          { titolo: "Regola", cella: (r) => regole[r.regola] ?? r.regola },
          { titolo: "Soglia", numero: true, cella: (r) => (r.soglia == null ? "—" : r.regola === "numero_polizze" ? `${r.soglia} polizze` : euro(r.soglia)) },
          { titolo: "Clienti", numero: true, cella: (r) => r.clienti[0]?.count ?? 0 },
          {
            titolo: "Azioni",
            numero: true,
            cella: (r) => (
              <Button
                variant="outline"
                size="sm"
                className="h-9"
                aria-label={`Modifica ${r.nome}`}
                onClick={() => setBozza({ id: r.id, nome: r.nome, colore: r.colore, regola: r.regola, soglia: r.soglia == null ? "" : String(r.soglia) })}
              >
                <Pencil /> Modifica
              </Button>
            ),
          },
        ]}
      />
      <ModuloLaterale
        iniziale={bozza}
        onChiudi={() => setBozza(null)}
        titolo={bozza?.id ? "Modifica classe" : "Nuova classe"}
        descrizione="Nome, colore e regola con cui i clienti entrano nella classe."
        fatto={bozza?.id ? "Classe aggiornata" : "Classe aggiunta"}
        salva={salva}
        campi={[
          { k: "nome", label: "Nome" },
          { k: "colore", label: "Colore", tipo: "color" },
          { k: "regola", label: "Regola", tipo: "select", opzioni: Object.entries(regole) },
          {
            k: "soglia",
            label: "Soglia",
            tipo: "number",
            mostra: (v) => v.regola !== "manuale",
            aiuto: "Premio annuo in euro, oppure numero di polizze, da cui il cliente entra nella classe.",
          },
        ]}
      />
    </>
  );
}
