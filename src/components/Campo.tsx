/** Etichetta + campo del modulo. */
export default function Campo({ id, label, aiuto, children }: { id: string; label: string; aiuto?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="eyebrow">
        {label}
      </label>
      {children}
      {aiuto && <p className="text-[12px] text-muted-foreground">{aiuto}</p>}
    </div>
  );
}
