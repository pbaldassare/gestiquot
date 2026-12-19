import writeXlsxFile, { type Cell, type Row } from "write-excel-file/universal-single-thread";
import type { Report, Valore } from "./estratti";

function cella(value: Valore, ruolo: "testata" | "totale" | "riga"): Cell {
  const stile =
    ruolo === "testata"
      ? { fontWeight: "bold" as const, backgroundColor: "#17365D", textColor: "#FFFFFF" }
      : ruolo === "totale"
        ? { fontWeight: "bold" as const, backgroundColor: "#E6EFFB" }
        : {};
  if (typeof value === "number") return { type: Number, value, format: "#,##0.00;[Red]-#,##0.00;0.00", ...stile };
  return { type: String, value: value ?? "", wrap: true, ...stile };
}
export function excel(report: Report) {
  return writeXlsxFile(
    report.tabelle.map((t) => {
      const data: Row[] = [
        [{ type: String, value: report.titolo, fontWeight: "bold", fontSize: 14, textColor: "#17365D" }],
        [report.agenzia + " · " + report.periodo],
        t.colonne.map((x) => cella(x, "testata")),
        ...t.righe.map((r, i) => r.map((v) => cella(v, i === t.righe.length - 1 ? "totale" : "riga"))),
        [],
        ...report.note.map((n) => [n]),
      ];
      return {
        sheet: t.nome,
        orientation: "landscape" as const,
        stickyRowsCount: 3,
        showGridLines: false,
        columns: t.colonne.map((nome, i) => ({
          width: /Dettaglio|Nota/.test(nome)
            ? 58
            : /Cliente|Compagnia|Produttore|Riferimento|Operatore/.test(nome)
              ? 34
              : i === 0
                ? 18
                : 22,
        })),
        data,
      };
    }),
  ).toBlob();
}
