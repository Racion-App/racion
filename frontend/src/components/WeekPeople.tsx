import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { intlLocale, useT } from "../i18n";
import { slotLabel, type Child, type Day, type Dish, type MemberView, type Plan } from "../lib/types";
import { Sheet } from "./Sheet";

type Props = {
  plan: Plan;
  day: number;
  onDay: (index: number) => void;
  onClose: () => void;
};

function eats(member: MemberView, dish: Dish) {
  return !member.slots?.length || member.slots.includes(dish.slot);
}

// Те же приёмы, что в Child.MealSource и AwayOn в planner/kids.go.
function sharedMeal(kid: Child, day: number, slot: string) {
  const shared = kid.feeding === "mix" ? kid.meals?.[slot] === "shared"
    : kid.feeding === "shared" || (!kid.feeding && kid.sharesMeals);
  if (!shared || day >= 5) return shared;
  switch (kid.away) {
    case "kindergarten": return !["breakfast", "lunch", "snack"].includes(slot);
    case "school": return slot !== "lunch";
    case "schoolBreakfast": return slot !== "breakfast";
    case "schoolBoth": return slot !== "breakfast" && slot !== "lunch";
    default: return true;
  }
}

function childMeals(plan: Plan, day: number) {
  return (plan.params.kids ?? []).map((kid, index) => ({
    kid, index,
    factor: kid.eer && kid.eer > 0 ? plan.kidFactors?.[index] ?? 0 : 0,
    dishes: plan.days[day].dishes.filter(d => sharedMeal(kid, day, d.slot)),
  }));
}

type Children = ReturnType<typeof childMeals>;
type Diner = { name?: string; index: number; factor: number; child: boolean };

// Сверяем все доли с объёмом из плана. Если хотя бы одна доля неизвестна,
// нельзя делить всё блюдо между остальными участниками.
function diners(plan: Plan, dish: Dish, children: Children): Diner[] {
  const members = plan.members ?? [];
  if (plan.basket || plan.occasion || members.length !== plan.params.adults) return [];
  const people: Diner[] = [];
  members.forEach((m, index) => {
    if (eats(m, dish)) people.push({ name: m.name, index, factor: m.factor, child: false });
  });
  for (const { kid, index, factor, dishes } of children) {
    if (dishes.includes(dish)) people.push({ name: kid.name, index, factor, child: true });
  }
  if (people.length < 2 || people.some(p => !(p.factor > 0))) return [];
  const portions = dish.portions || plan.slotPortions?.[dish.slot];
  const expected = people.reduce((n, p) => n + p.factor, 0) * (dish.portionScale || 1);
  return portions && Math.abs(portions - expected) < 0.001 ? people : [];
}

// Округляем накопленный вес, чтобы сумма целых граммов совпадала с показанием весов.
function split(people: Diner[], total: number) {
  const sum = people.reduce((s, p) => s + p.factor, 0);
  let cumulative = 0;
  let allocated = 0;
  return people.map(({ factor }) => {
    cumulative += factor;
    const next = Math.round(total * cumulative / sum);
    const value = next - allocated;
    allocated = next;
    return value;
  });
}

function PortionCalculator({ plan, date, kids }: { plan: Plan; date: Day; kids: Children }) {
  const { t, lang } = useT();
  const [picked, setPicked] = useState(0);
  const [weight, setWeight] = useState("");
  const meals = date.dishes.map(dish => ({ dish, people: diners(plan, dish, kids) })).filter(row => row.people.length);
  const meal = meals[picked] ?? meals[0];
  if (!meal) return null;
  const shares = meal.people.some(p => p.child) ? null : split(meal.people, 100);
  const grams = Number(weight) > 0 ? split(meal.people, Number(weight)) : null;
  return (
    <section className="wp-divide">
      <h3>{t("recipe.portions")}</h3>
      <div className="wp-slots">
        {meals.map(({ dish }, i) => (
          <button type="button" key={dish.slot} aria-pressed={meal.dish === dish}
            onClick={() => { if (dish !== meal.dish) { setPicked(i); setWeight(""); } }}>
            {slotLabel(lang, dish.slot)}
          </button>
        ))}
      </div>
      <p className="wp-dish">{meal.dish.title}</p>
      <label className="wp-weight">
        {t("week.weight")}
        <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={5} autoComplete="off"
          value={weight} placeholder="850" onChange={event => {
            if (/^\d*$/.test(event.target.value)) setWeight(event.target.value);
          }} />
      </label>
      <div className="wp-results" aria-live="polite">
        {meal.people.map(({ index, name, child }, i) => (
          <div className="wp-share" key={child ? "kid-" + index : index}>
            <span>{name?.trim() || (child ? t("quiz.child") + " " + (index + 1) : t("quiz.member.name", { n: index + 1 }))}
              {shares && " · " + shares[i] + "%"}</span>
            {grams && <strong>{t("recipe.g", { 0: grams[i].toLocaleString(intlLocale(lang)) })}</strong>}
          </div>
        ))}
      </div>
    </section>
  );
}

export function WeekPeople({ plan, day, onDay, onClose }: Props) {
  const { t, lang } = useT();
  const current = plan.days[day];
  if (!current) return null;
  const title = t("week.portions");
  const members = plan.members ?? [];
  const kids = childMeals(plan, day);
  const locale = intlLocale(lang);
  const number = (n: number) => Math.round(n).toLocaleString(locale);
  const date = (d: Day) => d.date
    ? new Date(d.date + "T00:00:00").toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })
    : d.label;
  const prev = (day + plan.days.length - 1) % plan.days.length;
  const next = (day + 1) % plan.days.length;
  return (
    <Sheet open title={title} onClose={onClose} closeLabel={t("close")}>
      <div className="week-people ym-hide-content">
        <h2>{title}</h2>
        <div className="wp-pager">
          {plan.days.length > 1 && <button type="button" aria-label={date(plan.days[prev])} onClick={() => onDay(prev)}>
            <ChevronLeft size={18} aria-hidden />
          </button>}
          <strong aria-live="polite">{date(current)}</strong>
          {plan.days.length > 1 && <button type="button" aria-label={date(plan.days[next])} onClick={() => onDay(next)}>
            <ChevronRight size={18} aria-hidden />
          </button>}
        </div>
        {current.skipped ? <p className="wp-note">{t("day.skipped")}</p> : (
          <>
            {!members.length && <p className="wp-note">{plan.params.adults > 0
              ? t("totals.perDay") + " · " + number(current.kcal) + " " + t("kcal")
              : t("plan.kidsonly")}</p>}
            {members.map((m, i) => {
              const meals = current.dishes.filter(d => eats(m, d));
              const total = current.perMember?.length === members.length ? current.perMember[i] : undefined;
              const target = plan.params.adults === 1 && plan.params.kcalTarget > 0 ? plan.params.kcalTarget : m.kcal;
              const full = ["breakfast", "lunch", "dinner"].every(slot => meals.some(d => d.slot === slot));
              const compare = full && target > 0;
              const name = m.name?.trim();
              return (
                <section key={i} className="wp-person">
                  <div className="wp-who">
                    <span aria-hidden="true">{name ? Array.from(name)[0].toLocaleUpperCase(locale) : i + 1}</span>
                    <strong>{name || t("quiz.member.name", { n: i + 1 })}</strong>
                    <small>{m.goalLabel}</small>
                  </div>
                  {!meals.length ? <p className="wp-away">{t("day.skipped")}</p> : (
                    <>
                      {total != null && <>
                        <div className="wp-total"><b>{number(total)}</b>
                          <span>{compare ? t("sc.member.of", { n: number(target) }) : t("kcal")}</span>
                        </div>
                        {compare && <div className="wp-meter" aria-hidden="true">
                          <div style={{ width: Math.min(100, total / target * 100) + "%" }} />
                        </div>}
                      </>}
                      {!full && <p className="wp-away">{t("plan.member.homeOnly")}</p>}
                      {m.factor > 0 && <dl className="wp-meals">
                        {meals.map(d => (
                          <div key={d.slot}>
                            <dt>{slotLabel(lang, d.slot)}</dt>
                            <dd>{number(d.kcal * m.factor)} {t("kcal")}</dd>
                          </div>
                        ))}
                      </dl>}
                    </>
                  )}
                </section>
              );
            })}
            {kids.map(({ kid, index, factor, dishes }) => {
              if (!kid.eer || !(factor > 0)) return null;
              const name = kid.name?.trim();
              return (
                <section key={"kid-" + index} className="wp-person wp-child">
                  <div className="wp-who">
                    <span aria-hidden="true">{name ? Array.from(name)[0].toLocaleUpperCase(locale) : index + 1}</span>
                    <strong>{name || t("quiz.child") + " " + (index + 1)}</strong>
                    <small>{t("energy.personal")}</small>
                  </div>
                  <div className="wp-total"><b>{number(kid.eer)}</b><span>{t("energy.daily")}</span></div>
                  {dishes.length > 0 && <>
                    <p className="wp-away">{t("kid.shared")}</p>
                    <dl className="wp-meals">
                      {dishes.map(d => (
                        <div key={d.slot}>
                          <dt>{slotLabel(lang, d.slot)}</dt>
                          <dd>{d.title}{d.side && " + " + d.side.title}</dd>
                        </div>
                      ))}
                    </dl>
                  </>}
                </section>
              );
            })}
            <PortionCalculator plan={plan} date={current} kids={kids} key={day} />
          </>
        )}
        <div className="wp-footer">
          <button type="button" onClick={onClose}>{t("plan.backToMenu")} <ArrowRight size={17} aria-hidden /></button>
        </div>
      </div>
    </Sheet>
  );
}
