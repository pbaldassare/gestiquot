import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Sparkles, ArrowRight, RotateCcw } from "lucide-react";
import { useTabella } from "@/lib/useTabella";
import { useAuth } from "@/hooks/useAuth";
import { giornoRoma } from "@/lib/cassa";
import { campi, interpreta, type Filtri, type Opzione, type Catalogo } from "@/lib/domandePolizze";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const stile = "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-2 text-sm font-normal";
const esempi = [
  "Quante polizze ho fatto ieri?",
  "RCA di questo mese",
  "In scadenza la prossima settimana",
  "Solo i rinnovi",
];
export default function FiltriPolizze({ filtri }: { filtri: Filtri }) {
  const { profilo } = useAuth();
  const [params, setParams] = useSearchParams();
  const [domanda, setDomanda] = useState("");
  const [errore, setErrore] = useState("");
  const co = useTabella<{ id: string; ragione_sociale: string }>("compagnie", "id,ragione_sociale", {
    colonna: "ragione_sociale",
  });
  const pr = useTabella<Opzione>("produttori", "id,nome", { colonna: "nome" });
  const ra = useTabella<{ id: number; nome: string }>("rami", "id,nome", { colonna: "nome" });
  const catalogo: Catalogo = {
    compagnia: co.data?.map((x) => ({ id: x.id, nome: x.ragione_sociale })) ?? [],
    ramo: ra.data?.map((x) => ({ id: String(x.id), nome: x.nome })) ?? [],
    produttore: pr.data ?? [],
  };
  const attesa = pr.isLoading || co.isLoading || ra.isLoading;
  const manca = pr.error || co.error || ra.error;
  function chiedi(testo: string) {
    try {
      const p = interpreta(testo, giornoRoma(), catalogo, params);
      setParams(p);
      setDomanda("");
      setErrore("");
    } catch (e) {
      setErrore((e as Error).message);
    }
  }
  function cambia(k: keyof Filtri, v: string) {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if ((k === "dal" || k === "al") && !p.has("stato")) p.set("stato", "0");
    p.delete("pagina");
    setErrore("");
    setParams(p, { replace: true });
  }
  function elenco(k: keyof Filtri, nome: string, opzioni: Opzione[], tutti: string) {
    return (
      <label className="grid min-w-0 gap-1">
        {nome}
        <select className={stile} value={filtri[k] ?? ""} onChange={(e) => cambia(k, e.target.value)}>
          <option value="">{tutti}</option>
          {opzioni.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nome}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <section aria-label="Ricerca polizze" className="mb-5 overflow-hidden rounded-xl border bg-card">
      <div className="border-b bg-primary/[0.04] p-4">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            chiedi(domanda);
          }}
        >
          <label className="relative min-w-0 flex-1">
            <Sparkles aria-hidden className="absolute left-3 top-3 size-4 text-primary" />
            <Input
              className="bg-card pl-9"
              aria-label="Chiedi all’IA"
              value={domanda}
              maxLength={300}
              placeholder="Quante polizze ho fatto ieri?"
              onChange={(e) => {
                setErrore("");
                setDomanda(e.target.value);
              }}
            />
          </label>
          <Button disabled={attesa || !domanda.trim()}>
            Chiedi all’IA <ArrowRight className="hidden sm:block" />
          </Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {esempi.map((x) => (
            <button
              key={x}
              className="text-left text-xs font-medium text-primary hover:underline"
              disabled={attesa}
              onClick={() => chiedi(x)}
            >
              {x}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          «Ho fatto» usa la data di inserimento{" "}
          {profilo?.ruolo === "produttore" ? "delle polizze a te assegnate" : "delle polizze dell’agenzia"}. Inizia con «Di
          queste» per affinare la ricerca.
        </p>
        {errore && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {errore} I filtri restano invariati.
          </p>
        )}
        {manca && <p role="alert">Anagrafiche non disponibili. Ricarica la pagina per cercare per nome.</p>}
      </div>
      <div className="grid grid-cols-2 items-end gap-3 p-4 text-xs font-medium md:grid-cols-3 xl:grid-cols-5">
        <label className="grid min-w-0 gap-1">
          Tipo data
          <select className={stile} value={filtri.data || "inserimento"} onChange={(e) => cambia("data", e.target.value)}>
            {Object.entries(campi).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {(["dal", "al"] as const).map((k) => (
          <label key={k} className="grid min-w-0 gap-1">
            {k === "dal" ? "Dal" : "Al"}
            <Input
              type="date"
              min="1900-01-01"
              max="9999-12-31"
              className="min-w-0 font-normal"
              value={filtri[k] ?? ""}
              onChange={(e) => cambia(k, e.target.value)}
            />
          </label>
        ))}
        {elenco("compagnia", "Compagnia", catalogo.compagnia, "Tutte")}
        {elenco("ramo", "Ramo", catalogo.ramo, "Tutti")}
        {profilo?.ruolo !== "produttore" &&
          elenco("produttore", "Produttore", [{ id: "diretto", nome: "Diretto agenzia" }, ...catalogo.produttore], "Tutti")}
        {elenco(
          "tipo",
          "Tipo polizza",
          [
            { id: "nuova", nome: "Nuova" },
            { id: "rinnovo", nome: "Rinnovo" },
          ],
          "Tutte",
        )}
        {(["min", "max"] as const).map((k) => (
          <label key={k} className="grid min-w-0 gap-1">
            {k === "min" ? "Premio min. (€)" : "Premio max. (€)"}
            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="0,00"
              className="min-w-0 font-normal"
              value={filtri[k] ?? ""}
              onChange={(e) => cambia(k, e.target.value)}
            />
          </label>
        ))}
        <Button
          variant="outline"
          onClick={() => {
            setParams({ stato: "0" });
            setErrore("");
            setDomanda("");
          }}
        >
          <RotateCcw />
          Azzera filtri
        </Button>
      </div>
    </section>
  );
}
