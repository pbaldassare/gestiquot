import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import Elenco, { Doppia } from "@/components/Elenco";
import { Collegamento } from "@/components/Scheda";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { euro } from "@/lib/formato";
import { supabase } from "@/lib/supabase";

type Fonte = "incassati" | "insoluti";
type Valori = { premi: number; provvigioni: number };
type Totali = Valori & {
  periodo: string;
  fonte: Fonte;
  produttori: number;
  quota_pv: number;
  senza_pv: number;
};
type Riga = Valori & {
  id: string;
  nome: string | null;
  codice: string | null;
  produttore_id: string | null;
  attivo: boolean | null;
  punto_vendita: string;
  quota_pv: number;
};
type Intermediario = Valori & {
  id: string;
  nome: string;
  titoli: number;
  polizze: number;
  senza_polizza: number;
};
const mese = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" });

export default function ReteOmnia() {
  const { profilo } = useAuth();
  const agenzia_id = profilo!.agenzia_id!;
  const [params, imposta] = useSearchParams();
  const intermediari = params.get("vista") === "intermediari";
  const fonte: Fonte = params.get("fonte") === "insoluti" ? "insoluti" : "incassati";
  const q = useQuery({
    queryKey: ["riepilogo-omnia-rete", agenzia_id],
    queryFn: async () => {
      const { data, error } = await supabase.from("riepilogo_omnia_rete").select("*")
        .eq("agenzia_id", agenzia_id).order("periodo", { ascending: false }).order("fonte");
      if (error) throw error;
      return data as Totali[];
    },
  });
  const periodi = [...new Set(q.data?.map((t) => t.periodo))];
  const periodo = periodi.find((p) => p === params.get("periodo")) ?? periodi[0];
  const totali = q.data?.filter((t) => t.periodo === periodo);
  const corrente = totali?.find((t) => t.fonte === fonte);
  return (
    <>
      <PageHeader titolo={intermediari ? "Intermediari dei titoli" : "Rete vendita Omnia"}
        sottotitolo={profilo?.agenzia?.nome}>
        <Button variant="outline" asChild><Link to="/produttori">Produttori</Link></Button>
        <Button asChild>
          <Link to={"/produttori?vista=" + (intermediari ? "rete" : "intermediari") + (periodo ? "&periodo=" + periodo : "")}>
            {intermediari ? "Rete vendita" : "Intermediari dei titoli"}
          </Link>
        </Button>
      </PageHeader>
      {q.isLoading && <p role="status">Caricamento…</p>}
      {q.error && <p role="alert">Riepiloghi Omnia non disponibili.</p>}
      {q.isSuccess && !periodo && <p>Nessun mese importato per questa agenzia.</p>}
      {periodo && (
        <>
          <label className="mb-4 flex items-center gap-3 text-sm font-medium">
            Mese del report
            <select className="rounded-md border bg-card px-3 py-2" value={periodo}
              onChange={(e) => imposta({ vista: intermediari ? "intermediari" : "rete", periodo: e.target.value, fonte })}>
              {periodi.map((p) => <option key={p} value={p}>{mese(p)}</option>)}
            </select>
          </label>
          {intermediari ? (
            <>
              <p className="mb-4 text-sm text-muted-foreground">
                Il report indica l’intermediario del titolo. Una polizza può avere un punto vendita diverso.
                Seleziona un intermediario per vedere i suoi titoli.
              </p>
              <Elenco<Intermediario>
                remoto={{ tabella: "omnia_intermediari", ordine: "nome", filtri: [], base: { agenzia_id, periodo },
                  colonne: ["nome", "titoli", "polizze", "senza_polizza", "premi", "provvigioni"] }}
                chiave={(r) => r.id} testo={(r) => r.nome} segnapostoCerca="Intermediario"
                a={(r) => "/omnia?" + new URLSearchParams({ vista: "titoli", periodo, intermediario: r.nome })}
                vuoto="Nessun intermediario per questi filtri."
                colonne={[
                  { titolo: "Intermediario", cella: (r) => r.nome, ordina: (r) => r.nome },
                  { titolo: "Titoli", numero: true, cella: (r) => r.titoli, ordina: (r) => r.titoli },
                  { titolo: "Polizze collegate", numero: true, cella: (r) => r.polizze, ordina: (r) => r.polizze },
                  { titolo: "Titoli senza polizza", numero: true, cella: (r) => r.senza_polizza, ordina: (r) => r.senza_polizza },
                  { titolo: "Premi", numero: true, cella: (r) => euro(r.premi), ordina: (r) => r.premi },
                  { titolo: "Provvigioni titolo", numero: true, cella: (r) => euro(r.provvigioni), ordina: (r) => r.provvigioni },
                ]}
              />
            </>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                {totali?.map((t) => (
                  <button type="button" key={t.fonte} aria-pressed={t.fonte === fonte}
                    className="rounded-xl border bg-card p-5 text-left aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"
                    onClick={() => imposta({ vista: "rete", periodo, fonte: t.fonte })}>
                    <span className="block text-sm font-medium">
                      {t.fonte === "incassati" ? "Provvigioni P.V. sugli incassi" : "Provvigioni P.V. sugli insoluti"}
                    </span>
                    <strong className="mt-1 block text-2xl tabular-nums text-primary">{euro(t.quota_pv)}</strong>
                    <span className="text-sm text-muted-foreground">{t.produttori} punti vendita · Premi {euro(t.premi)}</span>
                  </button>
                ))}
              </div>
              <p className="my-4 text-sm text-muted-foreground">
                I totali del mese provengono dai report Omnia. Le quote dei punti vendita non attestano un pagamento.
                {corrente && " Premi senza punto vendita indicato · " + euro(corrente.senza_pv)}
              </p>
              <Elenco<Riga> key={periodo + fonte}
                remoto={{ tabella: "omnia_rete", ordine: "quota_pv", discendente: true,
                  colonne: ["nome", "premi", "provvigioni", "quota_pv"], filtri: [], base: { agenzia_id, periodo, fonte } }}
                testo={(r) => r.punto_vendita} chiave={(r) => r.id} segnapostoCerca="Punto vendita o codice"
                vuoto="Nessun punto vendita per questi filtri."
                colonne={[
                  { titolo: "Punto vendita", ordina: (r) => r.nome, cella: (r) => r.produttore_id ?
                    <Doppia su={<Collegamento a={"/produttori/" + r.produttore_id}>{r.nome}</Collegamento>}
                      giu={r.codice + (r.attivo ? "" : " · Non attivo")} /> : "Senza punto vendita" },
                  { titolo: "Premi", numero: true, cella: (r) => euro(r.premi), ordina: (r) => r.premi },
                  { titolo: "Provvigioni totali", numero: true, cella: (r) => euro(r.provvigioni), ordina: (r) => r.provvigioni },
                  { titolo: "Quota P.V.", numero: true, cella: (r) => euro(r.quota_pv), ordina: (r) => r.quota_pv },
                ]}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
