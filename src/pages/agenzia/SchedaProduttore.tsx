import { intervallo, leggiPagina, DIMENSIONE } from "@/lib/paginazione";
import Paginazione from "@/components/Paginazione";
import { useState } from "react";
import { Link, useSearchParams, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { data, euro, percento } from "@/lib/formato";
import { formattaIban } from "@/lib/iban";
import { tipiCliente } from "@/lib/stati";
import StatoPill from "@/components/StatoPill";
import { Button } from "@/components/ui/button";
import { Corpo, Dati, Percorso, Riga, Sezione, StatoScheda, Testata, Vuoto } from "@/components/Scheda";
import { ModuloProduttore, type Produttore } from "./Produttori";

interface Cliente {
  id: string;
  denominazione: string;
  tipo: string;
  comune: string | null;
}
interface Polizza {
  id: string;
  numero: string;
  scadenza: string;
  premio_lordo: number;
  cliente: { denominazione: string } | null;
  ramo: { nome: string } | null;
}
export default function SchedaProduttore() {
  const { id } = useParams();
  const { profilo } = useAuth();
  const staff = profilo?.ruolo === "admin_agenzia" || profilo?.ruolo === "ufficio";
  const [modifica, setModifica] = useState(false);

  const [params, setParams] = useSearchParams();
  const pc = leggiPagina(params.get("clienti"));
  const pp = leggiPagina(params.get("polizze"));
  function vai(k: string, n: number) {
    const p = new URLSearchParams(params);
    p.set(k, String(n));
    setParams(p, { replace: true });
  }
  const q = useQuery({
    queryKey: ["scheda-produttore", id, pc, pp],
    queryFn: async () => {
      const [p, c, pol, v] = await Promise.all([
        supabase.from("produttori").select("*").eq("id", id!).maybeSingle(),
        supabase
          .from("clienti")
          .select("id, denominazione, tipo, comune", { count: "exact" })
          .eq("produttore_id", id!)
          .order("denominazione")
          .order("id")
          .range(...intervallo(pc)),
        supabase
          .from("polizze")
          .select("id, numero, scadenza, premio_lordo, cliente:clienti(denominazione), ramo:rami(nome)", { count: "exact" })
          .eq("produttore_id", id!)
          .eq("stato", "attiva")
          .order("scadenza")
          .order("id")
          .range(...intervallo(pp)),
        supabase.from("totali_produttori").select("premi,maturato,pagato").eq("id", id!).maybeSingle(),
      ]);
      const errore = p.error ?? c.error ?? pol.error ?? v.error;
      if (errore) throw errore;
      return {
        produttore: p.data as Produttore | null,
        clienti: (c.data ?? []) as Cliente[],
        polizze: (pol.data ?? []) as unknown as Polizza[],
        nc: c.count ?? 0,
        np: pol.count ?? 0,
        tot: v.data,
      };
    },
  });

  const p = q.data?.produttore;
  const quote = useQuery({
    queryKey: ["quote-rete-omnia", profilo?.agenzia_id, id],
    enabled: staff && !!p?.codice_pv_omnia,
    queryFn: async () => {
      const { data: righe, error } = await supabase.from("omnia_rete")
        .select("periodo,fonte,premi,quota_pv")
        .eq("agenzia_id", profilo!.agenzia_id!).eq("produttore_id", id!)
        .order("periodo", { ascending: false }).order("fonte").limit(2);
      if (error) throw error;
      return righe.filter((r) => r.periodo === righe[0]?.periodo);
    },
  });
  if (!p) return <StatoScheda caricamento={q.isLoading} errore={q.error} assente="Produttore non trovato" />;
  const { clienti, polizze, nc, np, tot } = q.data!;
  const collegamento = "text-primary underline-offset-4 hover:underline";

  return (
    <>
      <Percorso tappe={staff ? [{ label: "Produttori", a: "/produttori" }, { label: p.nome }] : [{ label: p.nome }]} />
      <Testata
        titolo={p.nome}
        pillole={
          <>
            {p.attivo ? <StatoPill tono="ok">Attivo</StatoPill> : <StatoPill tono="neutro">Non attivo</StatoPill>}
            {p.utente_id ? (
              <StatoPill tono="info">Con account</StatoPill>
            ) : (
              <StatoPill tono="neutro">Senza account</StatoPill>
            )}
          </>
        }
        sotto={
          <>
            {staff && (
              <Link className={collegamento} to={"/estratti-conto?tipo=produttori&id=" + p.id}>
                Estratto conto
              </Link>
            )}
            {p.codice && <span className="font-mono text-[13px]">{p.codice}</span>}
            <span>Percentuale concordata · {percento(p.provvigione_pct)}</span>
            {staff && p.codice_pv_omnia && <Link className={collegamento} to={"/polizze?stato=0&produttore=" + id}>Tutte le polizze</Link>}
          </>
        }
      />
      <Corpo
        principale={
          <>
            <Sezione titolo="Polizze in vigore" conteggio={np} piatta>
              {polizze.length === 0 ? (
                <Vuoto>Nessuna polizza in vigore.</Vuoto>
              ) : (
                <ul className="divide-y">
                  {polizze.map((x) => (
                    <Riga
                      key={x.id}
                      a={`/polizze/${x.id}`}
                      titolo={
                        <span>
                          <span className="font-mono text-[13px]">{x.numero}</span> · {x.ramo?.nome}
                        </span>
                      }
                      dettaglio={`${x.cliente?.denominazione ?? ""} · scade il ${data(x.scadenza)}`}
                      destra={euro(x.premio_lordo)}
                    />
                  ))}
                </ul>
              )}
              {np > DIMENSIONE || pp > 1 ? <Paginazione pagina={pp} vai={(n) => vai("polizze", n)} totale={np} /> : null}
            </Sezione>
            <Sezione titolo="Clienti" conteggio={nc} piatta>
              {clienti.length === 0 ? (
                <Vuoto>Nessun cliente assegnato.</Vuoto>
              ) : (
                <ul className="divide-y">
                  {clienti.map((x) => (
                    <Riga
                      key={x.id}
                      a={`/clienti/${x.id}`}
                      titolo={x.denominazione}
                      dettaglio={[tipiCliente[x.tipo] ?? x.tipo, x.comune].filter(Boolean).join(" · ")}
                    />
                  ))}
                </ul>
              )}
              {nc > DIMENSIONE || pc > 1 ? <Paginazione pagina={pc} vai={(n) => vai("clienti", n)} totale={nc} /> : null}
            </Sezione>
          </>
        }
        laterale={
          <>
            {staff && p.codice_pv_omnia && (
              <Sezione titolo={"Rete Omnia · P.V. " + p.codice_pv_omnia}>
                {quote.isLoading && <p role="status">Caricamento…</p>}
                {quote.error && <p role="alert">Dati della rete non disponibili.</p>}
                {quote.data?.length === 0 && <Vuoto>Nessuna voce nei report della rete importati.</Vuoto>}
                {quote.data?.map((r) => (
                  <div key={r.fonte} className="mb-3 text-sm">
                    <p className="font-semibold">{r.fonte === "incassati" ? "Incassi" : "Insoluti"} · {data(r.periodo).slice(3)}</p>
                    <p>Premi · {euro(r.premi)}</p>
                    <p>Provvigioni P.V. · {euro(r.quota_pv)}</p>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">Importi del report mensile. Pagamenti al produttore da verificare.</p>
                <Link className={collegamento + " text-sm"} to="/produttori?vista=rete">Riepilogo della rete</Link>
              </Sezione>
            )}
            <Sezione titolo={p.codice_pv_omnia ? "Registrazioni GestiQuot" : "Riepilogo"}>
              <Dati
                colonne={1}
                voci={[
                  { label: "Premi in vigore", valore: euro(tot?.premi) },
                  { label: "Provvigioni maturate", valore: euro(p.codice_pv_omnia && !tot?.maturato ? null : tot?.maturato) },
                  { label: "Già pagate", valore: euro(p.codice_pv_omnia && !tot?.pagato ? null : tot?.pagato) },
                  {
                    label: "Da pagare",
                    valore: <span className="font-semibold">{euro(tot && (!p.codice_pv_omnia || tot.maturato || tot.pagato) ? tot.maturato - tot.pagato : null)}</span>,
                  },
                ]}
              />
            </Sezione>
            <Sezione
              titolo="Anagrafica"
              azioni={
                staff && (
                  <Button variant="outline" size="sm" className="h-9" onClick={() => setModifica(true)}>
                    <Pencil /> Modifica
                  </Button>
                )
              }
            >
              <Dati
                colonne={1}
                voci={[
                  { label: "Codice fiscale", valore: p.codice_fiscale, mono: true },
                  { label: "Partita IVA", valore: p.partita_iva, mono: true },
                  { label: "Iscrizione RUI", valore: p.numero_rui, mono: true },
                  {
                    label: "Telefono",
                    valore: p.telefono ? (
                      <a className={collegamento} href={`tel:${p.telefono.replace(/\s/g, "")}`}>
                        {p.telefono}
                      </a>
                    ) : (
                      "—"
                    ),
                  },
                  {
                    label: "Email",
                    valore: p.email ? (
                      <a className={collegamento} href={`mailto:${p.email}`}>
                        {p.email}
                      </a>
                    ) : (
                      "—"
                    ),
                  },
                  {
                    label: "Indirizzo",
                    valore:
                      [p.indirizzo, [p.cap, p.comune, p.provincia && `(${p.provincia})`].filter(Boolean).join(" ")]
                        .filter(Boolean)
                        .join(", ") || "—",
                  },
                  { label: "IBAN", valore: p.iban && formattaIban(p.iban), mono: true },
                  { label: "Collabora dal", valore: p.inizio_collaborazione ? data(p.inizio_collaborazione) : "—" },
                  ...(p.note ? [{ label: "Note", valore: p.note }] : []),
                ]}
              />
            </Sezione>
            {staff && (
              <Sezione titolo="Accesso">
                <p className="text-sm text-muted-foreground">
                  {p.utente_id
                    ? "Ha un account: entra in Gestiquot e vede solo il proprio portafoglio. Link di accesso e disattivazione stanno in Utenti."
                    : "Non ha un account. Per farlo entrare, invitalo da Utenti con il ruolo Produttore e l'email di questa scheda: l'account si collega a questa anagrafica."}
                </p>
              </Sezione>
            )}
          </>
        }
      />
      <ModuloProduttore produttore={modifica ? p : null} onChiudi={() => setModifica(false)} />
    </>
  );
}
