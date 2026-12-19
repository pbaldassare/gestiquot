import { useNumeroPagina } from "@/components/Paginazione";
import { intervallo } from "@/lib/paginazione";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { formattaIban, ibanValido, pulisciIban } from "@/lib/iban";
import type { Agenzia, ContoCorrente } from "@/lib/types";
import PageHeader from "@/components/layout/PageHeader";
import Elenco, { Doppia } from "@/components/Elenco";
import Campo from "@/components/Campo";
import StatoPill from "@/components/StatoPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

const schede = [
  { id: "dati", label: "Dati agenzia" },
  { id: "conti", label: "Conti correnti" },
] as const;

export default function Impostazioni() {
  const [params, setParams] = useSearchParams();
  const attiva = params.get("scheda") === "conti" ? "conti" : "dati";

  return (
    <>
      <PageHeader titolo="Impostazioni" />
      <div role="tablist" aria-label="Sezioni delle impostazioni" className="mb-6 flex gap-1 border-b">
        {schede.map((s) => (
          <button
            key={s.id}
            role="tab"
            id={`tab-${s.id}`}
            aria-selected={attiva === s.id}
            aria-controls={`pannello-${s.id}`}
            onClick={() => setParams(s.id === "dati" ? {} : { scheda: s.id }, { replace: true })}
            className={cn(
              "-mb-px border-b-2 px-4 pb-3 pt-1 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              attiva === s.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`pannello-${attiva}`} aria-labelledby={`tab-${attiva}`}>
        {attiva === "dati" ? <DatiAgenzia /> : <ContiCorrenti />}
      </div>
    </>
  );
}

/* ---------- Dati agenzia ---------- */

type Dati = Pick<
  Agenzia,
  "nome" | "partita_iva" | "codice_fiscale" | "email" | "pec" | "telefono" | "indirizzo" | "cap" | "comune" | "provincia"
>;
const campiDati: { k: keyof Dati; label: string; tipo?: string; mono?: boolean; largo?: boolean; max?: number }[] = [
  { k: "nome", label: "Nome agenzia", largo: true },
  { k: "partita_iva", label: "Partita IVA", mono: true, max: 11 },
  { k: "codice_fiscale", label: "Codice fiscale", mono: true, max: 16 },
  { k: "email", label: "Email", tipo: "email" },
  { k: "pec", label: "PEC", tipo: "email" },
  { k: "telefono", label: "Telefono", tipo: "tel" },
  { k: "indirizzo", label: "Indirizzo", largo: true },
  { k: "cap", label: "CAP", max: 5 },
  { k: "comune", label: "Comune" },
  { k: "provincia", label: "Provincia", max: 2 },
];

function DatiAgenzia() {
  const { profilo, ricaricaProfilo } = useAuth();
  const qc = useQueryClient();
  const [bozza, setBozza] = useState<Dati | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["agenzia", profilo?.agenzia_id],
    queryFn: async () => {
      const { data, error } = await supabase.from("agenzie").select("*").eq("id", profilo!.agenzia_id!).single();
      if (error) throw error;
      return data as Agenzia;
    },
  });
  useEffect(() => {
    if (data) setBozza(Object.fromEntries(campiDati.map((c) => [c.k, data[c.k] ?? ""])) as Dati);
  }, [data]);

  const salva = useMutation({
    mutationFn: async (d: Dati) => {
      const { error } = await supabase.rpc("aggiorna_dati_agenzia", { p: d });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["agenzia"] });
      await ricaricaProfilo();
      toast.success("Dati dell'agenzia salvati");
    },
    onError: (e) => setErrore(e instanceof Error ? e.message : "Salvataggio non riuscito."),
  });

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!bozza) return;
    let msg: string | null = null;
    if (!bozza.nome?.trim()) msg = "Il nome dell'agenzia è obbligatorio.";
    else if (bozza.partita_iva && !/^\d{11}$/.test(bozza.partita_iva.trim())) msg = "La partita IVA deve avere 11 cifre.";
    setErrore(msg);
    if (!msg) salva.mutate(bozza);
  }

  if (isLoading || !bozza)
    return error ? (
      <p role="alert" className="text-sm text-destructive">
        Impossibile caricare i dati dell'agenzia. Ricarica la pagina.
      </p>
    ) : (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" /> Caricamento…
      </p>
    );

  return (
    <form onSubmit={invia} noValidate className="max-w-3xl rounded-xl border bg-card p-6">
      {data?.numero_rui && (
        <p className="mb-5 text-sm">Iscrizione RUI <strong className="font-mono">{data.numero_rui}</strong></p>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        {campiDati.map((c) => (
          <div key={c.k} className={c.largo ? "sm:col-span-2" : undefined}>
            <Campo id={`ag-${c.k}`} label={c.label}>
              <Input
                id={`ag-${c.k}`}
                type={c.tipo ?? "text"}
                maxLength={c.max}
                className={c.mono ? "font-mono" : undefined}
                value={bozza[c.k] ?? ""}
                onChange={(e) => setBozza({ ...bozza, [c.k]: e.target.value })}
              />
            </Campo>
          </div>
        ))}
      </div>
      {errore && (
        <p role="alert" className="mt-5 text-sm text-destructive">
          {errore}
        </p>
      )}
      <Button type="submit" className="mt-6 h-10 px-5" disabled={salva.isPending}>
        {salva.isPending && <Loader2 className="animate-spin" />}
        Salva modifiche
      </Button>
    </form>
  );
}

/* ---------- Conti correnti ---------- */

type Conto = ContoCorrente & { movimenti_bancari: { count: number }[] };
type BozzaConto = Omit<ContoCorrente, "id"> & { id?: string; usato: boolean };
const contoVuoto: BozzaConto = {
  nome: "",
  banca: "",
  codice_omnia: "",
  iban: "",
  intestatario: "",
  attivo: true,
  predefinito: false,
  usato: false,
};

function ContiCorrenti() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const mostraDisattivati = params.get("disattivati") === "1";
  const [bozza, setBozza] = useState<BozzaConto | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const pag = useNumeroPagina();
  const q = useQuery({
    queryKey: ["conti_correnti", pag.pagina, mostraDisattivati],
    queryFn: async () => {
      let elenco = supabase
        .from("conti_correnti")
        .select("*, movimenti_bancari(count)", { count: "exact" });
      if (!mostraDisattivati) elenco = elenco.eq("attivo", true);
      const { data, error, count } = await elenco
        .order("predefinito", { ascending: false })
        .order("nome")
        .order("id")
        .range(...intervallo(pag.pagina));
      if (error) throw error;
      return { righe: data as Conto[], totale: count ?? 0 };
    },
  });

  const salva = useMutation({
    mutationFn: async (b: BozzaConto) => {
      const riga = {
        nome: b.nome.trim(),
        banca: b.banca?.trim() || null,
        codice_omnia: b.codice_omnia?.trim() || null,
        iban: pulisciIban(b.iban),
        intestatario: b.intestatario?.trim() || null,
        attivo: b.attivo,
        predefinito: b.attivo && b.predefinito,
      };
      const { error } = b.id
        ? await supabase.from("conti_correnti").update(riga).eq("id", b.id)
        : await supabase.from("conti_correnti").insert(riga);
      if (error)
        throw new Error(
          error.code === "23505"
            ? "Un altro conto usa già questo IBAN o codice Omnia."
            : "Salvataggio non riuscito. Riprova.",
        );
    },
    onSuccess: (_, b) => {
      qc.invalidateQueries({ queryKey: ["conti_correnti"] });
      toast.success(b.id ? "Conto aggiornato" : "Conto aggiunto");
      setBozza(null);
    },
    onError: (e) => setErrore(e instanceof Error ? e.message : "Salvataggio non riuscito."),
  });

  const elimina = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("conti_correnti").delete().eq("id", id);
      if (error) throw new Error("Il conto ha movimenti collegati: disattivalo invece di eliminarlo.");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["conti_correnti"] });
      toast.success("Conto eliminato");
      setBozza(null);
    },
    onError: (e) => setErrore(e instanceof Error ? e.message : "Eliminazione non riuscita."),
  });

  function apri(c?: Conto) {
    setErrore(null);
    setBozza(
      c
        ? {
            id: c.id,
            nome: c.nome,
            banca: c.banca ?? "",
            codice_omnia: c.codice_omnia ?? "",
            iban: formattaIban(c.iban),
            intestatario: c.intestatario ?? "",
            attivo: c.attivo,
            predefinito: c.predefinito,
            usato: (c.movimenti_bancari[0]?.count ?? 0) > 0,
          }
        : contoVuoto,
    );
  }

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!bozza) return;
    let msg: string | null = null;
    if (!bozza.nome.trim()) msg = "Dai un nome al conto, per esempio «Conto premi».";
    else if (!ibanValido(bozza.iban)) msg = "L'IBAN non è valido: controlla di averlo copiato per intero.";
    setErrore(msg);
    if (!msg) salva.mutate(bozza);
  }

  const ibanScritto = bozza ? pulisciIban(bozza.iban) : "";
  const ibanStato = ibanScritto.length < 15 ? null : ibanValido(ibanScritto);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Il conto predefinito viene proposto quando carichi un estratto conto.
        </p>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={mostraDisattivati}
            onChange={(e) => {
              const p = new URLSearchParams(params);
              p.delete("pagina");
              if (e.target.checked) p.set("disattivati", "1");
              else p.delete("disattivati");
              setParams(p, { replace: true });
            }}
          />
          Mostra disattivati
        </label>
        <Button className="h-10 px-5" onClick={() => apri()}>
          <Plus /> Aggiungi conto
        </Button>
      </div>
      <Elenco
        righe={q.data?.righe}
        paginazione={{ ...pag, totale: q.data?.totale ?? 0 }}
        caricamento={q.isLoading}
        errore={q.error}
        chiave={(r) => r.id}
        vuoto={mostraDisattivati ? "Nessun conto corrente." : "Nessun conto attivo. Aggiungi un conto o riattivane uno disattivato."}
        colonne={[
          {
            titolo: "Conto",
            cella: (r) => (
              <Doppia su={r.nome} giu={[r.banca, r.codice_omnia && `Omnia ${r.codice_omnia}`].filter(Boolean).join(" · ")} />
            ),
          },
          {
            titolo: "IBAN",
            cella: (r) => <span className="whitespace-nowrap font-mono text-[13px]">{formattaIban(r.iban)}</span>,
          },
          { titolo: "Intestatario", cella: (r) => r.intestatario ?? "—" },
          { titolo: "Movimenti", numero: true, cella: (r) => r.movimenti_bancari[0]?.count ?? 0 },
          {
            titolo: "Stato",
            cella: (r) => (
              <span className="inline-flex flex-wrap gap-1.5">
                {r.attivo ? <StatoPill tono="ok">Attivo</StatoPill> : <StatoPill tono="neutro">Disattivato</StatoPill>}
                {r.predefinito && <StatoPill tono="info">Predefinito</StatoPill>}
              </span>
            ),
          },
          {
            titolo: "Azioni",
            numero: true,
            cella: (r) => (
              <Button variant="outline" size="sm" className="h-9" onClick={() => apri(r)} aria-label={`Modifica ${r.nome}`}>
                <Pencil /> Modifica
              </Button>
            ),
          },
        ]}
      />

      <Sheet open={!!bozza} onOpenChange={(o) => !o && setBozza(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetTitle className="text-xl font-bold">{bozza?.id ? bozza.nome || "Conto" : "Nuovo conto corrente"}</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            Dati del conto su cui arrivano i pagamenti.
          </SheetDescription>
          {bozza && (
            <form onSubmit={invia} noValidate className="mt-6 space-y-5">
              <Campo id="c-nome" label="Nome del conto">
                <Input
                  id="c-nome"
                  placeholder="Conto premi"
                  value={bozza.nome}
                  onChange={(e) => setBozza({ ...bozza, nome: e.target.value })}
                  autoFocus
                />
              </Campo>
              <Campo id="c-banca" label="Banca">
                <Input
                  id="c-banca"
                  value={bozza.banca ?? ""}
                  onChange={(e) => setBozza({ ...bozza, banca: e.target.value })}
                />
              </Campo>
              <Campo id="c-omnia" label="Codice conto Omnia" aiuto="Facoltativo. Usa il codice della voce Banca del piano dei conti.">
                <Input
                  id="c-omnia"
                  maxLength={60}
                  value={bozza.codice_omnia ?? ""}
                  onChange={(e) => setBozza({ ...bozza, codice_omnia: e.target.value })}
                />
              </Campo>
              <div className="space-y-1.5">
                <label htmlFor="c-iban" className="eyebrow">
                  IBAN
                </label>
                <Input
                  id="c-iban"
                  className="font-mono uppercase"
                  autoComplete="off"
                  spellCheck={false}
                  value={bozza.iban}
                  onChange={(e) => setBozza({ ...bozza, iban: e.target.value })}
                  aria-describedby="c-iban-stato"
                  aria-invalid={ibanStato === false}
                />
                <p
                  id="c-iban-stato"
                  className={cn(
                    "text-[12px]",
                    ibanStato === false ? "text-destructive" : ibanStato ? "text-success" : "text-muted-foreground",
                  )}
                >
                  {ibanStato === null
                    ? "Puoi incollarlo con o senza spazi."
                    : ibanStato
                      ? "IBAN valido."
                      : "IBAN non valido: manca qualche carattere o ce n'è uno sbagliato."}
                </p>
              </div>
              <Campo id="c-int" label="Intestatario">
                <Input
                  id="c-int"
                  value={bozza.intestatario ?? ""}
                  onChange={(e) => setBozza({ ...bozza, intestatario: e.target.value })}
                />
              </Campo>

              <div className="space-y-3 rounded-lg border bg-muted/60 p-4">
                <Spunta
                  checked={bozza.attivo}
                  onChange={(v) => setBozza({ ...bozza, attivo: v, predefinito: v && bozza.predefinito })}
                  titolo="Conto attivo"
                  testo="Un conto disattivato resta con i suoi movimenti ma non si può più scegliere per nuove importazioni."
                />
                <Spunta
                  checked={bozza.predefinito}
                  disabled={!bozza.attivo}
                  onChange={(v) => setBozza({ ...bozza, predefinito: v })}
                  titolo="Predefinito"
                  testo="Proposto per primo quando importi un estratto conto. Ce n'è uno solo."
                />
              </div>

              {errore && (
                <p role="alert" className="text-sm text-destructive">
                  {errore}
                </p>
              )}
              <div className="flex flex-wrap gap-3 pt-2">
                <Button type="submit" className="h-10 px-5" disabled={salva.isPending}>
                  {salva.isPending && <Loader2 className="animate-spin" />}
                  {bozza.id ? "Salva modifiche" : "Aggiungi conto"}
                </Button>
                <Button type="button" variant="outline" className="h-10" onClick={() => setBozza(null)}>
                  Annulla
                </Button>
                {bozza.id && !bozza.usato && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="ml-auto h-10 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={elimina.isPending}
                    onClick={() =>
                      window.confirm(`Eliminare il conto «${bozza.nome}»? Non si può annullare.`) &&
                      elimina.mutate(bozza.id!)
                    }
                  >
                    Elimina
                  </Button>
                )}
              </div>
              {bozza.id && bozza.usato && (
                <p className="text-[12px] text-muted-foreground">
                  Il conto ha movimenti collegati: non si elimina, ma puoi disattivarlo.
                </p>
              )}
            </form>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function Spunta({
  checked,
  onChange,
  titolo,
  testo,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  titolo: string;
  testo: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex items-start gap-3", disabled && "opacity-60")}>
      <input
        type="checkbox"
        className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block text-sm font-medium">{titolo}</span>
        <span className="block text-[13px] text-muted-foreground">{testo}</span>
      </span>
    </label>
  );
}
