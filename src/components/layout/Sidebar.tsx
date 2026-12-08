import { NavLink } from "react-router-dom";
import {
  BarChart3,
  Clock,
  Euro,
  FileCheck2,
  Files,
  FolderOpen,
  GraduationCap,
  Lightbulb,
  Network,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Users,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Voci di menu: aggiungi qui una riga e la pagina viene creata in App.tsx.
export const voci = [
  { a: "/", label: "Preventivi", icona: Files, end: true },
  { a: "/polizze", label: "Polizze", icona: FileCheck2 },
  { a: "/scadenze", label: "Scadenze", icona: Clock },
  { a: "/rete", label: "Rete", icona: Network },
  { a: "/clienti", label: "Clienti", icona: Users },
  { a: "/app", label: "App", icona: Smartphone },
  { a: "/contabilita", label: "Contabilità", icona: Euro },
  { a: "/statistiche", label: "Statistiche", icona: BarChart3 },
  { a: "/sinistri", label: "Sinistri", icona: ShieldAlert },
  { a: "/strumenti", label: "Strumenti", icona: Wrench },
  { a: "/suggerimenti", label: "Suggerimenti", icona: Lightbulb },
  { a: "/formazione", label: "Formazione", icona: GraduationCap },
  { a: "/impostazioni", label: "Impostazioni", icona: SlidersHorizontal },
  { a: "/documenti", label: "Documenti", icona: FolderOpen },
];

/** Sidebar a icone; `estesa` mostra anche le etichette. */
export default function Sidebar({ estesa, onNaviga }: { estesa?: boolean; onNaviga?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-rail">
      <div className={cn("flex h-16 shrink-0 items-center gap-2.5", estesa ? "px-4" : "justify-center")}>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-[12px] font-bold text-primary-foreground">
          GQ
        </div>
        {estesa && <span className="text-[15px] font-semibold">GestiQuot</span>}
      </div>

      <nav aria-label="Navigazione principale" className="flex-1 space-y-1 overflow-y-auto px-2 py-2">
        {voci.map((v) => (
          <NavLink
            key={v.a}
            to={v.a}
            end={v.end}
            onClick={onNaviga}
            title={estesa ? undefined : v.label}
            aria-label={estesa ? undefined : v.label}
            className={({ isActive }) =>
              cn(
                "flex h-10 items-center gap-3 rounded-lg text-[14px] text-foreground/80 transition-colors hover:bg-rail-active/60 hover:text-foreground",
                estesa ? "px-3" : "justify-center",
                isActive && "bg-rail-active text-foreground",
              )
            }
          >
            <v.icona className="h-5 w-5 shrink-0" strokeWidth={1.5} />
            {estesa && v.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
