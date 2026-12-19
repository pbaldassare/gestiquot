import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import { Button } from "@/components/ui/button";
import { Collegamento } from "@/components/Scheda";
import StatoPill from "@/components/StatoPill";
import { data, euro } from "@/lib/formato";
import { supabase } from "@/lib/supabase";

const fonti = { incassati: "Incassati", insoluti: "Insoluti" };
type Fonte = keyof typeof fonti;
type Totali = {
  periodo: string;
  fonte: Fonte;
  titoli: number;
  premi: number;
  provvigioni: number;
  registrati: number;
  da_verificare: number;
};
type Titolo = {
  id: string;
  riga: number;
  fonte: Fonte;
  effetto: string;
  numero: string;
  denominazione: string;
  compagnia: string;
  intermediario: string | null;
  tipo: string;
  premio: number;
  provvigione: number;
  polizza_id: string | null;
  verifica: string | null;
};
const mese = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" });
const numero = (n: number) => n.toLocaleString("it-IT", { useGrouping: true });

export default function TitoliOmnia({ agenzia }: { agenzia: string }) {
  const [params, imposta] = useSearchParams();
  const intermediario = params.get("intermediario");
  const q = useQuery({
    queryKey: ["riepilogo_omnia_titoli", agenzia],
    queryFn: async () => {
      const { data, error } = await supabase.from("riepilogo_omnia_titoli").select("*")
        .eq("agenzia_id", agenzia).order("periodo", { ascending: false }).order("fonte");
      if (error) throw error;
      return data as Totali[];
    },
  });
  const periodi = Array.from(new Set(q.data?.map((t) => t.periodo)));
  const periodo = periodi.find((p) => p === params.get("periodo")) ?? periodi[0];
  return (
    <>
      <PageHeader titolo="Titoli importati da Omnia" sottotitolo="Situazione alla data di estrazione">
        <Button variant="outline" asChild><Link to="/omnia">Integrazione Omnia</Link></Button>
      </PageHeader>
      {q.isLoading && <p role="status">Caricamento dei report…</p>}
      {q.error && <p role="alert">Impossibile leggere i report Omnia.</p>}
      {q.isSuccess && !periodo && <p>Nessun report importato per questa agenzia.</p>}
      {periodo && (
        <>
          <label className="mb-4 flex items-center gap-3 text-sm font-medium">
            Mese del report
            <select className="rounded-md border bg-card px-3 py-2" value={periodo}
              onChange={(e) => imposta({ vista: "titoli", periodo: e.target.value })}>
              {periodi.map((p) => <option key={p} value={p}>{mese(p)}</option>)}
            </select>
          </label>
          {intermediario && <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
            <strong>Intermediario · {intermediario}</strong>
            <Link className="text-primary underline" to={"/produttori?vista=intermediari&periodo=" + periodo}>Intermediari</Link>
            <Link className="text-primary underline" to={"/omnia?vista=titoli&periodo=" + periodo}>Tutti i titoli</Link>
          </div>}
          {!intermediario && <section aria-label="Totali del mese prima dei filtri" className="grid gap-4 md:grid-cols-2">
            {q.data?.filter((t) => t.periodo === periodo).map((t) => (
              <article key={t.fonte} className="rounded-xl border bg-card p-5">
                <h2 className="font-semibold">{fonti[t.fonte]} · {numero(t.titoli)} titoli</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t.fonte === "incassati" ? "Per mese di incasso" : "Per data di effetto, incluse le scadenze future"}
                </p>
                <dl className="my-4 flex flex-wrap gap-x-8 gap-y-2 tabular-nums">
                  <div><dt className="text-sm">Premi</dt><dd className="text-xl font-semibold">{euro(t.premi)}</dd></div>
                  <div><dt className="text-sm">Provvigioni</dt><dd className="text-xl font-semibold">{euro(t.provvigioni)}</dd></div>
                </dl>
                <p className="text-sm">{numero(t.registrati)} in gestione · {numero(t.da_verificare)} da verificare</p>
              </article>
            ))}
          </section>}
          <p className="my-4 text-sm text-muted-foreground">
            I totali del mese includono le righe da verificare. Queste righe sono escluse dalle rate operative.
            Il report degli incassi indica solo il mese. L’importazione non genera movimenti di cassa.
          </p>
          <Elenco<Titolo>
            key={periodo}
            remoto={{
              tabella: "omnia_titoli", ordine: "effetto",
              colonne: ["effetto", "numero", "compagnia", "premio", "provvigione", ""],
              filtri: [{ fonte: "incassati" }, { fonte: "insoluti" }, { da_verificare: true }],
              base: { periodo, agenzia_id: agenzia, ...(intermediario && { intermediario }) },
            }}
            chiave={(r) => r.id} testo={(r) => r.numero} tutti="Tutti"
            segnapostoCerca="Polizza, contraente, compagnia o intermediario"
            schede={[
              { etichetta: "Incassati", filtro: (r) => r.fonte === "incassati" },
              { etichetta: "Insoluti", filtro: (r) => r.fonte === "insoluti" },
              { etichetta: "Da verificare", filtro: (r) => !!r.verifica },
            ]}
            vuoto="Nessun titolo per questi filtri."
            colonne={[
              { titolo: "Effetto", ordina: (r) => r.effetto,
                cella: (r) => <Doppia su={data(r.effetto)} giu={fonti[r.fonte] + " · " + r.tipo} /> },
              { titolo: "Polizza / contraente", ordina: (r) => r.numero,
                cella: (r) => <Doppia su={r.polizza_id ? <Collegamento a={`/polizze/${r.polizza_id}`}>{r.numero}</Collegamento> : r.numero} giu={r.denominazione} /> },
              { titolo: "Compagnia", ordina: (r) => r.compagnia,
                cella: (r) => <Doppia su={r.compagnia} giu={r.intermediario} /> },
              { titolo: "Premio", numero: true, ordina: (r) => r.premio, cella: (r) => euro(r.premio) },
              { titolo: "Provvigione", numero: true, ordina: (r) => r.provvigione, cella: (r) => euro(r.provvigione) },
              { titolo: "Importazione", cella: (r) => (
                <Doppia su={<StatoPill tono={r.verifica ? "attenzione" : "ok"}>{r.verifica ? "Da verificare" : "In gestione"}</StatoPill>}
                  giu={[r.verifica, "Riga " + r.riga].filter(Boolean).join(" · ")} />
              ) },
            ]}
          />
        </>
      )}
    </>
  );
}
