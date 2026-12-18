import { Select } from "../components/Select";
import { useCallback, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, CirclePlay, Clock3, CalendarDays, Heart, Goal, ListPlus, LockKeyhole, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { Sheet } from "../components/Sheet";
import { useConfirm } from "../components/Confirm";
import { useT } from "../i18n";
import { readJSON } from "../lib/storage";
import { dayKey, shiftDay, totals, weekOf, type Day } from "../lib/fitness";
import { begin, clock, cover, duration, equipment as gearKeys, gear, longSessions, moves, programs, routineMoves, seconds, shortSessions, validResult, validRoutine, type Result, type Routine, type Move } from "../lib/workouts";
import { Player, workoutName } from "./WorkoutPlayer";
import { Demo, Technique } from "./WorkoutDemo";
import { FitnessStudio, GearPicker } from "./FitnessStudio";
import { BlockEditor, BlockList, BlockOverview, Timing } from "./WorkoutBlocks";
import "../styles/training.scss";
import "../styles/sessions.scss";

type Props = {
  nutrition?: ReactNode;
  view: string; goto: (view: string) => void; scheduleAt: (d: Date, plan?: Routine) => void;
  storage: string; date: Date; get: (date: Date) => Day; change: (date: Date) => void;
  schedule: (p?: Routine) => void; complete: (result: Result) => void; diary: () => void;
};

function Equipment({ r }: { r: Routine }) {
  const { t } = useT();
  const keys = gearKeys(r);
  return <>{keys.length ? keys.map(k => t("work." + k)).join(" · ") : t("work.none")}</>;
}

function Length({ r }: { r: Routine }) {
  const { t } = useT();
  const n = duration(r);
  return <>{n % 60 ? clock(n) : n / 60 + " " + t("fit.min")}</>;
}

function SourceNote({ chair }: { chair: boolean }) {
  const { t } = useT();
  return <div className="work-safety">
    <p>{t("work.safety")} {chair && t("work.chairNote")}</p>
    <details><summary>{t("work.sources")}</summary>
      <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/live-well/exercise/strength-exercises/">NHS · {t("fit.gym")}</a>
      <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/live-well/exercise/flexibility-exercises/">NHS · {t("move.sideBend")}</a>
      <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/live-well/exercise/sitting-exercises/">NHS · {t("work.chair")}</a>
      <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/">NHS · {t("work.warm")}</a>
      <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/live-well/exercise/balance-exercises/">NHS · {t("move.side")}</a>
      <a target="_blank" rel="noreferrer" href="https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/core-strength/art-20546851">Mayo Clinic · {t("work.mat")}</a>
      <a target="_blank" rel="noreferrer" href="https://www.mayoclinic.org/healthy-lifestyle/fitness/multimedia/squat/vid-20084682">Mayo Clinic · {t("move.squat")}</a>
      <a target="_blank" rel="noreferrer" href="https://www.heart.org/en/healthy-living/exercise-and-physical-activity/fitness-basics/warm-up-cool-down">AHA · {t("work.cool")}</a>
    </details>
  </div>;
}

const emptyRoutine = { activity: "gym", warm: true, rounds: 2, work: 30, rest: 30, moves: [] as Move[] } as const;

function RoutineForm({ initial, save, cancel }: { initial: Routine; save: (r: Routine) => void; cancel: () => void }) {
  const { t } = useT();
  const [routine, set] = useState(initial);
  const [move, pick] = useState<Move>("march");
  const patch = (change: Partial<Pick<Routine, "name" | "activity" | "warm">>) => set(prev => ({ ...prev, ...change }));
  function shift(i: number, d: number) {
    if (routine.blocks) return;
    const next = [...routine.moves];
    if (d === 0) next.splice(i, 1);
    else [next[i], next[i+d]] = [next[i+d], next[i]];
    set({ ...routine, moves: next });
  }
  return <form className="fit-card fit-dialog work-builder" onSubmit={e => {
    e.preventDefault();
    if (validRoutine(routine)) save({ ...routine, name: routine.name?.trim() });
  }}>
    <div className="fit-row"><h2>{t("work.builder")}</h2><button className="fit-icon plain" aria-label={t("fit.close")} type="button" onClick={cancel}><X size={21}/></button></div>
    <label>{t("work.name")}<input value={routine.name ?? ""} maxLength={56} onChange={e => patch({ name: e.target.value })} required /></label>
    <label>{t("fit.kind")}<Select aria-label={t("fit.kind")} value={routine.activity}
      onChange={activity => patch({ activity: activity as Routine["activity"] })}
      options={["gym", "walk", "other"].map(a => ({ value: a, label: t("fit." + a) }))}/></label>
    <label className="work-check"><input type="checkbox" checked={routine.warm} onChange={e => patch({ warm: e.target.checked })}/>{t("work.warmBoth")}</label>
    {routine.blocks ? <>
      {!routine.blocks.length && <button className="work-text" type="button" onClick={() => set({
        ...emptyRoutine, id: routine.id, name: routine.name, activity: routine.activity, warm: routine.warm,
      })}><ListPlus size={18}/>{t("series.individual")}</button>}
      <BlockEditor blocks={routine.blocks} change={blocks => set({ ...routine, blocks })}/>
    </> : <>
      {!routine.moves.length && <button className="work-text" type="button" onClick={() => set({
        id: routine.id, name: routine.name, activity: routine.activity, warm: routine.warm, blocks: [],
      })}><ListPlus size={18}/>{t("series.build")}</button>}
      <Timing value={routine} change={v => set({ ...routine, ...v })}/>
      <h3>{t("work.exercises")} · {routine.moves.length}/12</h3>
      {routine.moves.map((m,i) => <div key={i} className="work-order">
        <b>{i+1}. {t("move." + m)}</b>
        <button type="button" aria-label={t("work.up")} disabled={i === 0} onClick={() => shift(i,-1)}><ArrowUp size={18}/></button>
        <button type="button" aria-label={t("work.down")} disabled={i === routine.moves.length - 1} onClick={() => shift(i,1)}><ArrowDown size={18}/></button>
        <button type="button" aria-label={t("work.remove")} onClick={() => shift(i,0)}><X size={19}/></button>
      </div>)}
      <div className="fit-row">
        <Select aria-label={t("work.add")} value={move} onChange={v => pick(v as Move)}
          options={moves.filter(m => m !== "rest").map(m => ({ value: m, label: t("move." + m) }))}/>
        <button className="fit-icon" type="button" aria-label={t("work.add")} disabled={routine.moves.length >= 12} onClick={() => set({ ...routine, moves: [...routine.moves,move] })}><Plus size={22}/></button>
      </div>
      <p>{t("cue." + move)}</p>
    </>}
    <button className="fit-btn" disabled={!validRoutine(routine)}>{t("work.save")} · <Length r={routine}/></button>
  </form>;
}

function Week({ get, date, change, goal, onGoal }: Pick<Props, "get" | "date" | "change"> & {goal: number; onGoal: (n: number) => void}) {
  const { t, lang } = useT();
  const week = weekOf(date);
  const days = week.map(d => totals(get(d).entries).minutes);
  const count = days.filter(n => n > 0).length;
  return <section className="fit-card work-week">
    <div className="fit-row">
      <h2>{date.toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" })}</h2>
      <div className="fit-arrows">
        {dayKey(date) !== dayKey(new Date()) && <button className="fit-return" onClick={() => change(new Date())}>{t("fit.today")}</button>}
        <button className="fit-icon plain" aria-label={t("fit.prev")} onClick={() => change(shiftDay(date, -7))}><ChevronLeft size={20}/></button>
        <button className="fit-icon plain" aria-label={t("fit.next")} onClick={() => change(shiftDay(date, 7))}><ChevronRight size={20}/></button>
      </div>
    </div>
    <div className="fit-week">{week.map((d,i) => <button key={dayKey(d)} aria-label={d.toLocaleDateString(lang,{day:"numeric",month:"long"})}
      aria-pressed={dayKey(date) === dayKey(d)} aria-current={dayKey(d) === dayKey(new Date()) ? "date" : undefined} onClick={() => change(d)}>
      <small>{d.toLocaleDateString(lang,{weekday:"short"})}</small><strong>{d.getDate()}</strong>
      <i className={days[i] ? "marked" : get(d).plan ? "planned" : ""}/>
    </button>)}</div>
    <div className="work-goal">
      <div><small>{t("work.activeDays")}</small><strong>{count} {goal ? "/ " + goal : ""} · {clock(Math.round(days.reduce((n,x) => n+x,0)*60))}</strong></div>
      <label><Goal size={17}/>{t("work.goal")}
        <Select className="apple-select--compact" aria-label={t("work.goal")} value={String(goal)} onChange={v => onGoal(Number(v))} searchable={false}
          options={Array.from({ length: 8 },(_,i) => ({ value: String(i), label: i ? String(i) : "—" }))}/>
      </label>
    </div>
    {goal > 0 && <progress aria-label={t("work.goal")} max={goal} value={Math.min(count,goal)} />}
    <small>{t("work.legend")}</small>
  </section>;
}

function Overview({ routine, edit, start, plan, planned, date, close, back }: {
  routine: Routine; edit: () => void; start: () => void; plan: () => void;
  planned: boolean; date: Date; close: () => void; back: string;
}) {
  const { t, lang } = useT();
  const day = date.toLocaleDateString(lang, { day: "numeric", month: "long" });
  return <div className="fit-card work-overview">
    <button className="work-text" onClick={close}><ChevronLeft size={18}/>{back}</button>
    <h2>{workoutName(routine,t)}</h2>
    <p><Length r={routine}/> · <Equipment r={routine}/></p>
    {routine.blocks ? <BlockOverview routine={routine}/> : <div className="work-line">
      <span>{t("work.input.rounds")} <b>{routine.rounds}</b></span>
      <span>{t("work.work")} <b>{clock(routine.work)}</b></span>
      <span>{t("work.rest")} <b>{clock(routine.rest)}</b></span>
    </div>}
    <SourceNote chair={gearKeys(routine).includes("chairGear")}/>
    <div className="work-actions">
      <button className="fit-btn" onClick={start}><Play size={18}/>{t("work.start")}</button>
      <button className="fit-btn outline" onClick={plan}>{planned ? t("work.unplan") : t("work.plan")} · {day}</button>
    </div>
    <div className="fit-row"><h3>{t(routine.blocks ? "series.outline" : "work.exercises")}</h3><button className="work-text" onClick={edit}><Pencil size={15}/>{t("work.adjust")}</button></div>
    {routine.blocks ? <BlockList routine={routine}/> : <>
    {routine.warm && <small>{t("work.warm")} · 05:00</small>}
    {routine.moves.map((m,i) => <Technique key={i} index={i} move={m}/>)}
    {routine.warm && <small>{t("work.cool")} · 05:00</small>}
    </>}
  </div>;
}

export function Training({ nutrition, view, goto, scheduleAt, storage, date, get, change, schedule, complete, diary }: Props) {
  const { t, lang } = useT();
  const confirm = useConfirm();
  const [detail, open] = useState<Routine>();
  const [builder, build] = useState<Routine>();
  const [failed, fail] = useState(false);
  const [custom, setCustom] = useState<Routine[]>(() => {
    const data = readJSON<Routine[]>(storage + "library", []);
    return Array.isArray(data) ? data.filter(r => validRoutine(r) && r.name) : [];
  });
  const [goal, target] = useState(() => {
    const n = readJSON<number>(storage + "goal", 0);
    return Number.isInteger(n) && n >= 0 && n <= 7 ? n : 0;
  });
  const [draft, setDraft] = useState(() => {
    const r = readJSON<Result | undefined>(storage + "session", undefined);
    return validResult(r) ? r : null;
  });
  const [active, activate] = useState<{ run: Result; autoplay: boolean }>();
  const [group, filter] = useState("all");
  const [search, find] = useState("");
  const [equipment, choose] = useState("");
  const [limit, more] = useState(7);
  const [favorites, star] = useState<string[]>(() => {
    const ids = readJSON<string[]>(storage + "favorites", []);
    return Array.isArray(ids) ? ids.filter(id => typeof id === "string") : [];
  });
  const [saved, mark] = useState(false);
  const [showPlan, show] = useState(false);
  const selected = get(date);
  const overview = view === "overview";
  const routine = selected.plan ?? (overview && programs.find(r => r.id === "wake") || programs[0]);
  const weekday = date.toLocaleDateString(lang, { day: "numeric", month: "long" });
  const persist = useCallback((key: string, value: unknown) => {
    try {
      if (value === null) localStorage.removeItem(storage + key);
      else localStorage.setItem(storage + key, JSON.stringify(value));
    } catch { fail(true); }
  }, [storage]);
  const saveDraft = useCallback((result: Result | null) => {
    setDraft(result);
    persist("session", result);
  }, [persist]);
  function top() { window.scrollTo(0,0); }
  function showRoutine(r?: Routine) { open(r); build(undefined); mark(false); top(); }
  function edit(r?: Routine) {
    build(r?.name ? r : {
      ...(r ?? emptyRoutine),
      batch: undefined, id: "custom-" + Date.now(),
      name: r ? workoutName(r,t) : "",
    });
    top();
  }
  function library(items: Routine[]) {
    setCustom(items);
    persist("library", items);
  }
  function plan(p?: Routine) {
    schedule(p);
    mark(!!p);
    open(undefined);
    show(false);
    if (view !== "1") goto("1");
    top();
  }
  async function start(r: Routine) {
    if (draft && !await confirm({ title: t("work.replace"), text: t("work.discardHint"), ok: t("work.start"), danger: true })) return;
    const run = { ...begin(r), sets: [] };
    saveDraft(run);
    activate({ run, autoplay: true });
    open(undefined);
    top();
  }
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter(x => x !== id) : [...favorites, id];
    star(next);
    persist("favorites", next);
  }
  const problem = failed && <p role="alert">{t("fit.failed")}</p>;
  if (active) return <>{problem}<Player initial={active.run} autoplay={active.autoplay} saveDraft={saveDraft}
    finish={complete} leave={() => { activate(undefined); top(); }}/></>;
  if (builder) return <>{problem}<RoutineForm initial={builder} save={r => {
    library([r, ...custom.filter(x => x.id !== r.id)]);
    showRoutine(r);
    filter("mine"); find(""); choose("");
  }} cancel={() => { build(undefined); top(); }}/></>;

  const query = search.trim().toLowerCase();
  const featured = [shortSessions[0], ...longSessions.slice(0,4), ...shortSessions.slice(1), ...longSessions.slice(4)];
  const items = [...custom, ...featured].filter(r => {
    const movesInSession = routineMoves(r);
    if (equipment === "none" ? movesInSession.some(gear) : equipment && !movesInSession.some(m => gear(m) === equipment)) return false;
    if (query && ![workoutName(r,t), ...movesInSession.map(m => t("move." + m)), ...(r.blocks ?? []).map(b => t("block." + b.focus))].some(name => name.toLowerCase().includes(query))) return false;
    return group === "all" || (group === "favorites" && favorites.includes(r.id)) ||
    (group === "mine" && !!r.name) || (group === "short" && duration(r) <= 600) ||
    (group === "long" && duration(r) >= 1800) || (group === "extended" && duration(r) >= 2700) || r.activity === group;
  });
  const wasDone = selected.entries.some(e => e.type === "sport" && e.result?.routine.id === routine.id);
  return <div className="work-hub">
    {problem}
    {draft && <div className="work-resume">
      <div><small>{t("work.pending")} · {clock(seconds(draft))}</small><strong>{workoutName(draft.routine,t)}</strong></div>
      <button className="fit-btn" onClick={() => { activate({ run: draft, autoplay: false }); top(); }}>{t("work.resume")}</button>
    </div>}
    {overview && !detail && <>
      <div className="sc-m-today">
        <section className="sc-m-work">
          <div>
            <small>{t(wasDone ? "work.done" : "studio.today")}</small>
            <h2>{workoutName(routine, t)}</h2>
            <p><Length r={routine}/> · <Equipment r={routine}/></p>
            <div className="sc-m-buttons">
              <button className="sc-m-primary" onClick={() => start(routine)}><Play size={16}/> {t("sc.member.start")}</button>
              <button className="work-text" onClick={() => showRoutine(routine)}>{t("sc.member.details")}</button>
            </div>
          </div>
          <img src={"/fit/" + cover(routine) + ".jpg"} alt="" />
        </section>
        {nutrition}
      </div>
      <div className="sc-m-title">
        <h2>{t("sc.member.home")}</h2>
        <button className="work-text" onClick={() => goto("1")}>{t("catalog.all")} <ChevronRight size={17}/></button>
      </div>
      <div className="sc-m-classes">
        {programs.filter(r => ["floor", "arms", "stride", "basic", "chair"].includes(r.id) && r.id !== routine.id).slice(-4).map(r =>
          <article key={r.id}>
            <button className="sc-m-open" onClick={() => showRoutine(r)}>
              <img src={"/fit/" + cover(r) + ".jpg"} alt="" loading="lazy" />
              <strong>{workoutName(r, t)}</strong>
              <small><Length r={r}/> · <Equipment r={r}/></small>
            </button>
            <button className="sc-m-fav" aria-pressed={favorites.includes(r.id)}
              aria-label={t(favorites.includes(r.id) ? "studio.unlike" : "studio.like") + " · " + workoutName(r,t)}
              onClick={() => toggleFavorite(r.id)}><Heart size={20}/></button>
          </article>)}
      </div>
      <small className="fit-local"><LockKeyhole size={15}/>{t("fit.local")}</small>
    </>}
    {!overview && view !== "1" && <div hidden={!!detail}>
      <FitnessStudio view={view} get={get} date={date} scheduleAt={scheduleAt} open={(r,d) => { if (d) change(d); showRoutine(r); }}
        visit={(d,v) => { change(d); goto(v); }}/>
    </div>}
    {(view === "1" || detail) && <>
    <div className="work-main">
      <div className="work-left">
        {detail ? <Overview routine={detail} edit={() => edit(detail)} start={() => start(detail)}
          back={t(overview ? "sc.member.overview" : view === "1" ? "work.library" : "studio." + view)}
          plan={async () => {
            if (selected.plan && selected.plan.id !== detail.id && !await confirm({
              title: t("series.replace"), text: weekday + " · " + workoutName(selected.plan, t) + " → " + workoutName(detail, t),
              ok: t("series.replaceOk"),
            })) return;
            plan(selected.plan?.id === detail.id ? undefined : detail);
          }}
          planned={selected.plan?.id === detail.id} date={date} close={() => showRoutine()}/> :
          <>
            <section className="work-feature">
              <Demo move={cover(routine)} simple/>
              <div><small>{selected.plan ? (wasDone ? t("work.done") : t("work.planned")) + " · " + weekday : dayKey(date) === dayKey(new Date()) ? t("studio.today") : t("studio.suggest")}</small>
                <h2>{workoutName(routine,t)}</h2>
                <p><Clock3 size={15}/><span><Length r={routine}/> · <Equipment r={routine}/></span></p>
                <button onClick={() => showRoutine(routine)}><CirclePlay size={21}/>{t("work.open")}</button>
              </div>
            </section>
            <button className="studio-pick" onClick={() => goto("courses")}><CalendarDays size={20}/>
              <span>{t("studio.pick")}<small>{t("series.courseHint")}</small></span><ChevronRight size={17}/></button>
            {saved && <p className="work-saved" role="status"><Check size={18}/>{t("work.saved")} · {weekday}</p>}
            <Week date={date} get={get} change={d => { change(d); mark(false); }} goal={goal} onGoal={n => { target(n); persist("goal", n); }}/>
          </>}
      </div>
      <div className="work-right">
        {detail ? <Week date={date} get={get} change={change} goal={goal} onGoal={n => { target(n); persist("goal", n); }}/> :
          <section className="fit-card work-library">
            <div className="fit-row">
              <h2>{t("work.library")}</h2>
              <button className="work-text" onClick={() => edit()}><ListPlus size={19}/>{t("work.create")}</button>
            </div>
            <div className="studio-search">
              <input type="search" value={search} placeholder={t("studio.find")} aria-label={t("studio.find")} onChange={e => { find(e.target.value); more(7); }}/>
              <GearPicker value={equipment} select={k => { choose(k); more(7); }}/>
            </div>
            <div className="work-chips">{["all","short","long","extended","gym","walk","mine","favorites"].map(k =>
              <button key={k} aria-pressed={group===k} onClick={() => { filter(k); more(7); }}>{k === "favorites" ? t("studio.fav") : t(k==="gym" || k==="walk" ? "fit." + k : "work." + k)}</button>)}</div>
            {!items.length && <><p>{t(!query && !equipment && group === "mine" ? "work.noCustom" : group === "favorites" && !favorites.length ? "studio.emptyFav" : "studio.none")}</p>
              <button className="work-text" onClick={() => { filter("all"); find(""); choose(""); }}>{t("studio.clear")}</button></>}
            {items.slice(0, limit).map(r => <div className="work-list-row" key={r.id}>
              <button className="work-pick" onClick={() => showRoutine(r)}>
                <img loading="lazy" src={"/fit/" + cover(r) + ".jpg"} alt="" width="62" height="62"/>
                <span><strong>{workoutName(r,t)}</strong><small><Length r={r}/> · <Equipment r={r}/></small></span>
              </button>
              <button className="fit-icon plain studio-star" aria-pressed={favorites.includes(r.id)}
                aria-label={t(favorites.includes(r.id) ? "studio.unlike" : "studio.like") + " · " + workoutName(r,t)}
                onClick={() => toggleFavorite(r.id)}><Heart size={20}/></button>
              {r.name && <button className="fit-icon plain" aria-label={t("work.delete")} onClick={async () => {
                if (await confirm({ title: t("work.deleteTitle"), text: r.name, ok: t("work.delete"), danger: true })) library(custom.filter(c => c.id !== r.id));
              }}><Trash2 size={17}/></button>}
            </div>)}
            {limit < items.length && <button className="fit-btn outline" onClick={() => more(limit + 7)}>{t("studio.loadMore")} · {items.length-limit}</button>}
          </section>}
      </div>
      <div className="work-bottom">
        <section className="fit-card work-log">
          <div className="fit-row"><h2>{t("work.planTitle")}</h2><button className="work-text" onClick={() => show(true)}><Plus size={16}/>{t("work.set")}</button></div>
          {weekOf(date).map(d => {
            const day = get(d);
            const entries = day.entries.filter(e => e.type === "sport");
            if (!day.plan && !entries.length) return null;
            return <button key={dayKey(d)} className="work-history" onClick={() => { change(d); if (day.plan) showRoutine(day.plan); else diary(); }}>
              <span>{d.toLocaleDateString(lang, { weekday:"short",day:"numeric" })}</span>
              <span>{day.plan && <b>{workoutName(day.plan,t)}</b>}{entries.map(e => <small key={e.id}>
                {e.result ? workoutName(e.result.routine,t) : t("fit." + e.activity)} · {clock(Math.round(e.minutes*60))}
              </small>)}</span>
              {entries.length ? <Check size={17}/> : <ChevronRight size={17}/>}
            </button>;
          })}
          {!weekOf(date).some(d => get(d).plan || get(d).entries.some(x => x.type === "sport")) && <p>{t("work.empty")}</p>}
        </section>
        <small className="fit-local"><LockKeyhole size={15}/>{t("fit.local")}</small>
      </div>
    </div>
    <Sheet open={showPlan} title={t("work.planTitle")} closeLabel={t("fit.close")} onClose={() => show(false)}>
      <div className="fit-dialog work-plan"><h2>{weekday}</h2>
        <p>{t(selected.plan ? "work.replacePlan" : "work.pickPlan")}</p>
        {[...custom,...programs].map(r => <button key={r.id} onClick={() => plan(r)}>
          <span>{workoutName(r,t)}</span><small><Length r={r}/></small>{selected.plan?.id === r.id && <Check size={16}/>}</button>)}
        {selected.plan && <button className="fit-delete" onClick={() => plan()}>{t("work.unplan")}</button>}
      </div>
    </Sheet>
    </>}
  </div>;
}
