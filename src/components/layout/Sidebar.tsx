import { NavLink } from "react-router-dom";
import {
  FileCheck2, CalendarDays, Receipt, BarChart3,
  Building,
  Building2,
  Contact,
  LayoutDashboard,
  FileText,
  HandCoins,
  Landmark, Wallet, BookOpen,
  Percent,
  Cable,
  Settings,
  ShieldAlert,
  Tags,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Ruolo } from "@/lib/types";

interface Voce {
  a: string;
  label: string;
  icona: LucideIcon;
  /** Ruoli che vedono la voce. La protezione vera è la RLS: questo filtra solo il menu. */
  ruoli: Ruolo[];
}

const AGENZIA: Ruolo[] = ["admin_agenzia", "ufficio"];
const TUTTI: Ruolo[] = ["admin_agenzia", "ufficio", "produttore"];

// Menu da design/PROGETTO.md («Barra laterale e pagine»).
export const sezioni: { titolo: string; voci: Voce[] }[] = [
  {
    titolo: "Piattaforma",
    voci: [
      { a: "/agenzie", label: "Agenzie", icona: Building2, ruoli: ["super_admin"] },
      { a: "/statistiche", label: "Statistiche", icona: BarChart3, ruoli: ["super_admin"] },
    ],
  },
  {
    titolo: "Portafoglio",
    voci: [
      { a: "/panoramica", label: "Panoramica", icona: LayoutDashboard, ruoli: TUTTI },
      { a: "/polizze", label: "Polizze", icona: FileText, ruoli: TUTTI },
      { a: "/preventivi", label: "Preventivi inviati", icona: FileCheck2, ruoli: AGENZIA },
      { a: "/scadenzario", label: "Scadenzario", icona: CalendarDays, ruoli: TUTTI },
      { a: "/omnia", label: "Integrazione Omnia", icona: Cable, ruoli: AGENZIA },
      { a: "/insoluti", label: "Rate e insoluti", icona: Receipt, ruoli: TUTTI },
      { a: "/sinistri", label: "Sinistri", icona: ShieldAlert, ruoli: TUTTI },
    ],
  },
  {
    titolo: "Anagrafiche",
    voci: [
      { a: "/clienti", label: "Clienti", icona: Users, ruoli: TUTTI },
      { a: "/produttori", label: "Produttori", icona: Contact, ruoli: AGENZIA },
      { a: "/classi", label: "Classificazione clienti", icona: Tags, ruoli: AGENZIA },
      { a: "/compagnie", label: "Compagnie", icona: Building, ruoli: AGENZIA },
    ],
  },
  {
    titolo: "Provvigioni",
    voci: [
      { a: "/provvigioni/produttori", label: "Provvigioni produttori", icona: HandCoins, ruoli: AGENZIA },
      { a: "/provvigioni/compagnie", label: "Provvigioni compagnie", icona: Percent, ruoli: AGENZIA },
    ],
  },
  {
    titolo: "Contabilità",
    voci: [
      { a: "/prima-nota", label: "Prima nota e cassa", icona: Wallet, ruoli: AGENZIA },
      { a: "/estratti-conto", label: "Estratti conto", icona: BookOpen, ruoli: AGENZIA },
      { a: "/movimenti-bancari", label: "Movimenti bancari", icona: Landmark, ruoli: AGENZIA },
    ],
  },
  {
    titolo: "Sistema",
    voci: [
      { a: "/utenti", label: "Utenti", icona: UserCog, ruoli: ["admin_agenzia"] },
      { a: "/impostazioni", label: "Impostazioni", icona: Settings, ruoli: ["admin_agenzia"] },
    ],
  },
];

export function sezioniPer(ruolo: Ruolo) {
  return sezioni
    .map((s) => ({ ...s, voci: s.voci.filter((v) => v.ruoli.includes(ruolo)) }))
    .filter((s) => s.voci.length > 0);
}

/** Sidebar a icone; `estesa` mostra anche titoli di sezione ed etichette. */
export default function Sidebar({ ruolo, estesa, onNaviga }: { ruolo: Ruolo; estesa?: boolean; onNaviga?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-rail">
      <div className={cn("flex h-16 shrink-0 items-center gap-2.5", estesa ? "px-4" : "justify-center")}>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-[12px] font-bold text-primary-foreground">
          GQ
        </div>
        {estesa && <span className="text-[15px] font-semibold">Gestiquot</span>}
      </div>

      <nav aria-label="Navigazione principale" className="flex-1 overflow-y-auto px-2 pb-4">
        {sezioniPer(ruolo).map((s, i) => (
          <div key={s.titolo} className={cn(i > 0 && (estesa ? "mt-5" : "mt-2 border-t border-rail-active pt-2"))}>
            {estesa ? (
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{s.titolo}</div>
            ) : (
              <span className="sr-only">{s.titolo}</span>
            )}
            <div className="space-y-1">
              {s.voci.map((v) => (
                <NavLink
                  key={v.a}
                  to={v.a}
                  onClick={onNaviga}
                  title={estesa ? undefined : v.label}
                  aria-label={estesa ? undefined : v.label}
                  className={({ isActive }) =>
                    cn(
                      "flex h-10 items-center gap-3 rounded-lg text-[14px] text-foreground/80 transition-colors hover:bg-rail-active/60 hover:text-foreground",
                      estesa ? "px-3" : "justify-center",
                      isActive && "bg-rail-active font-medium text-foreground",
                    )
                  }
                >
                  <v.icona className="h-5 w-5 shrink-0" strokeWidth={1.5} />
                  {estesa && <span className="truncate">{v.label}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}
