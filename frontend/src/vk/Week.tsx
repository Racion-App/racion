import { money } from "../lib/format";
import { useMemo, useState } from "react";
import { ArrowRight, Check, ChevronRight, RefreshCw, ShoppingBasket, SlidersHorizontal } from "lucide-react";
import type { Dish, Plan } from "../lib/types";
import { weekPhoto, weekPhotos } from "../lib/weekPhotos";
import { amount, dateLabel, localDate, meals, needed, portions, shoppingKey, toggle } from "./data";
import { haptic, readLocal, saveLocal } from "./platform";
import { type OpenRecipe, Photo } from "./Recipes";

type WeekProps = {
  plan: Plan; open: OpenRecipe; edit: () => void; shop: () => void;
  busy: boolean; swap: (day: number, dish: Dish) => void; error: string;
};

function WeekCost({ plan }: { plan: Plan }) {
  const extra = plan.totals.cost - plan.budget.targetWeek;
  return <div className="cost">
    <strong>≈ {money(plan.totals.cost, plan.country)}</strong>
    <small>{plan.store.name} · с учётом упаковок</small>
    {plan.totals.pantryCost > 0 && <small>Если нет базовых продуктов, ещё ≈ {money(plan.totals.pantryCost, plan.country)}</small>}
    {extra >= 0.5 * 10 ** -plan.country.decimals && plan.budget.targetWeek > 0 && <span>На {money(extra, plan.country)} выше бюджета</span>}
  </div>;
}

export function Week({ plan, open, edit, shop, busy, swap, error }: WeekProps) {
  const [day, select] = useState(() => Math.max(0, plan.days.findIndex(d => d.date === localDate(0))));
  const today = plan.days[day];
  const photos = useMemo(() => weekPhotos(plan.shopping), [plan.shopping]);
  return <>
    <div className="row title"><h1>Моя неделя</h1>
      <button disabled={busy} className="action" onClick={edit}><SlidersHorizontal size={17}/>Новое меню</button>
    </div>
    <div className="card row summary">
      <div><small>{dateLabel(plan.days[0].date)} — {dateLabel(plan.days[plan.days.length-1].date)}</small><WeekCost plan={plan}/></div>
      <button className="round" onClick={shop} aria-label="К списку покупок"><ShoppingBasket /></button>
    </div>
    <div className="days">{plan.days.map((d,i) =>
      <button key={i} onClick={() => { select(i); haptic(); }} disabled={busy} aria-pressed={i === day}>
        {new Date(d.date + "T12:00:00").toLocaleDateString("ru", { weekday:"short" })}
        <b>{Number(d.date.slice(-2))}</b>
      </button>)}</div>
    {error && <p role="alert" className="error">{error}</p>}
    {busy && <p className="hint" role="status">Меняем блюдо и пересчитываем покупки…</p>}
    {today.dishes.map(d => {
      const scale = portions(plan, d);
      return <div className="card meal" key={d.slot}>
        <button className="dish" onClick={() => open({ id: d.recipeId, scale, leftover: d.leftover })} disabled={busy}>
          <Photo url={weekPhoto(d, photos)}/>
          <div><span className="label">{meals[d.slot] ?? d.slot}</span><b>{d.title}</b>
            <small>{d.leftover ? "Осталось со вчера" : d.timeMin + " мин"} · {Math.round(d.kcal)} ккал</small>
          </div>
        </button>
        {!d.leftover && <button className="swap" disabled={busy} aria-label={"Заменить блюдо «" + d.title + "»"}
          onClick={() => swap(day, d)}><RefreshCw size={17}/></button>}
        {d.side && <button className="side" onClick={() => open({ id: d.side!.recipeId, scale, leftover: d.leftover })}>Гарнир · {d.side.title}<ChevronRight size={16}/></button>}
      </div>;
    })}
    {plan.warnings?.map((message,i) => <p className="hint" key={i}>{message}</p>)}
    <button className="primary" onClick={shop}>К покупкам <ArrowRight size={20}/></button>
  </>;
}

export function Shopping({ plan, open }: { plan: Plan; open: OpenRecipe }) {
  const key = "checks." + plan.id;
  const [checked, mark] = useState(() => readLocal<string[]>(key, []));
  const [hide, setHide] = useState(false);
  const items = plan.shopping.flatMap(g => g.items).filter(needed);
  const done = items.filter(i => checked.includes(shoppingKey(i))).length;
  return <>
    <h1>Покупки</h1>
    <div className="card summary">
      <WeekCost plan={plan}/>
      <progress value={done} max={items.length || 1} aria-label="Куплено" />
      <div className="row">
        <b>{done === items.length ? "Всё куплено" : "Куплено " + done + " из " + items.length}</b>
        <button className="action" aria-pressed={hide} onClick={() => setHide(!hide)}>{hide ? "Показать всё" : "Скрыть купленное"}</button>
      </div>
    </div>
    {plan.shopping.map(group => {
      const list = group.items.filter(it => needed(it) && (!hide || !checked.includes(shoppingKey(it))));
      if (!list.length) return null;
      return <section className="shopping" key={group.category}>
        <h2>{group.label}</h2><div className="card">{list.map(it => {
          const id = shoppingKey(it);
          const active = checked.includes(id);
          const uses = (it.uses ?? []).filter(u => u.title);
          return <div className="product" key={id}>
            <button role="checkbox" aria-checked={active} onClick={() => {
              const next = toggle(checked, id);
              mark(next); saveLocal(key, next); haptic();
            }}>
              <span className="tick">{active && <Check size={16}/>}</span>
              <span><b>{it.name}</b>
                <small>Купить {amount(it.buy, it.unit)}{it.pieces ? " · ≈ " + it.pieces + " шт." : ""}</small>
                <small>На неделю {amount(it.needed, it.unit)}</small>
              </span><b>{money(it.cost, plan.country)}</b>
            </button>
            {uses.length > 0 && <details><summary>Для каких блюд</summary>
              {uses.map((u,i) => {
                const text = (u.day != null && plan.days[u.day] ? dateLabel(plan.days[u.day].date) + " · " : "") + u.title + " · " + amount(u.amount, it.unit);
                return u.recipeId ? <button className="use" key={i} onClick={() => open({ id: u.recipeId!, scale: u.portions || 1 })}>
                  {text} <ChevronRight size={15}/></button> : <p key={i}>{text}</p>;
              })}
            </details>}
          </div>;
        })}</div>
      </section>;
    })}
  </>;
}
