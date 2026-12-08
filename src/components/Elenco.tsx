import { useMemo, useState, type ReactNode } from "react";
import { Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { normalizza } from "@/lib/formato";
import { Input } from "@/components/ui/input";

export interface Colonna<T> {
  titolo: string;
  cella: (r: T) => ReactNode;
  /** Numeri e importi: allineati a destra, cifre tabellari. */
  numero?: boolean;
  className?: string;
}

export interface Scheda<T> {
  etichetta: string;
  filtro: (r: T) => boolean;
}

interface Props<T> {
  righe: T[] | undefined;
  caricamento: boolean;
  errore: unknown;
  colonne: Colonna<T>[];
  chiave: (r: T) => string;
  /** Testo su cui cercare; senza, niente casella di ricerca. */
  testo?: (r: T) => string;
  segnapostoCerca?: string;
  schede?: Scheda<T>[];
  vuoto: string;
  /** Tabelle con molte colonne: scorrono in orizzontale invece di andare a capo. */
  largo?: boolean;
}

/** Elenco con ricerca e schede per stato. Su telefono ogni riga diventa un blocco impilato. */
export default function Elenco<T>({ righe, caricamento, errore, colonne, chiave, testo, segnapostoCerca, schede, vuoto, largo }: Props<T>) {
  const [cerca, setCerca] = useState("");
  const [scheda, setScheda] = useState(0);

  const tutte = schede ? [{ etichetta: "Tutte", filtro: () => true } as Scheda<T>, ...schede] : null;

  const visibili = useMemo(() => {
    let r = righe ?? [];
    if (tutte) r = r.filter(tutte[scheda]!.filtro);
    const q = normalizza(cerca.trim());
    if (q && testo) r = r.filter((x) => normalizza(testo(x)).includes(q));
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [righe, cerca, scheda]);

  if (caricamento)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" /> Caricamento…
      </p>
    );
  if (errore)
    return (
      <p role="alert" className="text-sm text-destructive">
        Impossibile caricare i dati. Ricarica la pagina; se il problema resta, controlla la connessione.
      </p>
    );

  return (
    <div className="space-y-4">
      {(testo || tutte) && (
        <div className="flex flex-wrap items-center gap-3">
          {tutte && (
            <div role="tablist" aria-label="Filtra per stato" className="flex flex-wrap gap-1.5">
              {tutte.map((s, i) => {
                const n = (righe ?? []).filter(s.filtro).length;
                return (
                  <button
                    key={s.etichetta}
                    role="tab"
                    aria-selected={scheda === i}
                    onClick={() => setScheda(i)}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      scheda === i ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40",
                    )}
                  >
                    {s.etichetta}
                    <span className={cn("tabular-nums text-[12px]", scheda === i ? "text-primary-foreground/80" : "text-muted-foreground")}>{n}</span>
                  </button>
                );
              })}
            </div>
          )}
          {testo && (
            <label className="relative ml-auto w-full sm:w-72">
              <span className="sr-only">Cerca</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" placeholder={segnapostoCerca ?? "Cerca…"} value={cerca} onChange={(e) => setCerca(e.target.value)} className="pl-10" />
            </label>
          )}
        </div>
      )}

      {visibili.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-10 text-center">
          <p className="font-medium">{cerca ? "Nessun risultato" : vuoto}</p>
          {cerca && <p className="mt-1 text-sm text-muted-foreground">Prova con un'altra parola.</p>}
        </div>
      ) : (
        <div className={cn("rounded-xl border bg-card", largo ? "overflow-x-auto" : "overflow-hidden")}>
          <table className={cn("w-full text-sm", largo && "md:min-w-max")}>
            <thead className="hidden bg-muted text-left md:table-header-group">
              <tr>
                {colonne.map((c) => (
                  <th key={c.titolo} scope="col" className={cn("eyebrow whitespace-nowrap px-4 py-3 first:pl-6 last:pr-6", c.numero && "text-right")}>
                    {c.titolo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {visibili.map((r) => (
                <tr key={chiave(r)} className="flex flex-wrap items-baseline gap-x-5 gap-y-1.5 px-4 py-3.5 md:table-row md:p-0 md:hover:bg-muted/40">
                  {colonne.map((c, i) => (
                    <td
                      key={c.titolo}
                      className={cn(
                        "md:px-4 md:py-3 md:first:pl-6 md:last:pr-6",
                        i === 0 && "w-full md:w-auto",
                        c.numero && "tabular-nums md:whitespace-nowrap md:text-right",
                        c.className,
                      )}
                    >
                      {i > 0 && <span className="mr-1.5 text-[12px] text-muted-foreground md:hidden">{c.titolo}</span>}
                      {c.cella(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {visibili.length > 0 && (
        <p className="text-[12px] text-muted-foreground">
          {visibili.length === (righe?.length ?? 0) ? `${visibili.length} righe` : `${visibili.length} di ${righe?.length ?? 0} righe`}
        </p>
      )}
    </div>
  );
}

/** Due righe in una cella: principale e dettaglio. */
export function Doppia({ su, giu, mono }: { su: ReactNode; giu?: ReactNode; mono?: boolean }) {
  return (
    <span className="inline-block min-w-0 align-top">
      <span className={cn("block font-medium", mono && "font-mono text-[13px]")}>{su}</span>
      {giu && <span className="block text-[12px] text-muted-foreground">{giu}</span>}
    </span>
  );
}
