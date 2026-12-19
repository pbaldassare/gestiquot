import assert from "node:assert/strict";
import { interpreta } from "../src/lib/domandePolizze";

const catalogo = {
  ramo: [
    { id: "1", nome: "RC Auto" },
    { id: "2", nome: "Incendio e furto auto" },
    { id: "3", nome: "Vita" },
  ],
  compagnia: [{ id: "c", nome: "Allianz S.p.A." }],
  produttore: [{ id: "m", nome: "Mario Rossi" }],
};
const cerca = (q: string, p = new URLSearchParams(), oggi = "2026-12-19") => interpreta(q, oggi, catalogo, p);
const prove: [string, Record<string, string>][] = [
  ["Quante polize ho fatto ierii?", { data: "inserimento", dal: "2026-12-18", stato: "0" }],
  ["polizze in scadenza questo mese", { stato: "2", data: "scadenza" }],
  ["quante polizze ho fatto l'anno scorso?", { dal: "2025-01-01", al: "2025-12-31" }],
  ["polizze dello scorso mese", { dal: "2026-11-01", al: "2026-11-30" }],
  ["Quante polizze ho fatto ieri?", { data: "inserimento", dal: "2026-12-18", al: "2026-12-18", stato: "0" }],
  ["Fammi vedere le RCA di questo mese", { ramo: "1", data: "inserimento", dal: "2026-12-01", al: "2026-12-31" }],
  ["Quante polizze ha fatto Mario a novembre?", { produttore: "m", dal: "2026-11-01", al: "2026-11-30" }],
  ["Mostrami quelle in scadenza la prossima settimana", { data: "scadenza", dal: "2026-12-21", al: "2026-12-27" }],
  ["Solo i rinnovi superiori a 500 euro", { tipo: "rinnovo", min: "500.01" }],
  ["Quante polizze decorrono domani?", { data: "decorrenza", dal: "2026-12-20" }],
  ["Quante sono scadute ieri?", { stato: "4", data: "scadenza" }],
  ["attive dal 1/5/2026 al 30/6/2026", { stato: "2", dal: "2026-05-01", al: "2026-06-30" }],
  ["scadenze dal 5 al 18 marzo 2025", { data: "scadenza", dal: "2025-03-05", al: "2025-03-18" }],
  ["polizze Vita da 300 a 500 euro", { ramo: "3", min: "300", max: "500" }],
  ["RCA attive con premio sopra 1.250,50 euro", { ramo: "1", min: "1250.51", stato: "2" }],
  ["Quante polizze ho registrato negli ultimi 30 giorni?", { dal: "2026-11-20", al: "2026-12-19" }],
  ["polizze che scadono nei prossimi 7 giorni", { data: "scadenza", dal: "2026-12-19", al: "2026-12-25" }],
  ["Quante polizze ho emesso oggi?", { data: "inserimento", dal: "2026-12-19" }],
  ["Quante polizze hanno decorrenza a febbraio 2024?", { data: "decorrenza", al: "2024-02-29" }],
];
let fail = 0;
for (const [q, attesi] of prove) {
  try {
    const esito = cerca(q);
    for (const [k, v] of Object.entries(attesi)) assert.equal(esito.get(k), v, k + " " + esito.toString());
  } catch (e) {
    console.error(q, (e as Error).message);
    fail++;
  }
}
assert.equal(fail, 0);
const p = cerca("Di queste, mostrami solo quelle Allianz", cerca("RCA di questo mese"));
assert.equal(p.get("compagnia"), "c");
assert.equal(p.get("ramo"), "1");
assert.equal(p.get("dal"), "2026-12-01");
assert.equal(cerca("Quante polizze ho fatto ieri?", p).has("ramo"), false);
assert.equal(cerca("ieri", undefined, "2026-01-01").get("dal"), "2025-12-31");
assert.throws(() => cerca("Polizze del 31/02/2026"));
assert.throws(() => cerca("Quante polizze ha fatto Ignoto ieri?"));
assert.throws(() => cerca("Elimina le polizze di ieri"));
catalogo.produttore.push({ id: "m2", nome: "Mario Test" });
assert.throws(() => cerca("Quante polizze ha fatto Mario ieri?"));
console.log("Domande Polizze OK");
