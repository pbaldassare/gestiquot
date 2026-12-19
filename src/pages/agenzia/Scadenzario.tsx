import Paginazione from "@/components/Paginazione";
import { intervallo } from "@/lib/paginazione";
import AbbinaMovimento from "@/components/AbbinaMovimento";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { usePortafoglioOmnia } from "@/hooks/usePortafoglioOmnia";
import { data, euro } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";
import { Collegamento } from "@/components/Scheda";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";

type Opzione = { id: string; nome: string };
type Riga = {
  id: string;
  polizza_id: string;
  quietanza_id: string | null;
  numero_rata: number | null;
  cliente: { id: string; denominazione: string; telefono: string | null; email: string | null };
  produttore: { nome: string | null };
  compagnia: { ragione_sociale: string };
  ramo: { nome: string };
  termine: string;
  giorni: number;
  numero: string;
  targa: string | null;
  importo: number;
  fase: string | null;
  richiamo: string | null;
  incaricato: string | null;
  da_richiamare: boolean;
};
type Agenda = { totale: number; importo: number; ritardo: number; richiami: number; righe: Riga[] };
const rinnovi = ["Da contattare", "Contattato", "Preventivo inviato", "In attesa", "Rinnovato", "Perso"];
const recuperi = ["Da sollecitare", "Sollecitato", "Promessa di pagamento", "In verifica"];
const campo = "h-10 min-w-0 rounded-lg border bg-card px-3 text-sm";
const link = "text-primary underline underline-offset-4";

function Dettaglio({ r, utenti, chiudi }: { r: Riga; utenti: Opzione[]; chiudi: () => void }) {
  const qc = useQueryClient();
  const fasi = r.quietanza_id ? recuperi : rinnovi;
  const [fase, setFase] = useState(r.fase ?? fasi[0]!);
  const [nota, setNota] = useState("");
  const [richiamo, setRichiamo] = useState(r.richiamo ?? "");
  const [persona, setPersona] = useState(r.incaricato ?? "");
  const [invio, setInvio] = useState(false);
  const conclusa = ["Rinnovato", "Perso"].includes(fase);
  const [pagina, setPagina] = useState(1);
  const storia = useQuery({
    queryKey: ["storia", r.id, pagina],
    queryFn: async () => {
      let q = supabase.from("diario").select("*", { count: "exact" }).eq("polizza_id", r.polizza_id);
      q = r.quietanza_id ? q.eq("quietanza_id", r.quietanza_id) : q.is("quietanza_id", null);
      const { data, error, count } = await q
        .order("creato_il", { ascending: false })
        .order("id")
        .range(...intervallo(pagina));
      if (error) throw error;
      return { righe: data, totale: count ?? 0 };
    },
  });
  async function salva() {
    if (invio) return;
    if (fase === "Perso" && !nota.trim()) return void toast.error("Indica il motivo della perdita.");
    setInvio(true);
    const { error } = await supabase.from("diario").insert({
      polizza_id: r.polizza_id,
      quietanza_id: r.quietanza_id,
      fase,
      nota: nota.trim(),
      richiamo: conclusa ? null : richiamo || null,
      incaricato: persona || null,
    });
    if (error) {
      setInvio(false);
      return void toast.error("Salvataggio non riuscito. Controlla i dati e riprova.");
    }
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["scadenze"] }),
      qc.invalidateQueries({ queryKey: ["storia", r.id] }),
    ]);
    toast.success("Attività registrata");
    chiudi();
  }
  const oggetto = (r.quietanza_id ? "Promemoria rata " : "Rinnovo polizza ") + r.numero;
  const corpo =
    "Buongiorno, la contattiamo per la " +
    (r.quietanza_id ? "rata di " + euro(r.importo) + " della " : "") +
    "polizza " +
    r.numero +
    " con scadenza " +
    data(r.termine) +
    ".";
  return (
    <Sheet
      open
      onOpenChange={(v) => {
        if (!v && !invio) chiudi();
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetTitle>{r.cliente.denominazione}</SheetTitle>
        <SheetDescription>
          Polizza {r.numero} · {r.quietanza_id ? r.numero_rata == null ? "Titolo Omnia" : "Rata " + r.numero_rata : "Rinnovo"} · {data(r.termine)} · {euro(r.importo)}
        </SheetDescription>
        <div className="my-5 flex flex-wrap gap-4 text-sm">
          {r.cliente.telefono && (
            <a className={link} href={"tel:" + r.cliente.telefono.replace(/[^+0-9]/g, "")}>
              {r.cliente.telefono}
            </a>
          )}
          {r.cliente.email && (
            <a
              className={link}
              href={
                "mailto:" +
                encodeURIComponent(r.cliente.email).replace("%40", "@") +
                "?subject=" +
                encodeURIComponent(oggetto) +
                "&body=" +
                encodeURIComponent(corpo)
              }
            >
              Prepara email
            </a>
          )}
          {r.quietanza_id && (
            <Link className={link} to="/movimenti-bancari?stato=1">
              Abbina un incasso
            </Link>
          )}
        </div>
        <form
          className="grid gap-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            void salva();
          }}
        >
          <label className="grid gap-1">
            Stato della lavorazione
            <select className={campo} value={fase} onChange={(e) => setFase(e.target.value)}>
              {fasi.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Incaricato
            <select className={campo} value={persona} onChange={(e) => setPersona(e.target.value)}>
              <option value="">Nessuno</option>
              {persona && !utenti.some((u) => u.id === persona) && <option value={persona}>Già assegnato</option>}
              {utenti.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </select>
          </label>
          {!conclusa && (
            <label className="grid gap-1">
              Prossimo richiamo
              <input className={campo} type="date" value={richiamo} onChange={(e) => setRichiamo(e.target.value)} />
            </label>
          )}
          <label className="grid gap-1">
            {fase === "Perso" ? "Motivo della perdita" : "Nota interna"}
            <textarea
              className="rounded-lg border bg-card p-3"
              rows={3}
              maxLength={1500}
              required={fase === "Perso"}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Il diario registra il contatto. Incassi e contratti restano invariati.
          </p>
          <Button disabled={invio}>{invio ? "Salvataggio…" : "Registra attività"}</Button>
        </form>
        <h3 className="mt-7 mb-3 font-semibold">Storico attività</h3>
        {storia.error
          ? "Storico non disponibile"
          : storia.isLoading
            ? "Caricamento…"
            : !storia.data?.righe.length
              ? "Nessuna attività registrata"
              : storia.data.righe.map((x) => (
                  <div key={x.id} className="border-t py-3 text-sm">
                    <p className="text-xs text-muted-foreground">
                      {new Date(x.creato_il).toLocaleString("it-IT")} ·{" "}
                      {utenti.find((u) => u.id === x.autore)?.nome ?? "Ufficio"}
                    </p>
                    <b>{x.fase}</b>
                    {x.richiamo && " · Richiamo " + data(x.richiamo)}
                    {x.incaricato && <p>Incaricato · {utenti.find((u) => u.id === x.incaricato)?.nome ?? "Ufficio"}</p>}
                    <p className="whitespace-pre-wrap break-words">{x.nota}</p>
                  </div>
                ))}
        {storia.data && <Paginazione pagina={pagina} totale={storia.data.totale} vai={setPagina} />}
      </SheetContent>
    </Sheet>
  );
}

export default function Scadenzario() {
  return <Lista rate={false} />;
}
export function Insoluti() {
  return <Lista rate />;
}
export function Preventivi() {
  return <Lista rate={false} preventivi />;
}
function Lista({ rate, preventivi = false }: { rate: boolean; preventivi?: boolean }) {
  const { profilo } = useAuth();
  const soloOmnia = usePortafoglioOmnia();
  const staff = profilo?.ruolo === "admin_agenzia" || profilo?.ruolo === "ufficio";
  const [params, setParams] = useSearchParams();
  const [incasso, setIncasso] = useState<Riga | null>(null);
  const [aperta, setAperta] = useState<Riga | null>(null);
  const [testo, setTesto] = useState(params.get("q") ?? "");
  const fasi = rate ? recuperi : rinnovi;
  const categorie = ["7", "15", "30", "60", "90", "ritardo", ...(staff ? ["richiami"] : []), "tutte"];
  const periodo = categorie.includes(params.get("giorni") ?? "")
    ? params.get("giorni")!
    : preventivi
      ? "tutte"
      : rate
        ? "ritardo"
        : "30";
  const pagina = Math.max(0, Math.min(100000, Number.parseInt(params.get("pagina") ?? "") || 0));
  const filtri = Object.fromEntries(
    ["compagnia", "produttore", "ramo", ...(staff ? ["fase", "incaricato"] : [])]
      .filter((k) => params.get(k))
      .map((k) => [k, params.get(k)!]),
  );
  function cambia(k: string, v: string) {
    const p = new URLSearchParams(params);
    p.delete("pagina");
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  }
  if (preventivi) filtri.fase = "Preventivo inviato";
  const compagnie = useTabella<{ id: string; ragione_sociale: string }>("compagnie", "id,ragione_sociale", {
    colonna: "ragione_sociale",
  });
  const rami = useTabella<Opzione>("rami", "id,nome", { colonna: "nome" });
  const produttori = useTabella<Opzione & { codice_pv_omnia: string | null }>("produttori", "id,nome,codice_pv_omnia", { colonna: "nome" });
  const persone = useQuery({
    queryKey: ["incaricati", profilo?.agenzia_id, soloOmnia.data],
    enabled: staff && soloOmnia.isSuccess,
    queryFn: async () => {
      let elenco = supabase
        .from("utenti")
        .select("id,nome,email")
        .eq("agenzia_id", profilo!.agenzia_id!)
        .eq("attivo", true)
        .in("ruolo", ["admin_agenzia", "ufficio"]);
      if (soloOmnia.data) elenco = elenco.not("email", "ilike", "%@demo.gestiquot.test");
      const { data, error } = await elenco.order("nome");
      if (error) throw error;
      return data.map((u) => ({ id: u.id, nome: u.nome || u.email })) as Opzione[];
    },
  });
  const utenti = persone.data ?? [];
  const args = {
    p_categoria: rate ? "rate" : "polizze",
    p_periodo: periodo,
    p_ricerca: params.get("q") ?? "",
    p_filtri: filtri,
    p_pagina: pagina,
  };
  const q = useQuery({
    queryKey: ["scadenze", args],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("agenda", args);
      if (error) throw error;
      return data as Agenda;
    },
  });
  const d = q.data;
  function filtro(k: string, label: string, opzioni: Opzione[]) {
    return (
      <select className={campo} aria-label={label} value={filtri[k] ?? ""} onChange={(e) => cambia(k, e.target.value)}>
        <option value="">{label}</option>
        {opzioni.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nome}
          </option>
        ))}
      </select>
    );
  }
  return (
    <>
      <PageHeader
        titolo={preventivi ? "Preventivi inviati" : rate ? "Rate e insoluti" : "Scadenzario"}
        sottotitolo={
          preventivi
            ? "Rinnovi in fase «Preventivo inviato». Premi e scadenze si riferiscono alla polizza in essere."
            : rate
              ? "Quietanze ancora da incassare, ordinate per data di inizio rata"
              : "Rinnovi ordinati per scadenza della polizza"
        }
      >
        {staff && !rate && !preventivi && (
          <Button variant="outline" asChild>
            <Link to={filtri.compagnia ? "/omnia?compagnia=" + encodeURIComponent(filtri.compagnia) : "/omnia"}>
              Integrazione Omnia
            </Link>
          </Button>
        )}
        {d && (
          <div className="text-right">
            <div className="text-xs text-muted-foreground">
              {d.totale} {rate ? "rate · da incassare" : "polizze · premi lordi"}
            </div>
            <b className="text-xl tabular-nums">{euro(d.importo)}</b>
          </div>
        )}
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-2">
        {categorie.map((k) => (
          <button
            key={k}
            aria-pressed={periodo === k}
            onClick={() => cambia("giorni", k)}
            className={
              "rounded-lg border px-3 py-2 text-sm font-medium " +
              (periodo === k ? "bg-primary text-primary-foreground" : "bg-card hover:border-primary")
            }
          >
            {k === "tutte"
              ? "Tutte"
              : k === "ritardo"
                ? (rate ? "Insoluti" : "Scadute") + " " + (d?.ritardo ?? "")
                : k === "richiami"
                  ? "Da richiamare " + (d?.richiami ?? "")
                  : "Entro " + k + " gg"}
          </button>
        ))}
      </div>
      <form
        className="mb-5 grid grid-cols-2 gap-2 xl:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          cambia("q", testo.trim());
        }}
      >
        <div className="col-span-2 flex min-w-0 gap-2">
          <input
            className={campo + " flex-1"}
            type="search"
            aria-label="Cerca"
            placeholder="Cliente, polizza o targa"
            value={testo}
            onChange={(e) => {
              setTesto(e.target.value);
              if (!e.target.value) cambia("q", "");
            }}
          />
          <Button>Cerca</Button>
        </div>
        {filtro(
          "compagnia",
          "Tutte le compagnie",
          compagnie.data?.map((x) => ({ id: x.id, nome: x.ragione_sociale })) ?? [],
        )}
        {filtro("ramo", "Tutti i rami", rami.data ?? [])}
        {staff &&
          filtro("produttore", "Tutti i produttori", [
            { id: "diretto", nome: "Senza produttore assegnato" },
            ...(produttori.data ?? []).map((p) => ({ id: p.id, nome: [p.nome, p.codice_pv_omnia].filter(Boolean).join(" · ") })),
          ])}
        {staff &&
          !preventivi &&
          filtro(
            "fase",
            "Tutti gli stati",
            fasi.map((nome) => ({ id: nome, nome })),
          )}
        {staff && utenti.length > 0 && filtro("incaricato", "Tutti gli incaricati", utenti)}
        {staff && (persone.error || soloOmnia.error) && (
          <p role="alert" className="text-sm text-destructive">Elenco incaricati non disponibile.</p>
        )}
        <button
          className="text-sm text-primary"
          type="button"
          onClick={() => {
            setTesto("");
            setParams({ giorni: periodo });
          }}
        >
          Azzera filtri
        </button>
      </form>
      {persone.error && <p role="alert">Elenco incaricati non disponibile.</p>}
      <Elenco<Riga>
        largo
        righe={d?.righe}
        paginazione={{ pagina: pagina + 1, totale: d?.totale ?? 0, vai: (n) => cambia("pagina", String(n - 1)) }}
        errore={q.error}
        caricamento={q.isLoading}
        chiave={(r) => r.id}
        vuoto={
          preventivi
            ? "Nessun rinnovo in fase «Preventivo inviato» per questi filtri"
            : rate
              ? "Nessuna rata per questi filtri"
              : "Nessuna polizza per questi filtri"
        }
        colonne={[
          {
            titolo: "Scadenza",
            cella: (r) => (
              <Doppia
                su={data(r.termine)}
                giu={
                  <StatoPill tono={r.giorni < 0 ? "problema" : r.giorni <= 7 ? "attenzione" : "info"}>
                    {r.giorni < 0 ? -r.giorni + " gg di ritardo" : r.giorni === 0 ? "Oggi" : "Tra " + r.giorni + " gg"}
                  </StatoPill>
                }
              />
            ),
          },
          {
            titolo: "Cliente",
            cella: (r) => (
              <Doppia
                su={
                  r.cliente.id ? <Collegamento a={"/clienti/" + r.cliente.id}>{r.cliente.denominazione}</Collegamento> : "—"
                }
                giu={r.produttore.nome ?? "Produttore non indicato"}
              />
            ),
          },
          {
            titolo: "Polizza",
            cella: (r) => (
              <Doppia
                su={<Collegamento a={"/polizze/" + r.polizza_id}>{r.numero}</Collegamento>}
                giu={[rate && (r.numero_rata == null ? "Titolo Omnia" : "Rata " + r.numero_rata), r.targa, r.ramo.nome].filter(Boolean).join(" · ")}
              />
            ),
          },
          { titolo: "Compagnia", cella: (r) => r.compagnia.ragione_sociale },
          { titolo: rate ? "Da incassare" : "Premio", numero: true, cella: (r) => euro(r.importo) },
          ...(staff
            ? [
                {
                  titolo: "Attività",
                  cella: (r: Riga) => (
                    <Doppia
                      su={r.fase ?? fasi[0]}
                      giu={
                        <span className={r.da_richiamare ? "font-medium text-destructive" : ""}>
                          {[utenti.find((u) => u.id === r.incaricato)?.nome, r.richiamo && "Richiamo " + data(r.richiamo)]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      }
                    />
                  ),
                },
                {
                  titolo: "Azioni",
                  cella: (r: Riga) => (
                    <div className="flex gap-2">
                      {rate && <Button onClick={() => setIncasso(r)}>Incassa</Button>}
                      <Button variant="outline" onClick={() => setAperta(r)}>
                        Gestisci
                      </Button>
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
      {staff && incasso && (
        <AbbinaMovimento
          movimento={null}
          manuale={{ cliente: incasso.cliente, rata: incasso.id }}
          onChiudi={() => setIncasso(null)}
        />
      )}
      {staff && aperta && <Dettaglio r={aperta} utenti={utenti} chiudi={() => setAperta(null)} />}
    </>
  );
}
