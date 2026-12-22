import { useState } from "react";
import { ArrowRight, ChefHat, ChevronRight, Clock3, Flame } from "lucide-react";
import { useT } from "../i18n";
import { approx } from "../lib/format";
import { priceHintKey } from "../lib/preferences";
import type { Country, Meta } from "../lib/types";
import { Welcome } from "./Welcome";
import { Sheet } from "./Sheet";

type Sample = NonNullable<Meta["sample"]>;
type Meal = NonNullable<Sample["days"]>[number]["dishes"][number];

function DishPhoto({ meal }: { meal: Meal }) {
  const [failed, setFailed] = useState(false);
  return meal.image && !failed
    ? <img src={meal.image} alt="" width={68} height={68} onError={() => setFailed(true)} />
    : <span className="home-meal-fallback"><ChefHat size={20} aria-hidden /></span>;
}

function Example({ sample, country }: { sample: Sample; country: Country }) {
  const { t, tn, lang } = useT();
  const [open, show] = useState(false);
  const [day, choose] = useState(0);
  const days = sample.days ?? [];
  const title = t("quiz.sample", { store: sample.store });
  const details = <span className="home-example__facts">
    <span>{sample.dishes} {tn("dishes", sample.dishes)}</span>
    <span>{sample.items} {tn("items", sample.items)}</span>
    <strong>{approx(sample.cost, country, lang)}</strong>
  </span>;
  const summary = <span className="home-example__label"><b>{title}</b>{details}</span>;
  if (!days.length) return <div className="home-example">{summary}</div>;

  return <>
    <button className="home-example" type="button" aria-haspopup="dialog" onClick={() => show(true)}>
      <span className="home-example__photos" aria-hidden>
        {days[0].dishes.slice(0, 3).map(meal => <DishPhoto key={meal.slot} meal={meal} />)}
      </span>
      {summary}
      <span className="home-example__arrow"><ArrowRight size={20} aria-hidden /></span>
    </button>
    <Sheet open={open} onClose={() => show(false)} title={title} closeLabel={t("close")}>
      {open && <div className="home-week">
        <h2>{title}</h2>
        {details}
        <div className="home-week__days" role="group" aria-label={t("quiz.week")}>
          {days.map((d, n) => <button key={n} type="button" aria-pressed={day === n}
            onClick={() => choose(n)}>{d.label}</button>)}
        </div>
        <div className="home-week__meals" aria-live="polite">
          {(days[day] ?? days[0]).dishes.map(meal => {
            const row = <>
              <DishPhoto key={meal.id} meal={meal} />
              <span>
                <small>{t("slot." + meal.slot)}</small>
                <b>{meal.title}</b>
                <span className="home-week__meta">
                  <span><Clock3 size={14} aria-hidden />{meal.minutes} {t("min")}</span>
                  <span><Flame size={14} aria-hidden />{meal.kcal} {t("kcal")}</span>
                </span>
              </span>
            </>;
            return meal.href
              ? <a key={meal.slot} className="home-week__meal" href={meal.href}>{row}<ChevronRight size={18} aria-hidden /></a>
              : <div key={meal.slot} className="home-week__meal">{row}</div>;
          })}
        </div>
        <p>{t(priceHintKey(country.code))}</p>
        <button type="button" className="btn btn-primary" onClick={() => {
          show(false);
          requestAnimationFrame(() => document.getElementById("home-planner")?.scrollIntoView({ block: "start" }));
        }}>{t("page.foot.plan")} <ArrowRight size={18} aria-hidden /></button>
      </div>}
    </Sheet>
  </>;
}

export function HomePreview({ sample, country, loading }: { sample?: Sample; country?: Country; loading: boolean }) {
  const { t } = useT();
  return <section className="home-preview" aria-labelledby="home-title">
    <div className="home-hero">
      <img className="home-hero__photo" src="/images/recipes/bowl_chicken_pesto_quinoa.webp" width={768} height={512} fetchPriority="high" alt="" />
      <Welcome />
      <div className="home-hero__body">
        <h1 id="home-title">{t("quiz.promise")}</h1>
        <p>{t("quiz.trust")}</p>
      </div>
    </div>
    {sample && country && sample.country === country.code
      ? <Example key={country.code} sample={sample} country={country} />
      : loading && <div className="home-example skeleton" aria-hidden />}
  </section>;
}
