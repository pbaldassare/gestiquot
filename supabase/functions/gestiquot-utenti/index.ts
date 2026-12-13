// Crea agenzie con il primo admin e invita utenti, con la chiave di servizio (mai nel browser).
// Non invia email: l'auth è condiviso con Consulbrokers e i suoi modelli email porterebbero il loro marchio.
// Restituisce invece un link di attivazione verso Gestiquot (/attiva) da inoltrare a mano.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const RUOLI_AGENZIA = ["admin_agenzia", "ufficio", "produttore"];
const emailValida = (e: unknown): e is string => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const testo = (v: unknown) => (typeof v === "string" ? v.trim() : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ errore: "Metodo non consentito." }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    db: { schema: "gestiquot" },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Chi chiama: ruolo letto dal database, mai dal corpo della richiesta.
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = await admin.auth.getUser(jwt);
  if (!auth?.user) return json({ errore: "Sessione non valida. Accedi di nuovo." }, 401);
  const { data: io } = await admin
    .from("utenti")
    .select("ruolo, agenzia_id, attivo, agenzia:agenzie(attiva)")
    .eq("id", auth.user.id)
    .maybeSingle();
  const agenziaIo = io?.agenzia as { attiva: boolean } | null;
  if (!io || !io.attivo || (io.agenzia_id && !agenziaIo?.attiva)) return json({ errore: "Non autorizzato." }, 403);

  const origine = req.headers.get("origin");
  if (!origine || !/^https?:\/\//.test(origine)) return json({ errore: "Origine della richiesta non riconosciuta." }, 400);

  const corpo = await req.json().catch(() => null);
  if (!corpo || typeof corpo !== "object") return json({ errore: "Richiesta non valida." }, 400);

  /** Crea (o collega) l'account e la riga in gestiquot.utenti. */
  async function invita(email: string, nome: string, agenziaId: string, ruolo: string) {
    email = email.toLowerCase();
    let nuovo = true;
    let link = await admin.auth.admin.generateLink({ type: "invite", email });
    if (link.error) {
      // Account già esistente (per esempio di Consulbrokers): lo si collega, entra con la sua password.
      nuovo = false;
      link = await admin.auth.admin.generateLink({ type: "magiclink", email });
      if (link.error || !link.data.user) throw new Error("Impossibile creare l'account per " + email + ".");
    }
    const id = link.data.user!.id;

    const { data: gia } = await admin.from("utenti").select("id").eq("id", id).maybeSingle();
    if (gia) throw new Error(email + " è già registrato in Gestiquot.");

    const { error } = await admin.from("utenti").insert({ id, agenzia_id: agenziaId, nome, email, ruolo });
    if (error) {
      if (nuovo) await admin.auth.admin.deleteUser(id);
      throw new Error("Impossibile registrare l'utente.");
    }
    return nuovo
      ? { email, link: `${origine}/attiva?token_hash=${link.data.properties.hashed_token}&type=invite`, esistente: false }
      : { email, link: null, esistente: true };
  }

  try {
    if (corpo.azione === "crea_agenzia") {
      if (io.ruolo !== "super_admin") return json({ errore: "Solo il super-admin crea le agenzie." }, 403);
      const nome = testo(corpo.nome);
      const piva = testo(corpo.partita_iva);
      const emailAgenzia = testo(corpo.email);
      const adminEmail = testo(corpo.admin_email);
      if (!nome) return json({ errore: "Inserisci il nome dell'agenzia." }, 400);
      if (piva && !/^\d{11}$/.test(piva)) return json({ errore: "La partita IVA deve avere 11 cifre." }, 400);
      if (emailAgenzia && !emailValida(emailAgenzia)) return json({ errore: "L'email dell'agenzia non è valida." }, 400);
      if (!emailValida(adminEmail)) return json({ errore: "Inserisci un'email valida per il primo admin." }, 400);

      const { data: agenzia, error } = await admin
        .from("agenzie")
        .insert({ nome, partita_iva: piva || null, email: emailAgenzia || null })
        .select("id")
        .single();
      if (error || !agenzia) return json({ errore: "Impossibile creare l'agenzia." }, 500);
      try {
        const invito = await invita(adminEmail, testo(corpo.admin_nome), agenzia.id, "admin_agenzia");
        return json({ agenzia_id: agenzia.id, invito });
      } catch (e) {
        await admin.from("agenzie").delete().eq("id", agenzia.id); // niente agenzie senza admin
        throw e;
      }
    }

    if (corpo.azione === "invita_utente") {
      const agenziaId = testo(corpo.agenzia_id);
      const ruolo = testo(corpo.ruolo);
      const email = testo(corpo.email);
      const puo = io.ruolo === "super_admin" || (io.ruolo === "admin_agenzia" && io.agenzia_id === agenziaId);
      if (!puo) return json({ errore: "Puoi invitare utenti solo nella tua agenzia." }, 403);
      if (!RUOLI_AGENZIA.includes(ruolo)) return json({ errore: "Ruolo non valido." }, 400);
      if (!emailValida(email)) return json({ errore: "Inserisci un'email valida." }, 400);
      const { data: ag } = await admin.from("agenzie").select("id").eq("id", agenziaId).maybeSingle();
      if (!ag) return json({ errore: "Agenzia inesistente." }, 404);
      return json({ invito: await invita(email, testo(corpo.nome), agenziaId, ruolo) });
    }

    // Nuovo link per chi ha perso l'invito o la password.
    if (corpo.azione === "nuovo_link") {
      const { data: u } = await admin.from("utenti").select("id, email, agenzia_id").eq("id", testo(corpo.utente_id)).maybeSingle();
      const puo = u && (io.ruolo === "super_admin" || (io.ruolo === "admin_agenzia" && io.agenzia_id === u.agenzia_id));
      if (!puo) return json({ errore: "Utente non trovato nella tua agenzia." }, 403);
      // "invite" riesce solo se l'account non è mai stato attivato.
      let tipo = "invite";
      let link = await admin.auth.admin.generateLink({ type: "invite", email: u.email });
      if (link.error) {
        // Account già attivo: cambiarne la password vale anche su Consulbrokers (auth condiviso), quindi solo il super-admin.
        if (io.ruolo !== "super_admin")
          return json({ errore: "Questo utente ha già attivato l'account. Per una nuova password scrivi all'assistenza Gestiquot." }, 403);
        tipo = "recovery";
        link = await admin.auth.admin.generateLink({ type: "recovery", email: u.email });
        if (link.error) return json({ errore: "Impossibile generare il link." }, 500);
      }
      return json({
        invito: { email: u.email, link: `${origine}/attiva?token_hash=${link.data.properties.hashed_token}&type=${tipo}`, esistente: false },
      });
    }

    return json({ errore: "Azione non riconosciuta." }, 400);
  } catch (e) {
    return json({ errore: e instanceof Error ? e.message : "Errore imprevisto." }, 400);
  }
});
