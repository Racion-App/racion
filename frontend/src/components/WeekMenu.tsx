import { useMemo, useState, type CSSProperties } from "react";
import {
  Apple, ArrowRight, CalendarOff, Check, ChevronRight, CircleCheckBig, Clock3, Coffee,
  CookingPot, Ellipsis, GlassWater, Heart, Refrigerator, RefreshCw, Repeat2, Snowflake, Soup, Utensils,
} from "lucide-react";
import { intlLocale, useT } from "../i18n";
import { minutes } from "../lib/format";
import { weekPhoto, weekPhotos } from "../lib/weekPhotos";
import { slotLabel, type Day, type Dish, type Plan } from "../lib/types";
import { memoryText } from "../i18n/tasteMemory";

type Props = {
  plan: Plan;
  day: number;
  week: boolean;
  onDay: (day: number) => void;
  onRecipe: (day: number, index: number, side?: boolean) => void;
  onActions: (day: number, index: number) => void;
  onSwap?: (day: number, slot: string) => void;
  onPeople: () => void;
  done: (day: number, index: number) => boolean;
};

const icons: Partial<Record<string, typeof Coffee>> = {
  breakfast: Coffee, lunch: Soup, dinner: Utensils, snack: Apple, cocktail: GlassWater,
};
const mainSlots = ["breakfast", "lunch", "dinner"];
const upperFirst = (text: string, locale: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

function Photo({ source, eager }: { source?: string; eager: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!source || failed) return <CookingPot className="wm-fallback" size={36} aria-hidden />;
  return <img src={source} alt="" width={768} height={512} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} />;
}

function People({ plan, current, onPeople }: Pick<Props, "plan" | "onPeople"> & { current: Day }) {
  const { t, lang } = useT();
  const locale = intlLocale(lang);
  const kcal = (v: number) => <strong>{Math.round(v).toLocaleString(locale)} <small>{t("kcal")}</small></strong>;
  const members = plan.members ?? [];
  const values = current.perMember;
  const individual = members.length > 0 && values?.length === members.length && values.every(Number.isFinite);
  const partial = mainSlots.some(slot => !current.dishes.some(d => d.slot === slot) ||
    members.some(m => m.slots?.length && !m.slots.includes(slot)));
  return (
    <button className="wm-people ym-hide-content" type="button" onClick={onPeople} title={t("plan.members")} aria-haspopup="dialog">
      <span className="wm-members">
        {individual ? members.map((member, i) => {
          const label = member.name?.trim() || t("quiz.member.name", { n: i + 1 });
          return (
            <span className="wm-person" key={i}>
              <span className="wm-avatar" aria-hidden>{member.name?.trim() ? Array.from(label)[0].toLocaleUpperCase(locale) : i + 1}</span>
              <span className="wm-name">{label}</span>
              {kcal(values[i])}
            </span>
          );
        }) : kcal(current.kcal)}
        {partial && <small className="wm-partial">{t("plan.member.homeOnly")}</small>}
      </span>
      <ChevronRight size={16} aria-hidden />
    </button>
  );
}

type CardProps = Pick<Props, "onRecipe" | "onActions" | "onSwap"> & {
  dish: Dish; source?: string; index: number; day: number; compact: boolean; cooked: boolean;
};

function MealCard({ dish, source, day, index, compact, cooked, onRecipe, onActions, onSwap }: CardProps) {
  const { lang, t } = useT();
  const Icon = icons[dish.slot] ?? Utensils;
  const label = slotLabel(lang, dish.slot);
  const note = dish.leftover ? t("dish.leftover") : dish.batch ? t("filter.tag.batch") : "";
  const prep = dish.prep?.mode;
  const showActions = !dish.leftover;
  const ready = cooked && !dish.leftover;
  const heading = t("dish.open", { title: dish.title });
  return (
    <article className={`wm-card ${compact ? "wm-tile" : "wm-large"}${ready ? " wm-ready" : ""}`}>
      <div className="wm-photo">
        <Photo key={source || dish.recipeId} source={source} eager={!compact || day === 0} />
        {!compact && <span className="wm-label"><Icon size={16} aria-hidden />{label}</span>}
        {compact && ready && <span className="wm-check" title={t("cook.done.short")}><Check size={16} aria-hidden /></span>}
        {dish.picked && !compact && <span className="wm-picked" title={t("taste.selected")}><Heart size={16} fill="currentColor" aria-hidden /></span>}
      </div>
      <div className="wm-body">
        <div className="wm-meta">
          <span>{label}</span>
          {!dish.leftover && dish.timeMin > 0 && (
            <span className="wm-time"><Clock3 size={15} aria-hidden />{minutes(dish.timeMin)}</span>
          )}
          {dish.own && !compact && <span className="wm-own">{t("own.badge")}</span>}
        </div>
        <button type="button" className="wm-recipe" onClick={() => onRecipe(day, index)}
          aria-label={ready ? `${heading} · ${t("cook.done.short")}` : heading} aria-haspopup="dialog">
          {dish.title}
        </button>
        {dish.side && (
          <button type="button" className="wm-side" onClick={() => onRecipe(day, index, true)} aria-haspopup="dialog"
            aria-label={`${t("dish.side")} · ${t("dish.open", { title: dish.side.title })}`}>
            + {dish.side.title}
          </button>
        )}
        {note && <span className="wm-note"><Repeat2 size={14} aria-hidden />{note}</span>}
        {!compact && !dish.leftover && prep && prep !== "fresh" && (
          <span className="wm-note">{prep === "freezer" ? <Snowflake size={14} aria-hidden /> : <Refrigerator size={14} aria-hidden />}{t(`dish.prep.${prep}`)}</span>
        )}
        {!compact && dish.kidPortion && <span className="wm-note">{dish.kidPortion}</span>}
        {!compact && dish.kidNote && <span className="wm-note">{dish.kidNote}</span>}
        <div className="wm-footer">
          {!compact && (
            <span className="wm-open" aria-hidden>
              {ready ? <><CircleCheckBig size={17} />{t("cook.done.short")}</> :
                <>{t(dish.leftover ? "recipe" : "recipe.cook")}<ArrowRight size={17} /></>}
            </span>
          )}
          {showActions && onSwap && !compact && (
            <button type="button" className="wm-swap" onClick={() => onSwap(day, dish.slot)} aria-haspopup="dialog"
              title={t("dish.swap.title")} aria-label={t("dish.swap", { title: dish.title })}>
              <RefreshCw size={16} aria-hidden /><span>{memoryText(lang).swap}</span>
            </button>
          )}
          {showActions && (
            <button type="button" className="wm-actions" onClick={() => onActions(day, index)}
              aria-label={`${t("more")} · ${dish.title}`} title={t("more")} aria-haspopup="dialog">
              <Ellipsis size={18} aria-hidden />{!compact && <span>{t("more")}</span>}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function WeekMenu({ plan, day, week, onDay, onRecipe, onActions, onPeople, onSwap, done }: Props) {
  const { lang, t } = useT();
  const locale = intlLocale(lang);
  const [filter, setFilter] = useState("");
  const photos = useMemo(() => weekPhotos(plan.shopping), [plan.shopping]);
  const { days } = plan;
  if (!days.length) return null;
  const active = days[day] ? day : 0;
  const current = days[active];
  const shortDay = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const longDay = new Intl.DateTimeFormat(locale, { weekday: "long" });
  const longDate = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" });
  // Сохраняем исходный индекс даже при фильтре и повторении одного рецепта.
  const entries = days.map((d, i) => {
    const date = new Date(d.date + "T12:00:00");
    const dishes = d.skipped ? [] : (d.dishes ?? []).map((dish, index) => ({ dish, index, cooked: !dish.leftover && done(i, index) }));
    return {
      date: d.date, short: upperFirst(shortDay.format(date).replace(/\.$/, ""), locale),
      number: date.getDate(), full: upperFirst(longDate.format(date), locale),
      weekday: upperFirst(longDay.format(date), locale), skipped: d.skipped,
      dishes, count: dishes.filter(x => !x.dish.leftover).length, ready: dishes.filter(x => x.cooked).length,
    };
  });
  const present = new Set(entries.flatMap(e => e.dishes.map(x => x.dish.slot)));
  const slots = [...new Set([...(plan.params.slots ?? []), ...present])].filter(slot => present.has(slot));
  const selected = slots.includes(filter) ? filter : "";
  const visible = selected ? [selected] : slots;
  const ready = entries.reduce((sum, e) => sum + e.ready, 0);
  const count = entries.reduce((sum, e) => sum + e.count, 0);
  const showDish = (i: number, entry: typeof entries[number]["dishes"][number]) => (
    <MealCard key={entry.index} {...entry} day={i} compact={week} source={weekPhoto(entry.dish, photos)}
      onRecipe={onRecipe} onActions={onActions} onSwap={onSwap} />
  );
  const duration = (v: number) => v > 0 && <span className="wm-time"><Clock3 size={16} aria-hidden />{minutes(v)}</span>;
  const empty = (skipped?: boolean) => <div className="wm-empty">{skipped && <CalendarOff size={19} aria-hidden />}{t(skipped ? "day.skipped" : "catalog.empty")}</div>;
  const mealCount = week ? visible.length : entries[active].dishes.length;
  const style = {
    "--wm-days": days.length,
    "--wm-columns": mealCount === 4 ? 2 : Math.max(1, Math.min(3, mealCount)),
  } as CSSProperties;
  return (
    <div className="week-menu" style={style}>
      {!week ? (
        <>
          <nav className="wm-strip" aria-label={t("plan.aria")}>
            {entries.map((e, i) => (
              <button type="button" key={e.date} aria-pressed={i === active} onClick={() => onDay(i)}
                aria-label={[e.full, e.skipped && t("day.skipped"), e.ready > 0 && `${t("cook.done.short")} ${e.ready} / ${e.count}`].filter(Boolean).join(" · ")}>
                <span>{e.short}</span><b>{e.number}</b>
                {e.skipped ? <CalendarOff className="wm-away" size={13} aria-hidden /> :
                  e.ready > 0 && <i className={e.count === e.ready ? "wm-complete" : undefined} />}
              </button>
            ))}
          </nav>
          <section id={`day-${current.date}`} className="wm-day">
            <div className="wm-dayhead">
              <div><h2>{entries[active].weekday}</h2>{!current.skipped && duration(current.cookMin)}</div>
              {entries[active].dishes.length > 0 && <People plan={plan} current={current} onPeople={onPeople} />}
            </div>
            {entries[active].dishes.length > 0
              ? <div className="wm-cards">{entries[active].dishes.map(entry => showDish(active, entry))}</div>
              : empty(current.skipped)}
          </section>
        </>
      ) : (
        <>
          <div className="wm-tools">
            <div className="wm-filters" role="group" aria-label={t("own.slot")}>
              {["", ...slots].map(slot => {
                const Icon = icons[slot];
                return (
                  <button type="button" key={slot} aria-pressed={selected === slot} onClick={() => setFilter(slot)}>
                    {Icon && <Icon size={17} aria-hidden />}
                    {slot ? upperFirst(Icon ? t(`slots.${slot}`) : slotLabel(lang, slot), locale) : t("plan.view.all")}
                  </button>
                );
              })}
            </div>
            {count > 0 && <span className="wm-progress"><CircleCheckBig size={17} aria-hidden />{t("cook.done.short")} {ready} / {count}</span>}
          </div>
          <div className={`wm-grid${visible.length === 1 ? " wm-single" : ""}`}>
            {entries.map((e, i) => {
              const shown = e.dishes.filter(({ dish }) => !selected || dish.slot === selected);
              const time = selected ? shown.reduce((v, x) => v + (x.dish.leftover ? 0 : x.dish.timeMin), 0) : days[i].cookMin;
              return (
                <section key={e.date} id={`day-${e.date}`} className="wm-column" aria-label={e.full}>
                  <button type="button" className="wm-heading" onClick={() => onDay(i)} aria-label={e.full}>
                    <strong><span>{e.short}, {e.number}</span><span>{e.full}</span></strong>
                    {!e.skipped && duration(time)}<ChevronRight size={16} aria-hidden />
                  </button>
                  {shown.length ? (
                    <div className="wm-tiles">
                      {visible.map(slot => {
                        const matches = shown.filter(x => x.dish.slot === slot);
                        return matches.length ? matches.map(entry => showDish(i, entry)) :
                          <div key={slot} className="wm-gap" aria-label={slotLabel(lang, slot)}>—</div>;
                      })}
                    </div>
                  ) : empty(e.skipped)}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
