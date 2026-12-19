export type Tono = "ok" | "attenzione" | "problema" | "neutro" | "info";
type Mappa = Record<string, { label: string; tono: Tono }>;

export const statiPolizza: Mappa = {
  attiva: { label: "Attiva", tono: "ok" },
  sospesa: { label: "Sospesa", tono: "attenzione" },
  scaduta: { label: "Scaduta", tono: "neutro" },
  annullata: { label: "Annullata", tono: "problema" },
  sostituita: { label: "Sostituita", tono: "neutro" },
  da_verificare: { label: "Da verificare", tono: "attenzione" },
};

export const statiSinistro: Mappa = {
  aperto: { label: "Aperto", tono: "info" },
  in_istruttoria: { label: "In istruttoria", tono: "attenzione" },
  liquidato: { label: "Liquidato", tono: "ok" },
  respinto: { label: "Respinto", tono: "problema" },
  chiuso_senza_seguito: { label: "Chiuso senza seguito", tono: "neutro" },
};

export const statiQuietanza: Mappa = {
  da_incassare: { label: "Da incassare", tono: "attenzione" },
  incassata: { label: "Incassata", tono: "ok" },
  sospesa: { label: "Sospesa", tono: "neutro" },
  annullata: { label: "Annullata", tono: "problema" },
};

export const statiMovimento: Mappa = {
  importato: { label: "Da abbinare", tono: "attenzione" },
  abbinato: { label: "Abbinato", tono: "info" },
  ricongiunto: { label: "Ricongiunto", tono: "ok" },
  contabilizzato: { label: "Contabilizzato", tono: "neutro" },
};

export const tipiCliente: Record<string, string> = { privato: "Privato", azienda: "Azienda", ente: "Ente", da_verificare: "Da verificare" };

export const stato = (m: Mappa, k: string) => m[k] ?? { label: k, tono: "neutro" as Tono };
