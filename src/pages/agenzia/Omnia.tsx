import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { usePresenzaDemo } from "@/hooks/usePresenzaDemo";
import { CalendarDays, ClipboardCheck, History, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import Campo from "@/components/Campo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { useTabella } from "@/lib/useTabella";
import { data, euro } from "@/lib/formato";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import TitoliOmnia from "./TitoliOmnia";

const stati = {
  incompleta: ["Dati mancanti", "attenzione"],
  verifica: ["Da confrontare", "neutro"],
  pronta: ["Pronta per verifica finale", "ok"],
  presente: ["Già presente", "info"],
  discordanza: ["Discordanza", "problema"],
  esclusa: ["Esclusa", "neutro"],
} as const;
const esiti = {
  da_verificare: "Confronto da fare",
  assente: "Assente in Omnia",
  presente: "Già presente in Omnia",
  discordanza: "Discordanza",
};
const campi = {
  cod_compagnia: "Codice compagnia",
  cod_produttore: "Codice produttore",
  punto_vendita: "Punto vendita",
  prodotto: "Prodotto",
  rischio: "Rischio",
};
const chiavi = Object.keys(campi) as (keyof typeof campi)[];
type Verifica = Record<keyof typeof campi, string | null> & {
  id: string;
  agenzia_id: string;
  numero: string;
  denominazione: string;
  compagnia: string;
  esito: keyof typeof esiti | null;
  chiave: string | null;
  nota: string | null;
  creato_il: string | null;
  demo: boolean;
  compagnia_id: string;
  produttore_id: string | null;
  ramo_id: number;
};
type Riga = Verifica & {
  stato: keyof typeof stati;
  scadenza: string;
  decorrenza: string;
  premio_lordo: number;
  produttore: string | null;
  ramo: string;
  targa: string | null;
  frazionamento: string;
  esclusione: string | null;
  anomalia: string | null;
  mancanti: string[];
};
const selettore = "h-10 w-full rounded-md border border-input bg-card px-3 text-sm";
const quando = (s: string) => new Date(s).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" });

function Controllo({ r, chiudi }: { r: Riga; chiudi: () => void }) {
  const cache = useQueryClient();
  const [bozza, modifica] = useState(r);
  const [conferma, chiedi] = useState(false);
  const modificaCampo = (k: keyof Verifica, valore: string) => {
    modifica({ ...bozza, [k]: valore, ...(k === "esito" && valore === "assente" && { chiave: null }) });
    chiedi(false);
  };
  const codici = chiavi.filter((k) => k !== "cod_produttore" || r.produttore_id);
  const riusa = useMutation({
    mutationFn: async () => {
      let q = supabase
        .from("elenco_omnia_storico")
        .select("cod_compagnia,cod_produttore,punto_vendita,prodotto,rischio")
        .eq("agenzia_id", r.agenzia_id)
        .eq("demo", r.demo)
        .eq("compagnia_id", r.compagnia_id)
        .eq("ramo_id", r.ramo_id)
        .neq("polizza_id", r.id)
        .neq("esito", "discordanza");
      q = r.produttore_id ? q.eq("produttore_id", r.produttore_id) : q.is("produttore_id", null);
      const { data, error } = await q.order("creato_il", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
    onSuccess: (precedente) => {
      const nuovi = codici.filter((k) => !bozza[k]?.trim() && precedente?.[k]);
      if (!nuovi.length) return toast.info("Nessun altro codice disponibile per questo abbinamento.");
      modifica((b) => ({ ...b, ...Object.fromEntries(nuovi.map((k) => [k, precedente[k]])) }));
      chiedi(false);
      toast.success("Codici proposti dalla verifica precedente. Controlla prodotto e rischio.");
    },
    onError: () => toast.error("Impossibile leggere lo storico."),
  });
  const registra = useMutation({
    mutationFn: async () => {
      const valori = Object.fromEntries(codici.map((k) => [k, bozza[k]?.trim() || null]));
      const { error } = await supabase.from("omnia_verifiche").insert({
        polizza_id: r.id,
        demo: r.demo,
        esito: bozza.esito ?? "da_verificare",
        ...valori,
        chiave: bozza.chiave?.trim() || null,
        nota: bozza.nota?.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all(["omnia", "omnia_storico"].map((k) => cache.invalidateQueries({ queryKey: [k] })));
      toast.success(r.demo ? "Prova registrata nello storico demo" : "Verifica registrata in GestiQuot");
      chiudi();
    },
    onError: () => toast.error("Verifica non salvata. Controlla i dati e riprova."),
  });
  function invia(e: FormEvent) {
    e.preventDefault();
    if (r.esclusione || registra.isPending || riusa.isPending) return;
    if (bozza.esito === "presente" && !bozza.chiave?.trim()) return toast.error("Inserisci la chiave Omnia.");
    if (bozza.esito === "discordanza" && !bozza.nota?.trim()) return toast.error("Descrivi la discordanza.");
    if (!conferma) return chiedi(true);
    registra.mutate();
  }
  return (
    <Sheet
      open
      onOpenChange={(aperto) => {
        if (!aperto && !registra.isPending) chiudi();
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle>
          {r.demo ? "Prova" : "Verifica"} · Polizza {r.numero}
        </SheetTitle>
        <SheetDescription>
          {r.denominazione} · {r.compagnia}
        </SheetDescription>
        <section className="my-5 space-y-2 rounded-lg border bg-card p-4 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>
              {r.ramo} {r.targa}
            </strong>
            <Link to={"/polizze/" + r.id} className="text-primary underline">
              Apri polizza
            </Link>
          </div>
          <p>
            {data(r.decorrenza)} – {data(r.scadenza)} · {r.frazionamento ?? "Frazionamento da verificare"}
          </p>
          <p>
            Premio in essere {euro(r.premio_lordo)} · {r.produttore || "Produttore non indicato"}
          </p>
          {r.creato_il && <p className="text-xs text-muted-foreground">Ultima verifica del {quando(r.creato_il)}</p>}
          {r.anomalia && <p className="break-words text-destructive">{r.anomalia}</p>}
          {r.esclusione ? (
            <p>{r.esclusione}. Questa scadenza è esclusa dalla preparazione.</p>
          ) : (
            r.mancanti.length > 0 && <p className="text-amber-900">Da completare · {r.mancanti.join(", ")}</p>
          )}
        </section>
        {!r.esclusione && (
          <form onSubmit={invia} className="space-y-5">
            <fieldset disabled={registra.isPending || riusa.isPending || conferma} className="space-y-4">
              <legend className="text-sm font-semibold">Abbinamento codici Omnia</legend>
              <p className="text-xs text-muted-foreground">
                Puoi proporre i codici dell’ultima verifica con stessa compagnia, ramo e produttore. Controllali per
                questa polizza.
              </p>
              <Button type="button" size="sm" variant="outline" onClick={() => riusa.mutate()}>
                Proponi dallo storico
              </Button>
              <div className="grid gap-3 sm:grid-cols-2">
                {codici.map((k) => (
                  <Campo key={k} id={k} label={campi[k]}>
                    <Input
                      id={k}
                      value={bozza[k] ?? ""}
                      maxLength={60}
                      onChange={(e) => modificaCampo(k, e.target.value)}
                    />
                  </Campo>
                ))}
              </div>
              <Campo id="esito" label="Esito del confronto manuale">
                <select
                  id="esito"
                  className={selettore}
                  value={bozza.esito ?? "da_verificare"}
                  onChange={(e) => modificaCampo("esito", e.target.value)}
                >
                  {Object.entries(esiti).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="chiave" label="Chiave contratto Omnia" aiuto="Obbligatoria per un contratto già presente.">
                <Input
                  id="chiave"
                  value={bozza.chiave ?? ""}
                  maxLength={80}
                  disabled={bozza.esito === "assente"}
                  required={bozza.esito === "presente"}
                  onChange={(e) => modificaCampo("chiave", e.target.value)}
                />
              </Campo>
              <Campo id="nota" label="Note della verifica">
                <textarea
                  id="nota"
                  className={selettore + " h-20 py-2"}
                  maxLength={500}
                  required={bozza.esito === "discordanza"}
                  value={bozza.nota ?? ""}
                  onChange={(e) => modificaCampo("nota", e.target.value)}
                />
              </Campo>
            </fieldset>
            {conferma && (
              <p role="status" className="rounded-lg bg-muted p-3 text-sm">
                {esiti[bozza.esito ?? "da_verificare"]} · Conferma la registrazione nello storico{" "}
                {r.demo ? "demo" : "di GestiQuot"}. Nessun dato sarà inviato a Omnia.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={registra.isPending || riusa.isPending}>
                {conferma ? "Conferma registrazione" : "Rivedi verifica"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={registra.isPending}
                onClick={() => (conferma ? chiedi(false) : chiudi())}
              >
                {conferma ? "Modifica" : "Annulla"}
              </Button>
            </div>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function Omnia() {
  const { profilo } = useAuth();
  const [params, imposta] = useSearchParams();
  const [riga, apri] = useState<Riga | null>(null);
  const compagnie = useTabella<{ id: string; ragione_sociale: string }>("compagnie", "id,ragione_sociale", {
    colonna: "ragione_sociale",
  });
  const presenzaDemo = usePresenzaDemo();
  const demo = !!presenzaDemo.data && params.get("archivio") === "demo";
  const storico = params.get("vista") === "storico";
  const mese = params.get("mese") ?? "";
  const compagnia = params.get("compagnia") ?? "";
  function filtro(k: string, valore: string) {
    const p = new URLSearchParams(params);
    for (const nome of ["pagina", "stato", "ordina"]) p.delete(nome);
    if (k === "archivio") {
      p.delete("compagnia");
      p.delete("q");
    }
    if (valore) p.set(k, valore);
    else p.delete(k);
    imposta(p, { replace: true });
  }
  const base = {
    agenzia_id: profilo!.agenzia_id!,
    demo,
    ...(mese && { mese }),
    ...(compagnia && { compagnia_id: compagnia }),
  };
  const elencoStati = Object.keys(stati) as (keyof typeof stati)[];
  const cerca = "Polizza, cliente, targa o chiave";
  if (params.get("vista") === "titoli") return <TitoliOmnia agenzia={base.agenzia_id} />;
  return (
    <>
      <PageHeader titolo="Integrazione Omnia" sottotitolo={profilo?.agenzia?.nome}>
        <Button asChild>
          <Link to="/omnia?vista=titoli">Titoli importati</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/scadenzario">
            <CalendarDays />
            Scadenzario
          </Link>
        </Button>
      </PageHeader>
      <section className="mb-5 overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 shrink-0 text-primary" size={20} aria-hidden />
            <div>
              <h2 className="text-sm font-semibold">Preparazione in GestiQuot</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Confronto manuale delle scadenze. Invio a Omnia e quietanzamento disattivati.
              </p>
            </div>
          </div>
          {presenzaDemo.data && <div className="inline-flex rounded-lg bg-muted p-1" role="group" aria-label="Archivio">
            {["Portafoglio reale", "Prove demo"].map((testo, i) => (
              <button
                key={testo}
                type="button"
                aria-pressed={demo === !!i}
                onClick={() => filtro("archivio", i ? "demo" : "")}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium",
                  demo === !!i && "bg-card text-primary shadow-sm",
                )}
              >
                {testo}
              </button>
            ))}
          </div>}
        </div>
        <div className="grid items-end gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
          <Campo id="mese" label="Mese di scadenza">
            <Input type="month" id="mese" value={mese} onChange={(e) => filtro("mese", e.target.value)} />
          </Campo>
          <Campo id="compagnia" label="Compagnia">
            <select
              id="compagnia"
              className={selettore}
              value={compagnia}
              onChange={(e) => filtro("compagnia", e.target.value)}
            >
              <option value="">Tutte le compagnie</option>
              {compagnie.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ragione_sociale}
                </option>
              ))}
            </select>
          </Campo>
          <Button
            variant="outline"
            onClick={() =>
              imposta({ ...(demo && { archivio: "demo" }), ...(storico && { vista: "storico" }) }, { replace: true })
            }
          >
            Azzera filtri
          </Button>
        </div>
        {compagnie.error && (
          <p role="alert" className="px-5 pb-3 text-sm text-destructive">
            Elenco compagnie non disponibile.
          </p>
        )}
        {demo && (
          <p role="status" className="border-t bg-amber-50 px-5 py-3 text-sm text-amber-900">
            Ambiente di prova. Le verifiche demo rimangono separate dal portafoglio reale.
          </p>
        )}
      </section>
      <div className="mb-5 flex gap-5 border-b">
        {[
          { nome: "Scadenze", icona: ClipboardCheck },
          { nome: "Storico verifiche", icona: History },
        ].map(({ nome, icona: Icona }, i) => (
          <button
            key={nome}
            aria-pressed={storico === !!i}
            onClick={() => filtro("vista", i ? "storico" : "")}
            className={cn(
              "flex items-center gap-2 border-b-2 pb-3 pt-1 text-sm font-medium",
              storico === !!i ? "border-primary text-primary" : "border-transparent text-muted-foreground",
            )}
          >
            <Icona size={16} aria-hidden />
            {nome}
          </button>
        ))}
      </div>
      {storico ? (
        <Elenco<Verifica>
          key="storico"
          remoto={{
            tabella: "omnia_storico",
            ordine: "creato_il",
            discendente: true,
            colonne: ["creato_il", "numero", "compagnia", "esito", ""],
            filtri: [],
            base,
          }}
          chiave={(v) => v.id}
          testo={(v) => v.numero}
          segnapostoCerca={cerca}
          vuoto="Nessuna verifica registrata per questi filtri."
          colonne={[
            { titolo: "Verificata il", cella: (v) => quando(v.creato_il!), ordina: (v) => v.creato_il },
            {
              titolo: "Polizza",
              cella: (v) => <Doppia su={v.numero} giu={v.denominazione} />,
              ordina: (v) => v.numero,
            },
            { titolo: "Compagnia", cella: (v) => v.compagnia, ordina: (v) => v.compagnia },
            { titolo: "Esito manuale", cella: (v) => <Doppia su={esiti[v.esito!]} giu={v.chiave} /> },
            {
              titolo: "Codici e note",
              cella: (v) => (
                <details className="max-w-xs break-words">
                  <summary className="cursor-pointer text-primary">Dettagli</summary>
                  {chiavi.map((k) => (
                    <p key={k}>
                      {campi[k]} · {v[k] || "—"}
                    </p>
                  ))}
                  <p>{v.nota}</p>
                </details>
              ),
            },
          ]}
        />
      ) : (
        <Elenco<Riga>
          key="scadenze"
          remoto={{
            tabella: "omnia",
            ordine: "scadenza",
            colonne: ["scadenza", "numero", "compagnia", "premio_lordo", "stato", ""],
            base,
            filtri: elencoStati.map((stato) => ({ stato })),
          }}
          chiave={(r) => r.id}
          testo={(r) => r.numero}
          segnapostoCerca={cerca}
          schede={elencoStati.map((k) => ({ etichetta: stati[k][0], filtro: (r) => r.stato === k }))}
          vuoto={
            !presenzaDemo.data || demo || mese || compagnia || params.has("stato")
              ? "Nessuna scadenza per questi filtri."
              : "Nessuna scadenza reale. Seleziona Prove demo per usare le polizze dimostrative."
          }
          colonne={[
            { titolo: "Scadenza", cella: (r) => data(r.scadenza), ordina: (r) => r.scadenza },
            {
              titolo: "Polizza / cliente",
              cella: (r) => <Doppia su={r.numero} giu={r.denominazione} />,
              ordina: (r) => r.numero,
            },
            {
              titolo: "Compagnia / ramo",
              cella: (r) => <Doppia su={r.compagnia} giu={r.ramo} />,
              ordina: (r) => r.compagnia,
            },
            {
              titolo: "Premio in essere",
              cella: (r) => euro(r.premio_lordo),
              numero: true,
              ordina: (r) => r.premio_lordo,
            },
            {
              titolo: "Controllo",
              cella: (r) => (
                <Doppia
                  su={<StatoPill tono={stati[r.stato][1]}>{stati[r.stato][0]}</StatoPill>}
                  giu={
                    r.esclusione ||
                    (r.anomalia
                      ? r.anomalia.slice(0, 50)
                      : r.stato === "incompleta"
                        ? r.mancanti.length + " campi da completare"
                        : r.chiave)
                  }
                />
              ),
            },
            {
              titolo: "Dettaglio",
              cella: (r) => (
                <Button variant="outline" size="sm" onClick={() => apri(r)}>
                  {r.esclusione ? "Dettagli" : "Verifica"}
                </Button>
              ),
            },
          ]}
        />
      )}
      {riga && <Controllo r={riga} chiudi={() => apri(null)} />}
    </>
  );
}
