import { Link } from "react-router-dom";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import ModuloLaterale, { oNull, type Valori } from "@/components/ModuloLaterale";
import StatoPill from "@/components/StatoPill";
import { Button } from "@/components/ui/button";

interface Riga {
  id: string;
  ragione_sociale: string;
  codice: string | null;
  partita_iva: string | null;
  email: string | null;
  telefono: string | null;
  attiva: boolean;
  numero_polizze: number;
}

export default function Compagnie() {
  const qc = useQueryClient();
  const [bozza, setBozza] = useState<(Valori & { id?: string }) | null>(null);

  async function salva(v: Valori) {
    const ragione_sociale = String(v.ragione_sociale).trim();
    const piva = oNull(v.partita_iva);
    if (!ragione_sociale) throw new Error("Inserisci la ragione sociale.");
    if (piva && !/^\d{11}$/.test(piva)) throw new Error("La partita IVA deve avere 11 cifre.");
    const riga = {
      ragione_sociale,
      codice: oNull(v.codice),
      partita_iva: piva,
      email: oNull(v.email),
      telefono: oNull(v.telefono),
      attiva: !!v.attiva,
    };
    const r = bozza?.id
      ? await supabase.from("compagnie").update(riga).eq("id", bozza.id).select("id")
      : await supabase.from("compagnie").insert(riga).select("id");
    if (r.error || !r.data?.length) throw new Error("Salvataggio non riuscito. Riprova.");
    await qc.invalidateQueries({ queryKey: ["compagnie"] });
  }

  return (
    <>
      <PageHeader titolo="Compagnie">
        <Button
          className="h-10 px-5"
          onClick={() =>
            setBozza({ ragione_sociale: "", codice: "", partita_iva: "", email: "", telefono: "", attiva: true })
          }
        >
          <Plus /> Nuova compagnia
        </Button>
      </PageHeader>
      <Elenco<Riga>
        remoto={{
          tabella: "compagnie",
          ordine: "ragione_sociale",
          colonne: ["ragione_sociale", "", "", "", "numero_polizze"],
          filtri: [],
        }}
        chiave={(r) => r.id}
        testo={(r) => [r.ragione_sociale, r.codice, r.partita_iva].join(" ")}
        segnapostoCerca="Nome, codice, P.IVA…"
        vuoto="Nessuna compagnia"
        colonne={[
          {
            titolo: "Compagnia",
            ordina: (r) => r.ragione_sociale,
            cella: (r) => <Doppia su={r.ragione_sociale} giu={r.codice} />,
          },
          {
            titolo: "Estratto",
            cella: (r) => (
              <Link className="font-medium text-primary hover:underline" to={"/estratti-conto?tipo=compagnie&id=" + r.id}>
                Estratto conto
              </Link>
            ),
          },
          { titolo: "P.IVA", cella: (r) => <span className="font-mono text-[13px]">{r.partita_iva ?? "—"}</span> },
          { titolo: "Contatti", cella: (r) => <Doppia su={r.telefono ?? "—"} giu={r.email} /> },
          { titolo: "Polizze", numero: true, ordina: (r) => r.numero_polizze, cella: (r) => r.numero_polizze },
          {
            titolo: "Stato",
            cella: (r) =>
              r.attiva ? <StatoPill tono="ok">Attiva</StatoPill> : <StatoPill tono="neutro">Non attiva</StatoPill>,
          },
          {
            titolo: "Azioni",
            numero: true,
            cella: (r) => (
              <Button
                variant="outline"
                size="sm"
                className="h-9"
                aria-label={`Modifica ${r.ragione_sociale}`}
                onClick={() =>
                  setBozza({
                    id: r.id,
                    ragione_sociale: r.ragione_sociale,
                    codice: r.codice ?? "",
                    partita_iva: r.partita_iva ?? "",
                    email: r.email ?? "",
                    telefono: r.telefono ?? "",
                    attiva: r.attiva,
                  })
                }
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
        titolo={bozza?.id ? "Modifica compagnia" : "Nuova compagnia"}
        descrizione="Anagrafica della compagnia. Le percentuali per ramo stanno in Provvigioni compagnie."
        fatto={bozza?.id ? "Compagnia aggiornata" : "Compagnia aggiunta"}
        salva={salva}
        campi={[
          { k: "ragione_sociale", label: "Ragione sociale" },
          { k: "codice", label: "Codice" },
          { k: "partita_iva", label: "Partita IVA" },
          { k: "email", label: "Email", tipo: "email" },
          { k: "telefono", label: "Telefono", tipo: "tel" },
          {
            k: "attiva",
            label: "Compagnia attiva",
            tipo: "spunta",
            aiuto: "Una compagnia non attiva resta con le sue polizze.",
          },
        ]}
      />
    </>
  );
}
