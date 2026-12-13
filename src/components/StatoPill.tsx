import { cn } from "@/lib/utils";

const toni = {
  ok: "border-success/30 bg-success/10 text-success",
  attenzione: "border-warning/40 bg-warning/10 text-[hsl(30_90%_32%)]",
  problema: "border-destructive/30 bg-destructive/10 text-destructive",
  neutro: "border-border bg-muted text-foreground/80",
  info: "border-primary/30 bg-primary/10 text-primary",
};

/** Classe del cliente: pallino con il colore scelto dall'agenzia, testo sempre leggibile. */
export function ClassePill({ nome, colore }: { nome: string; colore?: string | null }) {
  return (
    <StatoPill tono="neutro">
      <span aria-hidden className="mr-1.5 h-2 w-2 rounded-full" style={{ background: colore ?? "#64748b" }} />
      {nome}
    </StatoPill>
  );
}

/** Stato sempre come pillola con testo: mai solo colore (DESIGN.md). */
export default function StatoPill({ tono, children }: { tono: keyof typeof toni; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", toni[tono])}>
      {children}
    </span>
  );
}
