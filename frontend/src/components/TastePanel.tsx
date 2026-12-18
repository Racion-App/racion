import { useEffect, useMemo, useState } from "react";
import { Check, ChefHat, ChevronDown, Heart, RefreshCw, Trash2, Utensils } from "lucide-react";
import { useT } from "../i18n";
import { memoryText } from "../i18n/tasteMemory";
import { dinnerStyle } from "../i18n/dinner";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Dish, Favorite, Params, Plan } from "../lib/types";
import { rememberDish, saveTasteBook, seats, signals, tasteBook, type Seat, type MemoryRow } from "../lib/tasteMemory";
import { weekPhoto, weekPhotos } from "../lib/weekPhotos";
import { Sheet } from "./Sheet";
import "../styles/taste-memory.scss";

type Props = {
  onClose: () => void;
  plan?: Plan;
  family?: Partial<Params>;
  selection?: { day: number; dish: Dish };
  favorites?: Favorite[] | null;
  onFavorites?: (next: Favorite[]) => void;
};

function Picture({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img alt="" src={src} width={54} height={54} onError={() => setFailed(true)} />
    : <span className="tm-fallback"><Utensils size={22} aria-hidden /></span>;
}

export function TastePanel({ onClose, plan, family, selection, favorites, onFavorites }: Props) {
  const { t, lang } = useT();
  const copy = memoryText(lang);
  const { user } = useAuth();
  const uid = user?.id;
  const [book, setBook] = useState(() => tasteBook(uid));
  const [remote, setRemote] = useState<Favorite[] | null>(favorites ?? (uid ? null : []));
  const [member, setMember] = useState(0);
  const [limit, setLimit] = useState(6);
  const [busy, setBusy] = useState(false);
  const [clear, setClear] = useState(false);
  const [error, setError] = useState("");
  const [cuisines, setCuisines] = useState<string[]>([]);
  const people = useMemo(() => seats(plan?.params ?? family ?? {}, plan?.members), [plan, family]);
  const person = people.find(p => p.member === member) ?? people[0];
  const seatName = (s?: Seat) => !s ? copy.other : s.name || (s.member > 8 ? copy.kid + " " + (s.member - 8)
    : s.member ? copy.adult + " " + s.member : copy.all);
  const dish = selection?.dish;
  const image = plan && dish ? weekPhoto(dish, weekPhotos(plan.shopping)) : undefined;
  const rows = book.rows.filter(r => !member || r.seat === person.key);
  const account = !!uid && member === 0;
  const active = account ? remote?.some(f => f.id === dish?.recipeId)
    : rows.some(r => r.seat === person.key && r.recipeId === dish?.recipeId && r.favorite);
  const pinned = new Set(rows.filter(r => r.favorite).map(r => r.recipeId));
  if (account) remote?.forEach(f => pinned.add(f.id));

  useEffect(() => {
    if (favorites) setRemote(favorites);
    if (!uid || favorites) return;
    let live = true;
    api.favorites().then(list => { if (live) setRemote(list ?? []); })
      .catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [uid, favorites]);

  useEffect(() => {
    let live = true;
    setCuisines([]);
    const data = signals(book.rows, people);
    if (!data.length && !uid) return;
    api.tasteCuisines(data, member).then(ids => {
      if (live) setCuisines((ids ?? []).map(id => dinnerStyle(lang, id)).filter(Boolean));
    }).catch(() => { /* История работает и без сети. */ });
    return () => { live = false; };
  }, [book, people, uid, member, lang, remote]);

  async function favorite(item: Favorite, on: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api.favorite(item.id, on);
      const rest = (remote ?? []).filter(f => f.id !== item.id);
      const next = on ? [item, ...rest] : rest;
      setRemote(next);
      onFavorites?.(next);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  function toggle() {
    if (!dish || !selection || !plan) return;
    if (account) {
      void favorite({ id: dish.recipeId, title: dish.title, slot: dish.slot, own: !!dish.own, image }, !active);
    } else {
      setBook(rememberDish(plan, dish, selection.day, uid, "favorite", !active, person.key));
    }
  }

  function save(rows: MemoryRow[], paused = book.paused) {
    setBook(saveTasteBook({ rows, paused }, uid));
    setClear(false);
  }
  const title = dish ? copy.mark : copy.title;
  return <Sheet open title={title} closeLabel={t("close")} onClose={onClose}>
    <section className="tm-panel ym-hide-content">
      <h2>{title}</h2>
      {dish && <div className="tm-dish"><Picture src={image} /><strong>{dish.title}</strong></div>}
      {(people.length > 2 || people.slice(1).some(s => book.rows.some(r => r.seat === s.key))) && <div className="tm-seats" role="group" aria-label={copy.title}>
        {people.map(p => <button key={p.key} type="button" aria-pressed={p.member === member}
          onClick={() => { setMember(p.member); setLimit(6); setClear(false); }}>{seatName(p)}</button>)}
      </div>}
      {dish && <>
        <button type="button" className="tm-favorite" aria-pressed={!!active}
          disabled={busy || (account ? remote === null : book.paused)} onClick={toggle}>
          <Heart size={18} fill={active ? "currentColor" : "none"} />{active ? copy.on : copy.add}
        </button>
        {account && <p>{copy.accountNote}</p>}
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="tm-summary">
        <div><Heart size={17} /><b>{pinned.size}</b><span>{copy.favorite}</span></div>
        <div><ChefHat size={17} /><b>{rows.reduce((n, r) => n + r.cooked.length, 0)}</b><span>{copy.cooked}</span></div>
        <div><RefreshCw size={17} /><b>{rows.reduce((n, r) => n + r.replaced.length, 0)}</b><span>{copy.replaced}</span></div>
      </div>
      {cuisines.length > 0 && <div className="tm-cuisines"><h3>{copy.cuisines}</h3>
        <div>{cuisines.map(c => <span key={c}>{c}</span>)}</div></div>}
      {book.paused && <p role="status">{copy.paused}</p>}
      {!rows.length && !pinned.size && <p>{copy.empty}</p>}
      {rows.length > 0 && <div>
        <h3>{copy.history}</h3>
        {rows.slice(0, limit).map(row => {
          const label = seatName(people.find(p => p.key === row.seat));
          return <div key={row.seat + "/" + row.recipeId} className="tm-row">
            <Picture src={row.image} />
            <span><strong>{row.title}</strong><small>{[
              row.seat && label, row.favorite && copy.on,
              row.cooked.length > 0 && copy.cooked + " × " + row.cooked.length,
              row.replaced.length > 0 && copy.replaced + " × " + row.replaced.length,
            ].filter(Boolean).join(" · ")}</small></span>
            <button type="button" title={copy.remove} aria-label={[copy.remove, row.title, label].join(" · ")}
              onClick={() => save(book.rows.filter(r => r !== row))}><Trash2 size={17} /></button>
          </div>;
        })}
        {rows.length > limit && <button className="tm-more" type="button" onClick={() => setLimit(limit + 12)}>{copy.show}</button>}
      </div>}
      {account && !!remote?.length && <details>
        <summary>{copy.account} · {remote.length} <ChevronDown size={16} /></summary>
        {remote.slice(0, limit).map(f => <div key={f.id} className="tm-row">
          <Picture src={f.image} /><strong>{f.title}</strong>
          <button type="button" disabled={busy} aria-label={f.title} aria-pressed="true" onClick={() => favorite(f, false)}>
            <Heart size={18} fill="currentColor" />
          </button>
        </div>)}
        {remote.length > limit && <button className="tm-more" type="button" onClick={() => setLimit(limit + 12)}>{copy.show}</button>}
      </details>}
      <details className="tm-info">
        <summary>{copy.settings}<ChevronDown size={16} /></summary>
        <p>{copy.hint}</p><p>{copy.local}</p>
      </details>
      <button type="button" role="switch" aria-checked={!book.paused} className="tm-toggle"
        onClick={() => save(book.rows, !book.paused)}>
        {copy.pause}<span><Check size={14} /></span>
      </button>
      {book.rows.length > 0 && (!clear ? <button className="tm-clear" type="button" onClick={() => setClear(true)}>
        {copy.clear}
      </button> : <div className="tm-confirm"><p>{copy.sure} {uid && copy.saved}</p>
        <button type="button" onClick={() => setClear(false)}>{copy.keep}</button>
        <button className="tm-clear" type="button" onClick={() => save([])}>{copy.clear}</button>
      </div>)}
    </section>
  </Sheet>;
}
