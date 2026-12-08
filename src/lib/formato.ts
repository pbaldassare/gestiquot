const euroFmt = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const numFmt = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 });

export const euro = (n: number | null | undefined) => (n == null ? "—" : euroFmt.format(n));
export const percento = (n: number | null | undefined) => (n == null ? "—" : `${numFmt.format(n)}%`);

/** "2026-12-08" → "08/12/2026", senza passare dal fuso orario. */
export function data(iso: string | null | undefined) {
  if (!iso) return "—";
  const [a, m, g] = iso.slice(0, 10).split("-");
  return `${g}/${m}/${a}`;
}

/** Testo per la ricerca: minuscolo e senza accenti. */
export const normalizza = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
