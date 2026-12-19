import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer, Plus, Wallet, LockKeyhole, ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { data, euro } from "@/lib/formato";
import { centesimi, descriviErrore, giornoRoma, scrivi } from "@/lib/cassa";
import { useAuth } from "@/hooks/useAuth";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AbbinaMovimento from "@/components/AbbinaMovimento";

type Riga = {
  id: string;
  progressivo: number;
  giorno: string;
  creato_il: string;
  operatore_nome: string;
  cliente: string | null;
  intestazione: { nome: string; piva?: string; indirizzo?: string; comune?: string };
  tipo: string;
  metodo: string;
  importo: number;
  causale: string;
  stornata_da?: number;
  dettagli: { id: string; polizza: string; numero: number; scadenza: string; quota: number; residuo: number; premio: number }[];
};
type Chiusura = {
  fondo: number;
  contanti: number;
  pos: number;
  bonifici: number;
  contato: number;
  pos_verificato: number;
  nota: string;
  operatore_nome: string;
  creato_il: string;
  giorno: string;
};
type Registro = {
  giorno: string;
  oggi: string;
  precedente: string | null;
  fondo: number | null;
  aperta: string | null;
  contanti: number;
  pos: number;
  bonifici: number;
  incassi: number;
  ultimo: number;
  totale: number;
  righe: Riga[];
  chiusura: Chiusura | null;
};
const ora = (s: string) =>
  new Date(s).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const moneta = (n: number) => (Number.isFinite(n) ? euro(n / 100) : "—");
const stile = "rounded-xl border bg-card p-5";
const pulsante = "text-sm text-primary font-medium hover:underline";

function Documento({ id, chiudi }: { id: string; chiudi: () => void }) {
  const q = useQuery({
    queryKey: ["ricevuta", id],
    staleTime: 0,
    queryFn: async () => {
      const [reg, st] = await Promise.all([
        supabase.from("prima_nota").select("*").eq("id", id).single(),
        supabase.from("prima_nota").select("progressivo").eq("storno_di", id).maybeSingle(),
      ]);
      if (reg.error || st.error) throw reg.error ?? st.error;
      return { ...reg.data, stornata_da: st.data?.progressivo } as Riga;
    },
  });
  const r = q.data;
  return (
    <Sheet open onOpenChange={(v) => !v && chiudi()}>
      <SheetContent className="gq-stampa w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle>
          {r?.tipo === "Incasso" ? "Ricevuta di pagamento" : "Movimento di prima nota"} {r && "n. " + r.progressivo}
        </SheetTitle>
        <SheetDescription>{r && data(r.giorno) + " · " + ora(r.creato_il) + " · " + r.metodo}</SheetDescription>
        {q.error ? (
          <p role="alert">Documento non disponibile.</p>
        ) : !r ? (
          "Caricamento…"
        ) : (
          <>
            {r.stornata_da && (
              <p className="my-4 border border-destructive p-3 font-semibold text-destructive">
                STORNATO con movimento n. {r.stornata_da}
              </p>
            )}
            <div className="my-6 border-y py-4 text-sm">
              <h3 className="text-lg">{r.intestazione.nome}</h3>
              <p>
                {[r.intestazione.indirizzo, r.intestazione.comune, r.intestazione.piva && "P. IVA " + r.intestazione.piva]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {r.cliente && (
                <p className="mt-4">
                  Contraente <strong>{r.cliente}</strong>
                </p>
              )}
            </div>
            {r.dettagli.map((x) => (
              <div key={x.id} className="mb-4 break-inside-avoid text-sm">
                <div className="flex justify-between gap-3">
                  <strong>
                    Polizza {x.polizza} · rata {x.numero}
                  </strong>
                  <b>{euro(r.tipo === "Storno" ? -x.quota : x.quota)}</b>
                </div>
                <p>
                  Scadenza {data(x.scadenza)} · premio {euro(x.premio)}
                </p>
                <p>{x.residuo > 0 ? "Residuo dopo l’operazione " + euro(x.residuo) : "Rata saldata"}</p>
              </div>
            ))}
            {r.tipo !== "Incasso" && <p className="break-words">{r.causale}</p>}
            <div className="my-5 flex justify-between border-t pt-4 text-xl font-bold">
              <span>{r.tipo}</span>
              {euro(r.importo)}
            </div>
            <p className="text-sm">Operatore · {r.operatore_nome}</p>
            <p className="mt-6 text-xs text-muted-foreground">
              Registrazione dell’agenzia. Non sostituisce la quietanza della compagnia.
            </p>
            <Button disabled={q.isFetching} className="mt-6 print:hidden" onClick={() => window.print()}>
              <Printer />
              Stampa o salva PDF
            </Button>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Bilancio({ c }: { c: Chiusura }) {
  const { profilo } = useAuth();
  const voci: [string, number][] = [
    ["Fondo iniziale", c.fondo],
    ["Movimenti contanti", c.contanti],
    ["Contanti attesi", c.fondo + c.contanti],
    ["Contanti contati", c.contato],
    ["Differenza contanti", c.contato - c.fondo - c.contanti],
    ["POS registrato", c.pos],
    ["POS verificato", c.pos_verificato],
    ["Differenza POS", c.pos_verificato - c.pos],
    ["Bonifici abbinati (netti)", c.bonifici],
  ];
  return (
    <div className="gq-bilancio my-5 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>
          Chiusura del {data(c.giorno)} · {profilo?.agenzia?.nome}
        </h2>
        <Button className="print:hidden" variant="outline" onClick={() => window.print()}>
          <Printer />
          Stampa chiusura
        </Button>
      </div>
      <dl className="my-4 grid grid-cols-2 gap-3 text-sm lg:grid-cols-3">
        {voci.map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd
              className={
                "font-semibold tabular-nums " +
                (k.startsWith("Differenza") && Math.round(v * 100) !== 0 ? "text-destructive" : "")
              }
            >
              {euro(v)}
            </dd>
          </div>
        ))}
      </dl>
      {c.nota && <p className="mb-2 break-words text-sm">{c.nota}</p>}
      <p className="text-xs text-muted-foreground">
        {c.operatore_nome} · {data(new Date(c.creato_il).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }))} alle{" "}
        {ora(c.creato_il)}
      </p>
    </div>
  );
}

type Azione = "Entrata" | "Uscita" | "Chiusura" | "Storno";
function Modulo({ j, tipo, r, chiudi }: { j: Registro; tipo: Azione; r?: Riga; chiudi: () => void }) {
  const qc = useQueryClient();
  const [richiesta] = useState(() => crypto.randomUUID());
  const [nota, setNota] = useState("");
  const [importo, setImporto] = useState("");
  const [fondo, setFondo] = useState(j.fondo === null ? "" : String(j.fondo));
  const [contato, setContato] = useState("");
  const [pos, setPos] = useState("");
  const [invio, setInvio] = useState(false);
  const [errore, setErrore] = useState("");
  const chiusura = tipo === "Chiusura",
    storno = tipo === "Storno";
  const iniziale = centesimi(fondo),
    contati = centesimi(contato),
    terminale = centesimi(pos);
  const attesi = iniziale + Math.round(j.contanti * 100);
  const diff = contati - attesi,
    diffPos = terminale - Math.round(j.pos * 100);
  const richiediNota = !chiusura || diff !== 0 || diffPos !== 0;
  const valido =
    (!richiediNota || !!nota.trim()) &&
    (chiusura ? iniziale >= 0 && contati >= 0 && Number.isFinite(terminale) : storno ? !!r : centesimi(importo) > 0);
  async function salva() {
    if (!valido || invio) return;
    const messaggio = chiusura
      ? "Confermi la chiusura definitiva del " +
        data(j.giorno) +
        "? Dopo la chiusura non potrai aggiungere movimenti alla giornata."
      : storno
        ? "Stornare integralmente il movimento n. " + r!.progressivo + " di " + euro(r!.importo) + " nella giornata di oggi?"
        : "Registrare " + tipo.toLowerCase() + " di " + moneta(centesimi(importo)) + " in contanti?";
    if (!window.confirm(messaggio)) return;
    setInvio(true);
    setErrore("");
    try {
      await scrivi(qc, {
        tipo,
        richiesta,
        causale: nota.trim(),
        metodo: "Contanti",
        giorno: storno ? giornoRoma() : j.giorno,
        originale: r?.id,
        ...(chiusura
          ? {
              fondo: iniziale / 100,
              contato: contati / 100,
              pos_verificato: terminale / 100,
              ultimo: j.ultimo,
              precedente: j.precedente,
            }
          : storno
            ? {}
            : { importo: centesimi(importo) / 100 }),
      });
      toast.success(chiusura ? "Giornata chiusa" : storno ? "Storno registrato in data odierna" : "Movimento registrato");
      chiudi();
    } catch (e) {
      setErrore(descriviErrore(e));
      await qc.invalidateQueries({ queryKey: ["giornale"] });
    } finally {
      setInvio(false);
    }
  }
  return (
    <Sheet open onOpenChange={(v) => !v && !invio && chiudi()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetTitle>{chiusura ? "Chiusura di cassa" : storno ? "Storno n. " + r?.progressivo : tipo + " di cassa"}</SheetTitle>
        <SheetDescription>
          {data(storno ? giornoRoma() : j.giorno)} ·{" "}
          {chiusura
            ? "Confronta contanti e totale del terminale."
            : storno
              ? "Rettifica interna integrale. L’eventuale rimborso va eseguito separatamente."
              : "Solo movimenti in contanti estranei alle rate."}
        </SheetDescription>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void salva();
          }}
        >
          <fieldset disabled={invio} className="mt-6 grid gap-4 text-sm">
            {chiusura ? (
              <>
                <label>
                  Fondo iniziale (€)
                  <Input
                    disabled={j.fondo !== null}
                    inputMode="decimal"
                    value={fondo}
                    onChange={(e) => setFondo(e.target.value)}
                  />
                </label>
                <p>
                  Contanti attesi <b>{moneta(attesi)}</b>
                </p>
                <label>
                  Contanti contati (€)
                  <Input inputMode="decimal" value={contato} onChange={(e) => setContato(e.target.value)} />
                </label>
                <p>
                  Differenza contanti <b>{moneta(diff)}</b>
                </p>
                <p>
                  POS registrato <b>{euro(j.pos)}</b>
                </p>
                <label>
                  Totale terminale POS (€)
                  <Input inputMode="decimal" value={pos} onChange={(e) => setPos(e.target.value)} />
                </label>
                <p>
                  Differenza POS <b>{moneta(diffPos)}</b>
                </p>
                <p>Bonifici netti esclusi dal contante · {euro(j.bonifici)}</p>
              </>
            ) : storno ? (
              <div className={stile}>
                <b>{r?.cliente || r?.causale}</b>
                <p>
                  {r?.metodo} · {euro(r?.importo)}
                </p>
                {r?.tipo === "Incasso" && <p>Il residuo delle rate sarà ripristinato.</p>}
              </div>
            ) : (
              <label>
                Importo positivo (€)
                <Input inputMode="decimal" value={importo} onChange={(e) => setImporto(e.target.value)} />
              </label>
            )}
            <label>
              {chiusura ? "Note di quadratura" : "Causale"}
              {richiediNota ? " (obbligatoria)" : ""}
              <textarea
                rows={3}
                className="mt-1 w-full rounded-lg border bg-card p-3"
                maxLength={500}
                required={richiediNota}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
            </label>
            {errore && (
              <p className="text-destructive" role="alert">
                {errore}
              </p>
            )}
            <Button disabled={!valido || invio}>
              {chiusura ? "Conferma chiusura" : storno ? "Conferma storno" : "Registra movimento"}
            </Button>
          </fieldset>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export default function PrimaNota() {
  const [params, setParams] = useSearchParams();
  const giorno = params.get("giorno") || giornoRoma();
  const documento = params.get("ricevuta");
  const [aperto, setAperto] = useState(false);
  const [azione, setAzione] = useState<{ tipo: Azione; r?: Riga; registro: Registro } | null>(null);
  const [filtro, setFiltro] = useState("");
  const [pagina, setPagina] = useState(0);
  function scegli(v: string) {
    setPagina(0);
    setFiltro("");
    setParams(v ? { giorno: v } : {});
  }
  function ricevuta(id?: string) {
    const next = new URLSearchParams(params);
    if (id) next.set("ricevuta", id);
    else next.delete("ricevuta");
    setParams(next, { replace: true });
  }
  const q = useQuery({
    queryKey: ["giornale", giorno, pagina, filtro],
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("giornale", { p_giorno: giorno, p_pagina: pagina, p_filtro: filtro.trim() });
      if (error || !data) throw error ?? new Error();
      return data as Registro;
    },
  });
  const j = q.data;
  const oggi = j?.giorno === j?.oggi;
  const attiva = !!j && oggi && !j.chiusura;
  const prima = j?.aperta && j.aperta < giorno ? j.aperta : null;
  const misure: [string, number][] = j
    ? [
        ["Premi incassati netti", j.incassi],
        ["Movimenti contanti", j.contanti],
        ["POS netto", j.pos],
        ["Bonifici netti", j.bonifici],
      ]
    : [];
  function apri(tipo: Azione, r?: Riga) {
    if (j) setAzione({ tipo, r, registro: j });
  }
  return (
    <>
      <PageHeader titolo="Prima nota e cassa" sottotitolo="Registro per data di registrazione · ora italiana">
        <Input
          type="date"
          aria-label="Giorno contabile"
          className="w-auto"
          value={giorno}
          max={giornoRoma()}
          onChange={(e) => scegli(e.target.value)}
        />
        <Button variant="outline" onClick={() => scegli("")}>
          Oggi
        </Button>
        <Button disabled={!attiva} onClick={() => setAperto(true)}>
          <Plus />
          Nuovo incasso
        </Button>
      </PageHeader>
      {q.error && (
        <p role="alert">
          Registro non disponibile.{" "}
          <button className={pulsante} onClick={() => scegli("")}>
            Torna a oggi
          </button>
        </p>
      )}
      {q.isLoading && <p role="status">Caricamento…</p>}
      {j && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {misure.map(([label, val], i) => (
              <div key={label} className={stile}>
                <div className="eyebrow">{label}</div>
                <div className={"mt-2 text-2xl font-bold tabular-nums " + (i === 0 ? "text-primary" : "")}>{euro(val)}</div>
              </div>
            ))}
          </div>
          <div className="my-5 flex flex-wrap items-center gap-3">
            <StatoPill tono={j.chiusura ? "neutro" : "ok"}>
              {j.chiusura ? "Giornata chiusa" : oggi ? "Cassa aperta" : "Giornata non chiusa"}
            </StatoPill>
            {attiva && (
              <>
                <Button variant="outline" onClick={() => apri("Entrata")}>
                  <Wallet />
                  Entrata
                </Button>
                <Button variant="outline" onClick={() => apri("Uscita")}>
                  Uscita
                </Button>
                <Link to="/movimenti-bancari?stato=1" className={pulsante}>
                  Abbina bonifico
                </Link>
              </>
            )}
            <Button className="ml-auto" variant="outline" onClick={() => q.refetch()} disabled={q.isFetching}>
              Aggiorna
            </Button>
            {!j.chiusura && (
              <Button disabled={!!prima || q.isFetching} onClick={() => apri("Chiusura")}>
                <LockKeyhole />
                Chiudi giornata
              </Button>
            )}
          </div>
          {prima && (
            <p className="mb-4 rounded-lg border p-3 text-sm">
              Prima di chiudere questa giornata,{" "}
              <button className={pulsante} onClick={() => scegli(prima)}>
                completa il {data(prima)}
              </button>
              .
            </p>
          )}
          {j.chiusura && <Bilancio c={j.chiusura} />}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2>Movimenti del {data(giorno)}</h2>
            <form
              className="flex items-center gap-2"
              key={giorno}
              onSubmit={(e) => {
                e.preventDefault();
                setPagina(0);
                setFiltro(String(new FormData(e.currentTarget).get("filtro") || ""));
              }}
            >
              <Input
                name="filtro"
                defaultValue={filtro}
                aria-label="Filtra movimenti"
                type="search"
                placeholder="N. ricevuta, cliente, polizza…"
                onChange={(e) => {
                  if (!e.target.value) {
                    setFiltro("");
                    setPagina(0);
                  }
                }}
              />
              <Button variant="outline">Cerca</Button>
            </form>
          </div>
          <Elenco<Riga>
            largo
            righe={j.righe}
            chiave={(r) => r.id}
            vuoto={filtro ? "Nessun movimento corrispondente" : "Nessun movimento registrato nella giornata"}
            colonne={[
              { titolo: "N. / ora", cella: (r) => <Doppia su={"#" + r.progressivo} giu={ora(r.creato_il)} /> },
              {
                titolo: "Operazione",
                cella: (r) => <Doppia su={r.tipo} giu={r.stornata_da ? "Stornato · n. " + r.stornata_da : r.metodo} />,
              },
              {
                titolo: "Cliente / causale",
                className: "md:max-w-xs",
                cella: (r) => (
                  <Doppia
                    su={r.cliente || r.causale}
                    giu={[r.cliente && r.causale, r.dettagli.map((x) => x.polizza + " · R" + x.numero).join(", ")]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                ),
              },
              { titolo: "Operatore", cella: (r) => r.operatore_nome },
              {
                titolo: "Importo",
                numero: true,
                cella: (r) => <b className={r.importo < 0 ? "text-destructive" : ""}>{euro(r.importo)}</b>,
              },
              {
                titolo: "Azioni",
                cella: (r) => (
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => ricevuta(r.id)}>
                      {r.tipo === "Incasso" ? "Ricevuta" : "Dettaglio"}
                    </Button>
                    {r.tipo !== "Storno" && !r.stornata_da && !(oggi && j.chiusura) && (
                      <Button size="sm" variant="ghost" onClick={() => apri("Storno", r)}>
                        <ArrowLeftRight />
                        Storna
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
          {(j.totale > 40 || pagina > 0) && (
            <div className="mt-4 flex items-center justify-between gap-3">
              <Button variant="outline" disabled={!pagina} onClick={() => setPagina(pagina - 1)}>
                Indietro
              </Button>
              <p>
                {j.totale} movimenti · pagina {pagina + 1}
              </p>
              <Button variant="outline" disabled={(pagina + 1) * 40 >= j.totale} onClick={() => setPagina(pagina + 1)}>
                Avanti
              </Button>
            </div>
          )}
          <p className="mt-5 text-xs text-muted-foreground">
            I totali comprendono l’intera giornata. Il registro parte dall’attivazione della cassa. Gli incassi precedenti restano
            nello storico delle polizze.
          </p>
        </>
      )}
      {aperto && <AbbinaMovimento movimento={null} manuale={{}} onChiudi={() => setAperto(false)} />}
      {azione && <Modulo j={azione.registro} tipo={azione.tipo} r={azione.r} chiudi={() => setAzione(null)} />}
      {documento && <Documento id={documento} chiudi={() => ricevuta()} />}
    </>
  );
}
