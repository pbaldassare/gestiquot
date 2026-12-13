import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FileText, Loader2, Search, ShieldAlert, User, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

interface Risultato {
  a: string;
  tipo: "Cliente" | "Polizza" | "Sinistro";
  titolo: string;
  dettaglio: string;
}
const icone = { Cliente: User, Polizza: FileText, Sinistro: ShieldAlert };

/** Toglie i caratteri che hanno un significato nei filtri PostgREST (virgole, parentesi, jolly). */
const pulisci = (s: string) => s.replace(/[,()%*\\:"]/g, " ").replace(/\s+/g, " ").trim();

async function cerca(testo: string): Promise<Risultato[]> {
  const t = `%${testo}%`;
  const [c, p, s] = await Promise.all([
    supabase
      .from("clienti")
      .select("id, denominazione, codice_fiscale, partita_iva, comune")
      .or(`denominazione.ilike.${t},codice_fiscale.ilike.${t},partita_iva.ilike.${t}`)
      .order("denominazione")
      .limit(5),
    supabase
      .from("polizze")
      .select("id, numero, targa, stato, cliente:clienti(denominazione), ramo:rami(nome)")
      .or(`numero.ilike.${t},targa.ilike.${t}`)
      .order("scadenza", { ascending: false })
      .limit(5),
    supabase.from("sinistri").select("id, numero, tipo, polizza:polizze(cliente:clienti(denominazione))").ilike("numero", t).limit(5),
  ]);
  if (c.error || p.error || s.error) throw c.error ?? p.error ?? s.error;
  type C = { id: string; denominazione: string; codice_fiscale: string | null; partita_iva: string | null; comune: string | null };
  type P = { id: string; numero: string; targa: string | null; stato: string; cliente: { denominazione: string } | null; ramo: { nome: string } | null };
  type S = { id: string; numero: string; tipo: string; polizza: { cliente: { denominazione: string } | null } | null };
  return [
    ...((c.data ?? []) as C[]).map((x): Risultato => ({
      a: `/clienti/${x.id}`,
      tipo: "Cliente",
      titolo: x.denominazione,
      dettaglio: [x.codice_fiscale ?? x.partita_iva, x.comune].filter(Boolean).join(" · "),
    })),
    ...((p.data ?? []) as unknown as P[]).map((x): Risultato => ({
      a: `/polizze/${x.id}`,
      tipo: "Polizza",
      titolo: x.targa ? `${x.numero} · ${x.targa}` : x.numero,
      dettaglio: [x.cliente?.denominazione, x.ramo?.nome, x.stato].filter(Boolean).join(" · "),
    })),
    ...((s.data ?? []) as unknown as S[]).map((x): Risultato => ({
      a: `/sinistri/${x.id}`,
      tipo: "Sinistro",
      titolo: x.numero,
      dettaglio: [x.tipo, x.polizza?.cliente?.denominazione].filter(Boolean).join(" · "),
    })),
  ];
}

/** Casella di ricerca dell'intestazione: clienti, polizze e sinistri insieme, porta alla scheda. */
export default function RicercaGlobale() {
  const naviga = useNavigate();
  const idLista = useId();
  const contenitore = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  // Telefono: la casella sta dietro un'icona e si apre a tutta larghezza sopra l'intestazione.
  const [mobile, setMobile] = useState(false);
  const [testo, setTesto] = useState("");
  const [cercato, setCercato] = useState("");
  const [aperta, setAperta] = useState(false);
  const [attivo, setAttivo] = useState(0);

  // attende una breve pausa nella digitazione prima di interrogare il database
  useEffect(() => {
    const t = setTimeout(() => setCercato(pulisci(testo)), 250);
    return () => clearTimeout(t);
  }, [testo]);

  const q = useQuery({
    queryKey: ["ricerca", cercato],
    queryFn: () => cerca(cercato),
    enabled: cercato.length >= 2,
    staleTime: 30_000,
  });
  const risultati = cercato.length >= 2 ? (q.data ?? []) : [];

  useEffect(() => setAttivo(0), [cercato]);
  useEffect(() => {
    const chiudi = (e: MouseEvent) => !contenitore.current?.contains(e.target as Node) && setAperta(false);
    document.addEventListener("mousedown", chiudi);
    return () => document.removeEventListener("mousedown", chiudi);
  }, []);

  function chiudiMobile() {
    setMobile(false);
    setAperta(false);
    setTesto("");
  }

  function vai(r: Risultato) {
    setAperta(false);
    setMobile(false);
    setTesto("");
    naviga(r.a);
  }

  function tasti(e: React.KeyboardEvent) {
    if (e.key === "Escape") return mobile ? chiudiMobile() : setAperta(false);
    if (!risultati.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAperta(true);
      setAttivo((i) => (i + 1) % risultati.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAttivo((i) => (i - 1 + risultati.length) % risultati.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      vai(risultati[attivo]!);
    }
  }

  const mostra = aperta && cercato.length >= 2;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMobile(true);
          setTimeout(() => campo.current?.focus(), 0);
        }}
        aria-label="Cerca clienti, polizze e sinistri"
        className="flex h-10 w-10 items-center justify-center rounded-lg text-foreground/80 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
      >
        <Search className="h-5 w-5" strokeWidth={1.5} />
      </button>
    <div
      ref={contenitore}
      className={cn(
        "w-full sm:relative sm:block sm:max-w-sm",
        mobile ? "fixed inset-x-0 top-0 z-40 flex h-16 items-center gap-2 border-b bg-card px-3" : "hidden",
      )}
    >
      <label className="relative block flex-1">
        <span className="sr-only">Cerca clienti, polizze e sinistri</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          role="combobox"
          aria-expanded={mostra}
          aria-controls={idLista}
          aria-autocomplete="list"
          aria-activedescendant={mostra && risultati.length ? `${idLista}-${attivo}` : undefined}
          placeholder="Cerca cliente, polizza, targa o sinistro"
          value={testo}
          onChange={(e) => {
            setTesto(e.target.value);
            setAperta(true);
          }}
          ref={campo}
          onFocus={() => setAperta(true)}
          onKeyDown={tasti}
          className="h-10 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
      </label>
      {mobile && (
        <button
          type="button"
          onClick={chiudiMobile}
          aria-label="Chiudi la ricerca"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-foreground/80 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
        >
          <X className="h-5 w-5" strokeWidth={1.5} />
        </button>
      )}
      {mostra && (
        <div className="absolute left-3 right-3 top-[60px] z-30 sm:left-0 sm:right-0 sm:top-12 overflow-hidden rounded-xl border bg-card shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)]">
          {q.isFetching && !risultati.length ? (
            <p className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" /> Cerco…
            </p>
          ) : q.error ? (
            <p role="alert" className="px-4 py-3 text-sm text-destructive">Ricerca non riuscita. Riprova.</p>
          ) : !risultati.length ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">Nessun cliente, polizza o sinistro per «{cercato}».</p>
          ) : (
            <ul id={idLista} role="listbox" aria-label="Risultati" className="max-h-[60vh] overflow-y-auto py-1">
              {risultati.map((r, i) => {
                const Icona = icone[r.tipo];
                return (
                  <li
                    key={r.a}
                    id={`${idLista}-${i}`}
                    role="option"
                    aria-selected={i === attivo}
                    onMouseEnter={() => setAttivo(i)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      vai(r);
                    }}
                    className={cn("flex cursor-pointer items-center gap-3 px-4 py-2.5", i === attivo && "bg-primary/5")}
                  >
                    <Icona aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-sm font-medium", i === attivo && "text-primary")}>{r.titolo}</span>
                      {r.dettaglio && <span className="block truncate text-[12px] text-muted-foreground">{r.dettaglio}</span>}
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{r.tipo}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
    </>
  );
}
