export const DIMENSIONE = 50;
export const numeroPagine = (totale: number) => Math.max(1, Math.ceil(totale / DIMENSIONE));
export const leggiPagina = (testo: string | null) => Math.max(1, Math.min(1000000, parseInt(testo ?? "", 10) || 1));
export function intervallo(pagina: number): [number, number] {
  const inizio = (pagina - 1) * DIMENSIONE;
  return [inizio, inizio + DIMENSIONE - 1];
}

// Al più cinque pagine vicine, più gli estremi, anche con migliaia di pagine.
export function numeriPagina(pagina: number, pagine: number) {
  const inizio = Math.max(1, Math.min(pagina - 2, pagine - 4));
  const fine = Math.min(inizio + 4, pagine);
  const v: number[] = [];
  if (inizio > 1) v.push(1);
  for (let n = inizio; n <= fine; n++) v.push(n);
  if (fine < pagine) v.push(pagine);
  return v;
}
