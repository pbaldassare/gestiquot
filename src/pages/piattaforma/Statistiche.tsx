import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import PageHeader from "@/components/layout/PageHeader";
import Elenco from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { data, euro } from "@/lib/formato";

interface Riga {
  id: string;
  nome: string;
  attiva: boolean;
  utenti: number;
  clienti: number;
  polizze_attive: number;
  sinistri_aperti: number;
  premi_in_vigore: number;
  ultimo_accesso: string | null;
}

/** Numeri d'uso per agenzia: solo conteggi, nessun dato di dettaglio. */
export default function Statistiche() {
  const q = useQuery({
    queryKey: ["statistiche-piattaforma"],
    queryFn: async () => {
      const { data, error } = await supabase.from("riepilogo_statistiche").select("*").single();
      if (error) throw error;
      return data;
    },
  });
  const r = q.data;
  return (
    <>
      <PageHeader titolo="Statistiche" />
      {q.data && (
        <dl className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Agenzie attive", `${r.attive} su ${r.totale}`],
            ["Utenti", r.utenti],
            ["Polizze attive", r.polizze_attive],
            ["Premi in vigore", euro(r.premi_in_vigore)],
          ].map(([titolo, valore]) => (
            <div key={titolo} className="rounded-xl border bg-card px-5 py-4">
              <dt className="eyebrow">{titolo}</dt>
              <dd className="mt-1.5 text-[26px] font-bold leading-tight tabular-nums">{valore}</dd>
            </div>
          ))}
        </dl>
      )}
      <Elenco<Riga>
        remoto={{
          tabella: "statistiche",
          ordine: "nome",
          filtri: [],
          colonne: [
            "nome",
            "",
            "utenti",
            "clienti",
            "polizze_attive",
            "sinistri_aperti",
            "premi_in_vigore",
            "ultimo_accesso",
          ],
        }}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(x) => x.id}
        testo={(x) => x.nome}
        segnapostoCerca="Nome dell'agenzia…"
        vuoto="Nessuna agenzia"
        colonne={[
          { titolo: "Agenzia", ordina: (x) => x.nome, cella: (x) => <span className="font-medium">{x.nome}</span> },
          {
            titolo: "Stato",
            cella: (x) =>
              x.attiva ? <StatoPill tono="ok">Attiva</StatoPill> : <StatoPill tono="neutro">Non attiva</StatoPill>,
          },
          { titolo: "Utenti", numero: true, ordina: (x) => x.utenti, cella: (x) => x.utenti },
          { titolo: "Clienti", numero: true, ordina: (x) => x.clienti, cella: (x) => x.clienti },
          { titolo: "Polizze attive", numero: true, ordina: (x) => x.polizze_attive, cella: (x) => x.polizze_attive },
          { titolo: "Sinistri aperti", numero: true, ordina: (x) => x.sinistri_aperti, cella: (x) => x.sinistri_aperti },
          {
            titolo: "Premi in vigore",
            numero: true,
            ordina: (x) => Number(x.premi_in_vigore),
            cella: (x) => euro(x.premi_in_vigore),
          },
          {
            titolo: "Ultimo accesso",
            ordina: (x) => x.ultimo_accesso,
            cella: (x) => (x.ultimo_accesso ? data(x.ultimo_accesso) : "Mai"),
          },
        ]}
      />
    </>
  );
}
