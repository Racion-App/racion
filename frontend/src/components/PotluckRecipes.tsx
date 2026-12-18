import { useEffect, useRef, useState } from "react";
import { Check, Minus, Plus, Search, Utensils, X } from "lucide-react";
import { langCountry, useT } from "../i18n";
import { potluckText } from "../i18n/potluck";
import { api, type DishResult, type PotluckDish } from "../lib/api";
import { potluckLimit, type DishPick } from "../lib/potluck";
import { Sheet } from "./Sheet";

type Props = {
  guests: number;
  country?: string;
  dishes: PotluckDish[];
  initial?: DishPick[];
  onClose: () => void;
  onApply: (picks: DishPick[]) => void | Promise<string | void>;
};

function Portions({ dish, guests, update, remove }: {
  dish: DishPick; guests: number; update: (n: number) => void; remove: () => void;
}) {
  const { t, lang } = useT();
  const copy = potluckText(lang);
  const value = dish.servings ?? guests;
  return <div className="pt-pick-qty">
    <span>{t("table.portions")}</span>
    <div role="group" aria-label={dish.title}>
      <button type="button" aria-label={copy.minusServing} disabled={value <= 1} onClick={() => update(Math.min(40, value - 1))}><Minus size={16} /></button>
      <input type="text" inputMode="numeric" maxLength={3} value={value || ""} aria-label={t("table.portions") + " · " + dish.title}
        aria-invalid={value < 1 || value > 40} onFocus={e => e.currentTarget.select()}
        onChange={e => {
          const next = e.target.value;
          if (/^\d*$/.test(next)) update(Number(next));
        }} />
      <button type="button" aria-label={copy.plusServing} disabled={value >= 40} onClick={() => update(value + 1)}><Plus size={16} /></button>
    </div>
    <button type="button" aria-label={copy.removeSelected + " · " + dish.title} onClick={remove}><X size={18} /></button>
  </div>;
}

export function PotluckRecipes({ guests, country, dishes, initial = [], onClose, onApply }: Props) {
  const { lang, t } = useT();
  const copy = potluckText(lang);
  const prefix = lang === "ru" ? "" : "/" + lang;
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [results, setResults] = useState<DishResult[]>([]);
  const [total, setTotal] = useState(0);
  const [picks, setPicks] = useState(initial);
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const existing = new Set(dishes.map(d => d.recipeId));
  const selected = picks.filter(d => !existing.has(d.recipeId));
  const capacity = potluckLimit - dishes.length;
  const full = selected.length >= capacity;
  const invalid = selected.find(d => (d.servings ?? guests) < 1 || (d.servings ?? guests) > 40);
  const canApply = !saving && !invalid && selected.length <= capacity && (selected.length > 0 || initial.length > 0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const timer = window.setTimeout(async () => {
      try {
        const page = await api.searchDishes(query.trim(), country || langCountry(lang), controller.signal, offset);
        if (controller.signal.aborted) return;
        setResults(prev => offset ? [...prev, ...page.items] : page.items);
        setTotal(page.total);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query && !offset ? 230 : 0);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [country, lang, query, offset, retry]);

  function searchFor(value: string) {
    if (value === query) return;
    setQuery(value);
    setOffset(0);
    setResults([]);
    setTotal(0);
    setLoading(true);
    if (list.current) list.current.scrollTop = 0;
  }

  function changePicks(next: DishPick[]) {
    setPicks(next);
    setError("");
    if (!next.length) setReview(false);
  }

  async function apply() {
    if (!canApply) return;
    setSaving(true);
    try {
      const message = await onApply(selected);
      if (message) setError(message);
      else onClose();
    } catch {
      setError(copy.addRecipesError);
    } finally { setSaving(false); }
  }

  const rows = review ? selected : results.map(r => ({
    recipeId: r.ID, title: r.Title, image: r.Image, meta: [r.TimeLabel, r.KcalLabel].filter(Boolean).join(" · "),
  }));
  return <Sheet open title={copy.fromCatalog} closeLabel={t("close")} onClose={() => { if (!saving) onClose(); }}>
    <div className="pt-picker ym-hide-content">
      <h2>{copy.fromCatalog}</h2>
      <div className="pt-tabs">
        <button type="button" aria-pressed={!review} onClick={() => setReview(false)}>{copy.findDish}</button>
        <button type="button" aria-pressed={review} disabled={!selected.length} onClick={() => setReview(true)}>
          {copy.selected} · {selected.length}
        </button>
      </div>
      {!review && <div className="pt-pick-search">
        <Search size={19} aria-hidden />
        <input ref={search} type="text" enterKeyHint="search" autoComplete="off" maxLength={120} value={query}
          aria-label={copy.findDish} placeholder={copy.searchHint} onChange={e => searchFor(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        {query && <button type="button" aria-label={t("fit.reset")} onClick={() => { searchFor(""); search.current?.focus(); }}><X size={17} /></button>}
      </div>}
      <div key={String(review)} ref={list} className="pt-pick-list" aria-busy={!review && loading} inert={saving}>
        {review && <p>{copy.portionsHint} · 1–40</p>}
        {rows.map(dish => {
          const { recipeId, title, image } = dish;
          const chosen = selected.find(d => d.recipeId === recipeId);
          const included = existing.has(recipeId);
          return <div className={"pt-pick-row" + (chosen ? " is-chosen" : "")} key={recipeId}>
            <a href={prefix + "/recipe/" + encodeURIComponent(recipeId)} target="_blank" rel="noopener noreferrer">
              {image ? <img src={image} alt="" width="58" height="58" loading="lazy" /> : <Utensils size={24} />}
              <span>{title}
                {included ? <small>{copy.alreadyAdded}</small> : "meta" in dish && <small>{dish.meta}</small>}
              </span>
            </a>
            {chosen || included ? <Check size={20} aria-hidden /> :
              <button type="button" className="pt-pick-plus" disabled={saving || full}
                aria-label={t("add") + " · " + title} onClick={() => changePicks([...selected, { recipeId, title, image }])}>
                <Plus size={21} />
              </button>}
            {chosen && <Portions dish={chosen} guests={guests}
              update={servings => changePicks(selected.map(p => p === chosen ? { ...p, servings } : p))}
              remove={() => changePicks(selected.filter(p => p !== chosen))} />}
          </div>;
        })}
        {!review && (loading ? <div className="skeleton pt-pick-loading" /> :
          failed ? <p role="alert">{copy.loadRecipesError} <button type="button" onClick={() => setRetry(n => n + 1)}>{t("offline.retry")}</button></p> :
          !total ? <p role="status">{copy.noResults}</p> :
          results.length < total && <button className="pt-pick-more" type="button" onClick={() => setOffset(results.length)}>{copy.moreRecipes}</button>)}
      </div>
      <div className="pt-pick-footer">
        {error ? <p role="alert">{error}</p> : invalid ? <p role="alert">{invalid.title} · {copy.range}</p> :
          full && <p role="status">{copy.full}</p>}
        <button className="btn btn-primary" type="button" aria-busy={saving} disabled={!canApply} onClick={apply}>
          <Check size={18} /> {selected.length ? copy.addSelected + " · " + selected.length : initial.length ? t("save") : copy.addSelected}
        </button>
      </div>
    </div>
  </Sheet>;
}
