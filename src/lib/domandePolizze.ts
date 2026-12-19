import { normalizza } from "./formato";
import { statiPolizza } from "./stati";

export const campi = { inserimento: "Inserimento", decorrenza: "Decorrenza", scadenza: "Scadenza" };
export type Opzione = { id: string; nome: string };
export type Catalogo = Record<"ramo" | "compagnia" | "produttore", Opzione[]>;
export const chiavi = ["data", "dal", "al", "tipo", "ramo", "compagnia", "produttore", "min", "max"] as const;
export type Filtri = Partial<Record<(typeof chiavi)[number], string>>;

const mesi = "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split(" ");
const iso = (a: number, m: number, g: number) => new Date(Date.UTC(a, m - 1, g)).toISOString().slice(0, 10);
const pulisci = (s: string) =>
  normalizza(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const errore = (s: string): never => {
  throw new Error(s);
};

// Classificatore locale a vicini più prossimi su trigrammi di caratteri.
// La soglia lascia all'utente la scelta in caso di espressioni ambigue.
function vettore(t: string) {
  const x = "^" + t + "$";
  const v = new Set<string>();
  for (let i = 0; i < x.length - 2; i++) v.add(x.slice(i, i + 3));
  return v;
}
const esempi = Object.entries({
  ieri: "ieri|ierii",
  oggi: "oggi|odierne",
  domani: "domani",
  rinnovi: "rinnovi|rinnovo|rinnovate",
  polizze: "polizze|polizza|polize|polizzee",
  inserimento:
    "fatto|fatti|registrato|inserito|registrate|fatte|emesse|create|caricate|stipulate|inserimento|emissione|vendute|prodotte|inserite|registrazione|ha fatto|abbiamo fatto|sottoscritte|inserito|emesso|ho venduto|ho stipulato",
  scadenza: "in scadenza|scadono|scade|scadranno|scadono|scadenze|scadenza|scadute|scadevano|scaduta|scadute ieri|scadere",
  decorrenza:
    "decorrenza|decorrenze|decorrono|decorre|iniziano|inizio|partono|in partenza|iniziate|partite|decorrenti|inizieranno|decorrevano",
}).flatMap(([campo, x]) => x.split("|").map((t) => ({ campo, v: vettore(t) })));
function classifica(frase: string, soglia = 0.69) {
  const v = vettore(frase);
  let massimo = 0,
    campo = "";
  for (const es of esempi) {
    let n = 0;
    for (const t of v) if (es.v.has(t)) n++;
    const score = (2 * n) / (v.size + es.v.size);
    if (score > massimo) {
      massimo = score;
      campo = es.campo;
    }
  }
  return massimo >= soglia ? campo : "";
}

function periodo(t: string, oggi: string) {
  const [a, m, g] = oggi.split("-").map(Number);
  const sposta = (n: number) => iso(a, m, g + n);
  let dal = "",
    al = "";
  function assegna(d: string, f: string) {
    if (dal || al) errore("Indica un solo intervallo di date.");
    dal = d;
    al = f;
    return " ";
  }
  const precisa = (anno: number, mese: number, giorno: number) => {
    const x = iso(anno, mese, giorno);
    if (x !== [anno, String(mese).padStart(2, "0"), String(giorno).padStart(2, "0")].join("-"))
      errore("Controlla la data indicata.");
    return x;
  };
  const date: string[] = [];
  t = t
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1")
    .replace(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/g, (_, d, mese, anno) => {
      date.push(precisa(anno ? +anno : a, +mese, +d));
      return " giornoesplicito ";
    });
  const meseTesto = mesi.join("|");
  t = t.replace(
    new RegExp(
      "\\b(?:(?:dal|tra il|dal giorno) (\\d{1,2}) (?:al|e il) )?(?:(\\d{1,2}) )?(" + meseTesto + ")(?: (\\d{4}))?\\b",
      "g",
    ),
    (_, inizio, d, nome, anno) => {
      const mm = mesi.indexOf(nome) + 1,
        y = anno ? +anno : a;
      if (inizio) return assegna(precisa(y, mm, +inizio), precisa(y, mm, +d));
      if (d) {
        date.push(precisa(y, mm, +d));
        return " giornoesplicito ";
      }
      return assegna(iso(y, mm, 1), iso(y, mm + 1, 0));
    },
  );
  if (date.length === 2 && /\b(al|e|a|fino|tra)\b/.test(t)) assegna(date[0], date[1]);
  else if (date.length === 1) {
    if (/\b(?:dal|da)\s+giornoesplicito/.test(t)) assegna(date[0], "");
    else if (/\b(?:fino al|entro il|entro)\s+giornoesplicito/.test(t)) assegna("", date[0]);
    else assegna(date[0], date[0]);
  } else if (date.length) errore("Per un intervallo scrivi «dal 01/03/2026 al 31/03/2026».");
  t = t
    .replace(/giornoesplicito/g, " ")
    .replace(/\b(ultimi|scorsi|prossimi|entro)\s+(\d{1,4})\s+giorni\b/g, (_, quando, n) => {
      if (+n < 1) errore("Indica almeno un giorno.");
      return quando === "ultimi" || quando === "scorsi" ? assegna(sposta(1 - n), oggi) : assegna(oggi, sposta(n - 1));
    })
    .replace(/\b(oggi|ieri|altro ieri|laltroieri|altroieri|domani|dopodomani)\b/g, (_, quando) => {
      const x = sposta(
        quando === "oggi" ? 0 : quando === "ieri" ? -1 : quando === "domani" ? 1 : quando === "dopodomani" ? 2 : -2,
      );
      return assegna(x, x);
    })
    .replace(
      /\b(?:(questo|questa|quest|scors[oa]|prossim[oa]|ultim[oa]) )?(settimana|mese|anno)(?: (scors[oa]|passat[oa]|precedente|prossim[oa]|corrente|in corso|20\d{2}))?\b/g,
      (_, prima, unita, dopo) => {
        const q = prima || dopo || "";
        const n = /prossim/.test(q) ? 1 : /scors|passat|precedente|ultim/.test(q) ? -1 : 0;
        if (unita === "anno") {
          const y = Number(q) || a + n;
          return assegna(iso(y, 1, 1), iso(y, 12, 31));
        }
        if (unita === "mese") return assegna(iso(a, m + n, 1), iso(a, m + n + 1, 0));
        const lunedi = 7 * n - ((new Date(oggi).getUTCDay() + 6) % 7);
        return assegna(sposta(lunedi), sposta(lunedi + 6));
      },
    )
    .replace(/\b(20\d{2})\b/g, (_, y) => assegna(y + "-01-01", y + "-12-31"));
  if (dal && al && dal > al) errore("La data iniziale deve precedere quella finale.");
  return { t, dal, al };
}

function cercaNome(t: string, scelte: Opzione[], campo: string) {
  const parole = pulisci(t)
    .split(" ")
    .filter(
      (p) =>
        p.length > 2 &&
        !/^(del|della|assicurazioni|spa|srl|con|per|non|che|una|dei|gli|solo|ramo|polizze|produttore|compagnia|tutte|fatto|ieri|oggi|mese|anno|questo|questa|attive|rinnovi)$/.test(
          p,
        ),
    );
  const trovati = scelte
    .map((o) => {
      const nome = pulisci(o.nome);
      const parti = nome.split(" ").filter((p) => parole.includes(p));
      const esatto = nome && (" " + pulisci(t) + " ").includes(" " + nome + " ");
      return { o, parti, score: esatto ? 100 + nome.length : parti.length };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score);
  if (!trovati.length) return;
  if (
    campo === "ramo" &&
    trovati[0].score < 100 &&
    trovati[0].parti.length === 1 &&
    ["auto", "rc"].includes(trovati[0].parti[0])
  )
    errore("Specifica il ramo, ad esempio RC Auto.");
  const primo = trovati[0];
  if (trovati[1]?.score === primo.score)
    errore("Più corrispondenze per " + campo + ". Specifica il nome completo o scegli dal filtro.");
  return { id: primo.o.id, parole: primo.score > 100 ? pulisci(primo.o.nome).split(" ") : primo.parti };
}

const ignorate = new Set(
  `
quante quanto quanti sono ci sia totale somma conta contami mostrami mostra mostri dammi dimmi
elenca elencami elenco trova trovami cerca vedi fammi vedere vorrei sapere puoi voglio risultano risulta
valore numero euro importo rinnovi rinnovo compagnia produttore ramo agenzia cliente i nei a ad
da di il al alla lo la le li con del della dell dello dei
degli nel nello nella nelle negli dal dalla delle sul sulle tra fra e o
anche che in per entro fino l d ho ha hai hanno abbiamo mi si
stato state stati fatto fatti fatta venduto prodotto stipulato un una tutti mie solo soltanto
precedenti invece limita filtra dati
`
    .trim()
    .split(/\s+/),
);

export function interpreta(domanda: string, oggi: string, catalogo: Catalogo, correnti: URLSearchParams) {
  let t = normalizza(domanda)
    .replace(/[?!;:'’"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^(?:azzera|rimuovi|cancella) (?:tutti )?(?:i )?filtri$/.test(t)) return new URLSearchParams({ stato: "0" });
  if (!t || t.length > 300) errore("Scrivi una domanda sulle polizze.");
  if (
    /\b(non|senza|escludi|escluse|tranne|eccetto|cancella|elimina|modifica|aggiorna|incassi|incassato|pagate|insoluti|provvigioni)\b/.test(
      t,
    )
  )
    errore(
      "Posso cercare polizze per data, stato, ramo, compagnia, produttore, tipo e premio lordo. Prova a indicare cosa includere.",
    );
  const continua =
    /^(?:e |invece |solo |soltanto |anche |di quest|tra quest|fra quest|limita |filtra |delle precedenti)|\b(?:di queste|tra queste|fra queste|tra quelle|di quelle)\b/.test(
      t,
    );
  const p = continua ? new URLSearchParams(correnti) : new URLSearchParams({ stato: "0" });
  p.delete("pagina");
  let riconosciuto = false;
  function set(k: string, v: string) {
    riconosciuto = true;
    if (v) p.set(k, v);
    else p.delete(k);
  }
  const valore = (s: string) => {
    const n = Number(s.replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || n > 9999999999.99 || Math.abs(n * 100 - Math.round(n * 100)) > 0.00001)
      errore("Controlla il premio indicato.");
    return Math.round(n * 100);
  };
  t = t
    .replace(/\b(?:tra|fra|da)\s+([\d.,]+)\s*(?:euro|€)?\s+(?:e|a)\s+([\d.,]+)\s*(?:euro|€)/g, (_, x, y) => {
      set("min", String(valore(x) / 100));
      set("max", String(valore(y) / 100));
      return " ";
    })
    .replace(
      /(superior[ei] a|maggior[ei] di|piu di|sopra|oltre|almeno|da un minimo di|inferior[ei] a|minor[ei] di|meno di|sotto|al massimo|fino a|>=|<=|>|<|=)\s*(?:€\s*)?(\d[\d.,]*\d|\d)(?![\d/.-])\s*(?:euro|€)?/g,
      (_, op, imp) => {
        const cent = valore(imp);
        if (op === "=") {
          set("min", String(cent / 100));
          set("max", String(cent / 100));
        } else if (/inferior|minor|meno|sotto|massimo|fino|</.test(op))
          set("max", String((cent - (/massimo|fino|=/.test(op) ? 0 : 1)) / 100));
        else set("min", String((cent + (/almeno|minimo|=/.test(op) ? 0 : 1)) / 100));
        return " ";
      },
    );
  // Normalizza termini ricorrenti prima di interpretare i periodi.
  t = t.replace(/\b[a-z]{4,}\b/g, (w) => {
    const k = classifica(w, 0.65);
    return ["ieri", "oggi", "domani", "rinnovi", "polizze"].includes(k) ? k : w;
  });
  const date = periodo(t, oggi);
  t = date.t.replace(/\br\.?\s*c\.?\s*a\.?(?=\s|$)/g, "rc auto").replace(/\brcauto\b/g, "rc auto");
  if (/\bdirett[oea] (?:di )?agenzia\b/.test(t)) {
    set("produttore", "diretto");
    t = t.replace(/\bdirett[oea] (?:di )?agenzia\b/, " ");
  }
  for (const k of ["ramo", "compagnia", "produttore"] as const) {
    const trovato = cercaNome(t, catalogo[k], k);
    if (!trovato) continue;
    set(k, trovato.id);
    for (const w of trovato.parole) t = t.replace(new RegExp("\\b" + w + "\\b"), " ");
  }
  const tipi = [/\bnuov[aei]\b/, /\b(?:rinnov[io]|rinnovat[ae])\b/].map((x) => x.test(t));
  if (tipi[0] && tipi[1]) set("tipo", "");
  else if (tipi.some(Boolean)) set("tipo", tipi[0] ? "nuova" : "rinnovo");
  const stati = Object.keys(statiPolizza).filter((k) => new RegExp("\\b" + k.slice(0, -1) + "[ae]\\b").test(t));
  if (stati.length > 1) errore("Indica un solo stato alla volta.");
  if (stati.length) set("stato", String(Object.keys(statiPolizza).indexOf(stati[0]) + 2));
  if (/\bin scadenza\b/.test(t) && !stati.length) set("stato", date.dal || date.al ? "2" : "1");
  const parole = pulisci(t).split(" ");
  const intenti = new Set<string>();
  const residuo: string[] = [];
  for (const w of parole) {
    const intento = classifica(w);
    if (intento in campi) {
      intenti.add(intento);
      continue;
    }
    if (
      ignorate.has(w) ||
      /^(?:qual[ei]|premi[oi]|lord[oi]|polizz[ae]|contratt[io]|rinnovat[ae]|nuov[aei]|tip[oi]|tutt[ae]|quest[aeoi]|quell[ae]|attiv[ae]|sospes[ae]|annullat[ae]|sostituit[ae])$/.test(
        w,
      )
    )
      continue;
    if (w) residuo.push(w);
  }
  if (residuo.length) errore("Non riconosco «" + residuo.join(" ") + "». Prova con il nome esatto o usa i filtri manuali.");
  if (intenti.size > 1) errore("Scegli una sola data tra inserimento, decorrenza e scadenza.");
  if (date.dal || date.al) {
    set("data", [...intenti][0] || (continua ? p.get("data") : "") || "inserimento");
    set("dal", date.dal);
    set("al", date.al);
  } else if (continua && intenti.size && p.has("dal")) set("data", [...intenti][0]);
  if (/\b(?:compagnia|produttore|ramo)\b/.test(t) && !["compagnia", "produttore", "ramo"].some((k) => p.has(k)))
    errore("Specifica il nome di una compagnia, un produttore o un ramo.");
  if (!riconosciuto && !/\b(?:polizze|contratti|tutte|totale|quante)\b/.test(t))
    errore("Prova con «Quante polizze ho fatto ieri?» o «Rinnovi superiori a 500 euro».");
  if (p.has("min") && p.has("max") && Number(p.get("min")) > Number(p.get("max")))
    errore("Il premio minimo supera il massimo. Azzera i filtri o cambia soglia.");
  return p;
}
