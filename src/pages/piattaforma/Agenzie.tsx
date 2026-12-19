import Paginazione from "@/components/Paginazione";
import { useSearchParams } from "react-router-dom";
import { usePagina } from "@/lib/usePagina";
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Loader2, LogIn, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { iniziali, type Agenzia } from "@/lib/types";
import { chiamaUtenti, type Invito } from "@/lib/inviti";
import EsitoInvito from "@/components/EsitoInvito";
import Campo from "@/components/Campo";
import PageHeader from "@/components/layout/PageHeader";
import StatoPill from "@/components/StatoPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

type Bozza = {
  id?: string;
  nome: string;
  partita_iva: string;
  email: string;
  attiva: boolean;
  admin_email: string;
  admin_nome: string;
};
const vuota: Bozza = { nome: "", partita_iva: "", email: "", attiva: true, admin_email: "", admin_nome: "" };
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

// Stesse regole ripetute nella funzione server, che resta l'autorità.
function valida(b: Bozza) {
  if (!b.nome.trim()) return "Inserisci il nome dell'agenzia.";
  if (b.partita_iva && !/^\d{11}$/.test(b.partita_iva.trim())) return "La partita IVA deve avere 11 cifre.";
  if (b.email && !emailOk(b.email)) return "L'email dell'agenzia non è valida.";
  if (!b.id && !emailOk(b.admin_email)) return "Inserisci un'email valida per il primo admin.";
  if (b.id && b.admin_email.trim() && !emailOk(b.admin_email)) return "L'email del nuovo admin non è valida.";
  return null;
}

export default function Agenzie() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const cerca = params.get("q") ?? "";
  function setCerca(v: string) {
    setParams(v ? { q: v } : {}, { replace: true });
  }
  const [bozza, setBozza] = useState<Bozza | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [invito, setInvito] = useState<Invito | null>(null);
  const { entraIn } = useAuth();
  const [entrando, setEntrando] = useState<string | null>(null);

  async function entra(a: Agenzia) {
    setEntrando(a.id);
    const errore = await entraIn(a.id);
    if (errore) {
      toast.error(errore);
      setEntrando(null);
    }
  }

  const pag = usePagina<Agenzia>({ tabella: "agenzie", ordine: "nome", colonne: [], filtri: [] }, null);
  const filtrate = pag.righe ?? [];
  const isLoading = pag.attesa,
    error = pag.errore;
  const salva = useMutation({
    mutationFn: async (b: Bozza): Promise<Invito | null> => {
      if (!b.id) {
        // Nuova agenzia + primo admin: serve la funzione server (crea l'account di accesso).
        const r = await chiamaUtenti<{ invito: Invito }>({
          azione: "crea_agenzia",
          nome: b.nome,
          partita_iva: b.partita_iva,
          email: b.email,
          admin_email: b.admin_email,
          admin_nome: b.admin_nome,
        });
        return r.invito;
      }
      const { error } = await supabase
        .from("agenzie")
        .update({
          nome: b.nome.trim(),
          partita_iva: b.partita_iva.trim() || null,
          email: b.email.trim() || null,
          attiva: b.attiva,
        })
        .eq("id", b.id);
      if (error) throw new Error("Salvataggio non riuscito. Controlla la connessione e riprova.");
      if (!b.admin_email.trim()) return null;
      const r = await chiamaUtenti<{ invito: Invito }>({
        azione: "invita_utente",
        agenzia_id: b.id,
        ruolo: "admin_agenzia",
        email: b.admin_email,
        nome: b.admin_nome,
      });
      return r.invito;
    },
    onSuccess: (inv, b) => {
      qc.invalidateQueries({ queryKey: ["agenzie"] });
      toast.success(b.id ? "Agenzia aggiornata" : "Agenzia creata");
      if (inv) setInvito(inv);
      else setBozza(null);
    },
    onError: (e) => setErrore(e instanceof Error ? e.message : "Salvataggio non riuscito."),
  });

  function apri(a?: Agenzia) {
    setErrore(null);
    setInvito(null);
    setBozza(
      a
        ? { ...vuota, id: a.id, nome: a.nome, partita_iva: a.partita_iva ?? "", email: a.email ?? "", attiva: a.attiva }
        : vuota,
    );
  }

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!bozza) return;
    const msg = valida(bozza);
    setErrore(msg);
    if (!msg) salva.mutate(bozza);
  }

  return (
    <>
      <PageHeader titolo="Agenzie">
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Cerca agenzia</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Cerca agenzia…"
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
            className="pl-10"
          />
        </label>
        <Button className="h-10 px-5" onClick={() => apri()}>
          <Plus /> Nuova agenzia
        </Button>
      </PageHeader>

      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Caricamento agenzie…
        </p>
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          Impossibile caricare le agenzie. Ricarica la pagina; se il problema resta, controlla che lo schema gestiquot sia
          esposto nelle API.
        </p>
      ) : filtrate.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-10 text-center">
          <p className="font-medium">{cerca ? "Nessuna agenzia trovata" : "Nessuna agenzia ancora"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {cerca ? "Prova con un altro nome, partita IVA o email." : "Crea la prima con «Nuova agenzia»."}
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtrate.map((a) => (
            <li
              key={a.id}
              className="flex items-stretch overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/40"
            >
              <button
                onClick={() => apri(a)}
                className="flex min-w-0 flex-1 items-center gap-4 px-4 py-4 text-left focus-visible:bg-muted/60 focus-visible:outline-none"
              >
                <span
                  aria-hidden
                  className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg border bg-muted text-[13px] font-semibold text-muted-foreground"
                >
                  {iniziali(a.nome)}
                </span>
                <span className={`min-w-0 flex-1 ${a.attiva ? "" : "opacity-60"}`}>
                  <span className="block truncate text-[15px] font-semibold">{a.nome}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
                    {a.partita_iva && <span className="font-mono">{a.partita_iva}</span>}
                    {a.partita_iva && a.email && " · "}
                    {a.email}
                  </span>
                  {!a.attiva && (
                    <span className="mt-1.5 block">
                      <StatoPill tono="problema">Disattivata</StatoPill>
                    </span>
                  )}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
              {a.attiva && (
                <button
                  onClick={() => entra(a)}
                  disabled={!!entrando}
                  aria-label={`Entra come ${a.nome}`}
                  className="flex w-[72px] shrink-0 flex-col items-center justify-center gap-1 border-l text-[12px] font-medium text-primary hover:bg-primary/5 focus-visible:bg-primary/10 focus-visible:outline-none disabled:opacity-60"
                >
                  {entrando === a.id ? (
                    <Loader2 className="h-[18px] w-[18px] animate-spin" />
                  ) : (
                    <LogIn className="h-[18px] w-[18px]" strokeWidth={1.5} />
                  )}
                  Entra
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!error && !isLoading && <Paginazione {...pag} />}

      <Sheet open={!!bozza} onOpenChange={(o) => !o && setBozza(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetTitle className="text-xl font-bold">{bozza?.id ? bozza.nome || "Agenzia" : "Nuova agenzia"}</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            {invito
              ? "Ultimo passo: inoltra il link di attivazione all'admin."
              : bozza?.id
                ? "Dati dell'agenzia e stato di accesso."
                : "L'agenzia nasce attiva, con il suo primo admin."}
          </SheetDescription>

          {invito && (
            <div className="mt-6 space-y-4">
              <EsitoInvito invito={invito} />
              <Button variant="outline" className="h-10" onClick={() => setBozza(null)}>
                Chiudi
              </Button>
            </div>
          )}

          {bozza && !invito && (
            <form onSubmit={invia} className="mt-6 space-y-5" noValidate>
              <Campo id="nome" label="Nome agenzia">
                <Input
                  id="nome"
                  value={bozza.nome}
                  onChange={(e) => setBozza({ ...bozza, nome: e.target.value })}
                  autoFocus
                />
              </Campo>
              <Campo id="piva" label="Partita IVA">
                <Input
                  id="piva"
                  inputMode="numeric"
                  maxLength={11}
                  className="font-mono"
                  value={bozza.partita_iva}
                  onChange={(e) => setBozza({ ...bozza, partita_iva: e.target.value.replace(/\D/g, "") })}
                />
              </Campo>
              <Campo id="email" label="Email">
                <Input
                  id="email"
                  type="email"
                  value={bozza.email}
                  onChange={(e) => setBozza({ ...bozza, email: e.target.value })}
                />
              </Campo>

              <fieldset className="space-y-5 border-t pt-5">
                <legend className="float-left mb-1 w-full text-[15px] font-semibold">
                  {bozza.id ? "Aggiungi un admin" : "Primo admin"}
                </legend>
                {bozza.id && (
                  <p className="clear-both text-[13px] text-muted-foreground">
                    Facoltativo. Compila l'email e salva: riceverai il link di attivazione da inoltrare.
                  </p>
                )}
                <Campo id="admin-email" label="Email">
                  <Input
                    id="admin-email"
                    type="email"
                    autoComplete="off"
                    value={bozza.admin_email}
                    onChange={(e) => setBozza({ ...bozza, admin_email: e.target.value })}
                  />
                </Campo>
                <Campo id="admin-nome" label="Nome e cognome">
                  <Input
                    id="admin-nome"
                    value={bozza.admin_nome}
                    onChange={(e) => setBozza({ ...bozza, admin_nome: e.target.value })}
                  />
                </Campo>
              </fieldset>

              {bozza.id && (
                <div className="rounded-lg border bg-muted/60 p-4">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
                      checked={bozza.attiva}
                      onChange={(e) => setBozza({ ...bozza, attiva: e.target.checked })}
                    />
                    <span>
                      <span className="block text-sm font-medium">Agenzia attiva</span>
                      <span className="block text-[13px] text-muted-foreground">
                        Se la disattivi nessun suo utente può più accedere, anche con una sessione già aperta. I dati restano
                        intatti e basta riattivarla.
                      </span>
                    </span>
                  </label>
                </div>
              )}

              {errore && (
                <p role="alert" className="text-sm text-destructive">
                  {errore}
                </p>
              )}
              <div className="flex gap-3 pt-2">
                <Button type="submit" className="h-10 px-5" disabled={salva.isPending}>
                  {salva.isPending && <Loader2 className="animate-spin" />}
                  {bozza.id ? "Salva modifiche" : "Crea agenzia"}
                </Button>
                <Button type="button" variant="outline" className="h-10" onClick={() => setBozza(null)}>
                  Annulla
                </Button>
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
