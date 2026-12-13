import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";

export default function Accedi() {
  const { session, profilo, caricamento, accedi, esci } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  if (!caricamento && profilo) return <Navigate to="/" replace />;
  const nonAbilitato = !caricamento && session && !profilo;

  async function invia(e: FormEvent) {
    e.preventDefault();
    setInvio(true);
    setErrore(await accedi(email.trim(), password));
    setInvio(false);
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
          {nonAbilitato ? (
            <>
              <h1 className="text-[26px] font-bold leading-tight">Accesso non abilitato</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                L'account {session.user.email} non è attivo su Gestiquot, oppure la sua agenzia è disattivata. Chiedi
                all'amministratore della tua agenzia di abilitarlo.
              </p>
              <Button variant="outline" className="mt-6 w-full" onClick={esci}>
                Esci e usa un altro account
              </Button>
            </>
          ) : (
            <>
              <h1 className="text-[26px] font-bold leading-tight">Accedi</h1>
              <div className="mt-2 h-[3px] w-12 rounded-full bg-primary" />
              <form onSubmit={invia} className="mt-6 space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="email" className="eyebrow">
                    Email
                  </label>
                  <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="password" className="eyebrow">
                    Password
                  </label>
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                {errore && (
                  <p role="alert" className="text-sm text-destructive">
                    {errore}
                  </p>
                )}
                <Button type="submit" className="h-10 w-full" disabled={invio || !email || !password}>
                  {invio && <Loader2 className="animate-spin" />}
                  Accedi
                </Button>
              </form>
              <p className="mt-4 text-[13px] text-muted-foreground">
                Password dimenticata? Chiedi un nuovo link all'amministratore della tua agenzia.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
