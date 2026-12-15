import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clock, Copy, Heart, RefreshCw, RotateCcw, Share2, SlidersHorizontal, Users, X } from "lucide-react";
import { TopBar } from "../components/TopBar";
import { SiteFooter } from "../components/SiteFooter";
import { api, ApiError, type TasteCard, type TasteRoom } from "../lib/api";
import { useAuth } from "../lib/auth";
import { track } from "../lib/analytics";
import { readDraft } from "../lib/draft";
import { rememberNames } from "../lib/names";
import { readJSON, writeJSON, removeKey } from "../lib/storage";
import { langCountry, useT } from "../i18n";
import type { Params } from "../lib/types";

type Answer = { id: string; yes: boolean };
const recentKey = "racion.taste.recent";
const voteKey = (id: string) => "racion.taste.votes." + id;

function settings(lang: string, defaults?: Partial<Params>) {
  const values = { ...defaults, ...readDraft() };
  const params: Params = {
    country: langCountry(lang), store: "", region: "", adults: 2, members: [], kids: [],
    budgetMode: "perPersonDay", budgetValue: 0, goal: "", kcalTarget: 0,
    allergens: [], exclude: [], excludeTags: [], equipment: ["stove", "oven", "microwave"],
    slots: ["breakfast", "lunch", "dinner"], wants: [], have: [], ...values,
    collection: "", newYear: undefined,
  };
  if (params.startDate && params.startDate < new Date().toISOString().slice(0, 10)) delete params.startDate;
  return params;
}

export function Taste() {
  const { id = "" } = useParams();
  const { lang } = useT();
  const { loading, user } = useAuth();
  return <div className="shell taste-shell">
    <TopBar />
    {!loading && <Round key={id + lang + (user?.id ?? "")} pair={id} account={user?.id} defaults={user?.defaults as Partial<Params> | undefined} />}
    <SiteFooter />
  </div>;
}

function Round({ pair, account, defaults }: { pair: string; account?: string; defaults?: Partial<Params> }) {
  const { lang, t } = useT();
  const prefix = lang === "ru" ? "" : "/" + lang;
  const path = prefix + "/taste";
  const nav = useNavigate();
  const [params] = useState(() => settings(lang, defaults));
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
  const previous = useRef<string[]>([]);
  const waiting = !!room?.voted && !room.otherVoted;
  const finished = !!room?.voted && room.otherVoted;
  const shareUrl = location.origin + path + "/" + pair;
  const choice = answers.filter(a => a.yes).map(a => a.id);
  const selected = (cards ?? []).filter(c => (finished ? room?.matches : choice)?.includes(c.id));
  const current = cards?.[answers.length];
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
        if (!r.voted && Array.isArray(saved) && saved.every((a, i) => a?.id === r.cards[i]?.id)) setAnswers(saved);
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
            saved.answers.every((a: Answer, i: number) => a.id === saved.cards[i]?.id)) {
            setCards(saved.cards);
            setAnswers(saved.answers);
            setReview(saved.review);
            return;
          }
        } catch { /* недоступно хранилище вкладки */ }
      }
      api.tasteDeck(params, previous.current).then(deck => {
        if (!active) return;
        setCards(deck);
        setAnswers([]);
        setReview(false);
        track("taste_open", { count: deck.length });
      }).catch(() => { if (active) setError(t("taste.failed")); });
    }
    return () => { active = false; };
  }, [pair, params, retry, soloKey]);

  // При возврате из анкеты сохраняем выбор. Совместимость блюд сервер перепроверяет при сборке.
  useEffect(() => {
    if (pair || !cards) return;
    try {
      if (answers.length) sessionStorage.setItem(soloKey, JSON.stringify({ cards, answers, review, until: Date.now() + 3600000 }));
      else sessionStorage.removeItem(soloKey);
    } catch { /* в приватной вкладке можно выбирать и без хранилища */ }
  }, [cards, answers, review, soloKey, pair]);

  // Пока идёт выбор, хранится только мой черновик. Сервер получает подтверждённый ответ один раз.
  useEffect(() => {
    if (!room || !pair) return;
    if (room.voted) removeKey(voteKey(pair));
    else writeJSON(voteKey(pair), answers);
  }, [answers, pair, room]);

  useEffect(() => {
    if (!waiting) return;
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
  }, [waiting, pair]);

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

  function nextSet() {
    previous.current = (cards ?? []).map(c => c.id);
    setCards(null);
    setRetry(x => x + 1);
    window.scrollTo(0, 0);
  }
  function undo() {
    setAnswers(a => a.slice(0, -1));
    setReview(false);
    setError("");
  }
  function answer(yes: boolean) {
    if (!current || busy) return;
    setAnswers(a => [...a, { id: current.id, yes }]);
    if (answers.length + 1 === cards?.length) window.scrollTo(0, 0);
  }
  function invite() {
    void pause(async () => {
      const r = await api.tasteInvite((cards ?? []).map(c => c.id));
      writeJSON(voteKey(r.id), answers);
      track("taste_invite");
      window.location.assign(path + "/" + r.id);
    });
  }
  async function share(native: boolean) {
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
      const plan = await api.tastePlan(params, choice, answers.filter(a => !a.yes).map(a => a.id), pair);
      if (!pair) {
        try { sessionStorage.removeItem(soloKey); } catch { /* хранилище отключено */ }
      }
      rememberNames(plan);
      track("plan_created", { id: plan.id, cost: plan.totals.cost, source: pair ? "taste_pair" : "taste" });
      nav(prefix + "/plan/" + plan.id, { state: { plan } });
    });
  }

  const settingsLink = <Link to={prefix + "/?s=2"} className="taste-link"><SlidersHorizontal size={15}/>{t("taste.settings")}</Link>;
  const notice = error && <p className="error-inline" role="alert">{error}{" "}
    {!cards && <button className="btn btn-soft btn-sm" onClick={() => setRetry(i => i + 1)}>{t("offline.retry")}</button>}
  </p>;
  const restart = pair ? <a className="btn btn-soft" href={path}>{t("taste.again")}</a> :
    <button className="taste-link" onClick={nextSet} disabled={busy}><RefreshCw size={15}/>{t("taste.again")}</button>;
  const invitation = room?.host && !finished && <div className="taste-invite">
    <strong><Users size={18}/>{t("taste.pair")}</strong>
    <p>{t("taste.pairInfo")}</p>
    <div>
      {typeof navigator.share === "function" && <button className="btn btn-primary btn-sm" onClick={() => void share(true)}><Share2 size={16}/>{t("taste.share")}</button>}
      <button className="btn btn-soft btn-sm" onClick={() => void share(false)}>{copied ? <Check size={16}/> : <Copy size={16}/>}{t(copied ? "taste.copied" : "taste.copy")}</button>
    </div>
    {manual && <label>{t("potluck.copyHint")}<input autoFocus readOnly onFocus={e => e.currentTarget.select()} value={shareUrl}/></label>}
    <small>{t("taste.until")}</small>
  </div>;

  const picks = <div className="taste-picks">
    <h2><Heart size={20} fill="currentColor"/>{t(finished ? "taste.matches" : "taste.liked")} <b>{selected.length}</b></h2>
    {selected.length > 0 ? <ul>
      {selected.map(c => <li key={c.id}><a href={prefix + "/recipe/" + encodeURIComponent(c.id)} target="_blank" rel="noopener noreferrer">
        <img src={c.image} alt=""/><span>{c.title}<small>{t("slot." + c.slot)} · {c.timeMin} {t("min")}</small></span>
      </a></li>)}
    </ul> : <p>{t(finished ? "taste.none" : inReview ? "taste.zero" : "taste.lead")}</p>}
    {inReview && !finished && answers.length > 0 && <button className="taste-link" disabled={busy} onClick={() => current ? setReview(false) : undo()}>
      <RotateCcw size={15}/>{t(current ? "taste.back" : "taste.undo")}</button>}
    {inReview && (!finished || selected.length > 0) && <>
      <p>{t(pair ? (finished ? "taste.joint" : "taste.confirmHint") : "taste.slots")}</p>
      {(selected.length > 0 || (pair && !finished)) &&
        <button className="btn btn-primary" onClick={submit} disabled={busy} aria-busy={busy}>
          {t(pair && !finished ? "taste.finish" : "taste.week")}<ArrowRight size={17}/></button>}
    </>}
    {inReview && restart}
  </div>;
  return <main className="taste">
    <div className="taste-nav"><a className="taste-link" href={prefix + "/"}><ArrowLeft size={16}/>{t("home")}</a>{settingsLink}</div>
    <header>
      <h1>{t(pair ? "taste.pairTitle" : "taste.title")}</h1>
      {!pair && cards && cards.length > 0 && <button className="btn btn-soft btn-sm" disabled={busy} onClick={invite}>
        <Users size={17}/>{t("taste.pair")}</button>}
      {room?.host && !finished && !waiting && <button className="btn btn-soft btn-sm taste-quick-share" onClick={() => void share(true)}>
        {copied ? <Check size={16}/> : <Share2 size={16}/>} {t(copied ? "taste.copied" : "taste.share")}</button>}
    </header>
    {!pair && recent && recent.until > Date.now() && <button className="taste-link" onClick={() => location.assign(path + "/" + recent.id)}>{t("taste.resume")}<ArrowRight size={15}/></button>}
    {manual && room?.host && !waiting && !finished && <input aria-label={t("potluck.copyHint")} autoFocus readOnly onFocus={e => e.currentTarget.select()} value={shareUrl}/>}
    {notice}
    {missing ? <div className="taste-box"><p>{t("taste.missing")}</p>{restart}</div> :
      !cards ? !error && <div className="boot" role="status"><span className="boot__spin"/></div> :
      !cards.length ? <div className="taste-box"><p>{t("taste.empty")}</p>{settingsLink}</div> :
      waiting ? <div className="taste-box"><Check size={32}/><h2>{t("taste.waiting")}</h2><p>{t("taste.pending")}</p>{invitation}{restart}</div> :
      finished || inReview ? <div className="taste-box">{picks}{invitation}</div> :
      current && <div className="taste-grid">
        <div>
          {room && !room.host && <p className="taste-warning">{t("taste.allergen")}</p>}
          <SwipeCard key={current.id} card={current} next={cards[answers.length+1]}
            count={cards.length} index={answers.length} busy={busy} undo={undo} answer={answer} />
          <div className="taste-foot">
            <button type="button" className="taste-link" disabled={!answers.length || busy} onClick={() => {setReview(true);window.scrollTo(0,0);}}>
              {t("taste.review")} · {choice.length} <Heart size={15} fill="currentColor"/><ArrowRight size={16}/>
            </button>
            {!pair && !answers.length && restart}
          </div>
        </div>
        <aside>
          {invitation}
          {room?.otherVoted && <p>{t("taste.done")}</p>}
          {picks}
          {!pair && <p className="taste-info">{t("taste.settingsHint")}</p>}
        </aside>
      </div>}
  </main>;
}

function SwipeCard({ card, next, count, index, busy, undo, answer }: {
  card: TasteCard; next?: TasteCard; count: number; index: number; busy: boolean;
  undo: () => void; answer: (yes: boolean) => void;
}) {
  const { t } = useT();
  const drag = useRef<{ pointer: number; start: number } | null>(null);
  const leaving = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const [offset, setOffset] = useState(0);
  const [moving, setMoving] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!next) return;
    const image = new Image();
    image.src = next.image;
  }, [next]);
  function choose(yes: boolean) {
    if (busy || leaving.current) return;
    leaving.current = true;
    setMoving(false);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { answer(yes); return; }
    setOffset(yes ? 560 : -560);
    timer.current = window.setTimeout(() => answer(yes), 185);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        choose(e.key === "ArrowRight");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  function start(e: PointerEvent<HTMLDivElement>) {
    if (busy || leaving.current || e.button !== 0 || !e.isPrimary) return;
    drag.current = { pointer: e.pointerId, start: e.clientX };
    e.currentTarget.setPointerCapture(e.pointerId);
    setMoving(true);
  }
  function stop(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== e.pointerId) return;
    const dx = e.clientX - drag.current.start;
    drag.current = null;
    setMoving(false);
    if (e.type === "pointerup" && Math.abs(dx) >= Math.min(78, e.currentTarget.clientWidth * 0.21)) choose(dx > 0);
    else setOffset(0);
  }
  const style = { transform: "translate3d(" + offset + "px,0,0) rotate(" + offset / 27 + "deg)", opacity: leaving.current ? 0 : 1 };
  return <section className="taste-swipe" aria-label={t("taste.title")}>
    <div className="taste-progress"><progress value={index+1} max={count}/><span>{index+1} / {count}</span></div>
    <div className="taste-stage">
      <article className={"taste-card" + (moving ? " is-moving" : "")} style={style}>
        <div className="taste-gesture" onPointerDown={start} onPointerUp={stop} onPointerCancel={stop}
          onPointerMove={e => { if (drag.current?.pointer === e.pointerId) setOffset(e.clientX - drag.current.start); }}>
          <div className="taste-photo">
            {broken ? <span>{card.title}</span> : <img alt={card.title} src={card.image} draggable={false} onError={() => setBroken(true)}/>}
            <b>{t("slot." + card.slot)}</b>
            {Math.abs(offset) > 18 && <em className={offset > 0 ? "like" : "pass"}>{t(offset > 0 ? "taste.yes" : "taste.pass")}</em>}
          </div>
          <div className="taste-caption" aria-live="polite">
            <h2>{card.title}</h2>
            <div><Clock size={15}/>{card.timeMin} {t("min")} <span>·</span> {card.kcal} {t("kcal")} {t("taste.portion")}</div>
          </div>
        </div>
        <details><summary>{t("taste.recipes")} <ChevronDown size={16}/></summary><p>{card.ingredients.join(", ")}</p></details>
      </article>
    </div>
    <div className="taste-vote">
      <button className="skip" disabled={busy} onClick={() => choose(false)}><X size={21}/>{t("taste.pass")}</button>
      <button className="undo" aria-label={t("taste.undo")} title={t("taste.undo")} disabled={!index || busy} onClick={undo}><RotateCcw size={20}/></button>
      <button className="like" disabled={busy} onClick={() => choose(true)}><Heart size={20} fill="currentColor"/>{t("taste.yes")}</button>
    </div>
  </section>;
}
