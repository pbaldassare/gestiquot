import { Outlet } from "react-router-dom";
import { Loader2, LogOut, Menu, Search } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { iniziali, nomeRuolo } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import Sidebar from "./Sidebar";

export default function AppShell() {
  const { profilo, esci, entraIn } = useAuth();
  const [uscendo, setUscendo] = useState(false);
  const [estesa, setEstesa] = useState(false); // desktop: icone ↔ icone + etichette
  const [mobile, setMobile] = useState(false); // telefono: menu a scomparsa
  if (!profilo) return null;

  const apriMenu = () => (window.matchMedia("(min-width: 768px)").matches ? setEstesa((e) => !e) : setMobile(true));
  const contesto = profilo.agenzia?.nome ?? "Piattaforma";

  return (
    <div className="flex min-h-screen">
      <aside className={cn("hidden shrink-0 border-r transition-[width] duration-200 md:block", estesa ? "w-60" : "w-16")}>
        <div className="sticky top-0 h-screen">
          <Sidebar ruolo={profilo.ruolo} estesa={estesa} />
        </div>
      </aside>

      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="left" className="w-64 border-0 p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Sidebar ruolo={profilo.ruolo} estesa onNaviga={() => setMobile(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        {profilo.impersona && (
          <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-foreground px-4 py-2.5 text-[13px] text-white sm:px-6">
            <span>
              Sei dentro <strong className="font-semibold">{profilo.agenzia?.nome}</strong> come super-admin: vedi e modifichi i suoi dati
              come il suo admin.
            </span>
            <button
              className="ml-auto inline-flex h-8 items-center gap-2 rounded-md border border-white/40 px-3 font-medium hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
              disabled={uscendo}
              onClick={async () => {
                setUscendo(true);
                const errore = await entraIn(null);
                if (errore) {
                  toast.error(errore);
                  setUscendo(false);
                }
              }}
            >
              {uscendo && <Loader2 className="h-4 w-4 animate-spin" />}
              Esci dall'agenzia
            </button>
          </div>
        )}
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b bg-card px-4 sm:px-6">
          <Button variant="ghost" size="icon" onClick={apriMenu} aria-label="Apri o chiudi il menu" aria-expanded={estesa || mobile}>
            <Menu className="h-5 w-5" strokeWidth={1.5} />
          </Button>
          {profilo.ruolo !== "super_admin" && (
            <label className="relative hidden w-full max-w-sm sm:block">
              <span className="sr-only">Cerca</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              {/* shortcut: ricerca globale non ancora collegata, arriva con clienti e polizze */}
              <input
                type="search"
                placeholder="Cerca targa, nome o CF"
                className="h-10 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
            </label>
          )}
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <div className="text-[13px] font-medium">{profilo.nome || profilo.email}</div>
              <div className="text-[12px] text-muted-foreground">
                {nomeRuolo[profilo.ruolo]} · {contesto}
              </div>
            </div>
            <div
              aria-hidden
              className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground"
            >
              {iniziali(profilo.nome || profilo.email)}
            </div>
            <Button variant="ghost" size="icon" onClick={esci} aria-label="Esci">
              <LogOut className="h-5 w-5" strokeWidth={1.5} />
            </Button>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
