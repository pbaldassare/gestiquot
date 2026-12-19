import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";

const archivio = supabase.storage.from("gestiquot-sinistri");
export default function DocumentiSinistro({ id }: { id: string }) {
  const { profilo } = useAuth();
  const staff = profilo?.ruolo === "admin_agenzia" || profilo?.ruolo === "ufficio";
  const [invio, setInvio] = useState(false);
  const [reset, setReset] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [pagina, setPagina] = useState(0);
  const q = useQuery({
    queryKey: ["allegati", id, pagina],
    enabled: staff,
    queryFn: async () => {
      const { data, error } = await archivio.list(id, {
        offset: pagina * 20,
        limit: 21,
        sortBy: { column: "created_at", order: "desc" },
      });
      if (error) throw error;
      return data;
    },
  });
  if (!staff) return <p className="text-sm">Documenti riservati all’ufficio.</p>;
  async function carica() {
    if (!file || invio) return;
    if (
      !/\.(pdf|png|jpe?g)$/i.test(file.name) ||
      !["application/pdf", "image/png", "image/jpeg"].includes(file.type) ||
      file.size > 10485760 ||
      !file.size
    )
      return void toast.error("Scegli un PDF, PNG o JPEG fino a 10 MB.");
    setInvio(true);
    try {
      const nome = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-130);
      const { error } = await archivio.upload(id + "/" + crypto.randomUUID() + "_" + nome, file, { upsert: false });
      if (error) throw error;
      setFile(null);
      setReset(reset + 1);
      setPagina(0);
      await q.refetch();
      toast.success("Documento caricato");
    } catch {
      toast.error("Caricamento non riuscito. Riprova.");
    } finally {
      setInvio(false);
    }
  }
  async function scarica(nome: string) {
    const { data, error } = await archivio.download(id + "/" + nome);
    if (error || !data) return void toast.error("Documento non disponibile");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(data);
    a.download = nome.slice(37);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  return (
    <div className="space-y-3 text-sm">
      <p>PDF, JPEG o PNG fino a 10 MB. Accesso riservato all’ufficio.</p>
      <div className="flex flex-wrap gap-2 items-center">
        <input
          key={reset}
          className="max-w-full"
          aria-label="Allegato sinistro"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          disabled={invio}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />

        <Button disabled={!file || invio} onClick={carica}>
          {invio ? "Caricamento…" : "Carica documento"}
        </Button>
      </div>
      {q.error ? (
        <p role="alert">Impossibile leggere i documenti.</p>
      ) : q.isLoading ? (
        "Caricamento…"
      ) : !q.data?.length ? (
        "Nessun documento"
      ) : (
        q.data.slice(0, 20).map((f) => (
          <button
            type="button"
            className="block text-left text-primary underline break-all"
            key={f.name}
            onClick={() => scarica(f.name)}
          >
            Scarica {f.name.slice(37)}
          </button>
        ))
      )}
      {pagina > 0 && <Button onClick={() => setPagina(pagina - 1)}>Indietro</Button>}
      {(q.data?.length ?? 0) > 20 && <Button onClick={() => setPagina(pagina + 1)}>Avanti</Button>}
    </div>
  );
}
