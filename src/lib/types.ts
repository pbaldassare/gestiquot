export type Ruolo = "super_admin" | "admin_agenzia" | "ufficio" | "produttore";

export const nomeRuolo: Record<Ruolo, string> = {
  super_admin: "Super-admin",
  admin_agenzia: "Admin agenzia",
  ufficio: "Ufficio",
  produttore: "Produttore",
};

export interface Agenzia {
  id: string;
  nome: string;
  partita_iva: string | null;
  email: string | null;
  attiva: boolean;
  creata_il: string;
}

export interface Utente {
  id: string;
  agenzia_id: string | null;
  nome: string;
  email: string;
  ruolo: Ruolo;
  attivo: boolean;
  creato_il: string;
}

/** Iniziali per avatar e monogrammi: "Agenzia Rossi Srl" → "AR". */
export function iniziali(testo: string) {
  return testo
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}
