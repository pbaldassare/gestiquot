import Paginazione, { useNumeroPagina } from "@/components/Paginazione";
import { intervallo } from "@/lib/paginazione";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { iniziali, nomeRuolo, type Ruolo, type Utente } from "@/lib/types";
import { chiamaUtenti, type Invito } from "@/lib/inviti";
import { useAuth } from "@/hooks/useAuth";
import PageHeader from "@/components/layout/PageHeader";
import StatoPill from "@/components/StatoPill";
import EsitoInvito from "@/components/EsitoInvito";
import ModuloLaterale, { type Valori } from "@/components/ModuloLaterale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

const ruoliInvitabili: Ruolo[] = ["ufficio", "produttore", "admin_agenzia"];

export default function Utenti() {
  const { profilo } = useAuth();
  const qc = useQueryClient();
  const [aperto, setAperto] = useState(false);
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [ruolo, setRuolo] = useState<Ruolo>("ufficio");
  const [errore, setErrore] = useState<string | null>(null);
  const [invito, setInvito] = useState<Invito | null>(null);
  const [nuovoLink, setNuovoLink] = useState(false); // il pannello mostra un link rigenerato, non un invito

  const invita = useMutation({
    mutationFn: () =>
      chiamaUtenti<{ invito: Invito }>({ azione: "invita_utente", agenzia_id: profilo!.agenzia_id, email, nome, ruolo }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["utenti"] });
      setInvito(r.invito);
    },
    onError: (e) => setErrore(e instanceof Error ? e.message : "Invito non riuscito."),
  });

  const [modifica, setModifica] = useState<(Valori & { id: string }) | null>(null);

  async function salvaUtente(v: Valori) {
    const r = await supabase
      .from("utenti")
      .update({ nome: String(v.nome).trim(), ruolo: v.ruolo, attivo: !!v.attivo })
      .eq("id", modifica!.id)
      .select("id");
    if (r.error || !r.data?.length) throw new Error("Salvataggio non riuscito. Riprova.");
    await qc.invalidateQueries({ queryKey: ["utenti"] });
  }

  const rigenera = useMutation({
    mutationFn: (id: string) => chiamaUtenti<{ invito: Invito }>({ azione: "nuovo_link", utente_id: id }),
    onSuccess: (r) => {
      setInvito(r.invito);
      setNuovoLink(true);
      setAperto(true);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Link non generato."),
  });

  function apri() {
    setNuovoLink(false);
    setEmail("");
    setNome("");
    setRuolo("ufficio");
    setErrore(null);
    setInvito(null);
    setAperto(true);
  }

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErrore("Inserisci un'email valida.");
    setErrore(null);
    invita.mutate();
  }

  // La RLS restituisce solo gli utenti della propria agenzia.
  const pag = useNumeroPagina();
  const {
    data: elenco,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["utenti", profilo?.agenzia_id, pag.pagina],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("utenti")
        .select("*", { count: "exact" })
        .eq("agenzia_id", profilo!.agenzia_id!)
        .order("nome")
        .order("id")
        .range(...intervallo(pag.pagina));
      if (error) throw error;
      return { righe: data as Utente[], totale: count ?? 0 };
    },
  });

  return (
    <>
      <PageHeader
        titolo="Utenti"
        sottotitolo={elenco ? `${elenco.totale} ${elenco.totale === 1 ? "utente" : "utenti"}` : undefined}
      >
        <Button className="h-10 px-5" onClick={apri}>
          <Plus /> Invita utente
        </Button>
      </PageHeader>

      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Caricamento utenti…
        </p>
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          Impossibile caricare gli utenti. Ricarica la pagina.
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="hidden bg-muted text-left md:table-header-group">
              <tr>
                <th scope="col" className="eyebrow px-6 py-3">
                  Nome
                </th>
                <th scope="col" className="eyebrow px-6 py-3">
                  Ruolo
                </th>
                <th scope="col" className="eyebrow px-6 py-3">
                  Stato
                </th>
                <th scope="col" className="eyebrow px-6 py-3 text-right">
                  Azioni
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {elenco!.righe.map((u) => (
                <tr key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 md:table-row md:p-0">
                  <td className="w-full md:w-auto md:px-6 md:py-4">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground"
                      >
                        {iniziali(u.nome || u.email)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{u.nome || "—"}</span>
                        <span className="block truncate text-[12px] text-muted-foreground">{u.email}</span>
                      </span>
                    </div>
                  </td>
                  <td className="md:px-6 md:py-4">
                    <StatoPill tono="info">{nomeRuolo[u.ruolo]}</StatoPill>
                    {u.email.toLowerCase().endsWith("@demo.gestiquot.test") && (
                      <StatoPill tono="neutro">Profilo di prova</StatoPill>
                    )}
                  </td>
                  <td className="md:px-6 md:py-4">
                    {u.attivo ? <StatoPill tono="ok">Attivo</StatoPill> : <StatoPill tono="neutro">Disattivato</StatoPill>}
                  </td>
                  <td className="ml-auto md:px-6 md:py-4 md:text-right">
                    {u.id !== profilo!.id && (
                      <span className="inline-flex flex-wrap justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9"
                          aria-label={`Modifica ${u.nome || u.email}`}
                          onClick={() => setModifica({ id: u.id, nome: u.nome, ruolo: u.ruolo, attivo: u.attivo })}
                        >
                          <Pencil /> Modifica
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9"
                          disabled={rigenera.isPending}
                          onClick={() => rigenera.mutate(u.id)}
                          aria-label={`Nuovo link di accesso per ${u.nome || u.email}`}
                        >
                          {rigenera.isPending && rigenera.variables === u.id ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Link2 />
                          )}{" "}
                          Nuovo link
                        </Button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {elenco && <Paginazione {...pag} totale={elenco.totale} />}
      <ModuloLaterale
        iniziale={modifica}
        onChiudi={() => setModifica(null)}
        titolo="Modifica utente"
        descrizione="Nome, ruolo e accesso. Percentuale e anagrafica del produttore stanno in Produttori."
        fatto="Utente aggiornato"
        salva={salvaUtente}
        campi={[
          { k: "nome", label: "Nome e cognome" },
          { k: "ruolo", label: "Ruolo", tipo: "select", opzioni: ruoliInvitabili.map((r) => [r, nomeRuolo[r]]) },
          {
            k: "attivo",
            label: "Utente attivo",
            tipo: "spunta",
            aiuto: "Se lo disattivi non può più accedere; i suoi dati restano.",
          },
        ]}
      />

      <Sheet open={aperto} onOpenChange={setAperto}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetTitle className="text-xl font-bold">{nuovoLink ? "Nuovo link di accesso" : "Invita utente"}</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            {nuovoLink
              ? "Il link precedente non vale più."
              : invito
                ? "Utente aggiunto all'agenzia."
                : "Riceverà un link per scegliere la password."}
          </SheetDescription>

          {invito ? (
            <div className="mt-6 space-y-4">
              <EsitoInvito invito={invito} />
              <Button variant="outline" className="h-10" onClick={() => setAperto(false)}>
                Chiudi
              </Button>
            </div>
          ) : (
            <form onSubmit={invia} className="mt-6 space-y-5" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="inv-email" className="eyebrow">
                  Email
                </label>
                <Input
                  id="inv-email"
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="inv-nome" className="eyebrow">
                  Nome e cognome
                </label>
                <Input id="inv-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
              </div>
              <fieldset className="space-y-2">
                <legend className="eyebrow mb-1.5">Ruolo</legend>
                {ruoliInvitabili.map((r) => (
                  <label
                    key={r}
                    className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                  >
                    <input
                      type="radio"
                      name="ruolo"
                      className="h-4 w-4 accent-[hsl(var(--primary))]"
                      checked={ruolo === r}
                      onChange={() => setRuolo(r)}
                    />
                    {nomeRuolo[r]}
                  </label>
                ))}
              </fieldset>
              {errore && (
                <p role="alert" className="text-sm text-destructive">
                  {errore}
                </p>
              )}
              <div className="flex gap-3 pt-2">
                <Button type="submit" className="h-10 px-5" disabled={invita.isPending}>
                  {invita.isPending && <Loader2 className="animate-spin" />}
                  Invita
                </Button>
                <Button type="button" variant="outline" className="h-10" onClick={() => setAperto(false)}>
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
