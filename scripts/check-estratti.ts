// npx esbuild scripts/check-estratti.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.check-estratti.mjs
// node node_modules/.check-estratti.mjs
import assert from "node:assert/strict";
import read from "read-excel-file/node";
import { excel } from "../src/lib/estrattiExcel";
import { rapporto, saldo, aperto, somma, type Movimento } from "../src/lib/estratti";

const s = { ...somma([]), nome: "Compagnia È", premi: 10.01, iniziale: 15.1, maturato: 4.2, pagamenti: 5.15, saldato: 2.31 };
assert.equal(saldo(s), 14.15);
assert.equal(aperto(s), 1.89);
assert.equal(saldo({ ...s, senza_data: 1 }), null);
const righe = Array.from(
  { length: 1001 },
  (_, i) =>
    ({
      sezione: "premi",
      giorno: "2026-03-15",
      nome: s.nome,
      numero: "0000" + i,
      numero_rata: 1,
      cliente: "=2+2",
      importo: 0.01,
      premio: 3.5,
      stato: "Incasso",
    }) as Movimento,
);
const report = rapporto({ soggetti: [s], righe, totale: 1001 }, "compagnie", "Agenzia Prova", "2026-03-01", "2026-03-31");
const file = await excel(report);
const dati = await read(Buffer.from(await file.arrayBuffer()));
assert.deepEqual(
  dati.map((x) => x.sheet),
  ["Riepilogo", "Premi incassati"],
);
assert.equal(dati[0].data[3][0], "Compagnia È");
assert.equal(dati[1].data[3][3], "=2+2");
assert.equal(dati[1].data[1003][2], "00001000 / 1");
assert.equal(dati[1].data[1004].at(-1), 10.01);
console.log("Estratti conto: saldi, dati Excel, formule come testo, 1.001 righe e centesimi verificati.");

const esempio = {
  ...righe[0],
  avviso: "Verificare fattura",
  verifica: "Verificata" as const,
  dati: "dati di controllo",
  nota: "appunto interno",
  revisione: 1,
};
const prova = rapporto(
  { soggetti: [{ ...s, anomalie: 3, verificate: 1 }], righe: [esempio], totale: 1 },
  "compagnie",
  "Test",
  "",
  "",
);
assert.match(prova.note.join(" "), /aperte · 2. Verificate · 1/);
assert.match(JSON.stringify(prova.tabelle), /Verificare fattura · Verificata/);
assert.doesNotMatch(JSON.stringify(prova), /appunto interno|dati di controllo/);
const mese = rapporto(
  { soggetti: [s], righe: [{ ...esempio, numero_rata: null, giorno: "2026-03-01", mese_omnia: "2026-03-01" }], totale: 1 },
  "compagnie", "Test", "", "",
);
assert.equal(mese.tabelle[1].righe[0][0], "03/2026");
assert.match(String(mese.tabelle[1].righe[0][2]), /Titolo Omnia/);
console.log("Verifiche negli estratti: esito incluso, note interne escluse.");
