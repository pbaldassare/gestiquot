import Paginazione, { useNumeroPagina } from "@/components/Paginazione";
import { intervallo, DIMENSIONE } from "@/lib/paginazione";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { data, euro, oggi, percento } from "@/lib/formato";
import { stato, statiPolizza, statiQuietanza, statiSinistro } from "@/lib/stati";
import StatoPill from "@/components/StatoPill";
import { Collegamento, Corpo, Dati, Percorso, Riga, Sezione, StatoScheda, Testata, Vuoto } from "@/components/Scheda";

interface Polizza {
  id: string;
  numero: string;
  targa: string | null;
  stato: string;
  tipo: string | null;
  decorrenza: string;
  scadenza: string;
  premio_lordo: number;
  premio_netto: number | null;
  premio_imponibile_omnia: number | null;
  frazionamento: string | null;
  note: string | null;
  rinnova_id: string | null;
  sostituisce_id: string | null;
  external_id: string | null;
  cliente: { id: string; denominazione: string } | null;
  compagnia: { ragione_sociale: string } | null;
  ramo: { nome: string; codice: string } | null;
  produttore: { id: string; nome: string; codice_pv_omnia: string | null } | null;
}
interface Collegata {
  id: string;
  numero: string;
  stato: string;
  decorrenza: string;
  scadenza: string;
  rinnova_id: string | null;
  sostituisce_id: string | null;
}
interface Quietanza {
  acconto: number;
  id: string;
  numero_rata: number | null;
  dal: string;
  al: string | null;
  mese_incasso_omnia: string | null;
  premio_lordo: number;
  stato: string;
  data_incasso: string | null;
  movimenti_quietanze: { movimento: { data_operazione: string; conto: { nome: string } | null } | null }[];
}

interface Sinistro {
  id: string;
  numero: string;
  tipo: string;
  stato: string;
  data_accadimento: string;
  riserva: number;
  liquidato: number;
}
interface Sospensione {
  id: string;
  data_sospensione: string;
  data_riattivazione: string | null;
  motivo: string | null;
  quietanze_congelate: { numero_rata: number }[];
}
interface Storno {
  id: string;
  data: string;
  causale: string | null;
  motivo: string | null;
  importo_rimborsato: number;
  gia_incassata: boolean;
}

export default function SchedaPolizza() {
  const { id } = useParams();
  const { profilo } = useAuth();
  const staff = profilo?.ruolo === "admin_agenzia" || profilo?.ruolo === "ufficio";

  const rate = useNumeroPagina("rate"),
    pratiche = useNumeroPagina("sinistri");
  const q = useQuery({
    queryKey: ["scheda-polizza", id, rate.pagina, pratiche.pagina],
    queryFn: async () => {
      const p = await supabase
        .from("polizze")
        .select(
          "*, cliente:clienti(id, denominazione), compagnia:compagnie(ragione_sociale), ramo:rami(nome, codice), produttore:produttori(id, nome, codice_pv_omnia)",
        )
        .eq("id", id!)
        .maybeSingle();
      if (p.error) throw p.error;
      const pol = p.data as unknown as Polizza | null;
      if (!pol) return null;

      const legami = [`rinnova_id.eq.${pol.id}`, `sostituisce_id.eq.${pol.id}`];
      if (pol.rinnova_id) legami.push(`id.eq.${pol.rinnova_id}`);
      if (pol.sostituisce_id) legami.push(`id.eq.${pol.sostituisce_id}`);

      const [col, qt, si, so, st, pv] = await Promise.all([
        supabase
          .from("polizze")
          .select("id, numero, stato, decorrenza, scadenza, rinnova_id, sostituisce_id")
          .or(legami.join(",")),
        supabase
          .from("quietanze")
          .select(
            "id, numero_rata, dal, al, premio_lordo, acconto, stato, data_incasso, mese_incasso_omnia, movimenti_quietanze(movimento:movimenti_bancari(data_operazione, conto:conti_correnti(nome)))",
            { count: "exact" },
          )
          .eq("polizza_id", pol.id)
          .order("numero_rata")
          .order("dal")
          .order("id")
          .range(...intervallo(rate.pagina)),
        supabase
          .from("sinistri")
          .select("id, numero, tipo, stato, data_accadimento, riserva, liquidato", { count: "exact" })
          .eq("polizza_id", pol.id)
          .order("data_accadimento", { ascending: false })
          .order("id")
          .range(...intervallo(pratiche.pagina)),
        supabase
          .from("sospensioni")
          .select("id, data_sospensione, data_riattivazione, motivo, quietanze_congelate")
          .eq("polizza_id", pol.id),
        supabase
          .from("storni")
          .select("id, data, causale, motivo, importo_rimborsato, gia_incassata")
          .eq("polizza_id", pol.id),
        supabase.rpc("riepilogo_polizza", { p_polizza: pol.id }),
      ]);
      const errore = col.error ?? qt.error ?? si.error ?? so.error ?? st.error ?? pv.error;
      if (errore) throw errore;
      const collegate = (col.data ?? []) as Collegata[];
      return {
        polizza: pol,
        precedente: collegate.find((x) => x.id === pol.rinnova_id),
        successiva: collegate.find((x) => x.rinnova_id === pol.id),
        sostituita: collegate.find((x) => x.id === pol.sostituisce_id),
        sostituitaDa: collegate.find((x) => x.sostituisce_id === pol.id),
        quietanze: (qt.data ?? []) as unknown as Quietanza[],
        sinistri: (si.data ?? []) as Sinistro[],
        sospensioni: (so.data ?? []) as unknown as Sospensione[],
        storni: (st.data ?? []) as Storno[],
        totali: pv.data as {
          incassato: number;
          residuo: number;
          numero: number;
          compagnia: number;
          produttore: number;
          pagato: number;
          percentuale: number | null;
        },
        nq: qt.count ?? 0,
        ns: si.count ?? 0,
      };
    },
  });

  if (!q.data) return <StatoScheda caricamento={q.isLoading} errore={q.error} assente="Polizza non trovata" />;
  const {
    polizza: p,
    precedente,
    successiva,
    sostituita,
    sostituitaDa,
    quietanze,
    sinistri,
    sospensioni,
    storni,
    totali,
    nq,
    ns,
  } = q.data;
  const s = stato(statiPolizza, p.stato);
  const { incassato, residuo: daIncassare } = totali;
  const quotaNonIndicata = p.external_id?.startsWith("OMNIA:") && totali.percentuale == null && !totali.produttore;
  const portafoglio = sospensioni.length + storni.length + (sostituita ? 1 : 0) + (sostituitaDa ? 1 : 0);

  return (
    <>
      <Percorso tappe={[{ label: "Polizze", a: "/polizze" }, { label: `Polizza ${p.numero}` }]} />
      <Testata
        titolo={p.numero}
        mono
        pillole={
          <>
            <StatoPill tono={s.tono}>{s.label}</StatoPill>
            <StatoPill tono={p.tipo === "rinnovo" ? "info" : "neutro"}>
              {p.tipo === "rinnovo" ? "Rinnovo" : p.tipo === "nuova" ? "Nuova" : "Tipo da verificare"}
            </StatoPill>
          </>
        }
        sotto={
          <>
            {p.cliente && <Collegamento a={`/clienti/${p.cliente.id}`}>{p.cliente.denominazione}</Collegamento>}
            <span>
              {p.ramo?.nome} · {p.compagnia?.ragione_sociale}
            </span>
            <span className="tabular-nums">
              {data(p.decorrenza)} – {data(p.scadenza)}
            </span>
          </>
        }
      />
      <Corpo
        principale={
          <>
            <Sezione titolo="Dati della polizza">
              <Dati
                voci={[
                  {
                    label: "Contraente",
                    valore: p.cliente ? (
                      <Collegamento a={`/clienti/${p.cliente.id}`}>{p.cliente.denominazione}</Collegamento>
                    ) : (
                      "—"
                    ),
                  },
                  {
                    label: "Produttore",
                    valore: p.produttore ? (
                      <Collegamento a={"/produttori/" + p.produttore.id}>
                        {p.produttore.nome}{p.produttore.codice_pv_omnia && " · " + p.produttore.codice_pv_omnia}
                      </Collegamento>
                    ) : p.external_id?.startsWith("OMNIA:") ? "Non indicato" : "Diretto agenzia",
                  },
                  { label: "Compagnia", valore: p.compagnia?.ragione_sociale },
                  { label: "Ramo", valore: p.ramo ? `${p.ramo.nome} (${p.ramo.codice})` : "—" },
                  { label: "Decorrenza", valore: data(p.decorrenza) },
                  { label: "Scadenza", valore: data(p.scadenza) },
                  { label: "Premio lordo", valore: euro(p.premio_lordo) },
                  { label: "Premio netto", valore: euro(p.premio_netto) },
                  ...(p.premio_imponibile_omnia != null ? [{ label: "Imponibile annuo Omnia", valore: euro(p.premio_imponibile_omnia) }] : []),
                  { label: "Frazionamento", valore: <span className="capitalize">{p.frazionamento ?? "—"}</span> },
                  ...(p.targa ? [{ label: "Targa", valore: p.targa, mono: true }] : []),
                  ...(p.note ? [{ label: "Note", valore: p.note }] : []),
                ]}
              />
            </Sezione>

            <Sezione titolo="Quietanze" conteggio={nq} piatta>
              {quietanze.length === 0 ? (
                <Vuoto>Nessuna quietanza.</Vuoto>
              ) : (
                <ul className="divide-y">
                  {quietanze.map((x) => {
                    const pag = x.movimenti_quietanze[0]?.movimento;
                    const qs = stato(statiQuietanza, x.stato);
                    return (
                      <Riga
                        key={x.id}
                        titolo={x.numero_rata == null ? "Titolo Omnia" : `Rata ${x.numero_rata}`}
                        dettaglio={
                          <>
                            {x.al ? data(x.dal) + " – " + data(x.al) : "Effetto " + data(x.dal)}
                            {!x.data_incasso && x.mese_incasso_omnia && " · incasso Omnia " + data(x.mese_incasso_omnia).slice(3)}
                            {x.acconto > 0 &&
                              " · acconto " + euro(x.acconto) + " · residuo " + euro(x.premio_lordo - x.acconto)}
                            {x.data_incasso && ` · incassata il ${data(x.data_incasso)}`}
                            {pag &&
                              ` · bonifico del ${data(pag.data_operazione)}${pag.conto ? ` su ${pag.conto.nome}` : ""}`}
                          </>
                        }
                        pillole={
                          <>
                            <StatoPill tono={qs.tono}>{qs.label}</StatoPill>
                            {x.stato === "da_incassare" && x.dal < oggi() && (
                              <StatoPill tono="problema">In ritardo</StatoPill>
                            )}
                          </>
                        }
                        destra={<span className="font-medium">{euro(x.premio_lordo)}</span>}
                      />
                    );
                  })}
                </ul>
              )}
              {(nq > DIMENSIONE || rate.pagina > 1) && <Paginazione {...rate} totale={nq} />}
            </Sezione>

            {portafoglio > 0 && (
              <Sezione titolo="Movimenti di portafoglio" conteggio={portafoglio} piatta>
                <ul className="divide-y">
                  {sostituita && (
                    <Riga
                      a={`/polizze/${sostituita.id}`}
                      titolo={`Sostituisce la polizza ${sostituita.numero}`}
                      dettaglio={`${data(sostituita.decorrenza)} – ${data(sostituita.scadenza)}`}
                      pillole={<StatoPill tono="neutro">Sostituzione</StatoPill>}
                    />
                  )}
                  {sostituitaDa && (
                    <Riga
                      a={`/polizze/${sostituitaDa.id}`}
                      titolo={`Sostituita dalla polizza ${sostituitaDa.numero}`}
                      dettaglio={`In vigore dal ${data(sostituitaDa.decorrenza)}`}
                      pillole={<StatoPill tono="neutro">Sostituzione</StatoPill>}
                    />
                  )}
                  {sospensioni.map((x) => (
                    <Riga
                      key={x.id}
                      titolo={`Sospesa dal ${data(x.data_sospensione)}`}
                      dettaglio={`${x.motivo ?? ""}${x.quietanze_congelate.length ? ` · ${x.quietanze_congelate.length} rate congelate` : ""}${x.data_riattivazione ? ` · riattivata il ${data(x.data_riattivazione)}` : ""}`}
                      pillole={
                        <StatoPill tono={x.data_riattivazione ? "neutro" : "attenzione"}>
                          {x.data_riattivazione ? "Riattivata" : "Sospensione"}
                        </StatoPill>
                      }
                    />
                  ))}
                  {storni.map((x) => (
                    <Riga
                      key={x.id}
                      titolo={`Annullata il ${data(x.data)}${x.causale ? ` · ${x.causale}` : ""}`}
                      dettaglio={`${x.motivo ?? ""}${x.gia_incassata ? " · premio già incassato" : ""}`}
                      pillole={<StatoPill tono="problema">Storno</StatoPill>}
                      destra={<span className="font-medium">− {euro(x.importo_rimborsato)}</span>}
                    />
                  ))}
                </ul>
              </Sezione>
            )}

            <Sezione titolo="Sinistri" conteggio={ns} piatta>
              {sinistri.length === 0 ? (
                <Vuoto>Nessun sinistro su questa polizza.</Vuoto>
              ) : (
                <ul className="divide-y">
                  {sinistri.map((x) => (
                    <Riga
                      key={x.id}
                      a={`/sinistri/${x.id}`}
                      titolo={
                        <span>
                          <span className="font-mono text-[13px]">{x.numero}</span> · {x.tipo}
                        </span>
                      }
                      dettaglio={`Accaduto ${data(x.data_accadimento)}`}
                      pillole={
                        <StatoPill tono={stato(statiSinistro, x.stato).tono}>
                          {stato(statiSinistro, x.stato).label}
                        </StatoPill>
                      }
                      destra={x.liquidato > 0 ? euro(x.liquidato) : null}
                    />
                  ))}
                </ul>
              )}
              {(ns > DIMENSIONE || pratiche.pagina > 1) && <Paginazione {...pratiche} totale={ns} />}
            </Sezione>
          </>
        }
        laterale={
          <>
            <Sezione titolo="Incassi">
              <Dati
                colonne={1}
                voci={[
                  { label: "Incassato", valore: euro(incassato) },
                  {
                    label: "Da incassare",
                    valore: daIncassare > 0 ? <span className="font-semibold">{euro(daIncassare)}</span> : "Niente",
                  },
                ]}
              />
            </Sezione>
            {(staff || totali.numero > 0) && (
              <Sezione titolo="Provvigioni">
                <Dati
                  colonne={1}
                  voci={[
                    ...(staff ? [{ label: "Dalla compagnia", valore: euro(totali.compagnia) }] : []),
                    {
                      label:
                        totali.percentuale != null ? `Al produttore (${percento(totali.percentuale)})` : "Al produttore",
                      valore: quotaNonIndicata ? "Quota per rata non disponibile" : p.produttore ? euro(totali.produttore) : "Polizza diretta",
                    },
                    {
                      label: "Già pagate al produttore",
                      valore: quotaNonIndicata ? "—" : euro(totali.pagato),
                    },
                  ]}
                />
              </Sezione>
            )}
            <Sezione titolo="Storia dei rinnovi" piatta>
              {!precedente && !successiva ? (
                <Vuoto>Nessun rinnovo collegato.</Vuoto>
              ) : (
                <ul className="divide-y">
                  {precedente && (
                    <Riga
                      a={`/polizze/${precedente.id}`}
                      titolo="Annualità precedente"
                      dettaglio={`${precedente.numero} · ${data(precedente.decorrenza)} – ${data(precedente.scadenza)}`}
                    />
                  )}
                  {successiva && (
                    <Riga
                      a={`/polizze/${successiva.id}`}
                      titolo="Annualità successiva"
                      dettaglio={`${successiva.numero} · ${data(successiva.decorrenza)} – ${data(successiva.scadenza)}`}
                    />
                  )}
                </ul>
              )}
            </Sezione>
          </>
        }
      />
    </>
  );
}
