import Paginazione from "@/components/Paginazione";
import { intervallo, leggiPagina, DIMENSIONE } from "@/lib/paginazione";
import { useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { data, euro } from "@/lib/formato";
import { stato, statiMovimento, statiPolizza, statiSinistro, tipiCliente } from "@/lib/stati";
import StatoPill, { ClassePill } from "@/components/StatoPill";
import { Corpo, Dati, Percorso, Riga, Sezione, StatoScheda, Testata, Vuoto } from "@/components/Scheda";

interface Cliente {
  id: string;
  tipo: string;
  denominazione: string;
  nome: string | null;
  cognome: string | null;
  ragione_sociale: string | null;
  codice_fiscale: string | null;
  partita_iva: string | null;
  email: string | null;
  telefono: string | null;
  indirizzo: string | null;
  cap: string | null;
  comune: string | null;
  provincia: string | null;
  external_id: string | null;
  creato_il: string;
  classe: { nome: string; colore: string } | null;
  produttore: { nome: string } | null;
}
interface Polizza {
  id: string;
  numero: string;
  targa: string | null;
  stato: string;
  tipo: string;
  decorrenza: string;
  scadenza: string;
  premio_lordo: number;
  ramo: { nome: string } | null;
  compagnia: { ragione_sociale: string } | null;
}
interface Sinistro {
  id: string;
  numero: string;
  tipo: string;
  stato: string;
  data_accadimento: string;
  riserva: number;
  liquidato: number;
  polizza: { id: string; numero: string };
}
interface Rata {
  acconto: number;
  id: string;
  numero_rata: number;
  dal: string;
  premio_lordo: number;
  polizza: { id: string; numero: string };
}
interface Movimento {
  id: string;
  data_operazione: string;
  importo: number;
  stato: string;
  causale: string | null;
  conto: { nome: string } | null;
}

export default function SchedaCliente() {
  const { id } = useParams();
  const { profilo } = useAuth();
  const staff = profilo?.ruolo === "admin_agenzia" || profilo?.ruolo === "ufficio";

  const [params, setParams] = useSearchParams();
  const pagina = (k: string) => leggiPagina(params.get(k));
  function navigazione(k: string, totale: number) {
    if (totale <= DIMENSIONE && pagina(k) === 1) return null;
    return (
      <div className="px-3">
        <Paginazione
          pagina={pagina(k)}
          totale={totale}
          vai={(n) => {
            const p = new URLSearchParams(params);
            p.set(k, String(n));
            setParams(p, { replace: true });
          }}
        />
      </div>
    );
  }
  const q = useQuery({
    queryKey: ["scheda-cliente", id, params.toString()],
    queryFn: async () => {
      const [c, p, s, r, m, registro, riepilogo] = await Promise.all([
        supabase
          .from("clienti")
          .select("*, classe:classi_clienti(nome, colore), produttore:produttori(nome)")
          .eq("id", id!)
          .maybeSingle(),
        supabase
          .from("polizze_cliente")
          .select("id, numero, targa, stato, tipo, decorrenza, scadenza, premio_lordo, ramo, compagnia", { count: "exact" })
          .eq("cliente_id", id!)
          .order("priorita")
          .order("scadenza", { ascending: false })
          .order("id")
          .range(...intervallo(pagina("polizze"))),
        supabase
          .from("sinistri")
          .select(
            "id, numero, tipo, stato, data_accadimento, riserva, liquidato, polizza:polizze!inner(id, numero, cliente_id)",
            { count: "exact" },
          )
          .eq("polizza.cliente_id", id!)
          .order("data_accadimento", { ascending: false })
          .order("id")
          .range(...intervallo(pagina("sinistri"))),
        supabase
          .from("quietanze")
          .select("id, numero_rata, dal, premio_lordo, acconto, polizza:polizze!inner(id, numero, cliente_id)")
          .eq("polizza.cliente_id", id!)
          .eq("stato", "da_incassare")
          .order("dal")
          .order("id")
          .limit(5),
        supabase
          .from("movimenti_bancari")
          .select("id, data_operazione, importo, stato, causale, conto:conti_correnti(nome)", { count: "exact" })
          .eq("cliente_id", id!)
          .order("data_operazione", { ascending: false })
          .order("id")
          .range(...intervallo(pagina("banca"))),
        supabase
          .from("prima_nota")
          .select("id,progressivo,giorno,importo,tipo,metodo", { count: "exact" })
          .eq("cliente_id", id!)
          .order("progressivo", { ascending: false })
          .order("id")
          .range(...intervallo(pagina("registro"))),
        supabase.rpc("riepilogo_cliente", { p_cliente: id }),
      ]);
      const errore = c.error ?? p.error ?? s.error ?? r.error ?? m.error ?? registro.error ?? riepilogo.error;
      if (errore) throw errore;
      return {
        cliente: c.data as unknown as Cliente | null,
        polizze: (p.data ?? []) as unknown as Polizza[],
        np: p.count ?? 0,
        ns: s.count ?? 0,
        nm: m.count ?? 0,
        nr: registro.count ?? 0,
        riepilogo: riepilogo.data as { attive: number; premi: number; rate: number; scadute: number; residuo: number },
        sinistri: (s.data ?? []) as unknown as Sinistro[],
        rate: (r.data ?? []) as unknown as Rata[],
        registro: registro.data ?? [],
        movimenti: (m.data ?? []) as unknown as Movimento[],
      };
    },
  });

  const c = q.data?.cliente;
  if (!c) return <StatoScheda caricamento={q.isLoading} errore={q.error} assente="Cliente non trovato" />;
  const { polizze, sinistri, rate, movimenti } = q.data!;
  const { np, ns, nm, nr, riepilogo } = q.data!;
  return (
    <>
      <Percorso tappe={[{ label: "Clienti", a: "/clienti" }, { label: c.denominazione }]} />
      <Testata
        titolo={c.denominazione}
        pillole={
          <>
            <StatoPill tono="neutro">{tipiCliente[c.tipo] ?? c.tipo}</StatoPill>
            {c.classe && <ClassePill nome={c.classe.nome} colore={c.classe.colore} />}
          </>
        }
        sotto={
          <>
            {(c.codice_fiscale || c.partita_iva) && (
              <span className="font-mono text-[13px]">{c.codice_fiscale ?? c.partita_iva}</span>
            )}
            <span>Produttore: {c.produttore?.nome ?? "diretto agenzia"}</span>
          </>
        }
      />
      <Corpo
        principale={
          <>
            <Sezione titolo="Polizze" conteggio={np} piatta>
              {polizze.length === 0 ? (
                <Vuoto>Nessuna polizza per questo cliente.</Vuoto>
              ) : (
                <ul className="divide-y">
                  {polizze.map((p) => (
                    <Riga
                      key={p.id}
                      a={`/polizze/${p.id}`}
                      titolo={
                        <span>
                          <span className="font-mono text-[13px]">{p.numero}</span> · {p.ramo?.nome}
                        </span>
                      }
                      dettaglio={`${p.compagnia?.ragione_sociale ?? ""} · ${data(p.decorrenza)} – ${data(p.scadenza)}${p.targa ? ` · ${p.targa}` : ""}`}
                      pillole={
                        <StatoPill tono={stato(statiPolizza, p.stato).tono}>{stato(statiPolizza, p.stato).label}</StatoPill>
                      }
                      destra={euro(p.premio_lordo)}
                    />
                  ))}
                </ul>
              )}
              {navigazione("polizze", np)}
            </Sezione>

            <Sezione titolo="Sinistri" conteggio={ns} piatta>
              {sinistri.length === 0 ? (
                <Vuoto>Nessun sinistro.</Vuoto>
              ) : (
                <ul className="divide-y">
                  {sinistri.map((s) => (
                    <Riga
                      key={s.id}
                      a={`/sinistri/${s.id}`}
                      titolo={
                        <span>
                          <span className="font-mono text-[13px]">{s.numero}</span> · {s.tipo}
                        </span>
                      }
                      dettaglio={`Accaduto ${data(s.data_accadimento)} · polizza ${s.polizza.numero}`}
                      pillole={
                        <StatoPill tono={stato(statiSinistro, s.stato).tono}>
                          {stato(statiSinistro, s.stato).label}
                        </StatoPill>
                      }
                      destra={
                        s.liquidato > 0 ? (
                          euro(s.liquidato)
                        ) : s.riserva > 0 ? (
                          <span className="text-muted-foreground">riserva {euro(s.riserva)}</span>
                        ) : null
                      }
                    />
                  ))}
                </ul>
              )}
              {navigazione("sinistri", ns)}
            </Sezione>

            {staff && (nr > 0 || pagina("registro") > 1) && (
              <Sezione titolo="Prima nota" conteggio={nr} piatta>
                <ul className="divide-y">
                  {q.data!.registro.map((x) => (
                    <Riga
                      key={x.id}
                      titolo={x.tipo + " n. " + x.progressivo}
                      dettaglio={data(x.giorno) + " · " + x.metodo}
                      destra={euro(x.importo)}
                      a={"/prima-nota?giorno=" + x.giorno + "&ricevuta=" + x.id}
                    />
                  ))}
                </ul>
                {navigazione("registro", nr)}
              </Sezione>
            )}
            {staff && (
              <Sezione titolo="Movimenti bancari" conteggio={nm} piatta>
                {movimenti.length === 0 ? (
                  <Vuoto>Nessun movimento bancario abbinato a questo cliente.</Vuoto>
                ) : (
                  <ul className="divide-y">
                    {movimenti.map((m) => (
                      <Riga
                        key={m.id}
                        titolo={data(m.data_operazione)}
                        dettaglio={[m.conto?.nome, m.causale].filter(Boolean).join(" · ")}
                        pillole={
                          <StatoPill tono={stato(statiMovimento, m.stato).tono}>
                            {stato(statiMovimento, m.stato).label}
                          </StatoPill>
                        }
                        destra={<span className="font-medium">{euro(m.importo)}</span>}
                      />
                    ))}
                  </ul>
                )}
                {navigazione("banca", nm)}
              </Sezione>
            )}
          </>
        }
        laterale={
          <>
            <Sezione titolo="Riepilogo">
              <Dati
                colonne={1}
                voci={[
                  { label: "Polizze in vigore", valore: `${riepilogo.attive} su ${np}` },
                  { label: "Premi in vigore", valore: euro(riepilogo.premi) },
                  {
                    label: "Rate da incassare",
                    valore: riepilogo.rate ? (
                      <span>
                        {euro(riepilogo.residuo)} in {riepilogo.rate} {riepilogo.rate === 1 ? "rata" : "rate"}
                        {scadenzeScadute(riepilogo.scadute)}
                      </span>
                    ) : (
                      "Nessuna"
                    ),
                  },
                ]}
              />
              {riepilogo.rate > 0 && (
                <ul className="mt-4 space-y-2 border-t pt-4 text-[13px]">
                  {rate.slice(0, 5).map((x) => (
                    <li key={x.id} className="flex justify-between gap-3">
                      <span>
                        {data(x.dal)} · <span className="font-mono">{x.polizza.numero}</span>
                      </span>
                      <span className="tabular-nums">{euro(x.premio_lordo - x.acconto)}</span>
                    </li>
                  ))}
                  {riepilogo.rate > 5 && <li className="text-muted-foreground">e altre {riepilogo.rate - 5}</li>}
                </ul>
              )}
            </Sezione>
            <Sezione titolo="Anagrafica">
              <Dati
                colonne={1}
                voci={[
                  ...(c.tipo === "privato"
                    ? [{ label: "Codice fiscale", valore: c.codice_fiscale, mono: true }]
                    : [
                        { label: "Partita IVA", valore: c.partita_iva, mono: true },
                        ...(c.codice_fiscale ? [{ label: "Codice fiscale", valore: c.codice_fiscale, mono: true }] : []),
                      ]),
                  {
                    label: "Telefono",
                    valore: c.telefono ? (
                      <a
                        className="text-primary underline-offset-4 hover:underline"
                        href={`tel:${c.telefono.replace(/\s/g, "")}`}
                      >
                        {c.telefono}
                      </a>
                    ) : (
                      "—"
                    ),
                  },
                  {
                    label: "Email",
                    valore: c.email ? (
                      <a className="text-primary underline-offset-4 hover:underline" href={`mailto:${c.email}`}>
                        {c.email}
                      </a>
                    ) : (
                      "—"
                    ),
                  },
                  {
                    label: "Indirizzo",
                    valore: c.indirizzo
                      ? [c.indirizzo, [c.cap, c.comune, c.provincia && `(${c.provincia})`].filter(Boolean).join(" ")]
                          .filter(Boolean)
                          .join(", ")
                      : "—",
                  },
                  { label: "Cliente dal", valore: data(c.creato_il) },
                ]}
              />
            </Sezione>
          </>
        }
      />
    </>
  );
}

function scadenzeScadute(n: number) {
  if (!n) return null;
  return (
    <span className="mt-1 block text-[13px] font-medium text-destructive">
      {n === 1 ? "1 già scaduta" : `${n} già scadute`}
    </span>
  );
}
