import Paginazione from "@/components/Paginazione";
import { intervallo } from "@/lib/paginazione";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { euro } from "@/lib/formato";
import { dataMovimento, sezioni, type Esito, type Movimento, type Tipo } from "@/lib/estratti";

const quando = new Intl.DateTimeFormat("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });
type Props = { r: Movimento; tipo: Tipo; chiudi: () => void };
export default function VerificaEstratto({ r, tipo, chiudi }: Props) {
  const qc = useQueryClient();
  const [nota, setNota] = useState("");
  const [esito, setEsito] = useState<Esito>(r.verifica === "Verificata" ? "Da verificare" : "In verifica");
  const [invio, setInvio] = useState(false);
  const [errore, setErrore] = useState("");
  const chiave = { tipo, soggetto: r.soggetto, sezione: r.sezione, quietanza_id: r.chiave };
  const [pagina, setPagina] = useState(1);
  const storico = useQuery({
    queryKey: ["storico-verifiche", chiave, pagina],
    gcTime: 0,
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("verifiche_estratto")
        .select("revisione,creato_il,operatore,esito,nota,avviso", { count: "exact" })
        .match(chiave)
        .order("revisione", { ascending: false })
        .range(...intervallo(pagina));
      if (error) throw error;
      return { righe: data, totale: count ?? 0 };
    },
  });
  const cambiato = storico.data && storico.data.totale !== r.revisione;
  const valido = !!nota.trim() && !!r.dati && !cambiato && storico.isSuccess && !invio;
  async function salva() {
    if (
      !valido ||
      !window.confirm(
        `Registrare «${esito}» per la polizza ${r.numero}, ${r.numero_rata == null ? "titolo Omnia" : "rata " + r.numero_rata}? La nota resterà nello storico interno.`,
      )
    )
      return;
    setInvio(true);
    setErrore("");
    try {
      const { error } = await supabase.from("verifiche_estratto").insert({
        ...chiave,
        revisione: r.revisione + 1,
        dati: r.dati,
        esito,
        nota: nota.trim(),
      });
      if (error) {
        if (error.code === "40001" || error.code === "23505") {
          setErrore("La voce è cambiata. Chiudi e riapri la verifica per consultare i dati aggiornati.");
          await qc.invalidateQueries({ queryKey: ["estratto-conto"] });
          return;
        }
        throw error;
      }
      toast.success("Verifica registrata");
      await qc.invalidateQueries({ queryKey: ["estratto-conto"] });
      chiudi();
    } catch {
      setErrore("Salvataggio non confermato. Controlla lo storico prima di riprovare.");
      void storico.refetch();
    } finally {
      setInvio(false);
    }
  }
  return (
    <Sheet open onOpenChange={(v) => !v && !invio && chiudi()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetTitle>Verifica movimento</SheetTitle>
        <SheetDescription>
          Le note restano interne all’ufficio. Gli importi e gli stati contabili restano invariati.
        </SheetDescription>
        <div className="my-4 grid gap-1 rounded-xl border bg-card p-4 text-sm">
          <b>{r.nome}</b>
          <span>
            Polizza {r.numero} · {r.numero_rata == null ? "Titolo Omnia" : "Rata " + r.numero_rata} · {dataMovimento(r)}
          </span>
          <span>{r.cliente}</span>
          <span>
            {sezioni[r.sezione]} · {euro(r.importo)} · {r.stato}
          </span>
          {r.riferimento && <span>{r.riferimento}</span>}
          {r.avviso && (
            <b className="text-amber-800">
              {r.avviso} · {r.verifica}
            </b>
          )}
          {r.cambiata && <span>I dati sono cambiati dopo l’ultima verifica. Controlla di nuovo la voce.</span>}
        </div>
        {cambiato && (
          <p role="alert">
            Storico aggiornato.{" "}
            <button
              className="text-primary underline"
              onClick={() => {
                void qc.invalidateQueries({ queryKey: ["estratto-conto"] });
                chiudi();
              }}
            >
              Torna all’elenco aggiornato
            </button>
          </p>
        )}
        {r.avviso && (
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              void salva();
            }}
          >
            <fieldset disabled={invio} className="grid min-w-0 gap-4 text-sm">
              <label className="grid gap-1">
                Esito
                <select
                  className="h-10 rounded-lg border bg-card px-3"
                  value={esito}
                  onChange={(e) => setEsito(e.target.value as Esito)}
                >
                  <option>In verifica</option>
                  <option>Verificata</option>
                  <option value="Da verificare">Riapri · Da verificare</option>
                </select>
              </label>
              <label className="grid gap-1">
                Nota interna obbligatoria
                <textarea
                  className="rounded-lg border bg-card p-3"
                  rows={3}
                  maxLength={500}
                  placeholder="Indica il riscontro o il documento da recuperare"
                  required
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
                <Button disabled={!valido}>{invio ? "Salvataggio…" : "Registra verifica"}</Button>
                <Button type="button" variant="outline" onClick={chiudi}>
                  Annulla
                </Button>
              </div>
            </fieldset>
          </form>
        )}
        <h3 className="mb-2 mt-6 font-semibold">Storico verifiche</h3>
        {storico.isLoading && <p role="status">Caricamento…</p>}
        {storico.isError && (
          <p role="alert">
            Storico non disponibile.{" "}
            <button className="text-primary underline" onClick={() => void storico.refetch()}>
              Riprova
            </button>
          </p>
        )}
        {storico.data?.totale === 0 && <p className="text-sm text-muted-foreground">Nessuna verifica registrata.</p>}
        {storico.data?.righe.map((v) => (
          <div className="border-t py-3 text-sm" key={v.revisione}>
            <b>{v.esito}</b> · {v.operatore}
            <p className="text-xs text-muted-foreground">
              {quando.format(new Date(v.creato_il))} · {v.avviso}
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words">{v.nota}</p>
          </div>
        ))}
        {storico.data && <Paginazione pagina={pagina} totale={storico.data.totale} vai={setPagina} />}
      </SheetContent>
    </Sheet>
  );
}
