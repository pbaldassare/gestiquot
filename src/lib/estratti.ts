import { data, percento } from "./formato";
export type Tipo = "compagnie" | "produttori";
export type Sezione = "premi" | "riversamenti" | "provvigioni" | "pagamenti";
export interface Soggetto {
  id: string;
  nome: string;
  codice: string | null;
  premi: number;
  riversato: number;
  maturato: number;
  saldato: number;
  iniziale: number;
  pagamenti: number;
  anomalie: number;
  in_verifica: number;
  verificate: number;
  assenti: number;
  fatture: number;
  aperte: number;
  mancanti: number;
  senza_data: number;
}
export type Esito = "Da verificare" | "In verifica" | "Verificata";
export interface Movimento {
  verifica: Esito | null;
  revisione: number;
  dati: string | null;
  cambiata: boolean;
  soggetto: string;
  chiave: string;
  giorno: string;
  mese_omnia?: string | null;
  nome: string;
  sezione: Sezione;
  polizza_id: string | null;
  numero: string;
  numero_rata: number | null;
  cliente: string;
  ramo: string;
  controparte: string;
  importo: number | null;
  saldata: boolean | null;
  pagamento: string | null;
  percentuale: number | null;
  premio: number | null;
  stato: string;
  riferimento: string | null;
  avviso: string | null;
  movimento: string | null;
  stornabile: boolean;
  nota: string | null;
  operatore: string | null;
}
export interface Estratto {
  soggetti: Soggetto[];
  righe: Movimento[];
  totale: number;
}
export const sezioni: Record<Sezione, string> = {
  premi: "Premi incassati",
  provvigioni: "Provvigioni",
  riversamenti: "Riversamenti",
  pagamenti: "Pagamenti",
};
export const avvisoStorico =
  "Storico da verificare. I riversamenti comprendono solo le operazioni registrate. I premi e le provvigioni sono esposti separatamente.";
export const competenza =
  "Provvigioni per data di incasso o, se assente, per decorrenza. I titoli Omnia con il solo mese di incasso entrano nei periodi che coprono il mese intero o il mese in corso fino a oggi. Le provvigioni Omnia sugli insoluti restano escluse fino all’incasso.";
export const dataMovimento = (r: Movimento) => r.mese_omnia ? data(r.mese_omnia).slice(3) : data(r.giorno);
export function periodo(dal: string, al: string) {
  return dal && al
    ? data(dal) + " – " + data(al)
    : dal
      ? "Dal " + data(dal)
      : al
        ? "Fino al " + data(al)
        : "Tutto lo storico";
}
export const cent = (v: number) => Math.round(v * 100);
export const saldo = (s: Soggetto) =>
  s.senza_data ? null : (cent(s.iniziale) + cent(s.maturato) - cent(s.pagamenti)) / 100;
export const aperto = (s: Soggetto) => (cent(s.maturato) - cent(s.saldato)) / 100;
export function somma(lista: Soggetto[]): Soggetto {
  const t: Soggetto = {
    id: "",
    nome: "Totale",
    codice: null,
    premi: 0,
    riversato: 0,
    maturato: 0,
    saldato: 0,
    iniziale: 0,
    pagamenti: 0,
    anomalie: 0,
    in_verifica: 0,
    verificate: 0,
    assenti: 0,
    fatture: 0,
    aperte: 0,
    mancanti: 0,
    senza_data: 0,
  };
  for (const k of ["premi", "riversato", "maturato", "saldato", "iniziale", "pagamenti"] as const)
    t[k] = lista.reduce((acc, s) => acc + cent(s[k]), 0) / 100;
  for (const k of [
    "anomalie",
    "in_verifica",
    "verificate",
    "assenti",
    "fatture",
    "aperte",
    "mancanti",
    "senza_data",
  ] as const)
    t[k] = lista.reduce((acc, s) => acc + (s[k] ?? 0), 0);
  return t;
}
export type Valore = string | number | null;
export interface Tabella {
  nome: string;
  colonne: string[];
  righe: Valore[][];
}
export interface Report {
  titolo: string;
  agenzia: string;
  periodo: string;
  note: string[];
  tabelle: Tabella[];
}
export function rapporto(e: Estratto, tipo: Tipo, agenzia: string, dal: string, al: string): Report {
  const prod = tipo === "produttori";
  const t = somma(e.soggetti);
  const titolo = "Estratto conto · " + (e.soggetti.length === 1 ? e.soggetti[0].nome : prod ? "Produttori" : "Compagnie");
  const note = prod
    ? ["Saldo finale = saldo iniziale + maturato − pagamenti con data nel periodo.", competenza]
    : [avvisoStorico, competenza];
  if (t.senza_data) note.push("Saldo non disponibile per i produttori con pagamenti privi di data.");
  if (t.anomalie)
    note.push(
      `Segnalazioni aperte · ${t.anomalie - t.verificate}. Verificate · ${t.verificate}. Gli importi mancanti sono esclusi dai totali.`,
    );
  const riepilogo = (s: Soggetto): Valore[] =>
    prod
      ? [s.nome, s.senza_data ? null : s.iniziale, s.maturato, s.pagamenti, saldo(s), aperto(s)]
      : [s.nome, s.premi, s.riversato, s.maturato, s.saldato, aperto(s)];
  const tabelle: Tabella[] = [
    {
      nome: "Riepilogo",
      colonne: prod
        ? ["Produttore", "Saldo iniziale", "Maturato", "Pagamenti", "Saldo finale", "Ancora da pagare¹"]
        : ["Compagnia", "Premi incassati", "Riversamenti", "Attese", "Ricevute", "Da ricevere"],
      righe: [...e.soggetti.map(riepilogo), riepilogo(t)],
    },
  ];
  if (prod) note.push("¹ Quota del maturato del periodo ancora aperta oggi.");
  for (const k of (prod ? ["provvigioni", "pagamenti"] : ["premi", "provvigioni", "riversamenti"]) as Sezione[]) {
    const rim = k === "riversamenti";
    const prov = k === "provvigioni";
    const colonne = rim
      ? ["Data", "Compagnia", "Riferimento", "Stato", "Operatore", "Nota", "Importo"]
      : [
          "Data",
          prod ? "Produttore" : "Compagnia",
          "Polizza e rata",
          "Cliente",
          "Ramo",
          prod ? "Compagnia" : "Produttore",
          "Premio",
          "Stato",
          ...(prod && prov ? ["Percentuale", "Pagata il"] : []),
          "Dettaglio",
          "Importo",
        ];
    const righe = e.righe
      .filter((r) => r.sezione === k)
      .map((r): Valore[] =>
        rim
          ? [data(r.giorno), r.nome, r.riferimento, r.stato, r.operatore, r.nota, r.importo]
          : [
              dataMovimento(r),
              r.nome,
              r.numero + " / " + (r.numero_rata ?? "Titolo Omnia"),
              r.cliente,
              r.ramo,
              r.controparte,
              r.premio,
              r.stato,
              ...(prod && prov ? [percento(r.percentuale), r.pagamento ? data(r.pagamento) : null] : []),
              [r.riferimento, r.avviso, r.verifica].filter(Boolean).join(" · "),
              r.importo,
            ],
      );
    if (righe.length) {
      const totale = righe.reduce((v, r) => v + cent(Number(r[r.length - 1] ?? 0)), 0) / 100;
      tabelle.push({
        nome: sezioni[k],
        colonne,
        righe: [...righe, ["Totale", ...Array(colonne.length - 2).fill(null), totale]],
      });
    }
  }
  return { titolo, agenzia, periodo: periodo(dal, al), note, tabelle };
}
