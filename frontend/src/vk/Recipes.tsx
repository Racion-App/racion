import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChefHat, Search, Share2, SlidersHorizontal, X } from "lucide-react";
import type { Recipe } from "../lib/types";
import { amount, type Card, type Guide, type Group, type Filters, num, recipe, search, toggle } from "./data";
import { currencySymbol } from "../lib/preferences";
import { shareRecipe } from "./platform";

export type Selection = { id: string; scale: number; leftover?: boolean; country?: string; guide?: Guide & { title: string; image: string } };
export type OpenRecipe = (selection: Selection) => void;

export function Photo({ url }: { url?: string }) {
  const [failed, setFailed] = useState("");
  return <div className="photo">{url && url !== failed ? <img src={url} alt="" loading="lazy"
    onError={() => setFailed(url)} /> : <ChefHat size={28}/>}</div>;
}

export function Catalog({ open, country }: { open: OpenRecipe; country: string }) {
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [filters, setFilters] = useState<Filters>({});
  const panel = useRef<HTMLDialogElement>(null);
  const count = Object.entries(filters).reduce((n, [key, values]) => key === "slot" ? n : n + values.length, 0);
  function choose(group: Group, id: string) {
    const old = filters[group.param] ?? [];
    const next = group.multiple ? toggle(old, id) : old.includes(id) ? [] : [id];
    setFilters({ ...filters, [group.param]: next });
    setOffset(0);
  }
  function choices(group: Group) {
    return group.options.map(({id, label}) =>
      <button key={id} onClick={() => choose(group, id)} aria-pressed={!!filters[group.param]?.includes(id)}>{label}</button>);
  }
  const slots = groups.find(g => g.param === "slot");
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
      search(query.trim(), filters, country, offset, signal).then(r => {
        if (signal.aborted) return;
        if (r.filters) setGroups(r.filters);
        const batch = r.items ?? [];
        setItems(prev => offset ? [...prev, ...batch] : batch);
        setTotal(batch.length ? r.total : offset);
      }).catch(() => { if (!signal.aborted) setError(true); })
        .finally(() => { if (!signal.aborted) setBusy(false); });
    }, query && !offset ? 280 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, filters, country, offset, repeat]);
  return <>
    <h1>Рецепты</h1>
    <div className="vk-search-row"><div className="vk-search"><Search size={20}/><input aria-label="Поиск рецептов" placeholder="Блюдо или продукт" value={query}
      onChange={e => { setQuery(e.target.value); setOffset(0); }}/>
      {query && <button aria-label="Очистить поиск" onClick={() => { setQuery(""); setOffset(0); }}><X size={18}/></button>}
    </div>
    <button className="filter-button" aria-label="Фильтры" disabled={!groups.length} onClick={() => panel.current?.showModal()}>
      <SlidersHorizontal size={19}/>{count || null}
    </button></div>
    <div className="chips vk-slots">
      <button onClick={() => { setFilters({...filters, slot: []}); setOffset(0); }} aria-pressed={!filters.slot?.length}>Все</button>
      {slots && choices(slots)}
    </div>
    <dialog ref={panel} aria-label="Фильтры рецептов">
      <div className="sheetHead row">
        <button onClick={() => panel.current?.close()}><ArrowLeft size={18}/>Назад</button>
        <button onClick={() => {setFilters({});setOffset(0);}}>Сбросить</button>
      </div>
      <div className="filter-groups">{groups.filter(g => g.param !== "slot").map(g =>
        <section key={g.param}><h2>{g.param === "tag" ? "Особенности блюда" : g.label}</h2><div className="chips">{choices(g)}</div></section>
      )}</div>
      <div className="filter-end"><button className="primary" onClick={() => panel.current?.close()}>
        {busy ? "Подбираем…" : error ? "Закрыть" : "Показать рецепты · " + total}
      </button></div>
    </dialog>
    <div className="grid">{items.map(r =>
      <button className="card tile" key={r.ID || r.Href} onClick={() => open({
        id: r.ID, scale: 1, country, guide: r.guide && { ...r.guide, title: r.Title, image: r.Image },
      })}>
        <Photo url={r.Image}/><b>{r.Title}</b><small>{r.guide ? r.SelectionLabel : [r.TimeLabel, r.KcalLabel].filter(Boolean).join(" · ")}</small>
        {r.Money && <strong>{r.Money}</strong>}
      </button>)}</div>
    {busy ? <p role="status" className="hint">Ищем рецепты…</p> : error ?
      <button className="textbtn" onClick={() => setRepeat(repeat + 1)}>Ошибка загрузки. Повторить</button> :
      items.length === 0 ? <p className="hint">Ничего не нашли. Попробуйте другое название или снимите фильтр.</p> :
      items.length < total && <button className="textbtn" onClick={() => setOffset(items.length)}>Показать ещё · {items.length} из {total}</button>}
  </>;
}

export function RecipeSheet({ selected, country, close }: { selected: Selection; country: string; close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [dish, setDish] = useState<Recipe & { jar?: number }>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const { id, scale, leftover, guide } = selected;
  useEffect(() => {
    const node = modal.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (guide) return;
    const controller = new AbortController();
    setError(false);
    recipe(id, country, controller.signal).then(setDish).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [id, retry, country, guide]);

  return <dialog ref={modal} aria-label="Рецепт" onCancel={event => { event.preventDefault(); close(); }}>
    <div className="sheetHead row">
      <button onClick={close}><ArrowLeft size={20}/>Назад</button>
      {(dish || guide) && <button aria-label="Поделиться рецептом" onClick={() => {
        setNotice("");
        void shareRecipe(id, guide?.slug).then(setNotice).catch(e => {
          if (e?.name !== "AbortError") setNotice("Не удалось поделиться рецептом");
        });
      }}><Share2 size={19}/>Поделиться</button>}
    </div>
    {notice && <p className="hint" role="status">{notice}</p>}
    {guide ? <>
      <Photo url={guide.image}/>
      <div className="detail">
        <small>Шеф Марат</small>
        <h1>{guide.title}</h1>
        <h2>Ингредиенты на всё блюдо</h2>
        <ul>{guide.ingredients.map((line, i) => <li className="row" key={i}>{line}</li>)}</ul>
        <h2>Как приготовить</h2>
        <ol>{guide.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
        {guide.source.startsWith("https://") &&
          <a target="_blank" rel="noopener noreferrer" href={guide.source}>Источник · Шеф Марат</a>}
      </div>
    </> : error ? <button className="textbtn" onClick={() => setRetry(retry + 1)}>Не удалось загрузить. Повторить</button>
      : !dish ? <p role="status" className="hint">Загружаем рецепт…</p> : <>
      <Photo url={dish.image}/>
      <div className="detail">
        <small>{dish.jar ? `Банка ${num(dish.jar)} л` : dish.slotLabel} · {dish.timeMin} мин</small>
        <h1>{dish.title}</h1>
        <b>{Math.round(dish.kcal)} ккал · ≈ {dish.cost.toLocaleString("ru-RU", {maximumFractionDigits: 2})} {currencySymbol(country)} за {dish.jar ? "банку" : "порцию"}</b>
        <small>Белки {num(dish.protein)} г · Жиры {num(dish.fat)} г · Углеводы {num(dish.carb)} г</small>
        <p>{dish.description}</p>
        <h2>Ингредиенты</h2>
        <small>{dish.jar ? `На банку ${num(dish.jar)} л` : <>{leftover ? "На сегодня из готового блюда" : "Количество порций"} · {num(scale)}</>}</small>
        <ul>{dish.ingredients.map((ing, i) => <li key={i} className="row">{ing.name}<b>{amount(ing.amount * scale, ing.unit)}</b></li>)}</ul>
        <h2>Как приготовить</h2>
        <ol>{dish.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
        {dish.source && /^https:\/\//.test(dish.source) &&
          <a target="_blank" rel="noopener noreferrer" href={dish.source}>Источник{dish.sourceChannel && " · " + dish.sourceChannel}</a>}
      </div>
    </>}
  </dialog>;
}
