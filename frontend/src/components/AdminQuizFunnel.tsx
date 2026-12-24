import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { intlLocale, useT } from "../i18n";
import { api } from "../lib/api";
import type { QuizFunnelDay } from "../lib/types";

export function AdminQuizFunnel() {
  const { t, lang } = useT();
  const [offset, setOffset] = useState(0);
  const [refresh, reload] = useState(0);
  const [data, setData] = useState<QuizFunnelDay[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    api.adminQuizFunnel()
      .then(rows => { if (current) setData(rows); })
      .catch((e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [refresh]);

  const days = data?.slice(offset, offset + 3);
  const ratio = (value: number, base: number) => base
    ? (value / base).toLocaleString(intlLocale(lang), { style: "percent", maximumFractionDigits: 1 }) : "—";
  const date = (d: QuizFunnelDay) => new Date(d.day + "T00:00:00Z").toLocaleDateString(intlLocale(lang),
    { timeZone: "UTC", day: "2-digit", month: "2-digit" });
  const title = t("admin.funnel.title");
  const row = (label: string, value: (d: QuizFunnelDay) => number | string, highlight = false) =>
    <tr key={label} className={highlight ? "af-highlight" : ""}>
      <th scope="row">{label}</th>
      {days?.map(d => <td key={d.day}>{d.steps.some(Boolean) ? value(d) : "—"}</td>)}
    </tr>;

  return <section className="admin__panel admin-funnel" aria-label={title}>
    <header>
      <div>
        <h2 className="admin__h2">{title}</h2>
        {days?.length ? <span>00:00–{days[0].until} {t("admin.funnel.zone")}</span> : null}
      </div>
      <div className="af-controls">
        <button type="button" aria-label={t("admin.funnel.older")} disabled={!data || offset + 3 >= data.length}
          onClick={() => setOffset(offset + 1)}><ChevronLeft size={18} /></button>
        <button type="button" aria-label={t("admin.funnel.newer")} disabled={!offset}
          onClick={() => setOffset(offset - 1)}><ChevronRight size={18} /></button>
        <button type="button" disabled={!data && !error} aria-label={t("admin.funnel.refresh")}
          onClick={() => { setError(""); setData(undefined); reload(refresh + 1); }}><RefreshCw size={16} /></button>
      </div>
    </header>
    {error ? <p className="error-inline" role="alert">{error}</p> : !days ? <p>…</p> :
      <div aria-live="polite">
        <table aria-label={title}>
          <thead><tr><th scope="col">{t("admin.funnel.open")}</th>
            {days.map(d => <th key={d.day} scope="col"><time dateTime={d.day}>{date(d)}</time></th>)}
          </tr></thead>
          <tbody>
            {row(t("admin.funnel.next"), d => ratio(d.advanced, d.steps[2]), true)}
            {row("3 → 4", d => d.steps[2] ? d.advanced + "/" + d.steps[2] : "—")}
            {row(t("admin.funnel.back"), d => d.returned)}
            {Array.from({ length: 7 }, (_, i) => row((i + 1) + ". " + t("quiz.q" + (i + 1)), d => d.steps[i]))}
            {row(t("admin.funnel.submit"), d => d.submitted)}
            {row(t("admin.funnel.created"), d => d.created)}
            {row(t("admin.funnel.rate"), d => ratio(d.created, d.steps[0]), true)}
          </tbody>
        </table>
        <p>{t("admin.funnel.hint")}</p>
      </div>}
  </section>;
}
