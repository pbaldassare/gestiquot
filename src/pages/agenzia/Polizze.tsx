import { useSearchParams } from "react-router-dom";
import FiltriPolizze from "@/components/FiltriPolizze";
import { campi, chiavi, type Filtri } from "@/lib/domandePolizze";
import { Collegamento } from "@/components/Scheda";
import { stato, statiPolizza } from "@/lib/stati";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import StatoPill from "@/components/StatoPill";
import { data, euro, oggi } from "@/lib/formato";

interface Riga {
  id: string;
  numero: string;
  targa: string | null;
  inserimento: string;
  decorrenza: string;
  scadenza: string;
  premio_lordo: number;
  frazionamento: string;
  stato: string;
  tipo: string;
  cliente: { id: string; denominazione: string } | null;
  compagnia: { ragione_sociale: string } | null;
  ramo: { nome: string } | null;
  produttore: { nome: string } | null;
}

export default function Polizze() {
  const [params] = useSearchParams();
  const filtri: Filtri = Object.fromEntries(chiavi.filter((k) => params.get(k)).map((k) => [k, params.get(k)]));
  const campo = (filtri.data || "inserimento") as keyof typeof campi;
  const { dal, al, min, max } = filtri;
  const periodo = !!(dal || al);
  const ordine = periodo ? campo : "scadenza";
  const errore =
    dal && al && dal > al
      ? "La data iniziale deve precedere quella finale."
      : [min, max].some((x) => x != null && !/^\d{1,10}(?:\.\d{1,2})?$/.test(x))
        ? "Usa premi positivi con un massimo di due decimali."
        : min && max && Number(min) > Number(max)
          ? "Il premio minimo supera il massimo."
          : "";

  return (
    <>
      <PageHeader titolo="Polizze" />
      <FiltriPolizze filtri={filtri} />
      {errore ? (
        <p role="alert" className="text-destructive">
          {errore}
        </p>
      ) : (
        <Elenco<Riga>
          riepilogo={(totale, premi) => (
            <div
              role="status"
              className="flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-xl border bg-card px-4 py-3 text-sm"
            >
              <strong className="text-base text-primary">{totale === 1 ? "1 polizza" : totale + " polizze"}</strong>
              <span>
                Premio lordo totale <b className="tabular-nums">{euro(premi)}</b>
              </span>
              {periodo && (
                <span className="text-muted-foreground">
                  {campi[campo]} ·{" "}
                  {dal && dal === al
                    ? data(dal)
                    : [dal && "dal " + data(dal), al && "al " + data(al)].filter(Boolean).join(" ")}
                </span>
              )}
            </div>
          )}
          remoto={{
            tabella: "polizze",
            ordine,
            discendente: ordine === "inserimento",
            riepilogoPolizze: true,
            base: filtri,
            iniziale: 2,
            colonne: ["numero", "cliente_nome", "ramo_nome", ordine, "premio_lordo"],
            filtri: [{ imminente: true }, ...Object.keys(statiPolizza).map((stato) => ({ stato }))],
          }}
          chiave={(r) => r.id}
          testo={(r) => [r.numero, r.targa, r.cliente?.denominazione, r.compagnia?.ragione_sociale, r.ramo?.nome].join(" ")}
          segnapostoCerca="Numero, targa, cliente…"
          vuoto="Nessuna polizza"
          a={(r) => `/polizze/${r.id}`}
          schedaIniziale={2 /* Attiva: l'elenco è per scadenza, in cima quelle da rinnovare */}
          schede={[
            {
              etichetta: "In scadenza (60 gg)",
              filtro: (r: Riga) => r.stato === "attiva" && r.scadenza >= oggi() && r.scadenza <= oggi(60),
            },
            ...Object.entries(statiPolizza).map(([k, v]) => ({ etichetta: v.label, filtro: (r: Riga) => r.stato === k })),
          ]}
          colonne={[
            {
              titolo: "Polizza",
              ordina: (r) => r.numero,
              cella: (r) => (
                <Doppia
                  su={
                    <Collegamento a={`/polizze/${r.id}`} mono>
                      {r.numero}
                    </Collegamento>
                  }
                  giu={r.targa}
                />
              ),
            },
            {
              titolo: "Cliente",
              ordina: (r) => r.cliente?.denominazione,
              cella: (r) => (
                <Doppia
                  su={
                    r.cliente ? <Collegamento a={`/clienti/${r.cliente.id}`}>{r.cliente.denominazione}</Collegamento> : "—"
                  }
                  giu={r.produttore?.nome ?? (r.tipo == null ? "Produttore non indicato" : "Diretto agenzia")}
                />
              ),
            },
            {
              titolo: "Ramo",
              ordina: (r) => r.ramo?.nome,
              cella: (r) => <Doppia su={r.ramo?.nome ?? "—"} giu={r.compagnia?.ragione_sociale} />,
            },
            {
              titolo: ordine === "inserimento" ? "Inserimento" : ordine === "decorrenza" ? "Decorrenza" : "Scadenza",
              ordina: (r) => r[ordine],
              cella: (r) => (
                <Doppia
                  su={data(r[ordine])}
                  giu={
                    ordine === "inserimento"
                      ? data(r.decorrenza) + " – " + data(r.scadenza)
                      : ordine === "decorrenza"
                        ? "Scade il " + data(r.scadenza)
                        : "Dal " + data(r.decorrenza)
                  }
                />
              ),
            },
            {
              titolo: "Premio lordo",
              numero: true,
              ordina: (r) => Number(r.premio_lordo),
              cella: (r) => <Doppia su={euro(r.premio_lordo)} giu={r.frazionamento} />,
            },
            {
              titolo: "Stato",
              cella: (r) => (
                <span className="inline-flex flex-wrap gap-1.5">
                  <StatoPill tono={stato(statiPolizza, r.stato).tono}>{stato(statiPolizza, r.stato).label}</StatoPill>
                  {r.tipo === "rinnovo" && <StatoPill tono="info">Rinnovo</StatoPill>}
                </span>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
