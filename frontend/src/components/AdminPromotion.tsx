import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { intlLocale, useT } from "../i18n";
import { api } from "../lib/api";
import type { AdminPromotion as Data, PromotionMetrics, PromotionRow } from "../lib/types";
import { Select } from "./Select";

function totals(rows: PromotionRow[]) {
  const sum = { visits: 0, returning: 0, bounces: 0, plans: 0, tables: 0 };
  for (const r of rows) {
    sum.visits += r.visits;
    sum.returning += r.returning;
    sum.bounces += r.bounces;
    sum.plans += r.plans;
    sum.tables += r.tables;
  }
  return sum;
}

const periods = [7, 14, 30];
const pageSize = 10;

export function AdminPromotion() {
  const { t, lang } = useT();
  const [params, setParams] = useSearchParams();
  const period = Number(params.get("days"));
  const days = periods.includes(period) ? period : 7;
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ days: number; data?: Data; error?: string }>();
  const [limit, setLimit] = useState(pageSize);
  useEffect(() => {
    let current = true;
    api.adminPromotion(days)
      .then(data => { if (current) setResult({ days, data }); })
      .catch((e: Error) => { if (current) setResult({ days, error: e.message }); });
    return () => { current = false; };
  }, [days, reload]);

  const ru = lang === "ru";
  const platforms = [
    { value: "vk", label: ru ? "ВКонтакте" : "VK" },
    { value: "telegram", label: "Telegram" },
    { value: "dzen", label: ru ? "Дзен" : "Dzen" },
    { value: "ok", label: ru ? "Одноклассники" : "OK" },
    { value: "instagram", label: "Instagram" },
    { value: "youtube", label: "YouTube" },
  ];
  const platform = (key: string) => platforms.find(p => p.value === key)?.label ?? key;
  const source = platforms.find(p => p.value === params.get("source"))?.value ?? "";
  const sort = params.get("sort") === "visits" ? "visits" : "plans";
  const change = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setLimit(pageSize);
  };
  const cur = result?.days === days ? result : undefined;
  const data = cur?.data;
  if (data && !data.enabled) return <p className="admin__hint">{t("admin.metrika.off")}</p>;
  const report = data?.report;
  const rows = report?.rows ?? [];
  const selected = rows.filter(r => !source || r.source === source);
  const total = totals(selected);
  const order = (a: PromotionMetrics, b: PromotionMetrics) => b[sort] - a[sort] || b.visits - a.visits || b.plans - a.plans;
  const sources = platforms.map(p => ({ source: p.value, ...totals(selected.filter(r => r.source === p.value)) }))
    .filter(r => r.visits > 0).sort(order);
  const posts = selected.filter(r => r.content).sort(order);
  const tagged = totals(posts).visits;

  const locale = intlLocale(lang);
  const nf = new Intl.NumberFormat(locale);
  const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const date = (d: string) => new Date(d + "T12:00:00").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const columns: [string, (r: PromotionMetrics) => string][] = [
    [t("admin.metrika.visits"), r => nf.format(r.visits)],
    [t("admin.promo.plans"), r => report?.hasPlans ? nf.format(r.plans) : "—"],
    [t("admin.promo.share"), r => report?.hasPlans && r.visits ? pct.format(r.plans / r.visits) : "—"],
    [t("admin.promo.tables"), r => report?.hasTables ? nf.format(r.tables) : "—"],
    [t("admin.promo.returns"), r => nf.format(r.returning)],
    [t("admin.metrika.bounce"), r => r.visits ? pct.format(r.bounces / r.visits) : "—"],
  ];

  const table = (list: PromotionRow[], isPost: boolean) => (
    <div className="promotion__table">
      <table>
        <thead><tr>
          <th scope="col">{t(isPost ? "admin.promo.post" : "admin.promo.source")}</th>
          {columns.map(([label]) => <th key={label} scope="col">{label}</th>)}
        </tr></thead>
        <tbody>
          {list.map(r => {
            const tag = [r.campaign, r.content].filter(Boolean).join(" / ");
            return <tr key={r.source + "/" + tag}>
              <th scope="row">
                {isPost ? <>
                  {r.title ?? tag}
                  <small>{platform(r.source)}{r.title && " · " + tag}</small>
                </> : <button type="button" className="promotion__source" aria-pressed={source === r.source}
                  onClick={() => change("source", source === r.source ? "" : r.source)}>{platform(r.source)}</button>}
              </th>
              {columns.map(([label, fmt]) => <td key={label} className="num"><span aria-hidden>{label}</span>{fmt(r)}</td>)}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <section className="admin__section promotion">
      <div className="promotion__header">
        <div>
          <h2 className="admin__h2">{t("admin.promo.heading")}</h2>
          {report && <p>{date(report.from)} – {date(report.to)} · {t("admin.promo.period")}</p>}
        </div>
        <div className="promotion__filters">
          <Select aria-label={t("admin.period")} value={String(days)} onChange={v => change("days", v)}
            options={periods.map(n => ({ value: String(n), label: t("admin.days", { n }) }))} />
          <Select aria-label={t("admin.promo.source")} value={source} onChange={v => change("source", v)}
            options={[{ value: "", label: t("admin.promo.all") }, ...platforms]} />
          <Select aria-label={t("admin.promo.sort")} value={sort} onChange={v => change("sort", v)}
            options={[{ value: "plans", label: t("admin.promo.conversion") }, { value: "visits", label: t("admin.promo.visits") }]} />
        </div>
      </div>
      {cur?.error && <div role="alert" className="error-inline">{cur.error}{" "}
        <button type="button" className="btn btn-soft btn-sm" onClick={() => { setResult(undefined); setReload(x => x + 1); }}>{t("offline.retry")}</button>
      </div>}
      {!cur && <p role="status">{t("admin.promo.loading")}</p>}
      {report?.partial && <p role="alert" className="error-inline">{t("admin.promo.partial")}</p>}
      {report && (!selected.length ? <p role="status">{t("admin.promo.empty")}</p> : <>
        <div className="admin__cards">
          {columns.map(([label, fmt]) => <div className="admin__card" key={label}>
            <span className="admin__card-label">{label}</span>
            <b className="admin__card-value num">{fmt(total)}</b>
          </div>)}
        </div>
        {table(sources, false)}
        <p>{t("admin.promo.help")} {(!report.hasPlans || !report.hasTables) && t("admin.promo.unavailable")}</p>
        <div className="promotion__header">
          <h2 className="admin__h2">{t("admin.promo.posts")}</h2>
          <p>{t("admin.promo.tagged")} · <strong>{nf.format(tagged)} / {nf.format(total.visits)}</strong></p>
        </div>
        <p>{t("admin.promo.explanation")}</p>
        {posts.length ? table(posts.slice(0, limit), true) : <p>{t("admin.promo.noTags")}</p>}
        {limit < posts.length && <button className="btn btn-soft promotion__more" type="button" onClick={() => setLimit(n => n + pageSize)}>
          {t("admin.promo.count")} · {nf.format(posts.length - limit)}
        </button>}
      </>)}
    </section>
  );
}
