import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Utente } from "@/lib/types";

/** impersona = super-admin entrato in un'agenzia: ruolo e agenzia sono quelli dell'agenzia. */
type Profilo = Utente & { agenzia: { nome: string } | null; impersona: boolean };

interface AuthState {
  session: Session | null;
  /** null con sessione aperta = account non abilitato a Gestiquot (o utente/agenzia disattivati). */
  profilo: Profilo | null;
  caricamento: boolean;
  accedi: (email: string, password: string) => Promise<string | null>;
  esci: () => Promise<void>;
  /** Solo super-admin: entra in un'agenzia (null = torna alla piattaforma). Ricarica l'app. */
  entraIn: (agenziaId: string | null) => Promise<string | null>;
  /** Rilegge profilo e nome dell'agenzia (dopo una modifica delle impostazioni). */
  ricaricaProfilo: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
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
    let p = data ? ({ ...data, impersona: false } as Profilo) : null;
    if (p?.ruolo === "super_admin") {
      // Il database tratta già il super-admin come admin dell'agenzia in cui è entrato: qui lo rispecchiamo.
      const { data: imp } = await supabase
        .from("impersonazioni")
        .select("agenzia_id, agenzia:agenzie(nome, attiva)")
        .maybeSingle<{ agenzia_id: string; agenzia: { nome: string; attiva: boolean } | null }>();
      if (imp?.agenzia?.attiva)
        p = { ...p, ruolo: "admin_agenzia", agenzia_id: imp.agenzia_id, agenzia: { nome: imp.agenzia.nome }, impersona: true };
    }
    setProfilo(p);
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
        cache.clear();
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

  async function entraIn(agenziaId: string | null) {
    const { error } = agenziaId
      ? await supabase.rpc("entra_in_agenzia", { p_agenzia: agenziaId })
      : await supabase.rpc("esci_da_agenzia");
    if (error) return error.message || "Operazione non riuscita.";
    // ricarica completa: nessun dato in cache dell'agenzia precedente
    window.location.assign("/");
    return null;
  }

  return <AuthContext.Provider value={{ session, profilo, caricamento, accedi, esci, entraIn, ricaricaProfilo: () => caricaProfilo(session) }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fuori da AuthProvider");
  return ctx;
}
