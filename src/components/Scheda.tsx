import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Percorso in cima alla scheda: ogni tappa tranne l'ultima è un link. */
export function Percorso({ tappe }: { tappe: { label: string; a?: string }[] }) {
  const { state } = useLocation();
  const elenco = typeof state?.elenco === "string" ? state.elenco : "";
  return (
    <nav aria-label="Percorso" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground">
        {tappe.map((t, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight aria-hidden className="h-3.5 w-3.5" />}
            {t.a ? (
              <Link
                to={elenco.split("?")[0] === t.a ? elenco : t.a}
                className="text-primary underline-offset-4 hover:underline"
              >
                {t.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-medium text-foreground">
                {t.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Testata della scheda: titolo, pillole di stato, righe di contesto con link. */
export function Testata({
  titolo,
  mono,
  pillole,
  sotto,
}: {
  titolo: string;
  mono?: boolean;
  pillole?: ReactNode;
  sotto?: ReactNode;
}) {
  return (
    <header className="mb-6 rounded-xl border bg-card px-6 py-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className={cn("text-[26px] font-bold leading-tight", mono && "font-mono tracking-tight")}>{titolo}</h1>
        {pillole && <div className="flex flex-wrap gap-1.5">{pillole}</div>}
      </div>
      {sotto && <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-muted-foreground">{sotto}</div>}
    </header>
  );
}

/** Colonna principale + colonna di riepilogo (sotto, su telefono). */
export function Corpo({ principale, laterale }: { principale: ReactNode; laterale?: ReactNode }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-6">{principale}</div>
      {laterale && <aside className="space-y-6 lg:sticky lg:top-24">{laterale}</aside>}
    </div>
  );
}

export function Sezione({
  titolo,
  conteggio,
  azioni,
  children,
  piatta,
}: {
  titolo: string;
  conteggio?: number;
  azioni?: ReactNode;
  children: ReactNode;
  piatta?: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card" aria-label={titolo}>
      <div className="flex items-center gap-3 border-b px-6 py-3.5">
        <h2 className="text-[17px] font-semibold">{titolo}</h2>
        {conteggio != null && <span className="text-[13px] tabular-nums text-muted-foreground">{conteggio}</span>}
        {azioni && <div className="ml-auto">{azioni}</div>}
      </div>
      <div className={piatta ? undefined : "px-6 py-5"}>{children}</div>
    </section>
  );
}

/** Coppie etichetta/valore. */
export function Dati({
  voci,
  colonne = 2,
}: {
  voci: { label: string; valore: ReactNode; mono?: boolean }[];
  colonne?: 1 | 2 | 3;
}) {
  return (
    <dl
      className={cn(
        "grid gap-x-8 gap-y-4",
        colonne === 2 && "sm:grid-cols-2",
        colonne === 3 && "sm:grid-cols-2 xl:grid-cols-3",
      )}
    >
      {voci.map((v) => (
        <div key={v.label} className="min-w-0">
          <dt className="eyebrow mb-1">{v.label}</dt>
          <dd className={cn("break-words text-[14px]", v.mono && "font-mono text-[13px]")}>{v.valore ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Riga di un elenco dentro una sezione, cliccabile per intero tramite il link principale. */
export function Riga({
  a,
  titolo,
  dettaglio,
  destra,
  pillole,
}: {
  a?: string;
  titolo: ReactNode;
  dettaglio?: ReactNode;
  destra?: ReactNode;
  pillole?: ReactNode;
}) {
  return (
    <li className={cn("relative flex flex-wrap items-center gap-x-4 gap-y-1.5 px-6 py-3.5", a && "hover:bg-muted/40")}>
      <div className="min-w-0 flex-1">
        <div className="font-medium">
          {a ? (
            <Link
              to={a}
              className="text-primary underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {titolo}
            </Link>
          ) : (
            titolo
          )}
        </div>
        {dettaglio && <div className="text-[13px] text-muted-foreground">{dettaglio}</div>}
      </div>
      {pillole && <div className="flex flex-wrap gap-1.5">{pillole}</div>}
      {destra && <div className="text-right tabular-nums">{destra}</div>}
    </li>
  );
}

export function Vuoto({ children }: { children: ReactNode }) {
  return <p className="px-6 py-5 text-sm text-muted-foreground">{children}</p>;
}

export function StatoScheda({ caricamento, errore, assente }: { caricamento: boolean; errore: unknown; assente: string }) {
  if (caricamento)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" /> Caricamento…
      </p>
    );
  return (
    <div role="alert" className="rounded-xl border bg-card px-6 py-10 text-center">
      <p className="font-medium">{errore ? "Impossibile caricare la scheda" : assente}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {errore
          ? "Ricarica la pagina; se il problema resta, controlla la connessione."
          : "Potrebbe essere stata eliminata o non far parte dei tuoi dati."}
      </p>
    </div>
  );
}

/** Link inline (blu = si può cliccare). */
export function Collegamento({ a, children, mono }: { a: string; children: ReactNode; mono?: boolean }) {
  const loc = useLocation();
  return (
    <Link
      to={a}
      state={{ elenco: loc.pathname + loc.search }}
      className={cn("font-medium text-primary underline-offset-4 hover:underline", mono && "font-mono text-[13px]")}
    >
      {children}
    </Link>
  );
}
