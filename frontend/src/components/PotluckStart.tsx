import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowRight, Check, ChevronRight, Minus, PartyPopper, Plus, Salad, Sandwich, Users, Utensils, Wallet } from "lucide-react";
import { intlLocale, useT } from "../i18n";
import { potluckText } from "../i18n/potluck";
import { api, ApiError, type PotluckBoard, type PotluckSummary } from "../lib/api";
import { track } from "../lib/analytics";
import { guestPresets, menuStyles, potluckSettings, potluckSource, type MenuStyle } from "../lib/potluck";

const icons = { classic: Salad, cheap: Wallet, lavish: PartyPopper, buffet: Sandwich };

function MyTables({ prefix }: { prefix: string }) {
  const { t, lang } = useT();
  const copy = potluckText(lang);
  const [rows, setRows] = useState<PotluckSummary[]>();
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, refresh] = useState(0);

  useEffect(() => {
    let active = true;
    let pending = false;
    const load = async () => {
      if (pending) return;
      pending = true;
      try {
        const result = await api.myPotlucks();
        if (active) { setRows(result); setFailed(false); }
      } catch {
        if (active) setFailed(true);
      } finally { pending = false; }
    };
    const resume = () => { if (!document.hidden) void load(); };
    void load();
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [retry]);

  const date = new Intl.DateTimeFormat(intlLocale(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return <section className="pt-recent ym-hide-content" aria-labelledby="pt-my">
    <div className="pt-section-title">
      <h2 id="pt-my">{copy.tables}{!!rows?.length && <span>{rows.length}</span>}</h2>
      {!!rows?.length && <small>{copy.device}</small>}
    </div>
    {failed && <div className="pt-alert" role="status">{copy.activeError}
      <button type="button" className="btn btn-soft btn-sm" onClick={() => refresh(n => n + 1)}>{t("offline.retry")}</button>
    </div>}
    {!rows && !failed && <div className="skeleton pt-recent-load" aria-busy="true" />}
    {rows?.length === 0 && !failed && <p className="pt-no-boards">{copy.empty}</p>}
    {!!rows?.length && <div className="pt-boards">
      {(expanded ? rows : rows.slice(0, 2)).map(row =>
        <button key={row.id} type="button" className="pt-board-card"
          onClick={() => window.location.assign(prefix + "/potluck/" + encodeURIComponent(row.id))}>
          {row.image ? <img src={row.image} alt="" width="68" height="68" /> : <Utensils size={26} aria-hidden />}
          <span className="pt-board-info">
            <small>{row.host ? copy.organizer : copy.participant} · {date.format(new Date(row.createdAt))}</small>
            <strong>{row.title}</strong>
            <span className="pt-board-stats">
              <span>{t("potluck.guestCount")} · {row.guests}</span>
              <span>{t("potluck.progress")} {row.taken}/{row.total}</span>
              {row.mine > 0 && <span>{t("potluck.mine")} · {row.mine}</span>}
            </span>
            <progress max={row.total} value={row.taken} aria-label={t("potluck.progress")} />
          </span>
          <ChevronRight size={18} aria-hidden />
        </button>
      )}
    </div>}
    {rows && rows.length > 2 && <button className="pt-show-more" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? copy.collapse : copy.seeAll + " (" + rows.length + ")"}
    </button>}
  </section>;
}

export function PotluckStart({ query }: { query: URLSearchParams }) {
  const { t, lang } = useT();
  const copy = potluckText(lang);
  const prefix = lang === "ru" ? "" : "/" + lang;
  const defaults = potluckSettings(query);
  const { plan, country } = defaults;
  const [count, setCount] = useState(defaults.guests);
  const [style, setStyle] = useState<MenuStyle>(defaults.style);
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [retry, refresh] = useState(0);
  const source = potluckSource(style, count, country, plan);
  const [preview, setPreview] = useState<{ source: string; board: PotluckBoard }>();
  const [failed, setFailed] = useState("");
  const first = useRef(true);
  const submitted = useRef(false);
  const board = preview?.board;
  const ready = !!board && source === preview?.source && (!!plan || board.guests === Number(count));
  const pending = !!source && !ready && failed !== source;
  const invalid = !source || (!plan && board && preview.source === source && board.guests !== Number(count));

  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    const wait = window.setTimeout(async () => {
      try {
        const result = await api.previewPotluck(source, controller.signal);
        if (controller.signal.aborted) return;
        if (first.current) track("potluck_preview", { host: false });
        first.current = false;
        setFailed("");
        setPreview({ source, board: result });
      } catch {
        if (!controller.signal.aborted) setFailed(source);
      }
    }, first.current ? 0 : 240);
    return () => { window.clearTimeout(wait); controller.abort(); };
  }, [source, retry]);

  async function create() {
    if (!ready || submitted.current) return;
    submitted.current = true;
    setCreating(true);
    setError("");
    try {
      const result = await api.createPotluck(source, title.trim());
      track("potluck_created", { guests: result.guests, dishes: result.dishes.length });
      // Загружаем приглашение без счётчиков публичной страницы.
      window.location.replace(prefix + "/potluck/" + encodeURIComponent(result.id));
    } catch (e) {
      submitted.current = false;
      setCreating(false);
      setError(e instanceof ApiError && e.status === 400 && title.trim() ? copy.titleError : copy.createError);
    }
  }

  return <main className="pt-page pt-start">
    {plan && <Link className="pt-back" to={prefix + "/plan/" + encodeURIComponent(plan)}><ArrowLeft size={16} />{t("back")}</Link>}
    <header className="pt-heading">
      <span><Users size={27} aria-hidden /></span>
      <div><h1>{t("potluck.title")}</h1><p>{t("potluck.intro")}</p></div>
    </header>
    <MyTables prefix={prefix} />
    <div className="pt-builder">
      <form className="pt-settings" onSubmit={e => { e.preventDefault(); void create(); }}>
        <div className="pt-section-title">
          <h2>{copy.newTable}</h2>
          <a className="pt-jump" href="#pt-menu">
            {t("potluck.preview")}{ready && board && " · " + board.dishes.length} <ArrowDown size={16} aria-hidden />
          </a>
        </div>
        <fieldset disabled={creating}>
          {plan ? <div className="pt-from-plan">
            {board && <strong>{board.title} · {t("potluck.guestCount")} {board.guests}</strong>}
            <p>{copy.planHint}</p>
            <a href={prefix + "/potluck/new"}>{copy.choose} <ArrowRight size={16} aria-hidden /></a>
          </div> : <>
            <div className="pt-guests">
              <label htmlFor="pt-guests">{copy.count}<small>1–40</small></label>
              <div className="pt-stepper">
                <button type="button" aria-label={copy.minus} disabled={Number(count) <= 1}
                  onClick={() => setCount(String(Math.min(40, Number(count) - 1)))}><Minus size={19} /></button>
                <input id="pt-guests" type="text" inputMode="numeric" autoComplete="off" maxLength={3}
                  aria-invalid={!source} aria-describedby={!source ? "pt-range" : undefined} value={count}
                  onFocus={e => e.currentTarget.select()} onBlur={() => { if (source) setCount(String(Number(count))); }}
                  onChange={e => { if (/^\d*$/.test(e.target.value)) setCount(e.target.value); }} />
                <button type="button" aria-label={copy.plus} disabled={Number(count) >= 40}
                  onClick={() => setCount(String(Number(count) + 1))}><Plus size={19} /></button>
              </div>
            </div>
            <div className="pt-presets" role="group" aria-label={copy.count}>
              {guestPresets.map(n => <button key={n} type="button" aria-pressed={Number(count) === n}
                onClick={() => setCount(String(n))}>{n}</button>)}
            </div>
            {!source && <p id="pt-range" role="alert">{copy.range}</p>}
            <div className="pt-label" id="pt-style">{copy.style}</div>
            <div className="pt-styles" role="group" aria-labelledby="pt-style">
              {menuStyles.map(key => {
                const Icon = style === key ? Check : icons[key];
                return <button type="button" key={key} aria-pressed={style === key} onClick={() => setStyle(key)}>
                  <Icon size={18} aria-hidden />{copy[key]}
                </button>;
              })}
            </div>
          </>}
          <label className="pt-label" htmlFor="pt-name">{copy.label} <small>({copy.optional})</small></label>
          <input id="pt-name" className="ym-disable-keys" autoComplete="off" value={title} maxLength={64}
            onChange={e => { setTitle(e.target.value); setError(""); }} placeholder={copy.sample} />
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary pt-submit" disabled={!ready || creating} aria-busy={creating || pending}>
            {pending && !invalid ? copy.calculating : t("potluck.create")} <ArrowRight size={18} aria-hidden />
          </button>
          <p className="pt-hint">{copy.saveHint}</p>
        </fieldset>
      </form>
      <section className="pt-preview" id="pt-menu" tabIndex={-1} aria-busy={pending}>
        <div className="pt-section-title">
          <h2>{t("potluck.preview")}</h2>
          <small aria-live="polite">{ready && board && <><Users size={16} aria-hidden />{t("potluck.guestCount")} · {board.guests}</>}</small>
        </div>
        {source && (failed === source || invalid) && <div className="pt-alert" role="alert">
          {plan ? t("potluck.missing") : copy.previewError}
          <button className="btn btn-soft btn-sm" onClick={() => { setFailed(""); refresh(n => n + 1); }}>{t("offline.retry")}</button>
        </div>}
        {!board && pending && <div className="skeleton pt-menu-load" />}
        {board && <ul className={"pt-rows" + (ready ? "" : " is-stale")} inert={!ready}>
          {board.dishes.map((dish, index) => <li key={index + ":" + dish.title}>
            {dish.image ? <img src={dish.image} loading="lazy" alt="" /> : <div className="pt-placeholder"><Utensils size={22} /></div>}
            <div className="pt-dish">
              {dish.recipeId ? <a href={prefix + "/recipe/" + encodeURIComponent(dish.recipeId)} target="_blank" rel="noopener noreferrer">{dish.title}</a> : <strong>{dish.title}</strong>}
              {!!dish.servings && <small>{t("table.portions")} · {dish.servings}</small>}
            </div>
          </li>)}
        </ul>}
        {board && <button className="btn btn-primary pt-submit pt-end" type="button" disabled={!ready || creating} onClick={create}>
          {t("potluck.create")} <ArrowRight size={18} aria-hidden />
        </button>}
      </section>
    </div>
  </main>;
}
