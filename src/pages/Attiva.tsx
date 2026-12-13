import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";

/** Atterraggio del link di attivazione: verifica il token e fa scegliere la password. */
export default function Attiva() {
  const [params] = useSearchParams();
  const naviga = useNavigate();
  const [stato, setStato] = useState<"verifica" | "pronto" | "scaduto">("verifica");
  const [password, setPassword] = useState("");
  const [conferma, setConferma] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);
  const fatto = useRef(false); // StrictMode esegue l'effetto due volte: il token vale una volta sola

  useEffect(() => {
    if (fatto.current) return;
    fatto.current = true;
    const token_hash = params.get("token_hash");
    (async () => {
      if (token_hash) {
        const { error } = await supabase.auth.verifyOtp({ token_hash, type: params.get("type") === "recovery" ? "recovery" : "invite" });
        if (!error) return setStato("pronto");
      }
      // Link già usato ma sessione aperta (per esempio dopo un ricaricamento): si può comunque scegliere la password.
      const { data } = await supabase.auth.getSession();
      setStato(data.session ? "pronto" : "scaduto");
    })();
  }, [params]);

  async function invia(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setErrore("La password deve avere almeno 8 caratteri.");
    if (password !== conferma) return setErrore("Le due password non coincidono.");
    setInvio(true);
    const { error } = await supabase.auth.updateUser({ password });
    setInvio(false);
    if (error) return setErrore("Impossibile salvare la password. Riprova o chiedi un nuovo link.");
    naviga("/", { replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-[13px] font-bold text-primary-foreground">
            GQ
          </div>
          <span className="text-lg font-semibold">Gestiquot</span>
        </div>

        <div className="rounded-xl border bg-card px-6 py-7">
          {stato === "verifica" && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" /> Verifica del link…
            </p>
          )}

          {stato === "scaduto" && (
            <>
              <h1 className="text-[26px] font-bold leading-tight">Link non valido</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Il link è già stato usato o è scaduto. Chiedi all'amministratore della tua agenzia di generarne uno nuovo dalla
                pagina Utenti.
              </p>
            </>
          )}

          {stato === "pronto" && (
            <>
              <h1 className="text-[26px] font-bold leading-tight">Scegli la password</h1>
              <div className="mt-2 h-[3px] w-12 rounded-full bg-primary" />
              <form onSubmit={invia} className="mt-6 space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="password" className="eyebrow">
                    Nuova password
                  </label>
                  <PasswordInput
                    id="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-describedby="regola"
                  />
                  <p id="regola" className="text-[12px] text-muted-foreground">
                    Almeno 8 caratteri.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="conferma" className="eyebrow">
                    Ripeti la password
                  </label>
                  <PasswordInput id="conferma" autoComplete="new-password" value={conferma} onChange={(e) => setConferma(e.target.value)} />
                </div>
                {errore && (
                  <p role="alert" className="text-sm text-destructive">
                    {errore}
                  </p>
                )}
                <Button type="submit" className="h-10 w-full" disabled={invio}>
                  {invio && <Loader2 className="animate-spin" />}
                  Salva e accedi
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
