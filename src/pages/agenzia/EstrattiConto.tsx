import { useNumeroPagina } from "@/components/Paginazione";
import { useCallback, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Printer, Plus, ChevronRight, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useTabella } from "@/lib/useTabella";
import { useAuth } from "@/hooks/useAuth";
import { data, euro, percento } from "@/lib/formato";
import { giornoRoma } from "@/lib/cassa";
import {
  somma,
  saldo,
  aperto,
  avvisoStorico,
  competenza,
  dataMovimento,
  periodo,
  rapporto,
  sezioni,
  type Estratto,
  type Movimento,
  type Report,
  type Soggetto,
  type Tipo,
  type Sezione,
} from "@/lib/estratti";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia, type Colonna } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import VerificaEstratto from "@/components/VerificaEstratto";
import StampaEstratto from "@/components/StampaEstratto";
import ModuloRiversamento, { type ParametriRimessa } from "@/components/ModuloRiversamento";

const tab = (scelto: boolean) =>
  "rounded-lg border px-3 py-2 text-sm font-medium " +
  (scelto ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:border-primary/50");
const link = "text-sm font-medium text-primary underline-offset-4 hover:underline";
const validDate = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "");
const importi = (prod: boolean): [string, (s: Soggetto) => number | null][] =>
  prod
    ? [
        ["Saldo iniziale", (s) => (s.senza_data ? null : s.iniziale)],
        ["Maturato", (s) => s.maturato],
        ["Pagamenti", (s) => s.pagamenti],
        ["Saldo finale", saldo],
      ]
    : [
        ["Premi incassati", (s) => s.premi],
        ["Riversamenti", (s) => s.riversato],
        ["Provv. attese", (s) => s.maturato],
        ["Provv. ricevute", (s) => s.saldato],
        ["Da ricevere", aperto],
      ];

export default function EstrattiConto() {
  const [params, setParams] = useSearchParams();
  const { profilo } = useAuth();
  const tipo: Tipo = params.get("tipo") === "produttori" ? "produttori" : "compagnie";
  const prod = tipo === "produttori";
  const id = params.get("id") ?? "";
  const dal = validDate(params.get("dal")),
    al = validDate(params.get("al"));
  const errDate = !!(dal && al && dal > al);
  const nomi: Sezione[] = prod ? ["provvigioni", "pagamenti"] : ["premi", "provvigioni", "riversamenti"];
  const sezione = nomi.find((n) => n === params.get("sezione")) ?? "provvigioni";
  const filtro = params.get("filtro") ?? "";
  const controlli = ["anomalie", "in_verifica", "verificate", "fatture", "assenti"].includes(filtro);
  const [voce, setVoce] = useState<Movimento | null>(null);
  const ricerca = params.get("cerca") ?? "";
  const pag = Math.min(1000000, Math.max(0, parseInt(params.get("pag") ?? "") || 0));
  const [modal, setModal] = useState<ParametriRimessa | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [esporta, setEsporta] = useState(false);
  const fine = useCallback(() => setReport(null), []);
  const co = useTabella<{ id: string; ragione_sociale: string }>("compagnie", "id,ragione_sociale", {
    colonna: "ragione_sociale",
  });
  const pr = useTabella<{ id: string; nome: string }>("produttori", "id,nome", { colonna: "nome" });
  const opzioni = prod ? pr.data : co.data?.map((x) => ({ id: x.id, nome: x.ragione_sociale }));
  const nome = opzioni?.find((x) => x.id === id)?.nome;
  const oggi = giornoRoma();
  const mese = oggi.slice(0, 7) + "-01";
  const anno = oggi.slice(0, 4) + "-01-01";
  function cambia(p: Record<string, string>, reset = false) {
    const next = new URLSearchParams(params);
    next.delete("pag");
    if (!("pag" in p)) next.delete("pagina");
    if (reset) {
      next.delete("cerca");
      next.delete("filtro");
    }
    Object.entries(p).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  }
  const gruppi = useNumeroPagina();
  const ordinamento = Number(params.get("ordina") ?? 1);
  const args = {
    p_tipo: tipo,
    p_soggetto: id || null,
    p_dal: dal || null,
    p_al: al || null,
    p_sezione: sezione,
    p_filtro: filtro,
    p_pagina: pag,
    p_ricerca: ricerca,
  };
  async function carica(intero = false) {
    const { data: ris, error } = await supabase.rpc(
      intero ? "estratto_conto" : "pagina_estratto",
      intero
        ? { ...args, p_sezione: "esporta", p_filtro: "", p_pagina: 0, p_ricerca: "" }
        : {
            ...args,
            p_gruppo: id ? 1 : gruppi.pagina,
            p_ordine: Number.isInteger(ordinamento) && Math.abs(ordinamento) <= 6 ? ordinamento : 1,
          },
    );
    if (error || !ris || (id && !ris.soggetti?.length)) throw error ?? new Error("Estratto non disponibile");
    return ris as Estratto & { totali?: Soggetto; numero_soggetti: number };
  }
  const q = useQuery({
    queryKey: ["estratto-conto", profilo?.agenzia_id, args, gruppi.pagina, ordinamento],
    queryFn: () => carica(),
    enabled: !errDate,
    refetchOnWindowFocus: true,
  });
  const e = q.data;
  const t = e?.totali ?? somma([]);
  const daVerificare = t.anomalie - t.verificate;
  const filtri: [string, string, number][] = [
    ["anomalie", "Da verificare", daVerificare],
    ["in_verifica", "In verifica", t.in_verifica],
    ["verificate", "Verificate", t.verificate],
    ...(!prod ? [["fatture", "Voci con fattura", t.fatture] as [string, string, number]] : []),
    ["assenti", "Senza provvigione", t.assenti],
  ];
  async function documento(stampa: boolean) {
    if (esporta || !e) return;
    setEsporta(true);
    try {
      const completo = await carica(true);
      if (completo.righe.length !== completo.totale) throw new Error();
      const res = rapporto(completo, tipo, profilo?.agenzia?.nome ?? "", dal, al);
      if (stampa) setReport(res);
      else {
        const { excel } = await import("@/lib/estrattiExcel");
        const blob = await excel(res);
        const a = document.createElement("a");
        a.download =
          ["Estratto", tipo, nome?.replace(/[^a-zA-Z0-9]+/g, "_"), dal || "inizio", al || "oggi"].filter(Boolean).join("-") +
          ".xlsx";
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
    } catch {
      toast.error("Esportazione non riuscita. Riprova con un periodo più breve.");
    } finally {
      setEsporta(false);
    }
  }
  const dettagli: Colonna<Movimento>[] = [
    { titolo: "Data", cella: (r) => <Doppia su={dataMovimento(r)} giu={controlli ? sezioni[r.sezione] : null} /> },
    ...(!id ? [{ titolo: prod ? "Produttore" : "Compagnia", cella: (r: Movimento) => r.nome }] : []),
    ...(sezione === "riversamenti" && !controlli
      ? [
          {
            titolo: "Riferimento",
            cella: (r: Movimento) => <Doppia su={r.riferimento} giu={r.nota} />,
            className: "max-w-xs break-words",
          },
          { titolo: "Operatore", cella: (r: Movimento) => r.operatore ?? "Ufficio" },
        ]
      : [
          {
            titolo: "Polizza / rata",
            cella: (r: Movimento) => (
              <Doppia
                su={
                  <Link className={link} to={"/polizze/" + r.polizza_id}>
                    {r.numero} · {r.numero_rata ?? "Titolo Omnia"}
                  </Link>
                }
                giu={r.ramo}
              />
            ),
          },
          { titolo: "Cliente", cella: (r: Movimento) => <Doppia su={r.cliente} giu={r.controparte} /> },
          {
            titolo: "Premio rata",
            numero: true,
            cella: (r: Movimento) => (
              <Doppia su={euro(r.premio)} giu={prod && r.percentuale != null ? percento(r.percentuale) : null} />
            ),
          },
        ]),
    {
      titolo: "Stato",
      cella: (r) => (
        <Doppia
          su={
            <StatoPill
              tono={
                r.avviso && r.verifica !== "Verificata"
                  ? "problema"
                  : r.saldata === false
                    ? "attenzione"
                    : r.saldata
                      ? "ok"
                      : "neutro"
              }
            >
              {r.stato}
            </StatoPill>
          }
          giu={
            <>
              {r.sezione !== "riversamenti" && r.riferimento}
              {r.pagamento && r.sezione === "provvigioni" && "Pagamento " + data(r.pagamento)}
              {r.avviso && <span className="block font-medium">{r.avviso}</span>}
              {(r.avviso || r.revisione > 0) && (
                <button className={link + " mt-1 block"} onClick={() => setVoce(r)}>
                  {r.verifica === "Verificata"
                    ? "Verificata · Storico"
                    : r.verifica === "In verifica"
                      ? "In verifica · Aggiorna"
                      : r.avviso
                        ? "Apri verifica"
                        : "Storico verifiche"}
                </button>
              )}
            </>
          }
        />
      ),
    },
    {
      titolo: "Importo",
      numero: true,
      cella: (r) => <b className={(r.importo ?? 0) < 0 ? "text-destructive" : ""}>{euro(r.importo)}</b>,
    },
    ...(sezione === "riversamenti" && !controlli
      ? [
          {
            titolo: "Azioni",
            cella: (r: Movimento) =>
              r.stornabile ? (
                <button className={link} onClick={() => setModal({ compagnia: r.soggetto, originale: r })}>
                  Storna
                </button>
              ) : null,
          },
        ]
      : []),
  ];
  const scegli = (id: string) => cambia({ id, sezione: "provvigioni" }, true);
  return (
    <>
      <PageHeader titolo="Estratti conto" sottotitolo="Rendiconti per compagnia e produttore">
        <Button variant="outline" disabled={!e || esporta} onClick={() => documento(false)}>
          <FileSpreadsheet />
          Excel
        </Button>
        <Button variant="outline" disabled={!e || esporta} onClick={() => documento(true)}>
          <Printer />
          Stampa / PDF
        </Button>
        {!prod && (
          <Button disabled={!co.data?.length} onClick={() => setModal({ compagnia: id })}>
            <Plus />
            Registra riversamento
          </Button>
        )}
      </PageHeader>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          className={tab(!prod)}
          aria-pressed={!prod}
          onClick={() => cambia({ tipo: "compagnie", id: "", sezione: "" }, true)}
        >
          Compagnie
        </button>
        <button
          className={tab(prod)}
          aria-pressed={prod}
          onClick={() => cambia({ tipo: "produttori", id: "", sezione: "" }, true)}
        >
          Produttori
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <button className={link} onClick={() => cambia({ dal: mese, al: oggi })}>
            Mese corrente
          </button>
          <button className={link} onClick={() => cambia({ dal: anno, al: oggi })}>
            Anno corrente
          </button>
          <button className={link} onClick={() => cambia({ dal: "", al: "" })}>
            Tutto lo storico
          </button>
        </div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 text-sm lg:grid-cols-4">
        <label className="col-span-2 grid gap-1">
          {prod ? "Produttore" : "Compagnia"}
          <select
            className="h-10 min-w-0 rounded-lg border bg-card px-3"
            value={id}
            onChange={(ev) => scegli(ev.target.value)}
          >
            <option value="">{prod ? "Tutti i produttori" : "Tutte le compagnie"}</option>
            {opzioni?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Dal
          <Input className="min-w-0" type="date" value={dal} onChange={(ev) => cambia({ dal: ev.target.value })} />
        </label>
        <label className="grid gap-1">
          Al
          <Input className="min-w-0" type="date" value={al} onChange={(ev) => cambia({ al: ev.target.value })} />
        </label>
      </div>
      {errDate && (
        <p role="alert" className="text-destructive">
          La data iniziale deve precedere o coincidere con quella finale.
        </p>
      )}
      {q.isLoading && <p role="status">Calcolo dell’estratto…</p>}
      {(q.error || (prod ? pr.error : co.error)) && (
        <p role="alert">
          Estratto non disponibile.{" "}
          <button
            className={link}
            onClick={() => {
              scegli("");
              void q.refetch();
            }}
          >
            Ricarica elenco
          </button>
        </p>
      )}
      {e && (
        <>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg">{nome ?? (prod ? "Tutti i produttori" : "Tutte le compagnie")}</h2>
            <span className="text-sm text-muted-foreground">{periodo(dal, al)}</span>
          </div>
          <div className={"grid grid-cols-2 gap-3 " + (prod ? "lg:grid-cols-4" : "xl:grid-cols-5")}>
            {importi(prod).map(([k, f], i) => (
              <div key={k} className="rounded-xl border bg-card p-4">
                <div className="eyebrow">{k}</div>
                <div
                  className={
                    "mt-2 break-words text-lg font-bold tabular-nums lg:text-xl " +
                    (i === (prod ? 3 : 4) ? "text-primary" : "")
                  }
                >
                  {euro(f(t))}
                </div>
              </div>
            ))}
          </div>
          <p className="my-3 text-sm text-muted-foreground">
            {prod ? "Saldo finale = saldo iniziale + maturato − pagamenti del periodo." : avvisoStorico}
          </p>
          {t.senza_data > 0 && <p role="alert">Saldo non disponibile per i produttori con pagamenti privi di data.</p>}
          {daVerificare > 0 && (
            <button
              className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-left text-sm text-amber-950"
              onClick={() => cambia({ filtro: "anomalie", cerca: "" })}
            >
              <AlertCircle size={16} />
              Da verificare · {daVerificare}
              {t.fatture > 0 && " · Con fattura da verificare " + t.fatture}
              {t.assenti > 0 && " · Senza provvigione " + t.assenti}
              <ChevronRight size={16} />
            </button>
          )}
          {!id && !controlli && (
            <div className="mb-6">
              <Elenco<Soggetto>
                largo
                righe={e.soggetti}
                paginazione={{ ...gruppi, totale: e.numero_soggetti }}
                chiave={(s) => s.id}
                vuoto="Nessuna anagrafica"
                colonne={[
                  {
                    titolo: prod ? "Produttore" : "Compagnia",
                    ordina: (s) => s.nome,
                    cella: (s) => (
                      <button className={link + " text-left"} onClick={() => scegli(s.id)}>
                        {s.nome}
                      </button>
                    ),
                  },
                  ...importi(prod).map(([k, f]) => ({
                    titolo: k,
                    numero: true,
                    ordina: f,
                    cella: (s: Soggetto) => euro(f(s)),
                  })),
                  {
                    titolo: "Dettaglio",
                    cella: (s) => (
                      <button className={link} aria-label={"Apri estratto " + s.nome} onClick={() => scegli(s.id)}>
                        Apri →
                      </button>
                    ),
                  },
                ]}
              />
            </div>
          )}
          <h2 className="mb-3 text-lg">Movimenti del periodo</h2>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {nomi.map((k) => (
              <button
                type="button"
                className={tab(k === sezione && !filtro)}
                key={k}
                aria-pressed={k === sezione && !filtro}
                onClick={() => cambia({ sezione: k }, true)}
              >
                {sezioni[k]}
              </button>
            ))}
            <button
              className={tab(filtro === "aperte")}
              onClick={() => cambia({ sezione: "provvigioni", filtro: "aperte", cerca: "" })}
            >
              {prod ? "Da pagare" : "Da ricevere"} · {t.aperte}
            </button>
            <button
              className={tab(controlli)}
              aria-pressed={controlli}
              onClick={() => cambia({ filtro: "anomalie", cerca: "" })}
            >
              Verifiche aperte · {daVerificare}
            </button>
            <form
              className="ml-auto flex min-w-0 items-center gap-2"
              key={ricerca + sezione + filtro + id}
              onSubmit={(ev) => {
                ev.preventDefault();
                cambia({ cerca: String(new FormData(ev.currentTarget).get("q") || "").trim() });
              }}
            >
              <Input
                type="search"
                name="q"
                defaultValue={ricerca}
                aria-label="Filtra dettagli"
                placeholder="Polizza, cliente, riferimento…"
                onChange={(ev) => {
                  if (!ev.target.value && ricerca) cambia({ cerca: "" });
                }}
              />
              <Button variant="outline">Cerca</Button>
            </form>
          </div>
          {controlli && (
            <div className="mb-3 flex flex-wrap gap-2">
              {filtri.map(([valore, titolo, numero]) => (
                <button
                  key={valore}
                  className={tab(filtro === valore)}
                  aria-pressed={filtro === valore}
                  onClick={() => cambia({ filtro: valore, cerca: "" })}
                >
                  {titolo} · {numero}
                </button>
              ))}
            </div>
          )}
          <p className="mb-2 text-xs text-muted-foreground">
            {controlli
              ? "Da verificare include le voci in verifica. Le note sono interne. Gli importi mancanti restano esclusi dai totali."
              : sezione === "provvigioni"
                ? competenza
                : sezione === "pagamenti"
                  ? "Pagamenti ordinati per data di liquidazione, anche se maturati prima del periodo."
                  : sezione === "premi"
                    ? "Acconti, saldi e storni per data di prima nota. Per lo storico si usa la data di incasso o il solo mese Omnia, se il periodo lo copre fino a fine mese o a oggi."
                    : "Bonifici già effettuati e relative rettifiche, ordinati per data."}
          </p>
          <Elenco<Movimento>
            largo
            righe={e.righe}
            paginazione={{ pagina: pag + 1, totale: e.totale, vai: (n) => cambia({ pag: String(n - 1) }) }}
            chiave={(r) => r.sezione + r.chiave}
            vuoto="Nessuna voce per questi filtri"
            colonne={dettagli}
          />
          <p className="mt-4 text-xs text-muted-foreground">
            Excel e PDF includono tutte le sezioni del periodo e dei soggetti selezionati. La ricerca filtra solo il
            dettaglio a video.
          </p>
        </>
      )}
      {modal && (
        <ModuloRiversamento
          iniziale={modal}
          compagnie={co.data ?? []}
          chiudi={() => setModal(null)}
          completato={(id, giorno) => {
            setModal(null);
            const fuori = (dal && giorno < dal) || (al && giorno > al);
            cambia({ tipo: "compagnie", id, sezione: "riversamenti", ...(fuori ? { dal: "", al: "" } : {}) }, true);
          }}
        />
      )}
      {voce && <VerificaEstratto r={voce} tipo={tipo} chiudi={() => setVoce(null)} />}
      {report && <StampaEstratto report={report} fine={fine} />}
    </>
  );
}
