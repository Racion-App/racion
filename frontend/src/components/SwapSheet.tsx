import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Clock3, CookingPot, Heart, Repeat2, Search, ShoppingBasket, Shuffle, X } from "lucide-react";
import { intlLocale, useT } from "../i18n";
import { swapText, type SwapFilter } from "../i18n/swap";
import { api, ApiError } from "../lib/api";
import { approx, dateShort, minutes, money } from "../lib/format";
import { slotLabel, type Dish, type Plan, type SwapContext, type SwapOption } from "../lib/types";
import { weekPhoto, weekPhotos } from "../lib/weekPhotos";
import { Sheet } from "./Sheet";
import "../styles/swap-sheet.scss";

type Props = {
  plan: Plan;
  day: number;
  slot: string;
  current: Dish;
  context: SwapContext;
  onClose: () => void;
  onApply: (recipeId?: string) => void;
  busy: boolean;
  error: string | null;
};

function Photo({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="swap-photo" aria-hidden>
      {src && !failed ? <img src={src} alt="" decoding="async" loading="lazy" onError={() => setFailed(true)} />
        : <CookingPot size={28} />}
    </span>
  );
}

function name(dish: Dish) {
  return dish.side ? `${dish.title} + ${dish.side.title}` : dish.title;
}

function signed(delta: number, label: string) {
  return delta > 0 ? "+" + label : delta < 0 ? "−" + label : label;
}

function DayEnergy({ plan, day, selected }: Pick<Props, "plan" | "day"> & { selected: SwapOption | null }) {
  const { t, lang } = useT();
  const { kcal, skipped } = plan.days[day];
  const perMember = selected ? selected.perMember : plan.days[day].perMember;
  if (skipped || !Number.isFinite(kcal)) return null;
  const members = plan.members ?? [];
  const individual = members.length && perMember?.length === members.length &&
    members.every((m, i) => m.factor > 0 && Number.isFinite(perMember[i]));
  const value = (n: number) => <b>{Math.round(n).toLocaleString(intlLocale(lang))} {t("kcal")}</b>;
  return (
    <div className="swap-day ym-hide-content" aria-live="polite">
      {swapText(lang).daily}
      {individual && perMember ? members.map((member, index) => {
        return (
          <span key={index}>
            {members.length > 1 && (member.name?.trim() || t("quiz.member.name", { n: index + 1 }))} {value(perMember[index])}
          </span>
        );
      }) : value(selected?.dayKcal ?? kcal)}
    </div>
  );
}

function refreshPlan() {
  // При перезагрузке браузер сохраняет переданный из анкеты снимок недели.
  // Убираем только его, чтобы Plan запросил последнюю версию с сервера.
  const state = window.history.state;
  if (state?.usr?.plan) {
    window.history.replaceState({ ...state, usr: { ...state.usr, plan: undefined } }, "");
  }
  window.location.reload();
}

export function SwapSheet({ plan, day, slot, current, context, onClose, onApply, busy, error }: Props) {
  const { t, lang } = useT();
  const copy = swapText(lang);
  const title = t("dish.swap.title");
  const [filter, setFilter] = useState<SwapFilter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState({ offset: 0 });
  const [items, setItems] = useState<SwapOption[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, select] = useState<SwapOption | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const source = useMemo(() => weekPhoto(current, weekPhotos(plan.shopping)), [plan.shopping, current]);
  const term = query.trim();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setLoadError("");
    if (!page.offset) {
      setItems([]);
      select(null);
      if (list.current) list.current.scrollTop = 0;
    }
    const timer = window.setTimeout(async () => {
      try {
        const result = await api.swapOptions(plan.id, day, slot, filter, term, page.offset, signal, context);
        if (signal.aborted) return;
        const focusNext = page.offset && document.activeElement === more.current;
        setItems(previous => page.offset ? previous.concat(result.items) : result.items);
        setTotal(result.total);
        if (focusNext) window.requestAnimationFrame(() => {
          if (!signal.aborted) list.current?.querySelectorAll<HTMLButtonElement>(".swap-card")[page.offset]?.focus();
        });
      } catch (e) {
        if (signal.aborted) return;
        if (e instanceof ApiError && e.status === 409) {
          setItems([]);
          select(null);
          setLoadError(copy.conflict);
        } else if (e instanceof ApiError && (e.message === "plan.noalt" || e.message === t("plan.noalt"))) {
          setItems([]);
          setTotal(0);
        } else {
          setLoadError(e instanceof Error ? e.message : t("api.server"));
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }, term && !page.offset ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [plan.id, day, slot, filter, term, page, context, t, copy]);

  const change = (f: SwapFilter, q: string) => {
    setQuery(q);
    if (f === filter && q.trim() === term) return;
    setFilter(f);
    setPage({ offset: 0 });
  };

  const pantry = plan.shopping.flatMap(group => group.items)
    .reduce((n, it) => n + (it.pantry && !it.atHome && context.supplies.includes(it.ingredientId) ? it.cost : 0), 0);
  const week = plan.totals.cost + pantry + (selected?.costDelta ?? 0);
  const paired = current.batch || current.leftover;
  const empty = !loading && !loadError && items.length === 0;
  const filtered = filter !== "all" || !!term;
  const conflict = loadError === copy.conflict || error === copy.conflict;
  return (
    <Sheet open onClose={() => { if (!busy) onClose(); }} title={title} closeLabel={t("close")}>
      <div className="swap-selection">
        <header className="swap-head">
          <h2>{title}</h2>
          <div className="swap-current">
            <Photo src={source} />
            <div>
              <strong>{name(current)}</strong>
              <span>{slotLabel(lang, slot)} · {dateShort(plan.days[day].date, lang)} · {minutes(current.timeMin)} · {current.kcal} {t("kcal")}</span>
            </div>
          </div>
          {paired && <div className="swap-pair"><Repeat2 size={16} aria-hidden />{copy.both}</div>}
          <div className="swap-search">
            <Search size={18} aria-hidden />
            <input ref={search} type="search" enterKeyHint="search" maxLength={80} aria-label={copy.search}
              placeholder={copy.search} value={query} disabled={busy} onChange={event => change(filter, event.target.value)}
              onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
            {query && <button type="button" disabled={busy} aria-label={copy.clear} onClick={() => {
              change(filter, ""); search.current?.focus();
            }}><X size={16} aria-hidden /></button>}
          </div>
          <div className="swap-filters" role="group" aria-label={t("catalog.filters")}>
            {(Object.keys(copy.filters) as SwapFilter[]).map(id => (
              <button key={id} type="button" disabled={busy} aria-pressed={id === filter} onClick={() => change(id, query)}>
                {id === "favorites" && <Heart size={14} aria-hidden />}{copy.filters[id]}
              </button>
            ))}
          </div>
        </header>
        <div className="swap-results" ref={list} role="group" aria-label={copy.choose}>
          <div className="visually-hidden" role="status">{loading ? copy.loading : !loadError && copy.found + " · " + total}</div>
          <div className="swap-grid" aria-busy={loading}>
            {items.map(item => {
              const { dish, secondDish, costDelta, kcalDelta } = item;
              const active = selected?.dish.recipeId === dish.recipeId;
              const diff = Math.round(kcalDelta);
              return (
                <button key={dish.recipeId} type="button" className="swap-card" disabled={busy}
                  aria-pressed={active} onClick={() => select(active ? null : item)}>
                  <Photo src={item.image} />
                  <span className="swap-card-body">
                    <strong>{item.favorite && <Heart size={14} fill="currentColor" aria-label={copy.filters.favorites} />}{dish.title}</strong>
                    {dish.side && <span>+ {dish.side.title}</span>}
                    <span className="swap-meta">
                      <span><Clock3 size={13} aria-hidden />{minutes(dish.timeMin)}</span>
                      <span>{dish.kcal} {t("kcal")}{diff !== 0 && " (" + signed(diff, String(Math.abs(diff))) + ")"}</span>
                    </span>
                    {item.paired && (secondDish ? <span>{copy.second} · {name(secondDish)} · {minutes(secondDish.timeMin)} · {secondDish.kcal} {t("kcal")}</span>
                      : <span className="swap-pair"><Repeat2 size={15} aria-hidden />{copy.pair}</span>)}
                    <span className={"swap-price" + (costDelta < 0 ? " swap-saving" : "")}>
                      <ShoppingBasket size={15} aria-hidden />
                      <span className="visually-hidden">{copy.weekly} </span>
                      {costDelta === 0 ? copy.unchanged : signed(costDelta, money(Math.abs(costDelta), plan.country, lang))}
                    </span>
                  </span>
                  <span className="swap-check" aria-hidden>{active && <Check size={15} strokeWidth={3} />}</span>
                </button>
              );
            })}
            {loading && !items.length && Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="swap-placeholder skeleton" aria-hidden />
            ))}
          </div>
          {empty && (
            <div className="swap-state">
              <CookingPot size={32} aria-hidden />
              <span>{!filtered ? t("plan.noalt") : filter === "favorites" && !term ? copy.emptyFavorite : copy.empty}</span>
              {filtered && <button type="button" disabled={busy} onClick={() => change("all", "")}>{copy.reset}</button>}
            </div>
          )}
          {loadError && (
            <div className="swap-state" role="alert">
              <span>{loadError}</span>
              {!conflict && <button type="button" disabled={busy} onClick={() => setPage({ ...page })}>{t("offline.retry")}</button>}
            </div>
          )}
          {!loadError && items.length > 0 && items.length < total && (
            <button type="button" ref={more} className="swap-more" aria-disabled={loading || busy}
              onClick={() => { if (!loading && !busy) setPage({ offset: items.length }); }}>
              {loading ? copy.loading : `${t("taste.more")} · ${items.length} / ${total}`}
            </button>
          )}
        </div>
        <footer className="swap-footer">
          {error && !busy && <div className="swap-failure" role="alert">{error}</div>}
          <DayEnergy plan={plan} day={day} selected={selected} />
          <div className="swap-total" aria-live="polite">
            <span>{copy.weekly}</span>
            <strong>{approx(week, plan.country, lang)}</strong>
            {selected && <span>{selected.newProducts ? `${copy.newProducts} · ${selected.newProducts}` : copy.noNew}</span>}
          </div>
          {conflict ? <button type="button" className="swap-apply" onClick={refreshPlan}>{copy.refresh}</button> :
            <button type="button" className={selected ? "swap-apply" : "swap-shuffle"}
              disabled={busy || (!selected && (filtered || empty || !!loadError))} onClick={() => onApply(selected?.dish.recipeId)}>
              {!selected && !busy && !filtered && <Shuffle size={17} aria-hidden />}
              {busy ? copy.applying : selected ? copy.apply : filtered ? copy.choose : copy.random}
            </button>}
        </footer>
      </div>
    </Sheet>
  );
}
