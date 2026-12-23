import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChefHat, Search, Share2, X } from "lucide-react";
import type { Recipe } from "../lib/types";
import { amount, type Card, meals, num, recipe, rub, search } from "./data";
import { shareRecipe } from "./platform";

export type Selection = { id: string; scale: number; leftover?: boolean };
export type OpenRecipe = (selection: Selection) => void;

export function Photo({ url }: { url?: string }) {
  const [failed, setFailed] = useState("");
  return <div className="photo">{url && url !== failed ? <img src={url} alt="" loading="lazy"
    onError={() => setFailed(url)} /> : <ChefHat size={28}/>}</div>;
}

export function Catalog({ open }: { open: OpenRecipe }) {
  const [query, setQuery] = useState("");
  const [slot, setSlot] = useState("");
  const [offset, setOffset] = useState(0);
  const [repeat, setRepeat] = useState(0);
  const [items, setItems] = useState<Card[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setBusy(true);
    setError(false);
    if (!offset) setItems([]);
    const timer = setTimeout(() => {
      search(query.trim(), slot, offset, signal).then(r => {
        if (signal.aborted) return;
        const batch = r.items ?? [];
        setItems(prev => offset ? [...prev, ...batch] : batch);
        setTotal(batch.length ? r.total : offset);
      }).catch(() => { if (!signal.aborted) setError(true); })
        .finally(() => { if (!signal.aborted) setBusy(false); });
    }, query && !offset ? 280 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, slot, offset, repeat]);
  return <>
    <h1>Рецепты</h1>
    <div className="search"><Search size={20}/><input aria-label="Поиск рецептов" placeholder="Блюдо или ингредиент" value={query}
      onChange={e => { setQuery(e.target.value); setOffset(0); }}/>
      {query && <button aria-label="Очистить поиск" onClick={() => { setQuery(""); setOffset(0); }}><X size={18}/></button>}
    </div>
    <div className="chips filters">{Object.entries({ "": "Все", ...meals }).map(([id, label]) =>
      <button key={id} onClick={() => { setSlot(id); setOffset(0); }} aria-pressed={id === slot}>{label}</button>)}</div>
    <div className="grid">{items.map(r =>
      <button className="card tile" key={r.ID} onClick={() => open({ id: r.ID, scale: 1 })}>
        <Photo url={r.Image}/><b>{r.Title}</b><small>{r.TimeLabel} · {r.KcalLabel}</small>
      </button>)}</div>
    {busy ? <p role="status" className="hint">Ищем рецепты…</p> : error ?
      <button className="textbtn" onClick={() => setRepeat(repeat + 1)}>Ошибка загрузки. Повторить</button> :
      items.length === 0 ? <p className="hint">Ничего не нашли. Попробуйте другое название или снимите фильтр.</p> :
      items.length < total && <button className="textbtn" onClick={() => setOffset(items.length)}>Показать ещё · {items.length} из {total}</button>}
  </>;
}

export function RecipeSheet({ selected, close }: { selected: Selection; close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [dish, setDish] = useState<Recipe>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const { id, scale, leftover } = selected;
  useEffect(() => {
    const node = modal.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    recipe(id, controller.signal).then(setDish).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [id, retry]);

  return <dialog ref={modal} aria-label="Рецепт" onCancel={event => { event.preventDefault(); close(); }}>
    <div className="sheetHead row">
      <button onClick={close}><ArrowLeft size={20}/>Назад</button>
      {dish && <button aria-label="Поделиться рецептом" onClick={() => {
        setNotice("");
        void shareRecipe(id).then(setNotice).catch(e => {
          if (e?.name !== "AbortError") setNotice("Не удалось поделиться рецептом");
        });
      }}><Share2 size={19}/>Поделиться</button>}
    </div>
    {notice && <p className="hint" role="status">{notice}</p>}
    {error ? <button className="textbtn" onClick={() => setRetry(retry + 1)}>Не удалось загрузить. Повторить</button>
      : !dish ? <p role="status" className="hint">Загружаем рецепт…</p> : <>
      <Photo url={dish.image}/>
      <div className="detail">
        <small>{dish.slotLabel} · {dish.timeMin} мин</small>
        <h1>{dish.title}</h1>
        <b>{Math.round(dish.kcal)} ккал · ≈ {rub(dish.cost)} за порцию</b>
        <p>{dish.description}</p>
        <h2>Ингредиенты</h2>
        <small>{leftover ? "На сегодня из готового блюда" : "Количество порций"} · {num(scale)}</small>
        <ul>{dish.ingredients.map((ing, i) => <li key={i} className="row">{ing.name}<b>{amount(ing.amount * scale, ing.unit)}</b></li>)}</ul>
        <h2>Как приготовить</h2>
        <ol>{dish.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
        {dish.source && /^https:\/\//.test(dish.source) &&
          <a target="_blank" rel="noopener noreferrer" href={dish.source}>Источник{dish.sourceChannel && " · " + dish.sourceChannel}</a>}
      </div>
    </>}
  </dialog>;
}
