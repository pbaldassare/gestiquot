// Controllo della lettura degli estratti conto:
//   npx esbuild src/lib/estratto.ts --bundle --format=esm --external:read-excel-file --outfile=/tmp/estratto.mjs && node scripts/check-estratto.mjs /tmp/estratto.mjs
import assert from "node:assert/strict";
const { leggiCsv, leggiData, leggiImporto, rigaIntestazione, indovinaMappa, mappaValida, estrai, chiavi } = await import(process.argv[2]);

assert.equal(leggiData("31/12/2026"), "2026-12-31");
assert.equal(leggiData("1.2.26"), "2026-02-01");
assert.equal(leggiData("2026-12-31T00:00:00"), "2026-12-31");
assert.equal(leggiData("31/02/2026"), null);
assert.equal(leggiData("Saldo finale"), null);
assert.equal(leggiData(new Date(Date.UTC(2026, 0, 5))), "2026-01-05");

for (const [t, n] of [["1.234,56", 1234.56], ["1,234.56", 1234.56], ["-12,00", -12], ["12,00-", -12], ["(12,00)", -12], ["€ 1.000", 1000], ["1000.5", 1000.5], ["12", 12], ["1.234.567", 1234567], ["+45,10 EUR", 45.1]])
  assert.equal(leggiImporto(t), n, t);
assert.equal(leggiImporto("abc"), null);
assert.equal(leggiImporto(""), null);
assert.equal(leggiImporto(99.9), 99.9);

// file con righe di testata prima delle intestazioni, virgolette, importi con il segno, una riga di saldo
const csv = `Conto;IT00X\r\n\r\nData contabile;Data valuta;Descrizione;Importo\r\n01/12/2026;02/12/2026;"BONIFICO ROSSI MARIO; POLIZZA ""AB123"" ";1.152,44\r\n03/12/2026;03/12/2026;COMMISSIONI;-2,50\r\n03/12/2026;03/12/2026;BONIFICO X;100,00\r\n03/12/2026;03/12/2026;BONIFICO X;100,00\r\n;;Saldo finale;9.999,00\r\n`;
const righe = leggiCsv(csv);
const h = rigaIntestazione(righe);
assert.equal(h, 2);
const m = indovinaMappa(righe[h]);
assert.deepEqual([m.data, m.valuta, m.causale, m.importo], [0, 1, 2, 3]);
assert.ok(mappaValida(m));
const r = estrai(righe, h, m, true);
assert.equal(r.movimenti.length, 3);
assert.equal(r.addebiti, 1);
assert.equal(r.scartate, 1);
assert.deepEqual(r.movimenti[0], { data_operazione: "2026-12-01", data_valuta: "2026-12-02", importo: 1152.44, ordinante: null, causale: 'BONIFICO ROSSI MARIO; POLIZZA "AB123"' });
assert.equal(estrai(righe, h, m, false).movimenti.length, 4);
const k = chiavi("c1", r.movimenti);
assert.equal(new Set(k).size, 3); // i due bonifici identici restano distinti
assert.deepEqual(k, chiavi("c1", r.movimenti)); // e la chiave è stabile

// colonne separate dare / avere, separatore virgola
const csv2 = `Data,Causale,Dare,Avere\n05/01/2026,Premio,,"1,200.00"\n06/01/2026,Spese,3.00,\n`;
const r2 = leggiCsv(csv2), m2 = indovinaMappa(r2[0]);
assert.deepEqual([m2.importo, m2.uscite, m2.entrate], [-1, 2, 3]);
assert.deepEqual(estrai(r2, 0, m2, false).movimenti.map((x) => x.importo), [1200, -3]);
console.log("estratto: tutti i controlli passano");
