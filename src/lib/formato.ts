// "always": il punto delle migliaia anche sotto 10.000 (di default l'italiano scrive 1152,44 ma 10.154,08)
const euroFmt = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const decFmt = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const euro = (n: number | null | undefined) => (n == null ? "—" : euroFmt.format(n));
export const percento = (n: number | null | undefined) => (n == null ? "—" : `${Number.isInteger(n) ? n : decFmt.format(n)}%`);

/** "2026-12-08" → "08/12/2026", senza passare dal fuso orario. */
export function data(iso: string | null | undefined) {
  if (!iso) return "—";
  const [a, m, g] = iso.slice(0, 10).split("-");
  return `${g}/${m}/${a}`;
}

/** Data locale di oggi (più n giorni) come "2026-12-08", confrontabile con le date del database. */
export function oggi(piuGiorni = 0) {
  const d = new Date();
  d.setDate(d.getDate() + piuGiorni);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Testo per la ricerca: minuscolo e senza accenti. */
export const normalizza = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
