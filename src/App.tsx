import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "@/components/layout/AppShell";
import PageHeader from "@/components/layout/PageHeader";
import { voci } from "@/components/layout/Sidebar";

// shortcut: pagine segnaposto, da sostituire con le pagine vere una alla volta.
function Segnaposto({ titolo }: { titolo: string }) {
  return <PageHeader titolo={titolo} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          {voci.map((v) => (
            <Route key={v.a} path={v.a} element={<Segnaposto titolo={v.label} />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
