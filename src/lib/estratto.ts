// Lettura di un estratto conto in CSV o Excel: righe grezze → movimenti.
export type Cella = string | number | boolean | Date | null;

export const CAMPI = ["data", "valuta", "importo", "entrate", "uscite", "ordinante", "causale"] as const;
export type Campo = (typeof CAMPI)[number];
/** Per ogni campo, l'indice della colonna nel file (-1 = non presente). */
export type Mappa = Record<Campo, number>;

export interface Movimento {
  data_operazione: string;
  data_valuta: string | null;
  importo: number;
  ordinante: string | null;
  causale: string | null;
}

export async function leggiFile(file: File): Promise<Cella[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/universal-single-thread");
    return readSheet(file);
  }
  if (/\.xls$/i.test(file.name)) throw new Error("Il vecchio formato .xls non è supportato: salvalo come .xlsx o CSV.");
  const byte = await file.arrayBuffer();
  try {
    return leggiCsv(new TextDecoder("utf-8", { fatal: true }).decode(byte));
  } catch {
    return leggiCsv(new TextDecoder("windows-1252").decode(byte)); // molte banche esportano ancora così
  }
}

export function leggiCsv(testo: string): Cella[][] {
  const inizio = testo.replace(/^﻿/, "");
  const prime = inizio.split(/\r?\n/, 5).join("\n");
  const sep = [";", "\t", ","].map((s) => [s, prime.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const righe: string[][] = [];
  let riga: string[] = [], cella = "", traVirgolette = false;
  for (let i = 0; i < inizio.length; i++) {
    const c = inizio[i]!;
    if (traVirgolette) {
      if (c === '"' && inizio[i + 1] === '"') (cella += '"'), i++;
      else if (c === '"') traVirgolette = false;
      else cella += c;
    } else if (c === '"') traVirgolette = true;
    else if (c === sep) riga.push(cella), (cella = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && inizio[i + 1] === "\n") i++;
      riga.push(cella), righe.push(riga), (riga = []), (cella = "");
    } else cella += c;
  }
  if (cella || riga.length) riga.push(cella), righe.push(riga);
  return righe.map((r) => r.map((x) => x.trim()));
}

const due = (n: number) => String(n).padStart(2, "0");

/** Data in formato ISO, o null: accetta 31/12/2026, 31-12-26, 31.12.2026, 2026-12-31 e le date di Excel. */
export function leggiData(c: Cella): string | null {
  if (c instanceof Date) return isNaN(+c) ? null : `${c.getUTCFullYear()}-${due(c.getUTCMonth() + 1)}-${due(c.getUTCDate())}`;
  if (typeof c !== "string") return null;
  const iso = c.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const it = c.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/);
  const [a, m, g] = iso ? [+iso[1]!, +iso[2]!, +iso[3]!] : it ? [it[3]!.length === 2 ? 2000 + +it[3]! : +it[3]!, +it[2]!, +it[1]!] : [0, 0, 0];
  const d = new Date(Date.UTC(a, m - 1, g));
  return a && d.getUTCMonth() === m - 1 && d.getUTCDate() === g ? `${a}-${due(m)}-${due(g)}` : null;
}

/** Importo come numero, o null: accetta 1.234,56 · 1,234.56 · -12,00 · 12,00- · (12,00) · € 12 e i numeri di Excel. */
export function leggiImporto(c: Cella): number | null {
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  if (typeof c !== "string") return null;
  let s = c.replace(/[€\s]|EUR/gi, "");
  const negativo = /^-|-$|^\(.*\)$/.test(s);
  s = s.replace(/[-+()]/g, "");
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const virgola = s.lastIndexOf(","), punto = s.lastIndexOf(".");
  // il separatore decimale è l'ultimo dei due; un solo punto seguito da tre cifre è un separatore di migliaia
  if (virgola > punto) s = s.replace(/\./g, "").replace(",", ".");
  else if (virgola >= 0 || /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/[.,](?=\d{3}(\D|$))/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? (negativo ? -n : n) : null;
}

/** Riga delle intestazioni: la prima che ha una colonna «data». */
export function rigaIntestazione(righe: Cella[][]) {
  const i = righe.findIndex((r) => r.filter((x) => x != null && x !== "").length >= 2 && r.some((x) => typeof x === "string" && /data/i.test(x)));
  return Math.max(0, i);
}

const indizi: Record<Campo, RegExp> = {
  data: /data(?!.*valuta)/i,
  valuta: /valuta/i,
  importo: /importo|ammontare/i,
  entrate: /avere|entrat|accredit/i,
  uscite: /dare|uscit|addebit/i,
  ordinante: /ordinante|controparte|beneficiario|nominativo/i,
  causale: /causale|descrizione/i,
};

export function indovinaMappa(intestazioni: Cella[]): Mappa {
  const testi = intestazioni.map((x) => String(x ?? ""));
  return Object.fromEntries(CAMPI.map((k) => [k, testi.findIndex((t) => indizi[k].test(t))])) as Mappa;
}

export function mappaValida(m: Mappa) {
  return m.data >= 0 && (m.importo >= 0 || m.entrate >= 0) && (m.causale >= 0 || m.ordinante >= 0);
}

/** Movimenti letti dalle righe dopo l'intestazione; le righe senza data o importo (totali, saldi, vuote) si scartano. */
export function estrai(righe: Cella[][], intestazione: number, m: Mappa, soloAccrediti: boolean) {
  const movimenti: Movimento[] = [];
  let scartate = 0, addebiti = 0;
  const testo = (r: Cella[], i: number) => (i >= 0 && r[i] != null && String(r[i]).trim() ? String(r[i]).trim() : null);
  for (const r of righe.slice(intestazione + 1)) {
    if (r.every((x) => x == null || x === "")) continue;
    const data = m.data >= 0 ? leggiData(r[m.data] ?? null) : null;
    const importo =
      m.importo >= 0
        ? leggiImporto(r[m.importo] ?? null)
        : Math.abs(leggiImporto(r[m.entrate] ?? null) ?? 0) - Math.abs(m.uscite >= 0 ? (leggiImporto(r[m.uscite] ?? null) ?? 0) : 0);
    if (!data || !importo) scartate++;
    else if (soloAccrediti && importo < 0) addebiti++;
    else
      movimenti.push({
        data_operazione: data,
        data_valuta: m.valuta >= 0 ? leggiData(r[m.valuta] ?? null) : null,
        importo: Math.round(importo * 100) / 100,
        ordinante: testo(r, m.ordinante),
        causale: testo(r, m.causale),
      });
  }
  return { movimenti, scartate, addebiti };
}

/**
 * Chiave stabile di ogni movimento: ricaricando lo stesso periodo i doppioni si riconoscono.
 * Due movimenti identici nello stesso file restano distinti grazie al numero d'ordine.
 */
export function chiavi(conto: string, movimenti: Movimento[]) {
  const visti = new Map<string, number>();
  return movimenti.map((m) => {
    const base = [m.data_operazione, m.importo.toFixed(2), m.ordinante ?? "", m.causale ?? ""].join("|");
    let h = 5381;
    for (let i = 0; i < base.length; i++) h = ((h * 33) ^ base.charCodeAt(i)) >>> 0;
    const n = visti.get(base) ?? 0;
    visti.set(base, n + 1);
    return `file:${conto}:${m.data_operazione}:${m.importo.toFixed(2)}:${h.toString(36)}:${n}`;
  });
}
