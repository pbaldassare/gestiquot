import { useSearchParams } from "react-router-dom";
import { leggiPagina } from "@/lib/paginazione";
import { Fragment, useEffect, useRef } from "react";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from "lucide-react";
import { intervallo, numeriPagina, numeroPagine } from "@/lib/paginazione";

export function useNumeroPagina(chiave = "pagina") {
  const [params, setParams] = useSearchParams();
  return {
    pagina: leggiPagina(params.get(chiave)),
    vai: (n: number) => {
      const p = new URLSearchParams(params);
      p.set(chiave, String(n));
      setParams(p, { replace: true });
    },
  };
}
export interface StatoPagine {
  pagina: number;
  totale: number;
  vai: (n: number) => void;
}
const fmt = new Intl.NumberFormat("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const base =
  "inline-flex h-9 min-w-8 items-center justify-center rounded-lg border px-1.5 text-sm disabled:opacity-40 sm:min-w-9";
const normale = base + " bg-card enabled:hover:border-primary enabled:hover:text-primary";

export default function Paginazione({ pagina, totale, vai }: StatoPagine) {
  const destinazione = useRef<HTMLInputElement>(null);
  const pagine = numeroPagine(totale);
  const [inizio, fine] = intervallo(pagina);
  useEffect(() => {
    if (pagina > pagine) vai(pagine);
  }, [pagina, pagine, vai]);
  if (!totale || pagina > pagine) return null;
  function salta() {
    const input = destinazione.current;
    if (input?.reportValidity()) vai(input.valueAsNumber);
  }
  const numeri = numeriPagina(pagina, pagine);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm tabular-nums">
      <span className="text-muted-foreground" aria-live="polite">
        {fmt.format(inizio + 1)}–{fmt.format(Math.min(fine + 1, totale))} di{" "}
        <b className="text-foreground">{fmt.format(totale)}</b>
      </span>
      {pagine > 1 && (
        <nav className="flex max-w-full flex-wrap items-center gap-1" aria-label="Paginazione">
          <button type="button" className={normale} disabled={pagina === 1} aria-label="Prima pagina" onClick={() => vai(1)}>
            <ChevronFirst size={16} />
          </button>
          <button
            type="button"
            className={normale}
            disabled={pagina === 1}
            aria-label="Pagina precedente"
            onClick={() => vai(pagina - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          {numeri.map((n, i) => (
            <Fragment key={n}>
              {n - numeri[i - 1] > 1 && (
                <span className="hidden px-1 sm:inline" aria-hidden>
                  …
                </span>
              )}
              <button
                type="button"
                aria-label={"Pagina " + n}
                aria-current={n === pagina ? "page" : undefined}
                className={
                  (n === pagina ? base + " bg-primary text-primary-foreground border-primary" : normale) +
                  (Math.abs(n - pagina) > 1 ? " max-sm:hidden" : "")
                }
                onClick={() => vai(n)}
              >
                {n}
              </button>
            </Fragment>
          ))}
          <button
            type="button"
            className={normale}
            disabled={pagina === pagine}
            aria-label="Pagina successiva"
            onClick={() => vai(pagina + 1)}
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className={normale}
            disabled={pagina === pagine}
            aria-label="Ultima pagina"
            onClick={() => vai(pagine)}
          >
            <ChevronLast size={16} />
          </button>
          {pagine > 7 && (
            <div className="flex items-center gap-1 pl-1">
              <input
                ref={destinazione}
                key={pagina}
                type="number"
                defaultValue={pagina}
                min={1}
                max={pagine}
                required
                aria-label="Numero pagina"
                className="h-9 w-20 rounded-lg border bg-card px-2"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    salta();
                  }
                }}
              />
              <button type="button" className={normale} onClick={salta}>
                Vai
              </button>
            </div>
          )}
        </nav>
      )}
    </div>
  );
}
