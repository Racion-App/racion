import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, Clock3, CookingPot, Flame, Minus, Plus, RotateCcw, Search, ShoppingBasket, Trash2, Users, X } from "lucide-react";
import { SiteFooter } from "../components/SiteFooter";
import { Showcase } from "../components/Showcase";
import { Select } from "../components/Select";
import { Sheet } from "../components/Sheet";
import { StoreMark } from "../components/StoreMark";
import { useConfirm } from "../components/Confirm";
import { api } from "../lib/api";
import { track } from "../lib/analytics";
import { readDraft } from "../lib/draft";
import { usePriceCountry, type Preferences } from "../lib/preferences";
import { clearTable, readTable, setServings, toggleTable, TABLE_MAX, type TableItem } from "../lib/table";
import { approx } from "../lib/format";
import { storesForRegion, type Meta, type Params, type Recipe } from "../lib/types";
import { useLang, useT } from "../i18n";

// Ноль в racion.table означает, что порции меняются вместе с числом гостей.
function Stepper({ label, value, onChange, disabled }: {
  label: string; value: number; onChange: (value: number) => void; disabled: boolean;
}) {
  return <div className="mt-step" role="group" aria-label={label}>
    <button type="button" disabled={disabled || value <= 1} aria-label={`− ${label}`} onClick={() => onChange(value - 1)}><Minus size={17} aria-hidden /></button>
    <output>{value}</output>
    <button type="button" disabled={disabled || value >= 40} aria-label={`+ ${label}`} onClick={() => onChange(value + 1)}><Plus size={17} aria-hidden /></button>
  </div>;
}

function DishPicker({ country, items, add }: {
  country: string; items: TableItem[]; add: (id: string) => void;
}) {
  const { t, lang } = useT();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Awaited<ReturnType<typeof api.searchDishes>>["items"] | null>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setResults(undefined);
    const timer = setTimeout(() => {
      api.searchDishes(query.trim(), country, controller.signal)
        .then(data => { if (!controller.signal.aborted) setResults(data.items ?? []); })
        .catch(() => { if (!controller.signal.aborted) setResults(null); });
    }, query ? 240 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [country, lang, query, retry]);

  return <div className="mt-search">
    <label>
      <Search size={19} aria-hidden />
      <input type="search" autoComplete="off" maxLength={80} aria-label={t("catalog.search")}
        placeholder={t("sc.recipes.query")} value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    <div className="mt-results" key={query}>
      {results === undefined ? <p role="status">{t("recipe.loading")}</p> :
        results === null ? <button type="button" onClick={() => setRetry(n => n + 1)}>{t("offline.retry")}</button> :
        !results.length ? <p role="status">{t("catalog.empty")}</p> :
        results.map(r => {
          const selected = items.some(x => x.id === r.ID);
          return <button type="button" key={r.ID} disabled={selected} onClick={() => add(r.ID)}>
            {r.Image ? <img src={r.Image} alt="" loading="lazy" /> : <CookingPot aria-hidden />}
            <span>{r.Title}<small>{selected ? t("table.added") : `${Math.round(r.Kcal)} ${t("kcal")}`}</small></span>
            {selected ? <Check size={19} aria-hidden /> : <Plus size={19} aria-hidden />}
          </button>;
        })}
    </div>
  </div>;
}

// Обычные рецепты каталога. Подсказки только для быстрого добавления, в расчёт не попадают.
const ideas = ["greek_salad", "potato_baked_rosemary", "bd_lemonade_home"];

export function Table() {
  const { ready } = useLang();
  return ready ? <TableContents /> : null;
}

function TableContents() {
  const nav = useNavigate();
  const confirm = useConfirm();
  const { t, tn, lang } = useT();
  const prefix = lang === "ru" ? "" : "/" + lang;
  const [items, setItems] = useState<TableItem[]>(() => readTable());
  const [draft, setDraft] = useState(readDraft);
  const priceCountry = usePriceCountry(lang);
  const [localCountry, setCountry] = useState("");
  const country = localCountry || priceCountry;
  const region = country === "RU" ? draft.region ?? "" : "";
  const [selectedStore, setStore] = useState(draft.store || "");
  const [guests, setGuests] = useState(Math.min(40, Math.max(1, draft.adults || 4)));
  const [meta, setMeta] = useState<Meta | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingStore, setEditingStore] = useState(false);
  const [picker, setPicker] = useState(false);
  const [retry, setRetry] = useState(0);
  const [recipes, setRecipes] = useState<Record<string, Recipe | null>>({});

  // Выбор в самом столе локальный. Сохранение настроек в шапке заменяет его,
  // в том числе когда поменялся только регион.
  useEffect(() => {
    const sync = (event: Event) => {
      const { country: nextCountry, region } = (event as CustomEvent<Preferences>).detail;
      const current = readDraft();
      setDraft({ ...current, country: nextCountry, region });
      setCountry("");
      setStore(current.store ?? "");
      if (country !== nextCountry) setRecipes({});
      setError(null);
    };
    window.addEventListener("racion:preferences", sync);
    return () => window.removeEventListener("racion:preferences", sync);
  }, [country]);

  useEffect(() => {
    let alive = true;
    setMeta(undefined);
    api.meta(country).then(m => {
      if (!alive) return;
      // Язык интерфейса может соответствовать стране без каталога цен.
      // Сразу показываем, какая страна будет использована, и даём её изменить.
      if (!m.countries.some(c => c.code === country)) {
        const fallback = [m.geoCountry, lang === "pt" ? "PT" : "", "RU"].find(code =>
          m.countries.some(c => c.code === code));
        if (fallback) {
          setEditingStore(true);
          setRecipes({});
          setCountry(fallback);
          return;
        }
      }
      setMeta(m);
    }).catch(() => { if (alive) setMeta(null); });
    return () => { alive = false; };
  }, [country, lang, retry]);

  // Кэш ограничен одной страной и языком. При смене страны даже уже открытым
  // блюдам нужны новые цены. Изменение порций повторного запроса не требует.
  const cache = useMemo(() => new Map<string, Promise<Recipe | null>>(), [country, lang, retry]);
  useEffect(() => { setRecipes({}); }, [cache]);
  useEffect(() => {
    let alive = true;
    const selected = items.map(x => x.id);
    const wanted = new Set(selected.length <= 4 ? [...selected, ...ideas] : selected);
    for (const id of wanted) {
      const request = cache.get(id) ?? api.recipe(id, country).catch(() => null);
      cache.set(id, request);
      request.then(r => {
        if (alive) setRecipes(prev => prev[id] === r ? prev : { ...prev, [id]: r });
      });
    }
    return () => { alive = false; };
  }, [items, country, cache]);

  const stores = storesForRegion(meta?.stores ?? [], country, region);
  const cy = meta?.countries.find(c => c.code === country);
  const shop = stores.find(s => s.code === selectedStore) ?? stores[0];
  const store = shop?.code ?? "";
  const complete = cy && items.every(x => recipes[x.id] && Number.isFinite(recipes[x.id]?.cost));
  const rough = items.reduce((sum, x) => sum + (recipes[x.id]?.cost ?? 0) * (x.servings || guests), 0);
  const canAdd = items.length < TABLE_MAX;
  const suggestions = items.length <= 4 ? ideas.map(id => recipes[id]).filter((r): r is Recipe =>
    !!r?.image && !items.some(x => x.id === r.id)) : [];
  const reload = () => { setError(null); setRetry(n => n + 1); };
  const add = (id: string) => {
    const current = readTable();
    setItems(current.some(x => x.id === id) ? current : toggleTable(id));
    setError(null);
    setPicker(false);
  };

  const build = async () => {
    setBusy(true);
    setError(null);
    try {
      const equipment = draft.equipment?.length ? draft.equipment : ["stove", "oven", "microwave"];
      const plan = await api.createTable(
        items.map(x => ({ recipeId: x.id, servings: x.servings || guests })),
        guests,
        { ...draft, lang, equipment, country, store, region } as Params,
      );
      track("table_built", { dishes: items.length, guests });
      nav(`${prefix}/plan/${plan.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return <Showcase>
    <main className="my-table">
      <header className="mt-head">
        <h1>{t("table.title")}</h1>
        {canAdd && <button className="mt-add" type="button" onClick={() => setPicker(true)} disabled={busy}>
          <Plus size={19} aria-hidden />{t("sc.table.add")}
        </button>}
      </header>

      <div className={"mt-layout" + (items.length ? "" : " mt-layout--empty")}>
        {items.length > 0 ? <>
          <section className="mt-dishes" aria-label={t("table.title")}>
            <div className="mt-guests">
              <span className="mt-icon"><Users size={23} aria-hidden /></span>
              <div><h2>{t("sc.table.size")}</h2><p>{t("sc.table.auto")}</p></div>
              <Stepper label={t("sc.table.guests")} value={guests} onChange={setGuests} disabled={busy} />
            </div>
            {items.length > 2 && <a className="mt-jump" href="#mt-receipt">
              <ShoppingBasket size={19} aria-hidden />{t("sc.table.estimate")}
              <b>{complete && rough > 0 ? approx(rough, cy, lang) : "—"}</b>
              <ChevronDown size={17} aria-hidden />
            </a>}
            <ul className="mt-list">
              {items.map(x => {
                const r = recipes[x.id];
                const n = x.servings || guests;
                const change = (count: number) => {
                  setError(null);
                  setItems(setServings(x.id, count));
                };
                const href = `${prefix}/recipe/${encodeURIComponent(x.id)}`;
                return <li key={x.id} className="mt-dish">
                  {r?.image ? <img className="mt-photo" src={r.image} alt="" loading="lazy" /> :
                    <div className="mt-photo"><CookingPot aria-hidden /></div>}
                  <div className="mt-info">
                    {r ? <>
                      <a className="mt-title" href={href}>{r.title}</a>
                      <p className="mt-meta">
                        <span><Clock3 size={15} aria-hidden />{r.timeMin} {t("min")}</span>
                        <span><Flame size={15} aria-hidden />{Math.round(r.kcal)} {t("recipe.perPortion")}</span>
                      </p>
                    </> : r === null ? <p role="alert">{t("sc.table.unavailable")} <button className="mt-link" onClick={reload}>{t("offline.retry")}</button></p> :
                      <span role="status" className="mt-loading">{t("recipe.loading")}</span>}
                  </div>
                  <button type="button" className="mt-remove" disabled={busy}
                    onClick={() => { setItems(toggleTable(x.id)); setError(null); }}
                    aria-label={`${t("table.remove")} · ${r?.title ?? x.id}`}><X size={19} aria-hidden /></button>
                  <div className="mt-amount">
                    <div className="mt-label">
                      {x.servings ? <button className="mt-link" type="button" disabled={busy} onClick={() => change(0)}>
                        <RotateCcw size={14} aria-hidden />{t("sc.table.reset")}
                      </button> : t("sc.table.portions")}
                    </div>
                    <Stepper label={`${t("sc.table.portions")} · ${r?.title ?? x.id}`} value={n} onChange={change} disabled={busy} />
                    <strong>{cy && r?.cost ? approx(r.cost * n, cy, lang) : "—"}</strong>
                  </div>
                </li>;
              })}
            </ul>
          </section>

          <aside className="mt-basket" aria-labelledby="mt-total" id="mt-receipt">
            <div className="mt-receipt">
              <div className="mt-sum">
                <div><h2 id="mt-total">{t("sc.table.estimate")}</h2>
                  <strong aria-live="polite">{complete && rough > 0 ? approx(rough, cy, lang) : "—"}</strong>
                </div>
                <span className="mt-icon"><ShoppingBasket size={26} aria-hidden /></span>
              </div>
              <div className="mt-stats">
                <span>{items.length} {tn("dishes", items.length)}</span>
                {complete && rough > 0 && <span>{t("sc.table.each")} <b>{approx(rough / guests, cy, lang)}</b></span>}
              </div>
              <details className="mt-shop" open={editingStore} onToggle={e => setEditingStore(e.currentTarget.open)}>
                <summary>
                  <span><small>{t("sc.table.store")}</small>{shop ? `${shop.name} · ${cy?.label ?? country}` : t("quiz.store")}</span>
                  {shop && <StoreMark code={shop.code} name={shop.name} />}
                  <ChevronDown size={18} aria-hidden />
                </summary>
                <fieldset disabled={busy}>
                  <label htmlFor="mt-country">{t("quiz.country")}</label>
                  <Select id="mt-country" value={country} searchable aria-label={t("quiz.country")}
                    onChange={value => {
                      if (country === value) return;
                      setMeta(undefined); setRecipes({}); setCountry(value); setError(null);
                    }}
                    options={(meta?.countries ?? []).map(c => ({ value: c.code, label: `${c.label} · ${c.symbol}` }))} />
                  <label htmlFor="mt-store">{t("quiz.store")}</label>
                  <Select id="mt-store" value={store} aria-label={t("quiz.store")}
                    onChange={value => { setStore(value); setError(null); }}
                    options={stores.map(s => ({ value: s.code, label: s.name }))} />
                </fieldset>
              </details>
              <p className="mt-note">{t("sc.table.note")}</p>
              {meta === null && <button onClick={reload} className="mt-link" type="button">{t("offline.retry")}</button>}
              {error && <p className="error-inline" role="alert">{error}</p>}
              <button type="button" className="mt-build" onClick={build} disabled={busy || !shop || !cy} aria-busy={busy}>
                {busy ? t("plan.loading") : t("sc.table.build")} <ArrowRight size={19} aria-hidden />
              </button>
            </div>
            <button type="button" className="mt-clear" disabled={busy} onClick={async () => {
              if (await confirm({ title: t("sc.table.clear"), ok: t("table.clear"), danger: true })) {
                clearTable(); setItems([]); setError(null);
              }
            }}><Trash2 size={16} aria-hidden />{t("table.clear")}</button>
          </aside>
        </> : <div className="mt-empty">
          <span className="mt-icon"><CookingPot size={28} aria-hidden /></span>
          <p>{t("sc.table.empty")}</p>
          <a className="mt-link" href={prefix + "/collections"}>{t("table.empty.go")} <ArrowRight size={16} aria-hidden /></a>
        </div>}

        {!!suggestions.length && <section className="mt-ideas">
          <header><h2>{t("sc.table.more")}</h2>
            <a className="mt-link" href={prefix + "/recipes"}>{t("page.foot.recipes")} <ArrowRight size={16} aria-hidden /></a></header>
          <div className="mt-picks" key={items.length ? "more" : "start"}>
            {suggestions.map(r => <article key={r.id}>
              <a href={prefix + "/recipe/" + encodeURIComponent(r.id)}>
                <img src={r.image} alt="" loading="lazy" />{r.title}
              </a>
              <button type="button" disabled={busy} onClick={() => add(r.id)} aria-label={`${t("table.add")} · ${r.title}`}><Plus size={20} aria-hidden /></button>
            </article>)}
          </div>
        </section>}
      </div>
      <Sheet open={picker} onClose={() => setPicker(false)} title={t("sc.table.add")} closeLabel={t("close")}>
        {picker && <><h2>{t("sc.table.add")}</h2><DishPicker country={country} items={items} add={add} /></>}
      </Sheet>
    </main>
    <SiteFooter />
  </Showcase>;
}
