import { memo, useMemo, useState } from "react";
import { dateShort } from "../lib/format";
import { weeklyBudgets, type History } from "../lib/monthlyRecap";
import { purchaseLabel } from "../lib/purchaseLabel";
import type { PlanSummary } from "../lib/types";
import { intlLocale, useT } from "../i18n";
import { recapText } from "../i18n/monthlyRecap";
import { BarChart } from "./BarChart";

// Сводка и график используют одни и те же даты и суммы, без повторного запроса.
export const BudgetChart = memo(function BudgetChart({ plans, history }: { plans: PlanSummary[]; history: History }) {
  const { t, lang } = useT();
  const [currency, setCurrency] = useState("");
  const { starts, charts } = useMemo(() => weeklyBudgets(plans, history, new Date()), [plans, history]);
  const active = charts.find(c => c.country.currency === currency) ?? charts[0];
  if (!active) return null;
  const { country, delta, planned, bought } = active;
  const format = (amount: number) => purchaseLabel({ amount, country }, lang, charts.length > 1);
  return (
    <section className="budget" aria-label={t("budget.title")}>
      <div className="budget__head">
        <h3 className="budget__title">{t("budget.title")}</h3>
        <span className="budget__legend">
          <i className="budget__dot budget__dot--plan" /> {t("budget.planned")}
          <i className="budget__dot budget__dot--fact" /> {t("budget.bought")}
        </span>
      </div>
      {charts.length > 1 && <div className="budget__currencies">
        {charts.map(c => <button key={c.country.currency} type="button" onClick={() => setCurrency(c.country.currency)}
          aria-pressed={country.currency === c.country.currency}>{c.country.currency}</button>)}
      </div>}
      <BarChart labels={starts.map(date => dateShort(date, lang))} series={[
        { label: t("budget.planned"), values: planned, color: "fill" },
        { label: t("budget.bought"), values: bought, color: "blue" },
      ]} format={format} height={190} />
      {delta !== null && <div className="budget__foot">
        <p className="budget__delta">{recapText(lang).daily} {" "}
          <b>{delta.toLocaleString(intlLocale(lang), { style: "percent", signDisplay: "exceptZero" })}</b>
        </p>
      </div>}
    </section>
  );
});
