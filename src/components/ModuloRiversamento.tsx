import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { euro, data } from "@/lib/formato";
import { centesimi, giornoRoma } from "@/lib/cassa";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Movimento } from "@/lib/estratti";

export type ParametriRimessa = { compagnia: string; originale?: Movimento };
type Compagnia = { id: string; ragione_sociale: string };
export default function ModuloRiversamento({
  iniziale,
  compagnie,
  chiudi,
  completato,
}: {
  iniziale: ParametriRimessa;
  compagnie: Compagnia[];
  chiudi: () => void;
  completato: (id: string, giorno: string) => void;
}) {
  const qc = useQueryClient();
  const orig = iniziale.originale;
  const [id, setId] = useState(iniziale.compagnia);
  const [dataOp, setDataOp] = useState(giornoRoma);
  const [importo, setImporto] = useState("");
  const [rif, setRif] = useState(orig?.riferimento ?? "");
  const [nota, setNota] = useState("");
  const [errore, setErrore] = useState("");
  const [invio, setInvio] = useState(false);
  const compagnia = compagnie.find((x) => x.id === id);
  const cifra = orig ? Number(orig.importo) : centesimi(importo) / 100;
  const valido =
    !!compagnia &&
    dataOp &&
    dataOp <= giornoRoma() &&
    cifra > 0 &&
    !!rif.trim() &&
    (!orig || (!!nota.trim() && dataOp >= orig.giorno));
  async function conferma() {
    if (invio || !valido) return;
    const azione = orig ? "Registrare lo storno integrale" : "Annotare il riversamento già eseguito";
    if (!window.confirm(azione + " di " + euro(cifra) + " per " + compagnia!.ragione_sociale + " del " + data(dataOp) + "?"))
      return;
    setErrore("");
    setInvio(true);
    try {
      const { error } = await supabase.from("riversamenti").insert({
        compagnia_id: id,
        giorno: dataOp,
        nota: nota.trim(),
        ...(orig ? { storno_di: orig.movimento } : { importo: cifra, riferimento: rif.trim() }),
      });
      if (error) {
        setErrore(
          error.code === "23505"
            ? orig
              ? "Questo riversamento risulta già stornato."
              : "Riferimento già registrato per la compagnia. Controlla lo storico."
            : "Registrazione non confermata. Controlla il registro prima di riprovare.",
        );
        return;
      }
      await qc.invalidateQueries({ queryKey: ["estratto-conto"] });
      toast.success(orig ? "Storno registrato" : "Riversamento registrato");
      completato(id, dataOp);
    } catch {
      setErrore("Controlla la connessione e verifica lo storico prima di riprovare.");
    } finally {
      setInvio(false);
    }
  }
  return (
    <Sheet open onOpenChange={(v) => !v && !invio && chiudi()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetTitle>{orig ? "Storna registrazione" : "Registra riversamento"}</SheetTitle>
        <SheetDescription>
          {orig
            ? "La registrazione originale resterà visibile insieme alla rettifica."
            : "Registra un riversamento già effettuato alla compagnia."}{" "}
          Questa operazione non dispone bonifici e non modifica la cassa.
        </SheetDescription>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void conferma();
          }}
        >
          <fieldset disabled={invio} className="mt-6 grid min-w-0 gap-4 text-sm">
            <label className="grid gap-1">
              Compagnia
              <select
                className="h-10 min-w-0 rounded-lg border bg-card px-3"
                required
                disabled={!!orig}
                value={id}
                onChange={(e) => setId(e.target.value)}
              >
                <option value="">Scegli una compagnia</option>
                {compagnie.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.ragione_sociale}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {orig ? "Data dello storno" : "Data del riversamento"}
              <Input
                type="date"
                min={orig?.giorno}
                max={giornoRoma()}
                required
                value={dataOp}
                onChange={(e) => setDataOp(e.target.value)}
              />
            </label>
            {orig ? (
              <p className="rounded-lg border bg-muted p-3">
                {data(orig.giorno)} · {rif}
                <br />
                Da stornare <b>{euro(orig.importo)}</b>
              </p>
            ) : (
              <>
                <label>
                  Importo in euro
                  <Input
                    required
                    inputMode="decimal"
                    placeholder="0,00"
                    value={importo}
                    onChange={(e) => setImporto(e.target.value)}
                  />
                </label>
                {importo && !(cifra > 0) && (
                  <p role="alert" className="text-destructive">
                    Usa un importo positivo senza separatori delle migliaia e con al massimo due decimali.
                  </p>
                )}
                <label>
                  Riferimento univoco
                  <Input
                    required
                    maxLength={120}
                    placeholder="CRO, TRN o numero distinta"
                    value={rif}
                    onChange={(e) => setRif(e.target.value)}
                  />
                </label>
              </>
            )}
            <label>
              {orig ? "Motivo dello storno" : "Nota interna (facoltativa)"}
              <textarea
                className="mt-1 w-full rounded-lg border bg-card p-3"
                rows={3}
                maxLength={500}
                required={!!orig}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
            </label>
            {errore && (
              <p role="alert" className="text-destructive">
                {errore}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={!valido || invio}>
                {invio ? "Salvataggio…" : orig ? "Conferma storno" : "Registra riversamento"}
              </Button>
              <Button type="button" variant="outline" onClick={chiudi}>
                Annulla
              </Button>
            </div>
          </fieldset>
        </form>
      </SheetContent>
    </Sheet>
  );
}
