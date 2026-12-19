import assert from "node:assert/strict";
import { intervallo, leggiPagina, numeroPagine, numeriPagina } from "../src/lib/paginazione";

assert.equal(leggiPagina("-2"), 1);
assert.equal(leggiPagina(null), 1);
assert.equal(leggiPagina("abc"), 1);
assert.deepEqual(intervallo(1), [0, 49]);
assert.deepEqual(intervallo(2), [50, 99]);
assert.equal(numeroPagine(12458), 250);
for (const n of [0, 1, 49, 50, 51, 100, 101, 1001, 12458, 100000]) {
  const fine = numeroPagine(n);
  let lette = 0;
  for (let p = 1; p <= fine; p++) {
    const [a, b] = intervallo(p);
    assert.equal(a, lette);
    lette += Math.min(b + 1, n) - a;
    const v = numeriPagina(p, fine);
    assert.ok(v.length <= 7 && v.includes(p) && v[0] === 1 && v.at(-1) === fine);
    assert.ok(v.every((x, i) => i === 0 || x > v[i - 1]));
  }
  assert.equal(lette, n);
}
console.log("Paginazione OK fino a 100.000 righe simulate");
