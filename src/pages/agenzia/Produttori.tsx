import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { usePortafoglioOmnia } from "@/hooks/usePortafoglioOmnia";
import ReteOmnia from "./ReteOmnia";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import ModuloLaterale, { oNull, type Valori } from "@/components/ModuloLaterale";
import { Collegamento } from "@/components/Scheda";
import StatoPill from "@/components/StatoPill";
import { Button } from "@/components/ui/button";
import { percento } from "@/lib/formato";
import { ibanValido, pulisciIban } from "@/lib/iban";

export interface Produttore {
  id: string;
  utente_id: string | null;
  nome: string;
  codice: string | null;
  codice_pv_omnia?: string | null;
  codice_fiscale: string | null;
  partita_iva: string | null;
  email: string | null;
  telefono: string | null;
  indirizzo: string | null;
  cap: string | null;
  comune: string | null;
  provincia: string | null;
  numero_rui: string | null;
  iban: string | null;
  inizio_collaborazione: string | null;
  provvigione_pct: number | null;
  attivo: boolean;
  note: string | null;
}
interface Riga extends Produttore {
  numero_clienti: number;
  numero_polizze: number;
}

const testi = [
  "nome",
  "codice",
  "codice_fiscale",
  "partita_iva",
  "email",
  "telefono",
  "indirizzo",
  "cap",
  "comune",
  "provincia",
  "numero_rui",
  "iban",
  "inizio_collaborazione",
  "note",
] as const;

/** Modulo dell'anagrafica produttore: nuovo (senza id) o modifica. */
export function ModuloProduttore({
  produttore,
  onChiudi,
}: {
  produttore: Partial<Produttore> | null;
  onChiudi: () => void;
}) {
  const qc = useQueryClient();
  const iniziale: Valori | null = produttore && {
    ...Object.fromEntries(testi.map((k) => [k, produttore[k] ?? ""])),
    provvigione_pct: produttore.provvigione_pct == null ? "" : String(produttore.provvigione_pct),
    attivo: produttore.attivo ?? true,
  };

  async function salva(v: Valori) {
    const pct = String(v.provvigione_pct).trim() ? Number(String(v.provvigione_pct).replace(",", ".")) : null;
    const iban = oNull(v.iban) && pulisciIban(String(v.iban));
    if (!oNull(v.nome)) throw new Error("Inserisci nome e cognome, o la ragione sociale.");
    if (pct != null && !(pct >= 0 && pct <= 100)) throw new Error("La percentuale deve stare tra 0 e 100.");
    if (iban && !ibanValido(iban)) throw new Error("L'IBAN non è valido.");
    const riga = {
      ...Object.fromEntries(testi.map((k) => [k, oNull(v[k])])),
      iban: iban || null,
      provvigione_pct: pct,
      attivo: !!v.attivo,
    };
    const r = produttore?.id
      ? await supabase.from("produttori").update(riga).eq("id", produttore.id).select("id")
      : await supabase.from("produttori").insert(riga).select("id");
    if (r.error || !r.data?.length) throw new Error("Salvataggio non riuscito. Riprova.");
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["produttori"] }),
      qc.invalidateQueries({ queryKey: ["scheda-produttore"] }),
    ]);
  }

  return (
    <ModuloLaterale
      // l'oggetto cambia a ogni render: il modulo riparte solo quando cambia il produttore aperto
      iniziale={iniziale}
      chiave={produttore ? (produttore.id ?? "nuovo") : null}
      onChiudi={onChiudi}
      titolo={produttore?.id ? "Modifica produttore" : "Nuovo produttore"}
      descrizione="Anagrafica, percentuale e dati per i pagamenti. L'accesso a Gestiquot si dà a parte, da Utenti."
      fatto={produttore?.id ? "Produttore aggiornato" : "Produttore aggiunto"}
      salva={salva}
      campi={[
        { k: "nome", label: "Nome e cognome o ragione sociale" },
        { k: "codice", label: "Codice" },
        {
          k: "provvigione_pct",
          label: "Percentuale di provvigione",
          tipo: "number",
          aiuto: "Quota del produttore sulle provvigioni, da 0 a 100.",
        },
        { k: "codice_fiscale", label: "Codice fiscale" },
        { k: "partita_iva", label: "Partita IVA" },
        { k: "numero_rui", label: "Numero di iscrizione al RUI" },
        { k: "email", label: "Email", tipo: "email" },
        { k: "telefono", label: "Telefono", tipo: "tel" },
        { k: "indirizzo", label: "Indirizzo" },
        { k: "cap", label: "CAP" },
        { k: "comune", label: "Comune" },
        { k: "provincia", label: "Provincia" },
        { k: "iban", label: "IBAN per i pagamenti" },
        { k: "inizio_collaborazione", label: "Inizio collaborazione", tipo: "date" },
        { k: "note", label: "Note" },
        {
          k: "attivo",
          label: "Produttore attivo",
          tipo: "spunta",
          aiuto: "Se non è attivo resta con il suo portafoglio e il suo storico.",
        },
      ]}
    />
  );
}

export default function Produttori() {
  const [nuovo, setNuovo] = useState(false);
  const [params] = useSearchParams();
  const omnia = usePortafoglioOmnia();
  if (["rete", "intermediari"].includes(params.get("vista") ?? "")) return <ReteOmnia />;

  return (
    <>
      <PageHeader titolo="Produttori">
        {omnia.data && <Button variant="outline" asChild><Link to="/produttori?vista=rete">Rete vendita Omnia</Link></Button>}
        {omnia.data && <Button variant="outline" asChild><Link to="/produttori?vista=intermediari">Intermediari dei titoli</Link></Button>}
        <Button className="h-10 px-5" onClick={() => setNuovo(true)}>
          <Plus /> Nuovo produttore
        </Button>
      </PageHeader>
      {omnia.data && <p className="mb-4 text-sm text-muted-foreground">
        Il codice identifica il punto vendita Omnia. I clienti sono assegnati quando tutte le loro polizze indicano lo stesso punto vendita.
      </p>}
      <Elenco<Riga>
        remoto={{
          tabella: "produttori",
          ordine: "nome",
          colonne: ["nome", "", "provvigione_pct", "numero_clienti", "numero_polizze"],
          filtri: [{ attivo: true }, { attivo: false }],
        }}
        chiave={(r) => r.id}
        testo={(r) => [r.nome, r.codice, r.email, r.numero_rui].join(" ")}
        segnapostoCerca="Nome, codice, email…"
        tutti="Tutti"
        a={(r) => `/produttori/${r.id}`}
        schede={[
          { etichetta: "Attivi", filtro: (r) => r.attivo },
          { etichetta: "Non attivi", filtro: (r) => !r.attivo },
        ]}
        vuoto="Nessun produttore"
        colonne={[
          {
            titolo: "Produttore",
            ordina: (r) => r.nome,
            cella: (r) => <Doppia su={<Collegamento a={`/produttori/${r.id}`}>{r.nome}</Collegamento>} giu={r.codice} />,
          },
          { titolo: "Contatti", cella: (r) => <Doppia su={r.telefono ?? "—"} giu={r.email} /> },
          {
            titolo: "Percentuale",
            numero: true,
            ordina: (r) => r.provvigione_pct,
            cella: (r) => percento(r.provvigione_pct),
          },
          { titolo: "Clienti", numero: true, ordina: (r) => r.numero_clienti, cella: (r) => r.numero_clienti },
          { titolo: "Polizze", numero: true, ordina: (r) => r.numero_polizze, cella: (r) => r.numero_polizze },
          {
            titolo: "Accesso",
            cella: (r) =>
              r.utente_id ? (
                <StatoPill tono="info">Con account</StatoPill>
              ) : (
                <StatoPill tono="neutro">Senza account</StatoPill>
              ),
          },
          {
            titolo: "Stato",
            cella: (r) =>
              r.attivo ? <StatoPill tono="ok">Attivo</StatoPill> : <StatoPill tono="neutro">Non attivo</StatoPill>,
          },
        ]}
      />
      <ModuloProduttore produttore={nuovo ? {} : null} onChiudi={() => setNuovo(false)} />
    </>
  );
}
