import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const chiave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !chiave) throw new Error("Mancano VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY in .env.local");

// Gestiquot vive solo nello schema `gestiquot` (il database è condiviso con Consulbrokers).
export const supabase = createClient(url, chiave, { db: { schema: "gestiquot" } });
