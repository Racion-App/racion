import { useEffect, useId, useMemo, useState } from "react";
import { ArrowRight, ChevronDown, MapPin } from "lucide-react";
import { useT } from "../i18n";
import { regionCopy } from "../i18n/regions";
import { approx, money } from "../lib/format";
import { basketRows, compareRegions, initialPlaces, sameBasket, type RegionQuotes } from "../lib/regionQuotes";
import type { Plan, ShopItem } from "../lib/types";
import { Select } from "./Select";
import "../styles/_region-comparison.scss";

export function RegionComparison({ plan }: { plan: Plan }) {
  const { lang } = useT();
  const [open, setOpen] = useState(false);
  const panel = useId();
  if (plan.country.code !== "RU" || !plan.id) return null;
  const rows = basketRows(plan);
  if (!rows.length) return null;
  const copy = regionCopy(lang);
  return (
    <section className="region-comparison">
      <button type="button" className="rc-toggle" aria-controls={panel} aria-expanded={open} onClick={() => setOpen(!open)}>
        <MapPin size={19} aria-hidden />{copy.title}<ChevronDown size={18} aria-hidden />
      </button>
      <div id={panel} hidden={!open}>
        {open && <QuotePanel key={JSON.stringify([plan.id, lang, rows.map(i => [i.ingredientId, i.buy])])} plan={plan} rows={rows} />}
      </div>
    </section>
  );
}

function QuotePanel({ plan, rows }: { plan: Plan; rows: ShopItem[] }) {
  const { t, lang } = useT();
  const copy = regionCopy(lang);
  const [data, setData] = useState<RegionQuotes>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const [pair, setPair] = useState<[string, string]>(["", ""]);
  const preferred = plan.params.region || plan.priceSource.regionCode;
  useEffect(() => {
    const controller = new AbortController();
    const url = "/api/plans/" + encodeURIComponent(plan.id) + "/regions?lang=" + encodeURIComponent(lang);
    async function load() {
      const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (!res.ok) throw new Error();
      const quotes: RegionQuotes = await res.json();
      if (controller.signal.aborted) return;
      setPair(initialPlaces(quotes.places, preferred));
      setData(quotes);
    }
    load().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [plan.id, lang, preferred, attempt]);

  const options = useMemo(() => {
    const places = data?.places ?? [];
    const names = new Map(places.map(p => [p.code, p.name]));
    return [...places].sort((a, b) => Number(b.kind === "rf") - Number(a.kind === "rf") || a.name.localeCompare(b.name, "ru"))
      .map(p => ({
        value: p.code,
        label: p.kind === "rf" ? t("quiz.region.all") : p.name,
        sub: p.kind === "city" ? [copy.city, names.get(p.parent)].filter(Boolean).join(" · ") : p.kind === "region" ? copy.region : undefined,
      }));
  }, [data, t, copy.region, copy.city]);

  if (error) return <div className="rc-state" role="alert">
    {t("api.server")} <button type="button" onClick={() => { setError(false); retry(n => n + 1); }}>{t("offline.retry")}</button>
  </div>;
  if (!data) return <div className="rc-state" role="status">{copy.loading}</div>;
  if (options.length < 2 || !sameBasket(rows, data)) return <div className="rc-state" role="status">{copy.missing}</div>;

  const result = compareRegions(data, pair[0], pair[1]);
  const names = new Map(rows.map(row => [row.ingredientId, row.name]));
  const price = (amount: number) => approx(amount, plan.country, lang);
  const amount = (n: number) => money(n, plan.country, lang);
  return (
    <div className="rc-panel">
      <p>{copy.intro}</p>
      <div className="rc-places">
        {pair.map((code, index) => {
          const selected = options.find(o => o.value === code);
          const side = index ? result?.right : result?.left;
          return <div className="rc-side" key={index}>
            <Select searchable value={code} options={options.filter(o => o.value !== pair[1 - index])}
              placeholder={t("quiz.region")} aria-label={t("quiz.region") + " " + (index + 1)}
              onChange={next => setPair(index ? [pair[0], next] : [next, pair[1]])} />
            {selected?.sub && <small>{selected.sub}</small>}
            {result && side != null && <strong className={side < Math.max(result.left, result.right) ? "is-lower" : ""}>{price(side)}</strong>}
          </div>;
        })}
      </div>
      <div role="status" aria-live="polite">
        {result ? <>
          <div className="rc-delta"><span>{copy.delta}</span><strong>{price(Math.abs(result.delta))}</strong></div>
          <p>{copy.coverage.replace("{n}", String(result.paired)).replace("{total}", String(data.items.length))}</p>
        </> : <p>{copy.missing}</p>}
      </div>
      {result && result.differences.length > 0 && <details>
        <summary>{copy.details}</summary>
        <ul>{result.differences.map(item => <li key={item.id}>
          <span>{names.get(item.id)}</span>
          <span>{amount(item.left)} <ArrowRight size={14} aria-hidden /> {amount(item.right)}</span>
        </li>)}</ul>
      </details>}
      <p className="rc-source">{t("price.rosstat")} · {data.period} {data.weeklyDate && t("plan.src.trend", { date: data.weeklyDate })}</p>
    </div>
  );
}
