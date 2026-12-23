import { pageURL } from "../vk/routes";
import { Select } from "../components/Select";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Clock3, Dumbbell, Footprints, Link2, LockKeyhole, Pencil, Plus, RefreshCw, ShoppingBasket, Search as SearchIcon, Timer, Utensils } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Training } from "./Training";
import { ResultView, workoutName } from "./WorkoutPlayer";
import { clock, seconds, cover, programs, duration, type Result } from "../lib/workouts";
import { Sheet } from "../components/Sheet";
import { SiteFooter } from "../components/SiteFooter";
import { Showcase } from "../components/Showcase";
import { useT } from "../i18n";
import { usePriceCountry } from "../lib/preferences";
import { api } from "../lib/api";
import { track } from "../lib/analytics";
import { activities, dayKey, fields, foodFrom, loadDay, nextDish, rounds, shiftDay, totals, weekOf, type Day, type Entry, type Food } from "../lib/fitness";
import { readTable, TABLE_MAX, writeTable } from "../lib/table";
import type { Recipe } from "../lib/types";
import { localKey, readJSON } from "../lib/storage";
import { useAuth } from "../lib/auth";
import "../styles/fitness.scss";
import "../styles/studio.scss";

type Panel = { page: "game" } | { page: "result"; result: Result; id: string } | { page: "food"; food?: Food; id?: string } |
  { page: "sport"; activity?: string; minutes?: number; id?: string };

const prefix = (lang: string) => lang === "ru" ? "" : "/" + lang;
const round = (v: number) => Math.round(v).toLocaleString();
const portionText = (n: number, lang: string) => n.toLocaleString(lang, { maximumFractionDigits: 2 });

function useDishes(ids: string[]) {
  const { lang } = useT();
  const country = usePriceCountry(lang);
  const [attempt, retry] = useState(0);
  const [dishes, set] = useState<Record<string, Recipe | null>>({});
  const names = ids.join(",");
  useEffect(() => {
    let active = true;
    set({});
    for (const id of names.split(",")) {
      api.recipe(id, country).catch(() => null).then(dish => {
        if (active) set(old => ({ ...old, [id]: dish }));
      });
    }
    return () => { active = false; };
  }, [names, lang, country, attempt]);
  return { dishes, retry: () => retry(x => x + 1) };
}

function Menu({ ids, swap, log }: { ids: string[]; swap: (i: number) => void; log: (food: Food) => void }) {
  const { t, lang } = useT();
  const [error, fail] = useState("");
  const go = () => {
    const table = readTable();
    const add = ids.filter(id => !table.some(x => x.id === id)).map(id => ({ id, servings: 1 }));
    if (add.length + table.length > TABLE_MAX) return fail("fit.full");
    writeTable([...table, ...add]);
    const saved = readTable();
    if (!ids.every(id => saved.some(x => x.id === id))) return fail("fit.failed");
    track("fitness_table");
    location.assign(pageURL(prefix(lang) + "/table"));
  };
  return <section className="fit-card fit-menu">
    <h2>{t("fit.menu")}</h2>
    <p>{t("fit.perHint")}</p>
    {ids.map((id, i) => <Dish key={id} id={id} swap={() => swap(i)} log={log} />)}
    {error && <p role="alert">{t(error)} <a href={prefix(lang) + "/table"}>{t("fit.table")}</a></p>}
    <button className="fit-btn outline" onClick={go}><ShoppingBasket size={19}/>{t("fit.cart")}</button>
  </section>;
}

function Dish({ id, swap, log }: { id: string; swap: () => void; log: (food: Food) => void }) {
  const { t, lang } = useT();
  const { dishes, retry } = useDishes([id]);
  const d = dishes[id];
  return <div className="fit-dish">
    {d ? <a href={prefix(lang) + "/recipe/" + id}>
      <img width="88" height="88" src={d.image} alt="" />
      <span><small>{t("slot." + d.slot)} · {d.timeMin} {t("fit.min")}</small>
        <strong>{d.title}</strong>
        <small>{round(d.kcal)} {t("kcal")} · {t("fit.protein")} {round(d.protein)} {t("fit.g")}</small>
      </span>
    </a> : <div className="fit-loading">{d === null ? <button onClick={retry}>{t("fit.retry")}</button> : t("fit.loading")}</div>}
    <div>
      <button className="fit-icon" disabled={!d} onClick={() => log(foodFrom(d!))} aria-label={t("fit.record") + " • " + (d?.title ?? "")} title={t("fit.record")}><Plus size={21}/></button>
      <button className="fit-icon plain" aria-label={t("fit.swap") + " • " + (d?.title ?? "")} onClick={swap} title={t("fit.swap")}><RefreshCw size={17}/></button>
    </div>
  </div>;
}

function Search({ choose }: { choose: (food: Food) => void }) {
  const { t, lang } = useT();
  const country = usePriceCountry(lang);
  const [q, query] = useState("");
  const [results, set] = useState<Awaited<ReturnType<typeof api.searchDishes>>["items"]>();
  const [error, fail] = useState(false);
  const [busy, wait] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fail(false);
    set(undefined);
    const id = setTimeout(() => {
      api.searchDishes(q.trim(), country, controller.signal)
        .then(res => { if (!controller.signal.aborted) set(res.items ?? []); })
        .catch(() => { if (!controller.signal.aborted) fail(true); });
    }, 260);
    return () => { clearTimeout(id); controller.abort(); };
  }, [q, lang, country, attempt]);
  async function pick(id: string) {
    wait(true);
    try { choose(foodFrom(await api.recipe(id, country))); }
    catch { fail(true); }
    finally { wait(false); }
  }
  return <div className="fit-search">
    <div className="fit-search-field">
      <SearchIcon size={18} aria-hidden />
      <input type="search" maxLength={80} aria-label={t("fit.search")} placeholder={t("fit.query")} value={q} onChange={e => query(e.target.value)} />
    </div>
    <div className="fit-results" key={q}>
      {error ? <p role="alert">{t("fit.error")} <button type="button" onClick={() => retry(x => x + 1)}>{t("fit.retry")}</button></p>
        : !results || busy ? <p role="status">{t("fit.loading")}</p>
        : !results.length ? <p>{t("fit.nothing")}</p>
        : results.map(r => <button key={r.ID} type="button" onClick={() => pick(r.ID)}>
          <img src={r.Image} alt="" width="50" height="50" loading="lazy" />
          <span>{r.Title}<small>{round(r.Kcal)} {t("kcal")} · {t("fit.per")}</small></span><ChevronRight size={17}/>
        </button>)}
    </div>
  </div>;
}

function Stopwatch({ useTime }: { useTime: (n: number) => void }) {
  const { t } = useT();
  const [start, set] = useState(0);
  const [elapsed, tick] = useState(0);
  useEffect(() => {
    if (!start) return;
    const id = setInterval(() => tick(Math.max(0, Date.now() - start)), 250);
    return () => clearInterval(id);
  }, [start]);
  return <div className="fit-watch">
    <strong><Timer size={19}/> {t("fit.timer")} · {String(Math.floor(elapsed / 60000)).padStart(2, "0")}:{String(Math.floor(elapsed / 1000) % 60).padStart(2, "0")}</strong>
    <div><button type="button" onClick={() => set(start ? 0 : Date.now() - elapsed)}>{t(start ? "fit.stop" : "fit.start")}</button>
      <button type="button" onClick={() => { set(0); tick(0); }}>{t("fit.reset")}</button>
      <button type="button" disabled={elapsed < 1000} onClick={() => { set(0); useTime(Math.max(1, Math.round(elapsed / 60000))); }}>{t("fit.useTime")}</button>
    </div>
  </div>;
}

function Editor({ panel, save, remove }: { panel: Exclude<Panel, { page: "game" | "result" }>; save: (entry: Entry) => void; remove: (id: string) => void }) {
  const { t } = useT();
  const [food, pick] = useState(panel.page === "food" ? panel.food : undefined);
  const [mode, source] = useState(food ? "manual" : "search");
  const [portions, setPortions] = useState(String(food?.portions ?? 1));
  const [minutes, setMinutes] = useState(String(panel.page === "sport" ? panel.minutes ?? 30 : 30));
  const [sport, select] = useState(panel.page === "sport" ? panel.activity ?? "walk" : "walk");
  const recipe = food?.recipeId ? food : undefined;
  const isSport = panel.page === "sport";
  const searching = !isSport && !food && mode === "search";
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (searching) return;
    const data = new FormData(event.currentTarget);
    const id = panel.id ?? crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
    if (isSport) return save({ type: "sport", id, activity: sport, minutes: Number(minutes) });
    const details = recipe ?? {
      title: String(data.get("title")).trim(), kcal: Number(data.get("kcal")), protein: Number(data.get("protein")),
      fat: Number(data.get("fat")), carb: Number(data.get("carb")),
    };
    save({ type: "food", id, food: { ...details, portions: Number(portions) } });
  };
  return <form className="fit-form" onSubmit={submit}>
    {isSport ? <>
      <label>{t("fit.kind")}<Select aria-label={t("fit.kind")} value={sport} onChange={select} searchable={false}
        options={activities.map(k => ({ value: k, label: t("fit." + k) }))}/></label>
      <label>{t("fit.duration")}<input type="number" inputMode="numeric" min="1" max="1440" required value={minutes} onChange={e => setMinutes(e.target.value)}/></label>
      <div className="fit-choices">{[15, 30, 45, 60].map(n => <button type="button" key={n} aria-pressed={Number(minutes) === n} onClick={() => setMinutes(String(n))}>{n} {t("fit.min")}</button>)}</div>
      <Stopwatch useTime={n => setMinutes(String(n))} />
    </> : <>
      {!food && <div className="fit-choices">{["search", "manual"].map(k => <button type="button" key={k} aria-pressed={k === mode} onClick={() => source(k)}>{t("fit." + k)}</button>)}</div>}
      {searching ? <Search choose={pick}/> : <>
        {recipe ? <div><h3>{recipe.title}</h3>
          <p>{t("fit.per")} · {round(recipe.kcal)} {t("kcal")}</p></div> : <>
          <label>{t("fit.dish")}<input name="title" defaultValue={food?.title} maxLength={90} required pattern=".*\S.*"/></label>
          <div><strong>{t("fit.nutrition")}</strong><p>{t("fit.grams")}</p></div>
          <div className="fit-numbers">{fields.map(k => <label key={k}>{t("fit." + k)}
            <input name={k} type="number" inputMode="decimal" min="0" max="99999" step="any" defaultValue={food?.[k]} required />
          </label>)}</div>
        </>}
        <label>{t("fit.portions")}<input type="number" inputMode="decimal" min=".01" max="50" step=".01" value={portions} onChange={e => setPortions(e.target.value)} required/></label>
        <div className="fit-choices">{[0.5, 1, 1.5, 2].map((n, i) => <button type="button" key={n} aria-pressed={Number(portions) === n} onClick={() => setPortions(String(n))}>{["½","1","1½","2"][i]}</button>)}</div>
        {recipe && <div className="fit-calc"><strong>{t("fit.total")} · {round(recipe.kcal * Number(portions))} {t("kcal")}</strong>
          <p>{fields.slice(1).map(k => t("fit." + k) + " " + round(recipe[k] * Number(portions)) + " " + t("fit.g")).join(" · ")}</p></div>}
      </>}
    </>}
    {!searching && <button className="fit-btn" type="submit"><Check size={18}/>{t("fit.save")}</button>}
    {panel.id && <button className="fit-delete" type="button" onClick={() => remove(panel.id!)}>{t("fit.remove")}</button>}
  </form>;
}

function Game({ log }: { log: (food: Food) => void }) {
  const { t, lang } = useT();
  const [index, set] = useState(0);
  const [guess, choose] = useState("");
  const [shared, share] = useState("");
  const ids = rounds[index];
  const { dishes, retry } = useDishes(ids);
  const [a, b] = ids.map(id => dishes[id]);
  const answer = a && b && (a.protein >= b.protein ? a : b);
  const copy = async () => {
    const link = location.origin + prefix(lang) + "/fitness?game=1";
    try { await navigator.clipboard.writeText(link); share(t("fit.copied")); }
    catch { share(link); }
  };
  return <div className="fit-game">
    <p>{t("fit.round")} {index + 1} / {rounds.length} · {t("fit.choose")}</p>
    {a === null || b === null ? <button className="fit-btn" onClick={retry}>{t("fit.retry")}</button> :
      !answer ? <p>{t("fit.loading")}</p> : <>
        <div className="fit-pair">
          {[a, b].map(d => d && <button key={d.id} disabled={!!guess} className={guess && answer === d ? "winner" : ""}
            onClick={() => { choose(d.id); track("fitness_answer"); }}>
            <img src={d.image} alt="" /><span>{d.title}</span>
            {guess && <strong>{answer === d && <Check size={18}/>} {round(d.protein)} {t("fit.g")}</strong>}
          </button>)}
        </div>
        {guess && <>
          <strong role="status">{t(guess === answer.id ? "fit.correct" : "fit.miss")}</strong>
          <button className="fit-btn" onClick={() => { choose(""); set((index + 1) % rounds.length); }}>{t("fit.again")}<ArrowRight size={18}/></button>
          <button className="fit-btn outline" onClick={() => log(foodFrom(answer))}>{t("fit.record")} · {answer.title}</button>
        </>}
        <button className="fit-copy" onClick={copy}><Link2 size={17}/>{t("fit.share")}</button>
        {shared && <small role="status">{shared}</small>}
      </>}
  </div>;
}

function Diary({ account }: { account: string }) {
  const { t, lang } = useT();
  const [params, setParams] = useSearchParams();
  const training = params.has("workout");
  const overview = !training && !params.has("diary") && !params.has("game");
  const tab = params.get("workout") || "1";
  const view = ["courses", "moves", "progress"].includes(tab) ? tab : "1";
  const tool = training ? (view === "1" ? "workouts" : view) : (params.get("game") === "1" ? "game" : "fitness");
  const titleKey = tool === "progress" ? "studio.progress" : "seo." + tool + ".title";
  useEffect(() => {
    const original = document.title;
    document.title = t(titleKey) + " · " + t("brand");
    return () => { document.title = original; };
  }, [t, titleKey]);
  const section = (sport: boolean | string) => {
    const next = new URLSearchParams(params);
    next.delete("game");
    next.delete("diary");
    next.delete("workout");
    if (sport === "overview") change(new Date());
    else if (sport) next.set("workout", sport === true ? "1" : sport);
    else next.set("diary", "1");
    setParams(next, { replace: true });
    show(null);
    window.scrollTo(0, 0);
  };
  const time = (minutes: number) => Number.isInteger(minutes) ? minutes + " " + t("fit.min") : clock(Math.round(minutes * 60));
  const [date, select] = useState(() => new Date());
  const [today, now] = useState(() => dayKey(new Date()));
  const [panel, show] = useState<Panel | null>(() => new URLSearchParams(location.search).get("game") === "1" ? { page: "game" } : null);
  const [notice, notify] = useState("");
  const [removed, undo] = useState<Entry | null>(null);
  const [unsaved, warn] = useState(false);
  const [cache, refresh] = useState<Record<string, Day>>({});
  const prefixKey = localKey("racion.fitness.v1." + account + ".");
  const { user } = useAuth();
  const defaults = user?.defaults;
  const personal = defaults?.adults === 1 ? defaults.members?.[0]?.kcalTarget || defaults.kcalTarget || 0 : 0;
  const goalKey = prefixKey + "kcal";
  const [goal, setGoal] = useState(() => {
    const n = readJSON(goalKey, personal);
    return Number.isInteger(n) && n > 0 ? n : 0;
  });
  const [editingGoal, editGoal] = useState(false);
  const keyOf = (d: Date) => prefixKey + dayKey(d);
  const get = (d: Date) => cache[keyOf(d)] ?? loadDay(keyOf(d), d);
  const key = keyOf(date);
  const day = get(date);
  const suggested = day.plan ?? programs[0];
  const week = weekOf(date);
  const days = week.map(d => totals(get(d).entries));
  const sum = totals(day.entries);
  const heading = panel?.page === "result" ? workoutName(panel.result.routine, t) : panel?.page === "game" ? "fit.game" : panel?.id ? "fit.edit" : panel?.page === "sport" ? "fit.addSport" : "fit.addFood";

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const origin = query.get("utm_source");
    const source = origin === "vk" || origin === "ok" ? origin : "other";
    track("fitness_open", { source, game: query.get("game") === "1" });
  }, []);
  useEffect(() => {
    const check = () => {
      const current = new Date();
      if (dayKey(current) === today) return;
      if (!panel && dayKey(date) === today) select(current);
      now(dayKey(current));
    };
    const timer = setInterval(check, 30000);
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith(prefixKey)) refresh(old => {
        if (!e.key) return {};
        const next = { ...old };
        delete next[e.key];
        return next;
      });
    };
    window.addEventListener("storage", sync);
    return () => { clearInterval(timer); window.removeEventListener("storage", sync); };
  }, [prefixKey, today, panel, date]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => { notify(""); undo(null); }, 4500);
    return () => clearTimeout(id);
  }, [notice]);

  function change(d: Date) {
    notify("");
    undo(null);
    select(d);
  }
  function persist(data: Day, storageKey = key) {
    refresh(old => ({ ...old, [storageKey]: data }));
    try { localStorage.setItem(storageKey, JSON.stringify(data)); }
    catch { warn(true); }
  }
  function save(entry: Entry) {
    const list = day.entries;
    const exists = list.some(x => x.id === entry.id);
    persist({ ...day, entries: exists ? list.map(e => e.id === entry.id ? entry : e) : [entry, ...list] });
    if (!exists) track("fitness_entry");
    notify("fit.logged");
    undo(null);
    show(null);
  }
  function complete(result: Result) {
    // Расписание можно смотреть на любую дату. Результат пишем за фактический день.
    const actual = new Date();
    const recorded = get(actual);
    const entry: Entry = { type: "sport", id: result.id, result, activity: result.routine.activity, minutes: seconds(result) / 60 };
    persist({ ...recorded, entries: [entry, ...recorded.entries.filter(e => e.id !== result.id)] }, keyOf(actual));
    change(actual);
    section(false);
    notify("fit.logged");
    track("fitness_entry");
  }
  function remove(id: string) {
    undo(day.entries.find(e => e.id === id) ?? null);
    persist({ ...day, entries: day.entries.filter(x => x.id !== id) });
    notify("fit.deleted");
    show(null);
  }
  const log = (food: Food) => show({ page: "food", food });
  const calendar = (d: Date) => d.toLocaleDateString(lang, { day: "numeric", month: "long", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  const difference = goal - Math.round(sum.kcal);
  const nutrition = <section className="sc-m-nutrition fit-card">
    <div className="fit-row">
      <h2>{t("sc.member.nutrition")}</h2>
      <button className="work-text" onClick={() => section(false)}>{t("work.diary")} <ArrowRight size={17}/></button>
    </div>
    <div className="sc-m-balance" aria-live="polite">
      <div className="sc-m-ring">
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="44"/>
          {goal > 0 && sum.kcal > 0 && <circle cx="50" cy="50" r="44" pathLength={100} strokeDasharray={Math.min(100, sum.kcal / goal * 100) + " 100"} />}
        </svg>
        <strong>{round(sum.kcal)}</strong>
        <small>{goal ? t("sc.member.of", { n: round(goal) }) : t("kcal")}</small>
      </div>
      <div>
        {goal > 0 && <strong>{t(difference < 0 ? "sc.member.over" : "sc.member.left")} · {round(Math.abs(difference))} {t("kcal")}</strong>}
        <div className="sc-m-macros">{fields.slice(1).map(k => <div key={k}>
          <small>{t("fit." + k)}</small><b>{portionText(Math.round(sum[k] * 10) / 10, lang)} {t("fit.g")}</b>
        </div>)}</div>
        <button className="work-text" onClick={() => editGoal(true)}><Pencil size={14}/>{t(goal ? "sc.member.edit" : "sc.member.set")}</button>
      </div>
    </div>
    <button className="fit-btn" onClick={() => show({ page: "food" })}><Plus size={19}/>{t("fit.addFood")}</button>
  </section>;
  return <main className="fitness ym-hide-content">
    <header className="sc-m-head">
      <div>
        <h1>{t("fit.name")}</h1>
        <p>{date.toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long" })}</p>
      </div>
    </header>
    <nav className="fit-nav" aria-label={t("fit.name")}>
      <button aria-pressed={overview} onClick={() => section("overview")}>{t("sc.member.overview")}</button>
      <button aria-pressed={!training && !overview} onClick={() => section(false)}>{t("work.diary")}</button>
      <button aria-pressed={training && view === "1"} onClick={() => section(true)}>{t("work.title")}</button>
      {["courses", "moves", "progress"].map(v =>
        <button key={v} aria-pressed={training && view === v} onClick={() => section(v)}>{t("studio." + v)}</button>)}
      <button onClick={() => show({ page: "game" })}>{t("fit.game")}</button>
    </nav>
    <Sheet open={editingGoal} onClose={() => editGoal(false)} title={t("quiz.kcal")} closeLabel={t("fit.close")}>
      <form className="fit-dialog" onSubmit={e => {
        e.preventDefault();
        const value = Number(new FormData(e.currentTarget).get("kcal"));
        setGoal(value);
        try { localStorage.setItem(goalKey, JSON.stringify(value)); } catch { warn(true); }
        editGoal(false);
      }}>
        <label>{t("quiz.kcal")}<input className="form-control ym-disable-keys" type="number" name="kcal" inputMode="numeric"
          min="1" max="99999" defaultValue={goal || ""}/></label>
        <small>{t("fit.local")}</small>
        <button className="fit-btn" type="submit">{t("save")}</button>
      </form>
    </Sheet>
    {unsaved && <p role="alert">{t("fit.failed")}</p>}
    {training || overview ? <Training key={prefixKey + (overview ? "overview" : view)} storage={prefixKey}
      view={overview ? "overview" : view} goto={section} nutrition={nutrition}
      scheduleAt={(d, plan) => persist({ ...get(d), plan }, keyOf(d))} date={date} get={get} change={change} schedule={plan => persist({ ...day, plan })}
      complete={complete} diary={() => section(false)} /> : <div className="fit-layout">
      <div className="fit-left">
        <section className="fit-card fit-days">
          <div className="fit-row">
            <h2>{dayKey(date) === today ? t("fit.today") + ", " : ""}{calendar(date)}</h2>
            <div className="fit-arrows">
              {dayKey(date) !== today && <button className="fit-return" onClick={() => change(new Date())}>{t("fit.today")}</button>}
              <button className="fit-icon plain" aria-label={t("fit.prev")} onClick={() => change(shiftDay(date, -7))}><ChevronLeft size={21}/></button>
              <button className="fit-icon plain" aria-label={t("fit.next")} onClick={() => change(shiftDay(date, 7))}><ChevronRight size={21}/></button>
            </div>
          </div>
          <div className="fit-week">{week.map(d => <button key={dayKey(d)} aria-label={calendar(d)} aria-pressed={dayKey(d) === dayKey(date)} aria-current={dayKey(d) === today ? "date" : undefined} onClick={() => change(d)}>
            <small>{d.toLocaleDateString(lang, { weekday: "short" })}</small>
            <strong>{d.getDate()}</strong><i className={get(d).entries.length ? "marked" : get(d).plan ? "planned" : ""}/>
          </button>)}</div>
          <div className="fit-stats" aria-live="polite">
            <div className="fit-summary">
              <div><small>{t("fit.day")}</small><strong>{round(sum.kcal)} <span>{t("kcal")}</span></strong></div>
              <div><small><Clock3 size={15}/> {t("fit.sport")}</small><strong>{Number.isInteger(sum.minutes) ? <>{sum.minutes} <span>{t("fit.min")}</span></> : time(sum.minutes)}</strong></div>
            </div>
            <div className="fit-macros">{fields.slice(1).map(k => <div key={k}><small>{t("fit." + k)}</small><b>{portionText(Math.round(sum[k] * 10) / 10, lang)} {t("fit.g")}</b></div>)}</div>
          </div>
          <div className="fit-actions">
            <button className="fit-btn" onClick={() => show({ page: "food" })}><Plus size={19}/>{t("fit.food")}</button>
            <button className="fit-btn outline" onClick={() => show({ page: "sport" })}><Plus size={19}/>{t("fit.sport")}</button>
          </div>
        </section>
        <button className="fit-training-link" onClick={() => section(true)}>
          <img src={"/fit/" + cover(suggested) + ".jpg"} alt="" width="68" height="68"/>
          <span><small>{day.plan ? t("work.planned") : t("work.choose")} · {clock(duration(suggested))}</small>
            <strong>{workoutName(suggested,t)}</strong></span><ChevronRight size={19}/>
        </button>
        <section className="fit-card fit-journal">
          <h2>{t("fit.journal")}</h2>
          {!day.entries.length && <p>{t("fit.empty")}</p>}
          {day.entries.map(entry => <button key={entry.id} onClick={() => show(entry.type === "food" ?
            { page: "food", id: entry.id, food: entry.food } : entry.result ? { page: "result", id: entry.id, result: entry.result } : { page: "sport", id: entry.id, activity: entry.activity, minutes: entry.minutes })}>
            <span className={"fit-mark " + entry.type}>{entry.type === "food" ? <Utensils size={19}/> : <Dumbbell size={19}/>}</span>
            <span>{entry.type === "food" ? entry.food.title : entry.result ? workoutName(entry.result.routine, t) : t("fit." + entry.activity)}
              <small>{entry.type === "food" ? portionText(entry.food.portions, lang) + " × " + round(entry.food.kcal) + " " + t("kcal") + " · " + t("fit.total") + " " + round(entry.food.kcal * entry.food.portions) + " " + t("kcal") : time(entry.minutes)}</small>
            </span>
            <Pencil size={16}/>
          </button>)}
        </section>
        <section className="fit-card fit-report">
          <span className="fit-mark sport"><Footprints size={22}/></span>
          <div><h2>{t("fit.week")} · {time(days.reduce((acc, d) => acc + d.minutes, 0))}</h2><p>{t("fit.active")} · {days.filter(d => d.minutes > 0).length} / 7</p></div>
          <div className="fit-bars" aria-hidden>{days.map((d, i) => <i key={i} style={{ height: Math.max(10, 100 * d.minutes / Math.max(1, ...days.map(x => x.minutes))) + "%", opacity: d.minutes ? 1 : .25 }} />)}</div>
        </section>
        <small className="fit-local"><LockKeyhole size={15}/>{t("fit.local")}</small>
      </div>
      <aside>
        <Menu ids={day.menu} log={log} swap={i => persist({ ...day, menu: day.menu.map((id, j) => i === j ? nextDish(i, id) : id) })}/>
        <button className="fit-card fit-promo" onClick={() => show({ page: "game" })}>
          <div><strong>{t("fit.game")}</strong><small>{t("fit.play")}</small></div>
          <span>{rounds[0].map(id => <img key={id} src={"/images/recipes/" + id + ".webp"} alt="" />)}</span>
        </button>
      </aside>
    </div>}
    {notice && <div role="status" className="fit-toast">{t(notice)}{removed && <button onClick={() => save(removed)}>{t("fit.undo")}</button>}</div>}
    <Sheet open={!!panel} onClose={() => show(null)} title={t(heading)} closeLabel={t("fit.close")}>
      {panel && <div className="fit-dialog">
        <h2>{t(heading)}</h2>
        {panel.page === "game" ? <Game log={log}/> : panel.page === "result" ?
          <ResultView result={panel.result} remove={() => remove(panel.id)} /> : <>
            <p>{calendar(date)}</p>
            {panel.page === "sport" && !panel.id && <button className="work-text" onClick={() => section(true)}><Dumbbell size={17}/>{t("work.choose")}<ArrowRight size={16}/></button>}
            <Editor panel={panel} save={save} remove={remove}/>
          </>}
      </div>}
    </Sheet>
  </main>;
}

export function Fitness() {
  const { lang } = useT();
  const { user, loading } = useAuth();
  const account = user?.id ?? "guest";
  return <Showcase className="fit-shell">
    {!loading && <Diary account={account} key={lang + account}/>}
    <SiteFooter/>
  </Showcase>;
}
