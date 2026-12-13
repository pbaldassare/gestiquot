import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import Campo from "@/components/Campo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CAMPI, chiavi, estrai, indovinaMappa, leggiFile, mappaValida, rigaIntestazione, type Campo as CampoFile, type Cella, type Mappa } from "@/lib/estratto";
import { data, euro } from "@/lib/formato";
import { useTabella } from "@/lib/useTabella";

interface Conto {
  id: string;
  nome: string;
  attivo: boolean;
  predefinito: boolean;
}

const etichette: Record<CampoFile, string> = {
  data: "Data operazione",
  valuta: "Data valuta",
  importo: "Importo (con il segno)",
  entrate: "Entrate (avere)",
  uscite: "Uscite (dare)",
  ordinante: "Ordinante",
  causale: "Causale",
};
const select = "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
// shortcut: l'abbinamento delle colonne è ricordato nel browser, per conto; se serve condiviso tra colleghi va salvato sul conto
const conta = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`;
const chiaveMappa = (conto: string) => `gq-estratto-${conto}`;

/** Pannello per caricare un estratto conto (CSV o Excel) su un conto corrente. */
export default function CaricaEstratto({ aperto, onChiudi }: { aperto: boolean; onChiudi: () => void }) {
  const qc = useQueryClient();
  const conti = useTabella<Conto>("conti_correnti", "id, nome, attivo, predefinito", { colonna: "nome" });
  const attivi = conti.data?.filter((c) => c.attivo) ?? [];
  const [scelto, setScelto] = useState("");
  const conto = scelto || (attivi.find((c) => c.predefinito) ?? attivi[0])?.id || "";
  const [file, setFile] = useState<{ nome: string; righe: Cella[][]; intestazione: number } | null>(null);
  const [mappa, setMappa] = useState<Mappa | null>(null);
  const [soloAccrediti, setSoloAccrediti] = useState(true);
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  const esito = useMemo(() => (file && mappa && mappaValida(mappa) ? estrai(file.righe, file.intestazione, mappa, soloAccrediti) : null), [file, mappa, soloAccrediti]);
  const colonne = file?.righe[file.intestazione]?.map((x, i) => String(x ?? "").trim() || `Colonna ${i + 1}`) ?? [];

  function chiudi() {
    setFile(null);
    setMappa(null);
    setErrore(null);
    onChiudi();
  }

  async function scegliFile(f: File | undefined) {
    setErrore(null);
    setFile(null);
    if (!f) return;
    try {
      const righe = await leggiFile(f);
      const intestazione = rigaIntestazione(righe);
      if (righe.length <= intestazione + 1) throw new Error("Il file non contiene movimenti.");
      const salvata = JSON.parse(localStorage.getItem(chiaveMappa(conto)) ?? "null") as Mappa | null;
      const larghezza = righe[intestazione]!.length;
      // la mappa ricordata vale solo se il file ha ancora quelle colonne
      setMappa(salvata && mappaValida(salvata) && CAMPI.every((k) => salvata[k] < larghezza) ? salvata : indovinaMappa(righe[intestazione]!));
      setFile({ nome: f.name, righe, intestazione });
    } catch (e) {
      setErrore(e instanceof Error ? e.message : "Impossibile leggere il file.");
    }
  }

  async function carica() {
    if (!esito || !mappa) return;
    setInvio(true);
    setErrore(null);
    try {
      const k = chiavi(conto, esito.movimenti);
      const righe = esito.movimenti.map((m, i) => ({ ...m, conto_id: conto, stato: "importato", external_id: k[i] }));
      let nuovi = 0;
      for (let i = 0; i < righe.length; i += 500) {
        // i movimenti già presenti (stessa chiave) vengono ignorati dal database
        const { data: fatti, error } = await supabase
          .from("movimenti_bancari")
          .upsert(righe.slice(i, i + 500), { onConflict: "agenzia_id,external_id", ignoreDuplicates: true })
          .select("id");
        if (error) throw error;
        nuovi += fatti.length;
      }
      localStorage.setItem(chiaveMappa(conto), JSON.stringify(mappa));
      await qc.invalidateQueries({ queryKey: ["movimenti_bancari"] });
      const doppi = righe.length - nuovi;
      toast.success(`${conta(nuovi, "movimento caricato", "movimenti caricati")}${doppi ? `, ${doppi} già presenti` : ""}`);
      chiudi();
    } catch {
      setErrore("Caricamento non riuscito. Nessun movimento di questo gruppo è stato salvato: riprova.");
    } finally {
      setInvio(false);
    }
  }

  return (
    <Sheet open={aperto} onOpenChange={(o) => !o && chiudi()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="text-xl font-bold">Carica estratto conto</SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">
          File CSV o Excel (.xlsx) scaricato dalla banca. I movimenti già caricati non vengono duplicati.
        </SheetDescription>

        {conti.data && attivi.length === 0 ? (
          <p className="mt-6 text-sm">
            Prima serve un conto corrente attivo:{" "}
            <Link to="/impostazioni?scheda=conti" className="font-medium text-primary underline-offset-4 hover:underline">
              aggiungilo in Impostazioni
            </Link>
            .
          </p>
        ) : (
          <div className="mt-6 space-y-5">
            <Campo id="ce-conto" label="Conto corrente">
              <select id="ce-conto" className={select} value={conto} onChange={(e) => setScelto(e.target.value)}>
                {attivi.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="ce-file" label="File">
              <input
                id="ce-file"
                type="file"
                accept=".csv,.txt,.xlsx,.xls"
                onChange={(e) => scegliFile(e.target.files?.[0])}
                className="block w-full text-sm file:mr-3 file:h-10 file:cursor-pointer file:rounded-lg file:border file:border-input file:bg-card file:px-4 file:text-sm file:font-medium"
              />
            </Campo>

            {file && mappa && (
              <>
                <fieldset className="rounded-lg border p-4">
                  <legend className="eyebrow px-1">Colonne del file</legend>
                  <p className="mb-3 text-[13px] text-muted-foreground">
                    Controlla a quale colonna corrisponde ogni dato. Serve la data, l'importo (oppure le entrate) e la causale o l'ordinante.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {CAMPI.map((k) => (
                      <label key={k} className="block text-[13px]">
                        <span className="mb-1 block font-medium">{etichette[k]}</span>
                        <select className={select} value={mappa[k]} onChange={(e) => setMappa({ ...mappa, [k]: Number(e.target.value) })}>
                          <option value={-1}>— non presente —</option>
                          {colonne.map((c, i) => (
                            <option key={i} value={i}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <label className="flex items-start gap-3 rounded-lg border bg-muted/60 p-4">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" checked={soloAccrediti} onChange={(e) => setSoloAccrediti(e.target.checked)} />
                  <span>
                    <span className="block text-sm font-medium">Carica solo gli accrediti</span>
                    <span className="block text-[13px] text-muted-foreground">Spese, addebiti e bonifici in uscita restano fuori: non sono incassi di premi.</span>
                  </span>
                </label>

                {esito ? (
                  <div aria-live="polite">
                    <p className="text-sm">
                      <span className="font-semibold">{conta(esito.movimenti.length, "movimento", "movimenti")}</span> da caricare
                      {esito.addebiti > 0 && `, ${conta(esito.addebiti, "addebito escluso", "addebiti esclusi")}`}
                      {esito.scartate > 0 && `, ${conta(esito.scartate, "riga senza data o importo ignorata", "righe senza data o importo ignorate")}`}.
                    </p>
                    {esito.movimenti.length > 0 && (
                      <ul className="mt-3 divide-y rounded-lg border text-[13px]">
                        {esito.movimenti.slice(0, 5).map((m, i) => (
                          <li key={i} className="flex gap-3 px-3 py-2">
                            <span className="shrink-0 tabular-nums">{data(m.data_operazione)}</span>
                            <span className="min-w-0 flex-1 truncate text-muted-foreground">{[m.ordinante, m.causale].filter(Boolean).join(" · ")}</span>
                            <span className="shrink-0 font-medium tabular-nums">{euro(m.importo)}</span>
                          </li>
                        ))}
                        {esito.movimenti.length > 5 && <li className="px-3 py-2 text-muted-foreground">e altri {esito.movimenti.length - 5}</li>}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Indica almeno la colonna della data, dell'importo e della causale.</p>
                )}
              </>
            )}

            {errore && (
              <p role="alert" className="text-sm text-destructive">
                {errore}
              </p>
            )}
            <div className="flex gap-3 pt-2">
              <Button className="h-10 px-5" disabled={invio || !esito?.movimenti.length} onClick={carica}>
                {invio && <Loader2 className="animate-spin" />}
                Carica {esito?.movimenti.length ? conta(esito.movimenti.length, "movimento", "movimenti") : ""}
              </Button>
              <Button variant="outline" className="h-10" onClick={chiudi}>
                Annulla
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
