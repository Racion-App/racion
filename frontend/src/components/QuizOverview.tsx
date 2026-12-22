import { Apple, ArrowRight, CalendarDays, ChefHat, ChevronRight, LayoutList, ListOrdered, ShieldAlert, Store as StoreIcon, Target, Users, Wallet } from "lucide-react";
import { useT } from "../i18n";
import { dinnerText } from "../i18n/dinner";
import { productLabels } from "./QuizProducts";
import { budgetMultiplier, quizText, stepReady } from "../lib/quizMode";
import { money } from "../lib/format";
import type { Country, Meta, Params, Store } from "../lib/types";

export function QuizModeSwitch({ pro, change, busy }: { pro: boolean; change: (v: boolean) => void; busy: boolean }) {
  const { lang } = useT();
  const copy = quizText(lang);
  return (
    <div className="quiz-mode" role="group" aria-label={copy.mode}>
      <button type="button" disabled={busy} aria-pressed={!pro} data-mode="steps" onClick={() => change(false)}>
        <ListOrdered size={18} aria-hidden />{copy.steps}
      </button>
      <button type="button" disabled={busy} aria-pressed={pro} data-mode="pro" onClick={() => change(true)}>
        <LayoutList size={18} aria-hidden />{copy.pro}
      </button>
    </div>
  );
}

type Props = {
  secondaryHeading?: boolean;
  p: Params;
  meta: Meta | null;
  country?: Country;
  stores: Store[];
  week: string;
  busy: boolean;
  missingMeal: boolean;
  open: (step: number) => void;
};

export function QuizOverview({ p, meta, country, stores, week, busy, open, missingMeal, secondaryHeading }: Props) {
  const Heading = secondaryHeading ? "h2" : "h1";
  const { t, tn, lang } = useT();
  const copy = quizText(lang);
  const dinner = dinnerText(lang);
  const store = stores.find(x => x.code === p.store);
  const adults = p.members.length, kids = p.kids.length;
  const family = [adults && `${adults} ${tn("people.adults", adults)}`, kids && `${kids} ${tn("people.kids", kids)}`].filter(Boolean).join(" · ");
  const goals = new Set(p.members.map(m => {
    const goal = meta?.goals.find(g => g.id === m.goal)?.label;
    return goal && m.kcalTarget ? goal + " · " + m.kcalTarget + " " + t("kcal") : goal;
  }).filter(Boolean));
  const allergies = p.allergens.map(id => meta?.allergens.find(a => a.id === id)?.label ?? id);
  const labels = productLabels(lang);
  const foods = [p.excludeTags.length + p.exclude.length, p.wants.length, p.have.length]
    .map((count, i) => count ? labels[i] + " " + count : "").filter(Boolean);
  if (p.buyPantry) foods.push(dinner.pantry);
  const styles = [...new Set(p.dinnerPrefs?.map(x => dinner.styles[x.style]).filter(Boolean))];
  const total = p.budgetValue * (p.budgetMode === "week" ? 1 : budgetMultiplier(p));
  const price = country && total > 0 ? money(total, country, lang) + " " + t("totals.budget.week") : "";
  const rows = [
    { key: 1, title: t("quiz.store"), icon: StoreIcon, value: [store?.name, meta?.regions.find(r => r.code === p.region)?.name].filter(Boolean).join(" · ") },
    { key: 2, title: t("plan.family"), icon: Users, value: family },
    { key: 3, title: t("quiz.goal"), icon: Target, value: [...goals].join(", ") + (p.kcalTarget ? ` · ${p.kcalTarget} ${t("kcal")}` : "") },
    { key: 4, title: copy.allergies, icon: ShieldAlert, value: allergies.join(", ") || t("quiz.allergens.none") },
    { key: 5, title: t("cook.products"), icon: Apple, value: foods.join(" · ") || copy.any },
    { key: 6, title: copy.cooking, icon: ChefHat, value: styles.join(", ") || (adults ? t("quiz.prep." + (p.prep || "none")) : t("quiz.prep.kids")) },
    { key: 7, title: adults ? copy.budget : t("quiz.week"), icon: adults ? Wallet : CalendarDays, value: adults ? price : week },
  ];
  return (
    <section className="quiz-overview">
      <div className="quiz-overview__heading">
        <div>
          <Heading className="quiz__title">{copy.week}</Heading>
          <button type="button" disabled={busy} onClick={() => open(7)}><CalendarDays size={16} aria-hidden />{week}<ChevronRight size={15} aria-hidden /></button>
        </div>
        <img src="/quiz-bag.svg" width="104" height="93" alt="" />
      </div>
      <div className="quiz-overview__list">
        {rows.filter(r => r.key !== 3 || adults > 0).map(({ key, title, icon: Icon, value }) => {
          const missing = !stepReady(key, p, stores, meta, missingMeal);
          const hint = key === 6 && missingMeal ? t("quiz.slots.missing") : copy.choose;
          return (
            <button type="button" key={key} className="quiz-overview__row" data-edit={key} onClick={() => open(key)} disabled={busy || !meta}>
              <span className="quiz-overview__icon"><Icon size={22} strokeWidth={1.9} aria-hidden /></span>
              <span className="quiz-overview__text"><b>{title}</b>
                {meta ? <small className={missing ? "is-missing" : "ym-hide-content"}>{missing ? hint : value}</small> : <span className="skeleton" />}
              </span>
              {meta && missing ? <ArrowRight size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}
            </button>
          );
        })}
      </div>
    </section>
  );
}
