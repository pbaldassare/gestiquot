import { useState } from "react";
import { useParams } from "react-router-dom";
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
interface Provvigione {
  importo_produttore: number;
  stato_produttore: string;
}

export default function SchedaProduttore() {
  const { id } = useParams();
  const { profilo } = useAuth();
  const staff = profilo?.ruolo === "admin_agenzia" || profilo?.ruolo === "ufficio";
  const [modifica, setModifica] = useState(false);

  const q = useQuery({
    queryKey: ["scheda-produttore", id],
    queryFn: async () => {
      // shortcut: al massimo 1000 righe per elenco, bastano per un singolo produttore; oltre, sommare sul server
      const [p, c, pol, v] = await Promise.all([
        supabase.from("produttori").select("*").eq("id", id!).maybeSingle(),
        supabase.from("clienti").select("id, denominazione, tipo, comune").eq("produttore_id", id!).order("denominazione"),
        supabase
          .from("polizze")
          .select("id, numero, scadenza, premio_lordo, cliente:clienti(denominazione), ramo:rami(nome)")
          .eq("produttore_id", id!)
          .eq("stato", "attiva")
          .order("scadenza"),
        supabase.from("provvigioni_polizza").select("importo_produttore, stato_produttore").eq("produttore_id", id!),
      ]);
      const errore = p.error ?? c.error ?? pol.error ?? v.error;
      if (errore) throw errore;
      return {
        produttore: p.data as Produttore | null,
        clienti: (c.data ?? []) as Cliente[],
        polizze: (pol.data ?? []) as unknown as Polizza[],
        provvigioni: (v.data ?? []) as Provvigione[],
      };
    },
  });

  const p = q.data?.produttore;
  if (!p) return <StatoScheda caricamento={q.isLoading} errore={q.error} assente="Produttore non trovato" />;
  const { clienti, polizze, provvigioni } = q.data!;
  const somma = (l: Provvigione[]) => l.reduce((t, x) => t + Number(x.importo_produttore), 0);
  const pagate = provvigioni.filter((x) => x.stato_produttore === "pagata");
  const collegamento = "text-primary underline-offset-4 hover:underline";

  return (
    <>
      <Percorso tappe={staff ? [{ label: "Produttori", a: "/produttori" }, { label: p.nome }] : [{ label: p.nome }]} />
      <Testata
        titolo={p.nome}
        pillole={
          <>
            {p.attivo ? <StatoPill tono="ok">Attivo</StatoPill> : <StatoPill tono="neutro">Non attivo</StatoPill>}
            {p.utente_id ? <StatoPill tono="info">Con account</StatoPill> : <StatoPill tono="neutro">Senza account</StatoPill>}
          </>
        }
        sotto={
          <>
            {p.codice && <span className="font-mono text-[13px]">{p.codice}</span>}
            <span>Provvigione: {percento(p.provvigione_pct)}</span>
          </>
        }
      />
      <Corpo
        principale={
          <>
            <Sezione titolo="Polizze in vigore" conteggio={polizze.length} piatta>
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
            </Sezione>
            <Sezione titolo="Clienti" conteggio={clienti.length} piatta>
              {clienti.length === 0 ? (
                <Vuoto>Nessun cliente assegnato.</Vuoto>
              ) : (
                <ul className="divide-y">
                  {clienti.map((x) => (
                    <Riga key={x.id} a={`/clienti/${x.id}`} titolo={x.denominazione} dettaglio={[tipiCliente[x.tipo] ?? x.tipo, x.comune].filter(Boolean).join(" · ")} />
                  ))}
                </ul>
              )}
            </Sezione>
          </>
        }
        laterale={
          <>
            <Sezione titolo="Riepilogo">
              <Dati
                colonne={1}
                voci={[
                  { label: "Premi in vigore", valore: euro(polizze.reduce((t, x) => t + Number(x.premio_lordo), 0)) },
                  { label: "Provvigioni maturate", valore: euro(somma(provvigioni)) },
                  { label: "Già pagate", valore: euro(somma(pagate)) },
                  { label: "Da pagare", valore: <span className="font-semibold">{euro(somma(provvigioni) - somma(pagate))}</span> },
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
                  { label: "Telefono", valore: p.telefono ? <a className={collegamento} href={`tel:${p.telefono.replace(/\s/g, "")}`}>{p.telefono}</a> : "—" },
                  { label: "Email", valore: p.email ? <a className={collegamento} href={`mailto:${p.email}`}>{p.email}</a> : "—" },
                  { label: "Indirizzo", valore: [p.indirizzo, [p.cap, p.comune, p.provincia && `(${p.provincia})`].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "—" },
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
