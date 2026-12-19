import Paginazione, { type StatoPagine } from "@/components/Paginazione";
import { intervallo, DIMENSIONE } from "@/lib/paginazione";
import { usePagina, type Pagina } from "@/lib/usePagina";
import { useMemo, useRef, type ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { normalizza } from "@/lib/formato";
import { Input } from "@/components/ui/input";

export interface Colonna<T> {
  titolo: string;
  cella: (r: T) => ReactNode;
  /** Numeri e importi: allineati a destra, cifre tabellari. */
  numero?: boolean;
  className?: string;
  /** Valore su cui ordinare: con questo l'intestazione diventa cliccabile. */
  ordina?: (r: T) => string | number | null | undefined;
}

export interface Scheda<T> {
  etichetta: string;
  filtro: (r: T) => boolean;
}

interface Props<T> {
  remoto?: Pagina;
  paginazione?: StatoPagine;
  riepilogo?: (totale: number, premi: number) => ReactNode;
  righe?: T[];
  caricamento?: boolean;
  errore?: unknown;
  colonne: Colonna<T>[];
  chiave: (r: T) => string;
  /** Testo su cui cercare; senza, niente casella di ricerca. */
  testo?: (r: T) => string;
  segnapostoCerca?: string;
  schede?: Scheda<T>[];
  /** Etichetta della prima scheda: «Tutte» o «Tutti» secondo il genere dell'elenco. */
  tutti?: string;
  /** Scheda aperta all'arrivo (0 = tutte). */
  schedaIniziale?: number;
  /** Scheda di dettaglio della riga: tutta la riga diventa cliccabile. */
  a?: (r: T) => string;
  vuoto: string;
  /** Tabelle con molte colonne: scorrono in orizzontale invece di andare a capo. */
  largo?: boolean;
}

/** Elenco con ricerca, schede per stato e ordinamento. Su telefono ogni riga diventa un blocco impilato. */
export default function Elenco<T>({
  remoto,
  paginazione,
  riepilogo,
  righe,
  caricamento,
  errore,
  colonne,
  chiave,
  testo,
  segnapostoCerca,
  schede,
  tutti = "Tutte",
  schedaIniziale = 0,
  a,
  vuoto,
  largo,
}: Props<T>) {
  const naviga = useNavigate();
  const loc = useLocation();
  const cima = useRef<HTMLDivElement>(null);
  // Ricerca e scheda stanno nell'indirizzo: tornando da una scheda di dettaglio si ritrova l'elenco com'era.
  const [params, setParams] = useSearchParams();
  const imposta = (k: string, v: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.delete("pagina");
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );
  const indice = Number(params.get("ordina") ?? 0);
  const i = Math.abs(indice) - 1;
  const ord = colonne[i]?.ordina ? { i, su: indice > 0 } : null;
  function setOrd(v: { i: number; su: boolean } | null) {
    imposta("ordina", v ? String((v.i + 1) * (v.su ? 1 : -1)) : "");
  }

  const pag = usePagina<T>(remoto, ord);
  const tutte = schede ? [{ etichetta: tutti, filtro: () => true } as Scheda<T>, ...schede] : null;
  const cerca = testo ? (params.get("q") ?? "") : "";
  const stato = params.get("stato");
  const scheda = tutte ? (stato == null ? schedaIniziale : tutte[Number(stato)] ? Number(stato) : 0) : 0;
  const setCerca = (v: string) => imposta("q", v);
  const setScheda = (i: number) => imposta("stato", String(i));

  const risultati = useMemo(() => {
    if (remoto) return pag.righe ?? [];
    if (paginazione) return righe ?? [];
    let r = righe ?? [];
    if (tutte) r = r.filter(tutte[scheda]!.filtro);
    const q = normalizza(cerca.trim());
    if (q && testo) r = r.filter((x) => normalizza(testo(x)).includes(q));
    const valore = ord && colonne[ord.i]?.ordina;
    if (valore) {
      const verso = ord.su ? 1 : -1;
      r = [...r].sort((x, y) => {
        const vx = valore(x),
          vy = valore(y);
        if (vx == null || vy == null) return vx == null ? (vy == null ? 0 : 1) : -1; // vuoti in fondo
        return (
          verso *
          (typeof vx === "number" && typeof vy === "number"
            ? vx - vy
            : String(vx).localeCompare(String(vy), "it", { numeric: true }))
        );
      });
    }
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [righe, cerca, scheda, ord, remoto, pag.righe, paginazione]);

  const pagine = paginazione ?? (remoto ? pag : { pagina: pag.pagina, totale: risultati.length, vai: pag.vai });
  const [inizio, fine] = intervallo(pagine.pagina);
  const visibili = remoto || paginazione ? risultati : risultati.slice(inizio, fine + 1);
  const pronta = !remoto || (!pag.attesa && !pag.errore);
  const comandi = pronta && (
    <Paginazione
      {...pagine}
      vai={(n) => {
        if (cima.current && cima.current.getBoundingClientRect().top < 0) cima.current.scrollIntoView({ block: "start" });
        pagine.vai(n);
      }}
    />
  );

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
    <div ref={cima} className="scroll-mt-24 space-y-4">
      {(testo || tutte) && (
        <div className="flex flex-wrap items-center gap-3">
          {tutte && (
            <div role="tablist" aria-label="Filtra per stato" className="flex flex-wrap gap-1.5">
              {tutte.map((s, i) => {
                const n = remoto ? (pag.numeri?.[i] ?? "…") : (righe ?? []).filter(s.filtro).length;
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
                    <span
                      className={cn(
                        "tabular-nums text-[12px]",
                        scheda === i ? "text-primary-foreground/80" : "text-muted-foreground",
                      )}
                    >
                      {n}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {testo && (
            <label className="relative ml-auto w-full sm:w-72">
              <span className="sr-only">Cerca</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder={segnapostoCerca ?? "Cerca…"}
                value={cerca}
                onChange={(e) => setCerca(e.target.value)}
                className="pl-10"
              />
            </label>
          )}
        </div>
      )}

      {riepilogo && !pag.errore && !pag.attesa && pag.premi != null && riepilogo(pag.totale, pag.premi)}
      {pagine.totale > DIMENSIONE && pagine.pagina <= Math.ceil(pagine.totale / DIMENSIONE) && comandi}
      {remoto && pag.errore ? (
        <p role="alert">Errore di caricamento. Riprova.</p>
      ) : remoto && pag.attesa ? (
        <p role="status">Caricamento…</p>
      ) : visibili.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-10 text-center">
          <p className="font-medium">{cerca ? "Nessun risultato" : vuoto}</p>
          {cerca && <p className="mt-1 text-sm text-muted-foreground">Prova con un'altra parola.</p>}
        </div>
      ) : (
        <div className={cn("rounded-xl border bg-card", largo ? "overflow-x-auto" : "overflow-hidden")}>
          <table className={cn("w-full text-sm", largo && "md:min-w-max")}>
            <thead className="hidden bg-muted text-left md:table-header-group">
              <tr>
                {colonne.map((c, i) => {
                  const attiva = ord?.i === i;
                  const Freccia = attiva && !ord.su ? ArrowDown : ArrowUp;
                  return (
                    <th
                      key={c.titolo}
                      scope="col"
                      aria-sort={attiva ? (ord.su ? "ascending" : "descending") : undefined}
                      className={cn("eyebrow whitespace-nowrap px-4 py-3 first:pl-6 last:pr-6", c.numero && "text-right")}
                    >
                      {c.ordina ? (
                        <button
                          type="button"
                          onClick={() => {
                            setOrd(attiva ? (ord.su ? { i, su: false } : null) : { i, su: true });
                          }}
                          title="Ordina"
                          className="group inline-flex items-center gap-1 uppercase tracking-[inherit] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {c.titolo}
                          <Freccia
                            aria-hidden
                            className={cn("h-3 w-3", attiva ? "text-primary" : "opacity-0 group-hover:opacity-50")}
                          />
                        </button>
                      ) : (
                        c.titolo
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y">
              {visibili.map((r) => (
                <tr
                  key={chiave(r)}
                  // la riga porta alla scheda; link e pulsanti al suo interno restano indipendenti (e raggiungibili da tastiera)
                  onClick={
                    a
                      ? (e) => {
                          if (
                            (e.target as HTMLElement).closest("a, button, input, select") ||
                            window.getSelection()?.toString()
                          )
                            return;
                          naviga(a(r), { state: { elenco: loc.pathname + loc.search } });
                        }
                      : undefined
                  }
                  className={cn(
                    "flex flex-wrap items-baseline gap-x-5 gap-y-1.5 px-4 py-3.5 md:table-row md:p-0 md:hover:bg-muted/40",
                    a && "cursor-pointer",
                  )}
                >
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
      {comandi}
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
