import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import Campo from "@/components/Campo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

export type Valori = Record<string, string | boolean>;

export interface CampoModulo {
  k: string;
  label: string;
  tipo?: "text" | "email" | "tel" | "number" | "date" | "color" | "select" | "spunta";
  opzioni?: [valore: string, etichetta: string][];
  aiuto?: string;
  /** Campo visibile solo se la condizione sui valori correnti è vera. */
  mostra?: (v: Valori) => boolean;
}

interface Props {
  /** null = chiuso. Cambiando oggetto il modulo riparte da questi valori. */
  iniziale: Valori | null;
  /** Se chi chiama ricrea «iniziale» a ogni render: il modulo riparte solo quando cambia questa chiave. */
  chiave?: string | null;
  onChiudi: () => void;
  titolo: string;
  descrizione: string;
  campi: CampoModulo[];
  /** Salva; lancia un Error con il messaggio da mostrare se qualcosa non va. */
  salva: (v: Valori) => Promise<void>;
  fatto: string;
}

/** Pannello laterale con un modulo semplice: campi di testo, scelte e spunte. */
export default function ModuloLaterale({ iniziale, chiave, onChiudi, titolo, descrizione, campi, salva, fatto }: Props) {
  const [v, setV] = useState<Valori>({});
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  useEffect(() => {
    if (iniziale) {
      setV(iniziale);
      setErrore(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiave === undefined ? iniziale : chiave]);

  async function invia(e: FormEvent) {
    e.preventDefault();
    setInvio(true);
    setErrore(null);
    try {
      await salva(v);
      toast.success(fatto);
      onChiudi();
    } catch (err) {
      setErrore(err instanceof Error ? err.message : "Salvataggio non riuscito.");
    } finally {
      setInvio(false);
    }
  }

  return (
    <Sheet open={!!iniziale} onOpenChange={(o) => !o && onChiudi()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetTitle className="text-xl font-bold">{titolo}</SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">{descrizione}</SheetDescription>
        <form onSubmit={invia} noValidate className="mt-6 space-y-5">
          {campi
            .filter((c) => !c.mostra || c.mostra(v))
            .map((c) => {
              const id = `m-${c.k}`;
              if (c.tipo === "spunta")
                return (
                  <label key={c.k} className="flex items-start gap-3 rounded-lg border bg-muted/60 p-4">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
                      checked={!!v[c.k]}
                      onChange={(e) => setV({ ...v, [c.k]: e.target.checked })}
                    />
                    <span>
                      <span className="block text-sm font-medium">{c.label}</span>
                      {c.aiuto && <span className="block text-[13px] text-muted-foreground">{c.aiuto}</span>}
                    </span>
                  </label>
                );
              return (
                <Campo key={c.k} id={id} label={c.label} aiuto={c.aiuto}>
                  {c.tipo === "select" ? (
                    <select
                      id={id}
                      value={String(v[c.k] ?? "")}
                      onChange={(e) => setV({ ...v, [c.k]: e.target.value })}
                      className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {c.opzioni!.map(([val, et]) => (
                        <option key={val} value={val}>
                          {et}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      id={id}
                      type={c.tipo ?? "text"}
                      inputMode={c.tipo === "number" ? "decimal" : undefined}
                      step={c.tipo === "number" ? "any" : undefined}
                      className={c.tipo === "color" ? "h-10 w-20 p-1" : undefined}
                      value={String(v[c.k] ?? "")}
                      onChange={(e) => setV({ ...v, [c.k]: e.target.value })}
                    />
                  )}
                </Campo>
              );
            })}
          {errore && (
            <p role="alert" className="text-sm text-destructive">
              {errore}
            </p>
          )}
          <div className="flex gap-3 pt-2">
            <Button type="submit" className="h-10 px-5" disabled={invio}>
              {invio && <Loader2 className="animate-spin" />}
              Salva
            </Button>
            <Button type="button" variant="outline" className="h-10" onClick={onChiudi}>
              Annulla
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** Stringa ripulita, o null se vuota: per le colonne facoltative. */
export const oNull = (x: string | boolean | undefined) => (typeof x === "string" && x.trim() ? x.trim() : null);
