/** Toglie spazi e mette in maiuscolo. */
export const pulisciIban = (s: string) => s.replace(/\s+/g, "").toUpperCase();

/** Stessa regola del database (gestiquot.iban_valido): formato e cifra di controllo mod 97. */
export function ibanValido(s: string) {
  const iban = pulisciIban(s);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith("IT") && iban.length !== 27) return false;
  let resto = 0;
  for (const c of iban.slice(4) + iban.slice(0, 4)) {
    const cifre = /\d/.test(c) ? c : String(c.charCodeAt(0) - 55);
    resto = Number(String(resto) + cifre) % 97;
  }
  return resto === 1;
}

/** IT60X0542811101000000123456 → "IT60 X054 2811 1010 0000 0123 456". */
export const formattaIban = (s: string) => pulisciIban(s).replace(/(.{4})/g, "$1 ").trim();

// autoverifica: IBAN d'esempio noto valido e uno con cifra sbagliata
console.assert(ibanValido("IT60 X054 2811 1010 0000 0123 456") && !ibanValido("IT61X0542811101000000123456"), "ibanValido");
