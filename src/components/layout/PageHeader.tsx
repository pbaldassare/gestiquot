/** Testata di pagina: card bianca, titolo con sottolineatura blu, azioni a destra. */
export default function PageHeader({ titolo, sottotitolo, children }: { titolo: string; sottotitolo?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-center gap-4 rounded-xl border bg-card px-6 py-5">
      <div>
        <h1 className="text-[26px] font-bold leading-tight">{titolo}</h1>
        {sottotitolo ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{sottotitolo}</p>
        ) : (
          <div className="mt-2 h-[3px] w-12 rounded-full bg-primary" />
        )}
      </div>
      {children && <div className="ml-auto flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}
