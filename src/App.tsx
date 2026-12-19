import EstrattiConto from "@/pages/agenzia/EstrattiConto";
import Omnia from "@/pages/agenzia/Omnia";
import PrimaNota from "@/pages/agenzia/PrimaNota";
import Scadenzario, { Insoluti, Preventivi } from "@/pages/agenzia/Scadenzario";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import AppShell from "@/components/layout/AppShell";
import PageHeader from "@/components/layout/PageHeader";
import { sezioni, sezioniPer } from "@/components/layout/Sidebar";
import type { Ruolo } from "@/lib/types";
import Accedi from "@/pages/Accedi";
import Attiva from "@/pages/Attiva";
import Agenzie from "@/pages/piattaforma/Agenzie";
import Statistiche from "@/pages/piattaforma/Statistiche";
import Panoramica from "@/pages/agenzia/Panoramica";
import Produttori from "@/pages/agenzia/Produttori";
import SchedaProduttore from "@/pages/agenzia/SchedaProduttore";
import Utenti from "@/pages/agenzia/Utenti";
import Polizze from "@/pages/agenzia/Polizze";
import Sinistri from "@/pages/agenzia/Sinistri";
import Clienti from "@/pages/agenzia/Clienti";
import Classi from "@/pages/agenzia/Classi";
import Compagnie from "@/pages/agenzia/Compagnie";
import ProvvigioniProduttori from "@/pages/agenzia/ProvvigioniProduttori";
import ProvvigioniCompagnie from "@/pages/agenzia/ProvvigioniCompagnie";
import MovimentiBancari from "@/pages/agenzia/MovimentiBancari";
import Impostazioni from "@/pages/agenzia/Impostazioni";
import SchedaCliente from "@/pages/agenzia/SchedaCliente";
import SchedaPolizza from "@/pages/agenzia/SchedaPolizza";
import SchedaSinistro from "@/pages/agenzia/SchedaSinistro";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false } },
});

const pagine: Record<string, () => JSX.Element> = {
  "/agenzie": Agenzie,
  "/statistiche": Statistiche,
  "/panoramica": Panoramica,
  "/produttori": Produttori,
  "/utenti": Utenti,
  "/preventivi": Preventivi,
  "/scadenzario": Scadenzario,
  "/omnia": Omnia,
  "/insoluti": Insoluti,
  "/polizze": Polizze,
  "/sinistri": Sinistri,
  "/clienti": Clienti,
  "/classi": Classi,
  "/compagnie": Compagnie,
  "/provvigioni/produttori": ProvvigioniProduttori,
  "/provvigioni/compagnie": ProvvigioniCompagnie,
  "/estratti-conto": EstrattiConto,
  "/prima-nota": PrimaNota,
  "/movimenti-bancari": MovimentiBancari,
  "/impostazioni": Impostazioni,
};

// Schede di dettaglio: fuori dal menu, aperte dai link di elenchi e schede.
const ruoliAgenzia: Ruolo[] = ["admin_agenzia", "ufficio", "produttore"];
const schede: [string, () => JSX.Element][] = [
  ["/clienti/:id", SchedaCliente],
  ["/polizze/:id", SchedaPolizza],
  ["/sinistri/:id", SchedaSinistro],
  ["/produttori/:id", SchedaProduttore],
];

// shortcut: le voci senza pagina mostrano solo la testata; si sostituiscono una alla volta.
function Segnaposto({ titolo }: { titolo: string }) {
  return (
    <>
      <PageHeader titolo={titolo} />
      <p className="text-sm text-muted-foreground">Questa pagina non è ancora disponibile.</p>
    </>
  );
}

function Caricamento() {
  return (
    <div className="flex min-h-screen items-center justify-center text-muted-foreground" role="status">
      <Loader2 className="h-5 w-5 animate-spin" />
      <span className="sr-only">Caricamento</span>
    </div>
  );
}

function Protetto({ ruoli, children }: { ruoli?: Ruolo[]; children: React.ReactNode }) {
  const { session, profilo, caricamento } = useAuth();
  if (caricamento) return <Caricamento />;
  if (!session || !profilo) return <Navigate to="/accedi" replace />;
  if (ruoli && !ruoli.includes(profilo.ruolo)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function Home() {
  const { profilo } = useAuth();
  return <Navigate to={sezioniPer(profilo!.ruolo)[0]!.voci[0]!.a} replace />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/accedi" element={<Accedi />} />
            <Route path="/attiva" element={<Attiva />} />
            <Route
              element={
                <Protetto>
                  <AppShell />
                </Protetto>
              }
            >
              <Route index element={<Home />} />
              {sezioni.flatMap((s) =>
                s.voci.map((v) => {
                  const Pagina = pagine[v.a];
                  return (
                    <Route
                      key={v.a}
                      path={v.a}
                      element={<Protetto ruoli={v.ruoli}>{Pagina ? <Pagina /> : <Segnaposto titolo={v.label} />}</Protetto>}
                    />
                  );
                }),
              )}
              {schede.map(([a, Scheda]) => (
                <Route key={a} path={a} element={<Protetto ruoli={ruoliAgenzia}>{<Scheda />}</Protetto>} />
              ))}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <Toaster position="bottom-right" richColors closeButton />
      </AuthProvider>
    </QueryClientProvider>
  );
}
