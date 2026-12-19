import Paginazione, { useNumeroPagina } from "@/components/Paginazione";
import { intervallo, DIMENSIONE } from "@/lib/paginazione";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DocumentiSinistro from "@/components/DocumentiSinistro";
import { supabase } from "@/lib/supabase";
import { data, euro } from "@/lib/formato";
import { stato, statiPolizza, statiSinistro } from "@/lib/stati";
import StatoPill from "@/components/StatoPill";
import { Collegamento, Corpo, Dati, Percorso, Sezione, StatoScheda, Testata } from "@/components/Scheda";

interface Sinistro {
  id: string;
  numero: string;
  tipo: string;
  stato: string;
  data_accadimento: string;
  data_denuncia: string;
  riserva: number;
  liquidato: number;
  descrizione: string | null;
  polizza: {
    id: string;
    numero: string;
    targa: string | null;
    stato: string;
    decorrenza: string;
    scadenza: string;
    ramo: { nome: string } | null;
    compagnia: { ragione_sociale: string } | null;
    cliente: { id: string; denominazione: string; telefono: string | null } | null;
  } | null;
}
interface Evento {
  id: string;
  data: string;
  descrizione: string;
}

export default function SchedaSinistro() {
  const { id } = useParams();

  const cronologia = useNumeroPagina("cronologia");
  const q = useQuery({
    queryKey: ["scheda-sinistro", id, cronologia.pagina],
    queryFn: async () => {
      const [s, e] = await Promise.all([
        supabase
          .from("sinistri")
          .select(
            "*, polizza:polizze(id, numero, targa, stato, decorrenza, scadenza, ramo:rami(nome), compagnia:compagnie(ragione_sociale), cliente:clienti(id, denominazione, telefono))",
          )
          .eq("id", id!)
          .maybeSingle(),
        supabase
          .from("sinistri_eventi")
          .select("id, data, descrizione", { count: "exact" })
          .eq("sinistro_id", id!)
          .order("data")
          .order("id")
          .range(...intervallo(cronologia.pagina)),
      ]);
      const errore = s.error ?? e.error;
      if (errore) throw errore;
      return s.data
        ? { sinistro: s.data as unknown as Sinistro, eventi: (e.data ?? []) as Evento[], totale: e.count ?? 0 }
        : null;
    },
  });

  if (!q.data) return <StatoScheda caricamento={q.isLoading} errore={q.error} assente="Sinistro non trovato" />;
  const { sinistro: s, eventi, totale } = q.data;
  const st = stato(statiSinistro, s.stato);
  const p = s.polizza;
  const giorniDenuncia = Math.round((Date.parse(s.data_denuncia) - Date.parse(s.data_accadimento)) / 86_400_000);

  return (
    <>
      <Percorso tappe={[{ label: "Sinistri", a: "/sinistri" }, { label: `Sinistro ${s.numero}` }]} />
      <Testata
        titolo={s.numero}
        mono
        pillole={<StatoPill tono={st.tono}>{st.label}</StatoPill>}
        sotto={
          <>
            <span>{s.tipo}</span>
            {p?.cliente && <Collegamento a={`/clienti/${p.cliente.id}`}>{p.cliente.denominazione}</Collegamento>}
            {p && (
              <Collegamento a={`/polizze/${p.id}`} mono>
                Polizza {p.numero}
              </Collegamento>
            )}
          </>
        }
      />
      <Corpo
        principale={
          <>
            <Sezione titolo="Dati del sinistro">
              <Dati
                voci={[
                  { label: "Tipo", valore: s.tipo },
                  { label: "Stato", valore: <StatoPill tono={st.tono}>{st.label}</StatoPill> },
                  { label: "Data di accadimento", valore: data(s.data_accadimento) },
                  {
                    label: "Data di denuncia",
                    valore: `${data(s.data_denuncia)}${giorniDenuncia > 0 ? ` (dopo ${giorniDenuncia} ${giorniDenuncia === 1 ? "giorno" : "giorni"})` : ""}`,
                  },
                ]}
              />
              {s.descrizione && (
                <div className="mt-5 border-t pt-4">
                  <p className="eyebrow mb-1">Descrizione</p>
                  <p className="max-w-[70ch] text-[14px] leading-relaxed">{s.descrizione}</p>
                </div>
              )}
            </Sezione>

            <Sezione titolo="Cronologia" conteggio={totale}>
              {eventi.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nessun evento registrato.</p>
              ) : (
                <ol className="relative space-y-5 border-l pl-6">
                  {eventi.map((e, i) => (
                    <li key={e.id} className="relative">
                      <span
                        aria-hidden
                        className={`absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-card ${i === eventi.length - 1 && cronologia.pagina * DIMENSIONE >= totale ? "bg-primary" : "bg-muted-foreground/40"}`}
                      />
                      <p className="text-[12px] tabular-nums text-muted-foreground">{data(e.data)}</p>
                      <p className="text-[14px]">{e.descrizione}</p>
                    </li>
                  ))}
                </ol>
              )}
              {(totale > DIMENSIONE || cronologia.pagina > 1) && <Paginazione {...cronologia} totale={totale} />}
            </Sezione>

            <Sezione titolo="Documenti">
              <DocumentiSinistro id={s.id} />
            </Sezione>
          </>
        }
        laterale={
          <>
            <Sezione titolo="Importi">
              <Dati
                colonne={1}
                voci={[
                  { label: "Riserva", valore: euro(s.riserva) },
                  {
                    label: "Liquidato",
                    valore: s.liquidato > 0 ? <span className="font-semibold">{euro(s.liquidato)}</span> : euro(0),
                  },
                ]}
              />
            </Sezione>
            {p && (
              <Sezione titolo="Polizza">
                <Dati
                  colonne={1}
                  voci={[
                    {
                      label: "Numero",
                      valore: (
                        <Collegamento a={`/polizze/${p.id}`} mono>
                          {p.numero}
                        </Collegamento>
                      ),
                    },
                    { label: "Ramo e compagnia", valore: `${p.ramo?.nome ?? "—"} · ${p.compagnia?.ragione_sociale ?? "—"}` },
                    { label: "Periodo", valore: `${data(p.decorrenza)} – ${data(p.scadenza)}` },
                    ...(p.targa ? [{ label: "Targa", valore: p.targa, mono: true }] : []),
                    {
                      label: "Stato",
                      valore: (
                        <StatoPill tono={stato(statiPolizza, p.stato).tono}>{stato(statiPolizza, p.stato).label}</StatoPill>
                      ),
                    },
                  ]}
                />
              </Sezione>
            )}
            {p?.cliente && (
              <Sezione titolo="Cliente">
                <Dati
                  colonne={1}
                  voci={[
                    {
                      label: "Nome",
                      valore: <Collegamento a={`/clienti/${p.cliente.id}`}>{p.cliente.denominazione}</Collegamento>,
                    },
                    {
                      label: "Telefono",
                      valore: p.cliente.telefono ? (
                        <a
                          className="text-primary underline-offset-4 hover:underline"
                          href={`tel:${p.cliente.telefono.replace(/\s/g, "")}`}
                        >
                          {p.cliente.telefono}
                        </a>
                      ) : (
                        "—"
                      ),
                    },
                  ]}
                />
              </Sezione>
            )}
          </>
        }
      />
    </>
  );
}
