import { createPortal } from "react-dom";
import { useEffect } from "react";
import { euro } from "@/lib/formato";
import type { Report } from "@/lib/estratti";

export default function StampaEstratto({ report, fine }: { report: Report; fine: () => void }) {
  useEffect(() => {
    const onEnd = () => fine();
    window.addEventListener("afterprint", onEnd);
    const id = requestAnimationFrame(() => window.print());
    return () => {
      window.removeEventListener("afterprint", onEnd);
      cancelAnimationFrame(id);
    };
  }, [report, fine]);
  return createPortal(
    <article className="gq-estratto hidden print:block">
      <style>
        {
          "@media print { @page {size:A4 landscape; margin:12mm} body > :not(.gq-estratto){display:none!important} body{background:white!important} .gq-estratto{color:black;font-size:9pt} .gq-estratto tr{break-inside:avoid} .gq-estratto h2{break-after:avoid} .gq-estratto table{font-size:8pt;width:100%;margin-bottom:5mm} .gq-estratto td,.gq-estratto th{padding:1.6mm;border-bottom:1px solid #ccc;overflow-wrap:anywhere} .gq-estratto tbody tr:last-child{font-weight:bold} }"
        }
      </style>
      <h1 className="text-xl">{report.titolo}</h1>
      <p className="mb-2">
        {report.agenzia} · {report.periodo}
      </p>
      {report.note.map((n) => (
        <p key={n}>{n}</p>
      ))}
      {report.tabelle.map((t) => (
        <section key={t.nome}>
          <h2 className="mt-4 text-base">{t.nome}</h2>
          <table>
            <thead>
              <tr>
                {t.colonne.map((k) => (
                  <th className="text-left" key={k}>
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.righe.map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) => (
                    <td key={k} className={typeof v === "number" ? "whitespace-nowrap text-right tabular-nums" : ""}>
                      {typeof v === "number" ? euro(v) : (v ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </article>,
    document.body,
  );
}
