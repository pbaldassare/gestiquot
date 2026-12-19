import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import PageHeader from "@/components/layout/PageHeader";
import { Sezione, StatoScheda, Vuoto } from "@/components/Scheda";
import { euro } from "@/lib/formato";
import { cn } from "@/lib/utils";

interface Voce {
  nome: string;
  premi: number;
  polizze: number;
}
interface Dati {
  premi_in_vigore: number;
  polizze_attive: number;
  in_scadenza_30: number;
  in_scadenza_60: number;
  rate_da_incassare: { n: number; importo: number };
  rate_in_ritardo: { n: number; importo: number };
  sinistri_aperti: number;
  provvigioni_da_pagare: number;
  per_ramo: Voce[];
  per_compagnia: Voce[];
  per_produttore: Voce[];
  andamento: { mese: string; nuove: number; rinnovi: number }[];
}

// Due serie, colori verificati con il validatore della palette (daltonismo e contrasto su bianco).
const SERIE = [
  { k: "nuove", label: "Nuove", colore: "#2563eb" },
  { k: "rinnovi", label: "Rinnovi", colore: "#e8710a" },
] as const;
const meseFmt = new Intl.DateTimeFormat("it-IT", { month: "short" });
const meseLungo = new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" });

function Riquadro({ titolo, valore, sotto, a, allarme }: { titolo: string; valore: ReactNode; sotto?: ReactNode; a?: string; allarme?: boolean }) {
  const dentro = (
    <>
      <div className="eyebrow">{titolo}</div>
      <div className="mt-1.5 text-[26px] font-bold leading-tight tabular-nums">{valore}</div>
      {sotto && <div className={cn("mt-1 text-[13px]", allarme ? "font-medium text-destructive" : "text-muted-foreground")}>{sotto}</div>}
    </>
  );
  const classe = "block rounded-xl border bg-card px-5 py-4";
  return a ? (
    <Link to={a} className={cn(classe, "hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}>
      {dentro}
    </Link>
  ) : (
    <div className={classe}>{dentro}</div>
  );
}

/** Premi per voce: barra proporzionale alla voce più grande, valore sempre scritto. */
function Ripartizione({ titolo, voci }: { titolo: string; voci: Voce[] }) {
  const max = Math.max(1, ...voci.map((v) => Number(v.premi)));
  return (
    <Sezione titolo={titolo} piatta>
      {voci.length === 0 ? (
        <Vuoto>Nessuna polizza in vigore.</Vuoto>
      ) : (
        <ul className="space-y-3.5 px-6 py-5">
          {voci.map((v) => (
            <li key={v.nome}>
              <div className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate">{v.nome}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-medium">{euro(v.premi)}</span>
                  <span className="ml-2 text-[13px] text-muted-foreground">{v.polizze} pol.</span>
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-primary" style={{ width: `${Math.max(1, (Number(v.premi) / max) * 100)}%` }} />
            </li>
          ))}
        </ul>
      )}
    </Sezione>
  );
}

function Andamento({ mesi }: { mesi: Dati["andamento"] }) {
  const max = Math.max(1, ...mesi.map((m) => m.nuove + m.rinnovi));
  const ALTEZZA = 160;
  return (
    <Sezione titolo="Nuove polizze e rinnovi, ultimi 12 mesi">
      <ul className="mb-4 flex gap-5 text-[13px]">
        {SERIE.map((s) => (
          <li key={s.k} className="flex items-center gap-2">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: s.colore }} />
            {s.label}
          </li>
        ))}
        <li className="ml-auto text-muted-foreground">massimo {max} al mese</li>
      </ul>
      <div aria-hidden className="flex items-end gap-1.5 border-b sm:gap-3" style={{ height: ALTEZZA }}>
        {mesi.map((m) => (
          <div
            key={m.mese}
            title={`${meseLungo.format(new Date(m.mese))}: ${m.nuove} nuove, ${m.rinnovi} rinnovi`}
            className="flex h-full min-w-0 flex-1 flex-col justify-end gap-0.5 hover:bg-muted/60"
          >
            {/* rinnovi sopra, nuove sulla linea di base */}
            {[...SERIE].reverse().map((s, i) =>
              m[s.k] > 0 ? (
                <div
                  key={s.k}
                  className={cn("mx-auto w-full max-w-9", (i === 0 || m.rinnovi === 0) && "rounded-t")}
                  style={{ height: Math.max(2, (m[s.k] / max) * (ALTEZZA - 8)), background: s.colore }}
                />
              ) : null,
            )}
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 flex gap-1.5 text-center text-[12px] text-muted-foreground sm:gap-3">
        {mesi.map((m) => (
          <span key={m.mese} className="min-w-0 flex-1 truncate">
            {meseFmt.format(new Date(m.mese)).replace(".", "")}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Nuove polizze e rinnovi per mese</caption>
        <thead>
          <tr>
            <th scope="col">Mese</th>
            <th scope="col">Nuove</th>
            <th scope="col">Rinnovi</th>
          </tr>
        </thead>
        <tbody>
          {mesi.map((m) => (
            <tr key={m.mese}>
              <th scope="row">{meseLungo.format(new Date(m.mese))}</th>
              <td>{m.nuove}</td>
              <td>{m.rinnovi}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sezione>
  );
}

export default function Panoramica() {
  const { profilo } = useAuth();
  const staff = profilo?.ruolo !== "produttore";
  const q = useQuery({
    queryKey: ["panoramica"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("panoramica");
      if (error) throw error;
      return data as Dati;
    },
  });
  const d = q.data;

  return (
    <>
      <PageHeader titolo="Panoramica" />
      {!d ? (
        <StatoScheda caricamento={q.isLoading} errore={q.error ?? true} assente="" />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Riquadro titolo="Premi in vigore" valore={euro(d.premi_in_vigore)} sotto={`${d.polizze_attive} polizze attive`} a="/polizze?stato=2" />
            <Riquadro
              titolo="In scadenza entro 30 giorni"
              valore={d.in_scadenza_30}
              sotto={`${d.in_scadenza_60} entro 60 giorni`}
              a="/scadenzario?giorni=30"
            />
            <Riquadro
              titolo="Rate da incassare" a="/insoluti?giorni=tutte"
              valore={euro(d.rate_da_incassare.importo)}
              sotto={
                d.rate_in_ritardo.n
                  ? `${d.rate_in_ritardo.n} su ${d.rate_da_incassare.n} in ritardo, per ${euro(d.rate_in_ritardo.importo)}`
                  : `${d.rate_da_incassare.n} rate, nessuna in ritardo`
              }
              allarme={d.rate_in_ritardo.n > 0}
            />
            <Riquadro titolo="Sinistri aperti" valore={d.sinistri_aperti} sotto="aperti o in istruttoria" a="/sinistri" />
            <Riquadro
              titolo={staff ? "Provvigioni da pagare ai produttori" : "Provvigioni da ricevere"}
              valore={euro(d.provvigioni_da_pagare)}
              a={staff ? "/provvigioni/produttori" : undefined}
            />
          </div>
          <Andamento mesi={d.andamento} />
          <div className={cn("grid items-start gap-6", staff ? "xl:grid-cols-3" : "lg:grid-cols-2")}>
            <Ripartizione titolo="Premi per ramo" voci={d.per_ramo} />
            <Ripartizione titolo="Premi per compagnia" voci={d.per_compagnia} />
            {staff && <Ripartizione titolo="Premi per produttore" voci={d.per_produttore} />}
          </div>
        </div>
      )}
    </>
  );
}
