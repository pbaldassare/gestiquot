import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Utente } from "@/lib/types";

type Profilo = Utente & { agenzia: { nome: string } | null };

interface AuthState {
  session: Session | null;
  /** null con sessione aperta = account non abilitato a Gestiquot (o utente/agenzia disattivati). */
  profilo: Profilo | null;
  caricamento: boolean;
  accedi: (email: string, password: string) => Promise<string | null>;
  esci: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profilo, setProfilo] = useState<Profilo | null>(null);
  const [caricamento, setCaricamento] = useState(true);

  async function caricaProfilo(s: Session | null) {
    if (!s) {
      setProfilo(null);
      setCaricamento(false);
      return;
    }
    // La RLS restituisce la propria riga solo se utente e agenzia sono attivi.
    const { data } = await supabase.from("utenti").select("*, agenzia:agenzie(nome)").eq("id", s.user.id).maybeSingle();
    setProfilo((data as Profilo) ?? null);
    setCaricamento(false);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      caricaProfilo(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      setSession(s);
      if (evento === "SIGNED_OUT") {
        setProfilo(null);
        setCaricamento(false);
      } else if (evento === "SIGNED_IN" || evento === "USER_UPDATED") {
        // differito: niente chiamate a supabase dentro il callback di auth
        setTimeout(() => caricaProfilo(s), 0);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function accedi(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return null;
    if (error.message.includes("Invalid login")) return "Email o password non corretti.";
    return "Accesso non riuscito. Riprova tra poco.";
  }

  async function esci() {
    await supabase.auth.signOut();
  }

  return <AuthContext.Provider value={{ session, profilo, caricamento, accedi, esci }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fuori da AuthProvider");
  return ctx;
}
