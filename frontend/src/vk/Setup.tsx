import { useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronDown, Minus, Plus, SlidersHorizontal, UsersRound } from "lucide-react";
import type { Meta, Params } from "../lib/types";
import { dateLabel, initialParams, localDate, rub, toggle } from "./data";

type Props = {
  meta: Meta; previous?: Params; busy: boolean; error: string;
  submit: (params: Params) => void; cancel?: () => void;
};

export function Setup({ meta, previous, submit, busy, error, cancel }: Props) {
  const [values, set] = useState<Params>(() => ({
    ...initialParams(), ...previous, startDate: localDate(0), members: [],
    allergens: previous?.allergens ?? [], equipment: previous?.equipment ?? initialParams().equipment,
  }));
  const { adults, budgetValue, slots, equipment, allergens } = values;
  function change(patch: Partial<Params>) { set(current => ({ ...current, ...patch })); }
  const options = (key: "allergens" | "equipment" | "slots") =>
    <div className="chips">{meta[key].map(({ id, label }) => {
      const selected = values[key].includes(id);
      return <button type="button" key={id} aria-pressed={selected}
        disabled={key !== "allergens" && selected && values[key].length === 1}
        onClick={() => change({ [key]: toggle(values[key], id) })}>
        {selected && <Check size={14} />}{label}
      </button>;
    })}</div>;
  const monday = (8 - new Date().getDay()) % 7 || 7;
  const start = values.startDate === localDate(monday) ? monday : 0;
  const stores = meta.stores.filter(x => x.country === "RU" && (!x.regions?.length || x.regions.includes("643")));
  return <>
    <div className="hero">
      <img src="/images/recipes/bowl_chicken_caesar.webp" alt="" />
      <div><span><CalendarDays size={15} />{dateLabel(localDate(start))} — {dateLabel(localDate(start + 6))}</span>
        <h1>Меню на неделю</h1>
        <p>Подберём блюда и посчитаем покупки</p>
      </div>
    </div>
    <form onSubmit={e => { e.preventDefault(); if (!busy && budgetValue > 0) submit({ ...values, startDate: localDate(start) }); }}>
      <fieldset disabled={busy}>
        <div className="card setup">
          <div className="row who">
            <b><UsersRound size={20} />Взрослых</b>
            <div className="counter">
              {[-1, 1].map(delta => {
                const n = adults + delta;
                return <button type="button" key={delta} aria-label={delta > 0 ? "Добавить взрослого" : "Убрать взрослого"}
                  disabled={n < 1 || n > 8} onClick={() => change({ adults: n, budgetValue: Math.round(budgetValue / adults * n) })}>
                  {delta > 0 ? <Plus /> : <Minus />}
                </button>;
              })}
              <strong>{adults}</strong>
            </div>
          </div>
          <div className="row budget"><label htmlFor="budget">Бюджет на неделю</label>
            <span><input id="budget" inputMode="numeric" pattern="[0-9]+" required value={budgetValue || ""}
              onChange={e => { const raw = e.target.value.replace(/\s/g,""); if (/^\d{0,6}$/.test(raw)) change({ budgetValue: Number(raw) }); }} /> ₽</span>
          </div>
          <div className="presets">{meta.budgetPresets.map(p => {
            const amount = p.perDay * adults * 7;
            return <button type="button" key={p.id} aria-pressed={budgetValue === amount}
              onClick={() => change({ budgetValue: amount })}>{rub(amount)}</button>;
          })}</div>
          <small>{budgetValue ? "≈ " + rub(budgetValue / adults / 7) + " в день на человека" : "Введите бюджет в рублях"}</small>
          <h3>Какие приёмы пищи включить?</h3>
          {options("slots")}
        </div>
        <details className="card settings">
          <summary><SlidersHorizontal size={19} /><div><b>Настроить меню</b><small>{allergens.length ? "Исключений по аллергии — " + allergens.length : "Аллергены"}, техника, магазин и даты</small></div><ChevronDown size={18}/></summary>
          <h3>С какого дня начать?</h3>
          <div className="chips">{[0, monday].map(offset => <button key={offset} type="button"
            aria-pressed={start === offset} onClick={() => change({ startDate: localDate(offset) })}>
            {offset === 0 ? "Сегодня" : "С понедельника"} · {dateLabel(localDate(offset))}
          </button>)}</div>
          <h3>Цель</h3>
          <div className="chips">{meta.goals.map(({ id, label }) => <button type="button" key={id}
            aria-pressed={id === values.goal} onClick={() => change({ goal: id, kcalTarget: 0 })}>{label}</button>)}</div>
          <h3>Какие аллергены исключить?</h3>
          {options("allergens")}
          <h3>Что есть на кухне?</h3>
          {options("equipment")}
          <h3>Магазин</h3>
          <div className="chips">{stores.map(s => <button type="button" key={s.code} aria-pressed={s.code === values.store}
            onClick={() => change({ store: s.code })}>{s.name}</button>)}</div>
          <label className="pantry"><input type="checkbox" checked={!!values.buyPantry}
            onChange={e => change({ buyPantry: e.target.checked })}/>Купить также масло, соль и специи</label>
        </details>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="assemble">
          <button type="submit" className="primary" disabled={!budgetValue || !slots.length || !equipment.length}>
            {busy ? "Подбираем блюда…" : <>Собрать меню <ArrowRight size={20}/></>}
          </button>
        </div>
        {cancel && <button className="textbtn" type="button" onClick={cancel}>Оставить прежнюю неделю</button>}
        <p className="hint">Цены примерные, по России. Покупки считаем с учётом упаковок.</p>
      </fieldset>
    </form>
  </>;
}
