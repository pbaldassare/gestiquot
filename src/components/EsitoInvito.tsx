import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { Invito } from "@/lib/inviti";
import { Button } from "@/components/ui/button";

/** Mostra il link di attivazione da inoltrare (Gestiquot non invia email). */
export default function EsitoInvito({ invito }: { invito: Invito }) {
  const [copiato, setCopiato] = useState(false);

  if (!invito.link) {
    return (
      <p className="rounded-lg border bg-muted/60 p-4 text-sm">
        <span className="font-medium">{invito.email}</span> aveva già un account: è stato collegato e può accedere subito con la
        sua password.
      </p>
    );
  }

  async function copia() {
    await navigator.clipboard.writeText(invito.link!);
    setCopiato(true);
    setTimeout(() => setCopiato(false), 2000);
  }

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
      <p className="text-sm">
        Invia questo link a <span className="font-medium">{invito.email}</span>: serve a scegliere la password. Vale una sola
        volta e scade dopo 24 ore.
      </p>
      <input
        readOnly
        aria-label="Link di attivazione"
        value={invito.link}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-3 h-10 w-full rounded-lg border border-input bg-card px-3 font-mono text-[12px]"
      />
      <Button type="button" variant="outline" className="mt-3 h-10" onClick={copia}>
        {copiato ? <Check /> : <Copy />}
        {copiato ? "Copiato" : "Copia link"}
      </Button>
    </div>
  );
}
