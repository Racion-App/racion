import { pageURL } from "../vk/routes";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock, Copy, Flame, Heart, RefreshCw, RotateCcw, Share2, SlidersHorizontal, Users, X } from "lucide-react";
import { Sheet } from "../components/Sheet";
import { Showcase } from "../components/Showcase";
import { SiteFooter } from "../components/SiteFooter";
import { api, ApiError, type TasteCard, type TasteRoom } from "../lib/api";
import { useAuth } from "../lib/auth";
import { memoryFor } from "../lib/tasteMemory";
import { track } from "../lib/analytics";
import { readDraft } from "../lib/draft";
import { usePriceCountry } from "../lib/preferences";
import { rememberNames } from "../lib/names";
import { readJSON, writeJSON, removeKey } from "../lib/storage";
import { useT } from "../i18n";
import type { Params } from "../lib/types";

type Answer = { id: string; yes: boolean };
const recentKey = "racion.taste.recent";
const voteKey = (id: string) => "racion.taste.votes." + id;

function settings(country: string, defaults?: Partial<Params>) {
  const draft = readDraft();
  const values = { ...defaults, ...draft };
  // Не переносим сумму и магазин из анкеты, заполненной в другой валюте.
  const prices: Partial<Params> = draft.country === country ? draft : defaults?.country === country ? defaults : {};
  const params: Params = {
    adults: 2, members: [], kids: [], goal: "", kcalTarget: 0,
    allergens: [], exclude: [], excludeTags: [], equipment: ["stove", "oven", "microwave"],
    slots: ["breakfast", "lunch", "dinner"], wants: [], have: [], ...values,
    country, store: prices.store ?? "", region: country === "RU" ? prices.region ?? "" : "",
    budgetMode: prices.budgetMode ?? "perPersonDay", budgetValue: prices.budgetValue ?? 0,
    collection: "", newYear: undefined,
  };
  if (params.startDate && params.startDate < new Date().toISOString().slice(0, 10)) delete params.startDate;
  return params;
}

export function Taste() {
  const { id = "" } = useParams();
  const { lang } = useT();
  const { loading, user } = useAuth();
  return <Showcase className="taste-shell">
    {!loading && <Round key={id + lang + (user?.id ?? "")} pair={id} account={user?.id} defaults={user?.defaults as Partial<Params> | undefined} />}
    <SiteFooter />
  </Showcase>;
}

function Round({ pair, account, defaults }: { pair: string; account?: string; defaults?: Partial<Params> }) {
  const { lang, t } = useT();
  const prefix = lang === "ru" ? "" : "/" + lang;
  const path = prefix + "/taste";
  const nav = useNavigate();
  const country = usePriceCountry(lang);
  const [initialParams] = useState(() => settings(country, defaults));
  const soloKey = "racion.taste.solo." + (account ?? "guest") + "." + lang;
  const [cards, setCards] = useState<TasteCard[] | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [room, setRoom] = useState<TasteRoom>();
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [missing, setMissing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const [recent] = useState(() => readJSON<{ id: string; until: number } | null>(recentKey, null));
  const [filter, setFilter] = useState("");
  const [exhausted, setExhausted] = useState(false);
  const [priority, setPriority] = useState("");
  const waiting = !!room?.voted && !room.otherVoted;
  const finished = !!room?.voted && room.otherVoted;
  const shareUrl = location.origin + path + "/" + pair;
  const choice = answers.filter(a => a.yes).map(a => a.id);
  const byID = new Map(cards?.map(c => [c.id, c]));
  const selected = (finished ? room?.matches ?? [] : [...choice].reverse())
    .map(id => byID.get(id)).filter((c): c is TasteCard => !!c);
  const seen = new Set(answers.map(a => a.id));
  const pending = (cards ?? []).filter(c => !seen.has(c.id));
  const slots = ["breakfast", "lunch", "dinner", "snack"].filter(slot => cards?.some(c => c.slot === slot));
  const active = pending.some(c => c.slot === filter) ? filter : "";
  const queue = active ? pending.filter(c => c.slot === active) : pending;
  const current = queue.find(c => c.id === priority) ?? queue[0];
  const next = queue.find(c => c !== current) ?? pending.find(c => c !== current);
  const total = (cards ?? []).filter(c => !active || c.slot === active).length;
  const overWeek = slots.some(slot => selected.filter(c => c.slot === slot).length > 7);
  const inReview = !current || review;

  useEffect(() => {
    let active = true;
    setError("");
    if (pair) {
      api.tasteRoom(pair).then(r => {
        if (!active) return;
        setCards(r.cards);
        setRoom(r);
        const saved = readJSON<Answer[]>(voteKey(pair), []);
        if (!r.voted && Array.isArray(saved) && saved.every(a => r.cards.some(c => c.id === a?.id))) setAnswers(saved);
        writeJSON(recentKey, { id: pair, until: Date.now() + 7 * 86400000 });
      }).catch(e => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 404) {
          setMissing(true);
          if (recent?.id === pair) removeKey(recentKey);
        } else setError(t("taste.failed"));
      });
    } else {
      if (!retry) {
        try {
          const saved = JSON.parse(sessionStorage.getItem(soloKey) ?? "null");
          if (saved?.until > Date.now() && Array.isArray(saved.cards) && Array.isArray(saved.answers) &&
            saved.answers.every((a: Answer) => saved.cards.some((c: TasteCard) => c.id === a.id))) {
            setCards(saved.cards);
            setAnswers(saved.answers);
            setReview(saved.review);
            setFilter(saved.filter ?? "");
            setPriority(saved.priority ?? "");
            setExhausted(!!saved.exhausted);
            return;
          }
        } catch { /* недоступно хранилище вкладки */ }
      }
      api.tasteDeck(initialParams, []).then(deck => {
        if (!active) return;
        setCards(deck);
        setExhausted(deck.length < 60);
        setAnswers([]);
        setReview(false);
        track("taste_open", { count: deck.length });
      }).catch(() => { if (active) setError(t("taste.failed")); });
    }
    return () => { active = false; };
  }, [pair, initialParams, retry, soloKey]);

  // При возврате из анкеты сохраняем выбор. Совместимость блюд сервер перепроверяет при сборке.
  useEffect(() => {
    if (pair || !cards) return;
    try {
      if (answers.length || cards.length > 60) sessionStorage.setItem(soloKey, JSON.stringify({ cards, answers, review, filter, priority, exhausted, until: Date.now() + 3600000 }));
      else sessionStorage.removeItem(soloKey);
    } catch { /* в приватной вкладке можно выбирать и без хранилища */ }
  }, [cards, answers, review, filter, priority, exhausted, soloKey, pair]);

  // Пока идёт выбор, хранится только мой черновик. Сервер получает подтверждённый ответ один раз.
  useEffect(() => {
    if (!room || !pair) return;
    if (room.voted) removeKey(voteKey(pair));
    else writeJSON(voteKey(pair), answers);
  }, [answers, pair, room]);

  useEffect(() => {
    if (!waiting || missing) return;
    let active = true;
    async function refresh() {
      if (document.hidden) return;
      try {
        const r = await api.tasteRoom(pair);
        if (active) { setRoom(r); setError(""); }
      } catch (e) {
        if (active && e instanceof ApiError && e.status === 404) setMissing(true);
        else if (active) setError(t("taste.failed"));
      }
    }
    const timer = window.setInterval(refresh, 4500);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [waiting, pair, missing]);

  const pause = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await fn(); }
    catch (e) {
      if (e instanceof ApiError && e.status === 404 && pair) setMissing(true);
      else if (e instanceof ApiError && e.status === 409 && pair) setRetry(x => x + 1);
      else setError(e instanceof Error ? e.message : t("taste.failed"));
    } finally { setBusy(false); }
  };

  function more() {
    if (!cards) return;
    void pause(async () => {
      const fresh = await api.tasteDeck(settings(country, defaults), cards.map(c => c.id));
      setExhausted(fresh.length < 60 || fresh.length + cards.length >= 240);
      if (!fresh.length) return;
      setCards([...cards.filter(c => seen.has(c.id)), ...fresh, ...pending]);
      setFilter("");
      setPriority("");
      setReview(false);
      if (inReview) window.scrollTo(0, 0);
    });
  }
  function undo() {
    const last = answers.at(-1);
    if (!last || busy) return;
    setPriority(last.id);
    if (active && cards?.find(c => c.id === last.id)?.slot !== active) setFilter("");
    setAnswers(a => a.slice(0, -1));
    setReview(false);
    setError("");
  }
  function answer(yes: boolean) {
    if (!current || busy) return;
    setPriority("");
    if (queue.length === 1) setFilter("");
    setAnswers(a => [...a, { id: current.id, yes }]);
    if (pending.length === 1) window.scrollTo(0, 0);
  }
  function invite() {
    void pause(async () => {
      const r = await api.tasteInvite((cards ?? []).map(c => c.id));
      writeJSON(voteKey(r.id), answers);
      track("taste_invite");
      window.location.assign(pageURL(path + "/" + r.id));
    });
  }
  async function share(native: boolean) {
    if (native && window.racionVK?.share) {
      try { await window.racionVK.share(shareUrl); return; }
      catch { /* fall back to browser sharing or copying */ }
    }
    if (native && navigator.share) {
      try { await navigator.share({ title: t("taste.pairTitle"), text: t("taste.invite"), url: shareUrl }); return; }
      catch (e) { if (e instanceof Error && e.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch { setManual(true); }
  }
  function submit() {
    void pause(async () => {
      if (pair && !finished) {
        const result = await api.tasteVote(pair, choice);
        setRoom(result);
        setAnswers([]);
        window.scrollTo(0, 0);
        return;
      }
      // Не перезапускаем голосование при смене страны или региона в шапке.
      const params = settings(country, defaults);
      const plan = await api.tastePlan(params, choice, answers.filter(a => !a.yes).map(a => a.id), pair, memoryFor(params, account));
      if (!pair) {
        try { sessionStorage.removeItem(soloKey); } catch { /* хранилище отключено */ }
      }
      rememberNames(plan);
      track("plan_created", { id: plan.id, cost: plan.totals.cost, source: pair ? "taste_pair" : "taste" });
      nav(prefix + "/plan/" + plan.id, { state: { plan } });
    });
  }

  const settingsLink = <Link to={prefix + "/?s=2"} className="taste-link" title={t("taste.settings")} aria-label={t("taste.settings")}><SlidersHorizontal size={15}/>{t("taste.settings")}</Link>;
  const notice = error && <p className="error-inline" role="alert">{error}{" "}
    {!cards && <button className="btn btn-soft btn-sm" onClick={() => setRetry(i => i + 1)}>{t("offline.retry")}</button>}
  </p>;
  const restart = pair ? <a className="btn btn-soft" href={path}>{t("taste.again")}</a> :
    !exhausted ? <button className="taste-link" onClick={more} disabled={busy}><RefreshCw size={16}/>{t("taste.more")}</button> :
    inReview && !current ? <button className="taste-link" disabled={busy} onClick={() => {
      setAnswers([]); setCards(null); setFilter(""); setPriority(""); setReview(false);
      try { sessionStorage.removeItem(soloKey); } catch { /* без хранилища */ }
      setRetry(x => x + 1);
    }}><RefreshCw size={16}/>{t("plan.restart")}</button> : null;
  const invitation = room?.host && !finished && <div className="taste-invite">
    <strong><Users size={18}/>{t("taste.pair")}</strong>
    <p>{t("taste.pairInfo")}</p>
    <div>
      {(window.racionVK?.share || typeof navigator.share === "function") && <button className="btn btn-primary btn-sm" onClick={() => void share(true)}><Share2 size={16}/>{t("taste.share")}</button>}
      <button className="btn btn-soft btn-sm" onClick={() => void share(false)}>{copied ? <Check size={16}/> : <Copy size={16}/>}{t(copied ? "taste.copied" : "taste.copy")}</button>
    </div>
    {manual && <label>{t("potluck.copyHint")}<input autoFocus readOnly onFocus={e => e.currentTarget.select()} value={shareUrl}/></label>}
    <small>{t("taste.until")}</small>
  </div>;

  const picks = <div className="taste-picks">
    <div className="taste-picks-head">
      <h2><Heart size={20} fill="currentColor"/>{t(finished ? "taste.matches" : "taste.liked")} <b>{selected.length}</b></h2>
      {!inReview && !finished && <button className="taste-link" disabled={!answers.length || busy}
        onClick={() => {setReview(true);window.scrollTo(0,0);}}>
        {t("taste.review")}<ArrowRight size={17}/>
      </button>}
    </div>
    {selected.length > 0 ? <ul>
      {selected.map(c => <li key={c.id}><a href={prefix + "/recipe/" + encodeURIComponent(c.id)} target="_blank" rel="noopener noreferrer">
        <img src={c.image} alt="" loading="lazy"/><span>{c.title}<small>{t("slot." + c.slot)} · {c.timeMin} {t("min")}</small></span>
      </a></li>)}
    </ul> : <p>{t(finished ? "taste.none" : inReview ? "taste.zero" : "taste.lead")}</p>}
    {inReview && !finished && answers.length > 0 && <button className="taste-link" disabled={busy} onClick={() => current ? setReview(false) : undo()}>
      <RotateCcw size={15}/>{t(current ? "taste.back" : "taste.undo")}</button>}
    {inReview && (!finished || selected.length > 0) && <>
      {overWeek && <p>{t("taste.limit")}</p>}
      <p>{t(pair ? (finished ? "taste.joint" : "taste.confirmHint") : "taste.slots")}</p>
      {(selected.length > 0 || (pair && !finished)) &&
        <button className="btn btn-primary" onClick={submit} disabled={busy} aria-busy={busy}>
          {t(pair && !finished ? "taste.finish" : "taste.week")}<ArrowRight size={17}/></button>}
    </>}
    {inReview && exhausted && !current && !pair && cards && cards.length < 240 && <p>{t("taste.exhausted")}</p>}
    {inReview && restart}
  </div>;
  return <main className="taste">
    <header>
      <div className="taste-heading"><a href={prefix + "/"} aria-label={t("home")}><ArrowLeft size={21}/></a>
        <h1>{t(pair ? "taste.pairTitle" : "taste.title")}</h1></div>
      {!pair && cards && cards.length > 0 && <button className="btn btn-soft btn-sm" disabled={busy} onClick={invite}>
        <Users size={17}/>{t("taste.pair")}</button>}
      {room?.host && !finished && !waiting && <button className="btn btn-soft btn-sm taste-quick-share" onClick={() => void share(true)}>
        {copied ? <Check size={16}/> : <Share2 size={16}/>} {t(copied ? "taste.copied" : "taste.share")}</button>}
    </header>
    {!pair && recent && recent.until > Date.now() && <button className="taste-link" onClick={() => location.assign(pageURL(path + "/" + recent.id))}>{t("taste.resume")}<ArrowRight size={15}/></button>}
    {manual && room?.host && !waiting && !finished && <input aria-label={t("potluck.copyHint")} autoFocus readOnly onFocus={e => e.currentTarget.select()} value={shareUrl}/>}
    {notice}
    {missing ? <div className="taste-box"><p>{t("taste.missing")}</p>{restart}</div> :
      !cards ? !error && <div key="loading" className="boot" role="status"><span className="boot__spin"/></div> :
      !cards.length ? <div className="taste-box"><p>{t("taste.empty")}</p>{settingsLink}</div> :
      waiting ? <div className="taste-box"><Check size={32}/><h2>{t("taste.waiting")}</h2><p>{t("taste.pending")}</p>{invitation}{restart}</div> :
      finished || inReview ? <div className="taste-box">{picks}{invitation}</div> :
      current && <div key="deck" className="taste-grid">
        {room && !room.host && <p className="taste-warning">{t("taste.allergen")}</p>}
        <div className="taste-tools">
          {slots.length > 1 && <div className="taste-tabs" role="group" aria-label={t("quiz.slots.aria")}>
            {["", ...slots].map(slot => <button key={slot} aria-pressed={active === slot}
              disabled={busy || (!!slot && !pending.some(c => c.slot === slot))}
              onClick={() => { setPriority(""); setFilter(slot); }}>
              {t(slot ? "filter.slot." + slot : "catalog.all")}
            </button>)}
          </div>}
          {settingsLink}
        </div>
        <SwipeCard card={current} next={next} count={total} index={total-queue.length}
          busy={busy} canUndo={answers.length > 0} undo={undo} answer={answer} />
        {picks}
        {room?.otherVoted && <p>{t("taste.done")}</p>}
        {invitation}
        {!pair && <div className="taste-foot">{restart}<p>{t("taste.settingsHint")}</p></div>}
      </div>}
  </main>;
}

// Фото следующего блюда уже в DOM под текущим. При смене карточки остаются
// на месте и сами кнопки, и фокус клавиатуры. Во время жеста React не перерисовывает страницу.
function SwipeCard({ card, next, count, index, busy, canUndo, undo, answer }: {
  card: TasteCard; next?: TasteCard; count: number; index: number; busy: boolean;
  canUndo: boolean; undo: () => void; answer: (yes: boolean) => void;
}) {
  const { t } = useT();
  const photo = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; start: number } | null>(null);
  const flight = useRef<Animation | null>(null);
  const [details, setDetails] = useState(false);

  useEffect(() => () => {
    flight.current?.cancel();
    flight.current = null;
    drag.current = null;
  }, [card.id]);

  function choose(yes: boolean) {
    const el = photo.current;
    if (!el || busy || flight.current || details) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate) {
      answer(yes);
      return;
    }
    const sign = yes ? 1 : -1;
    const move = el.animate([
      {transform: getComputedStyle(el).transform},
      {transform: "translate3d(" + sign * 105 + "%,0,0)"},
    ], { duration: 205, easing: "cubic-bezier(.33,0,.2,1)", fill: "forwards" });
    flight.current = move;
    move.onfinish = () => {
      if (flight.current === move) answer(yes);
    };
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target instanceof HTMLInputElement ||
          e.defaultPrevented || document.querySelector("dialog[open]") || drag.current) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        choose(e.key === "ArrowRight");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  function start(e: PointerEvent<HTMLDivElement>) {
    if (busy || flight.current || e.button !== 0 || !e.isPrimary || !photo.current) return;
    drag.current = { pointer: e.pointerId, start: e.clientX };
    e.currentTarget.setPointerCapture(e.pointerId);
    photo.current.style.transition = "none";
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== e.pointerId || !photo.current) return;
    const dx = e.clientX - drag.current.start;
    const el = photo.current;
    el.style.transform = "translate3d(" + dx + "px,0,0)";
    el.dataset.direction = Math.abs(dx) < 20 ? "" : dx > 0 ? "like" : "skip";
  }
  function stop(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== e.pointerId || !photo.current) return;
    const dx = e.clientX - drag.current.start;
    drag.current = null;
    const el = photo.current;
    if (e.type === "pointerup" && Math.abs(dx) >= Math.min(78, el.clientWidth * .21)) choose(dx > 0);
    else {
      el.style.transition = "";
      el.style.transform = "";
      el.dataset.direction = "";
    }
  }
  return <section className="taste-swipe" aria-label={t("taste.title")}>
    <article className="taste-card">
      <div className="taste-stage" onPointerDown={start} onPointerUp={stop} onPointerMove={move}
        onLostPointerCapture={stop} onPointerCancel={stop}>
        {[next, card].map(c => c && <div key={c.id} ref={c === card ? photo : undefined}
          className="taste-photo" aria-hidden={c !== card}>
          <img alt={c.title} src={c.image} draggable={false} fetchPriority={c === card ? "high" : "auto"}
            onError={e => { e.currentTarget.hidden = true; }} />
          {c === card && <>
            <em aria-hidden="true" className="like"><Heart fill="currentColor"/>{t("taste.yes")}</em>
            <em aria-hidden="true" className="skip"><X/>{t("taste.pass")}</em>
          </>}
        </div>)}
        <div className="taste-badges">
          <b>{t("slot." + card.slot)}</b>
          <span>{index + 1} / {count}</span>
        </div>
        <div className="taste-progress"><i style={{transform:"scaleX(" + (index + 1) / count + ")"}} /></div>
      </div>
      <div className="taste-panel">
        <div className="taste-caption" aria-live="polite">
          <h2 title={card.title} className={card.title.length > 47 ? "long extra" : card.title.length > 33 ? "long" : ""}>{card.title}</h2>
          <div className="taste-facts">
            <span><Clock size={17}/>{card.timeMin} {t("min")}</span>
            <span><Flame size={17}/>{card.kcal} {t("kcal")} {t("taste.portion")}</span>
          </div>
        </div>
        <button className="taste-ingredients" onClick={() => { if (!flight.current) setDetails(true); }} aria-haspopup="dialog">
          <span><strong>{t("taste.recipes")}</strong><small>{card.ingredients.join(", ")}</small></span><ChevronRight size={19}/>
        </button>
        <div className="taste-vote">
          <button className="skip" disabled={busy} onClick={() => choose(false)}><X size={20}/>{t("taste.pass")}</button>
          <button className="undo" aria-label={t("taste.undo")} title={t("taste.undo")} disabled={!canUndo || busy}
            onClick={() => { if (!flight.current) undo(); }}><RotateCcw size={20}/></button>
          <button className="like" disabled={busy} onClick={() => choose(true)}><Heart size={20} fill="currentColor"/>{t("taste.yes")}</button>
        </div>
      </div>
    </article>
    <Sheet open={details} onClose={() => setDetails(false)} title={card.title} closeLabel={t("close")}>
      <div className="taste-composition"><h2>{card.title}</h2>
        <ul>{card.ingredients.map((ing,i) => <li key={i}>{ing}</li>)}</ul>
      </div>
    </Sheet>
  </section>;
}
