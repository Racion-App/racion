import { Select } from "../components/Select";
import { useState, type CSSProperties } from "react";
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, CirclePlay, LockKeyhole, Plus } from "lucide-react";
import { useConfirm } from "../components/Confirm";
import { useT } from "../i18n";
import { dayKey, fields, shiftDay, totals, type Day } from "../lib/fitness";
import { calendarFor, clock, courses, cover, duration, equipment, exercises, gear, longestCourseDays, patterns, planHorizon, programs, routineMoves, steps, type Move, type Routine, type SetLog } from "../lib/workouts";
import { Demo } from "./WorkoutDemo";
import { workoutName } from "./WorkoutPlayer";

type Props = {
  view: string; date: Date; get: (d: Date) => Day; scheduleAt: (d: Date, plan?: Routine) => void;
  open: (r: Routine, date?: Date) => void; visit: (d: Date, view: string) => void;
};

export function GearPicker({ value, select }: { value: string; select: (gear: string) => void }) {
  const { t } = useT();
  return <Select aria-label={t("studio.filter")} value={value} onChange={select}
    options={[{ value: "", label: t("studio.any") }, ...["none", "chairGear", "wallGear", "matGear", "weightsGear"].map(key =>
      ({ value: key, label: t("work." + key) }))]}/>;
}

// Считаем только занятия, оставшиеся в плане после ручных замен и конфликтов дат.
function scheduledCourses(get: Props["get"], now: Date) {
  const batches = new Map<string, { dates: Date[]; logged: number; total: number }>();
  for (let i = -longestCourseDays; i <= planHorizon; i++) {
    const d = shiftDay(now, i);
    const { plan, entries } = get(d);
    if (!plan?.batch) continue;
    const batch = batches.get(plan.batch) ?? { dates: [], logged: 0, total: 0 };
    batch.total++;
    if (entries.some(e => e.type === "sport" && e.result?.routine.id === plan.id)) batch.logged++;
    else if (i >= 0) batch.dates.push(d);
    batches.set(plan.batch, batch);
  }
  return Array.from(batches).filter(([, batch]) => batch.dates.length > 0);
}

function Courses({ get, date, scheduleAt, open }: Props) {
  const { t, lang } = useT();
  const confirm = useConfirm();
  const now = new Date();
  const today = dayKey(now);
  const max = dayKey(shiftDay(now, 28));
  const [first, setFirst] = useState(dayKey(date) >= today && dayKey(date) <= max ? dayKey(date) : today);
  const [current, pick] = useState("");
  const [spacing, selectSpacing] = useState(0);
  const [message, notify] = useState("");
  const course = courses.find(c => c.id === current);
  const short = (d: Date) => d.toLocaleDateString(lang, { day: "numeric", month: "short" });
  const upcoming = scheduledCourses(get, now).map(([id, { dates, logged, total }]) => {
    const next = get(dates[0]).plan!;
    return <section className="fit-card series-booking" key={id}>
      <div className="studio-booked">
        <div><small>{t("studio.scheduled")} · {dates.length}</small>
          <h3>{t("course." + id.split(":")[0])}</h3>
        </div>
        <button className="work-text" onClick={async () => {
          if (!await confirm({ title: t("studio.removeTitle"), text: t("studio.removeHint"), ok: t("studio.remove"), danger: true })) return;
          dates.forEach(d => scheduleAt(d));
          notify(t("studio.removed"));
        }}>{t("studio.remove")}</button>
      </div>
      <label><small>{t("studio.done")} · {logged}/{total}</small><progress value={logged} max={total}/></label>
      <button className="work-pick" onClick={() => open(next, dates[0])}>
        <img src={"/fit/" + cover(next) + ".jpg"} alt="" width="50" height="50"/>
        <span><small>{t("series.upNext")} · <time dateTime={dayKey(dates[0])}>{short(dates[0])}</time></small>
          <strong>{workoutName(next,t)} · {clock(duration(next))}</strong></span>
        <ChevronRight size={18}/>
      </button>
    </section>;
  });
  const status = message && <p className="work-saved" role="status"><Check size={18}/>{message}</p>;
  if (!course) return <div className="studio-stack">
    <p>{t("studio.coursesHint")}</p>{status}{upcoming}
    <div className="studio-courses">{courses.map(c => {
      const sessions = calendarFor(c, now);
      const times = sessions.map(s => Math.ceil(duration(s.routine) / 60));
      if (c.id === "sixWeeks") return <button className="series-flagship" key={c.id}
        onClick={() => { pick(c.id); notify(""); window.scrollTo(0,0); }}>
        <span className="series-copy">
          <small>{t("studio.weeks")} · {times.length/3}　{t("studio.workouts")} · {times.length}</small>
          <strong>{t("course." + c.id)}</strong>
          <span>{t("intro." + c.id)}</span>
          <b>{t("series.explore")}<ArrowRight size={17}/></b>
        </span>
        <span className="series-chart" aria-hidden="true">
          <span>{t("series.weeklyMax")}</span>
          <span className="series-columns">
            {times.map((_,i) => {
              if (i % 3) return null;
              const peak = Math.max(...times.slice(i,i+3));
              return <span key={i}><b>{peak}</b><i style={{ "--minutes": peak } as CSSProperties}/><small>{i/3+1}</small></span>;
            })}
          </span>
          <span>{t("studio.week")}</span>
        </span>
      </button>;
      return <button key={c.id} className="fit-card studio-option" onClick={() => { pick(c.id); notify(""); window.scrollTo(0,0); }}>
        <img src={"/fit/" + c.cover + ".jpg"} alt=""/>
        <span><small>{t("studio.weeks")} · {times.length/3}　 {t("studio.workouts")} · {times.length}</small>
          <strong>{t("course." + c.id)}</strong>
          <span>{t("intro." + c.id)}</span>
          <b>{Math.min(...times)}–{Math.max(...times)} {t("studio.minutesRange")} <ArrowRight size={18}/></b>
        </span>
      </button>;
    })}</div>
    <small className="fit-local"><LockKeyhole size={15}/>{t("fit.local")}</small>
  </div>;
  const start = new Date(first + "T12:00:00");
  const valid = first >= today && first <= max && dayKey(start) === first;
  const batch = current + ":" + first + (spacing ? ":" + spacing : "");
  const schedule = valid ? calendarFor(course, start, patterns[spacing]).map(s => {
    const d = get(s.date);
    const done = d.entries.some(e => e.type === "sport" && e.result?.routine.id === s.routine.id);
    const busy = d.plan || d.entries.some(e => e.type === "sport");
    return { ...s, flag: done ? "done" : d.plan?.batch === batch ? "scheduled" : busy ? "taken" : "" };
  }) : [];
  const free = schedule.filter(x => !x.flag);
  const kit = [...new Set(schedule.flatMap(s => equipment(s.routine)))];
  const weekday = (n: number) => shiftDay(start,n).toLocaleDateString(lang,{weekday:"short"});
  const booked = schedule.filter(s => s.flag === "scheduled").length;
  return <div className="studio-columns">
    <div className="studio-stack">
      <section className="fit-card studio-stack">
        <button className="work-text studio-back" onClick={() => { pick(""); window.scrollTo(0,0); }}><ChevronLeft size={17}/>{t("studio.showAll")}</button>
        <div className="studio-intro"><Demo move={course.cover} simple/><div>
          <h2>{t("course." + current)}</h2><p>{t("intro." + current)}</p></div></div>
        <label className="studio-date">{t("studio.first")}
          <input type="date" min={today} max={max} value={first} onChange={e => { setFirst(e.target.value); notify(""); }}/>
        </label>
        {!valid && <small>{short(now)} – {short(shiftDay(now,28))}</small>}
        {valid && <>
          <div className="series-days" role="group" aria-label={t("series.days")}>
            {patterns.map((offsets,i) => <button key={i} aria-pressed={i===spacing}
              onClick={() => { selectSpacing(i); notify(""); }}>{offsets.map(weekday).join(" · ")}</button>)}
          </div>
          <div className="series-facts">
            <div><small>{t("studio.workouts")}</small><b>{schedule.length}</b></div>
            <div><small>{t("series.end")}</small><b>{short(schedule[schedule.length - 1].date)}</b></div>
            <div><small>{t("studio.filter")}</small><b>{kit.length ? kit.map(k => t("work." + k)).join(" · ") : t("work.none")}</b></div>
          </div>
        </>}
        {schedule.some(s => s.flag === "taken" || s.flag === "done") && <small>{t("studio.conflicts")}</small>}
        <button className="fit-btn" disabled={!free.length} onClick={() => {
          free.forEach(x => scheduleAt(x.date, { ...x.routine, batch }));
          notify(t("studio.added") + " · " + free.length);
        }}>{free.length === 0 && booked ? <><Check size={18}/>{t("studio.scheduled")} · {booked}</> :
          <><Plus size={19}/>{t("studio.add")} · {free.length}</>}</button>
        {status}
      </section>
      {upcoming}
    </div>
    <div className="studio-stack">{schedule.map((s, i) => i % 3 ? null :
      <section className="fit-card studio-week" key={dayKey(s.date)}>
        <h3><CalendarDays size={18}/>{t("studio.week")} {1+i/3}
          <small className="series-total">{Math.round(schedule.slice(i,i+3).reduce((sum,s) => sum + duration(s.routine), 0) / 60)} {t("fit.min")}</small>
        </h3>
        {schedule.slice(i, i+3).map(({ date: d, routine, flag }) =>
          <button key={dayKey(d)} className="work-history" onClick={() => open(routine,d)}>
            <span>{short(d)}</span><img className="series-thumb" alt="" loading="lazy" src={"/fit/" + cover(routine) + ".jpg"} width="42" height="42"/>
            <span><b>{workoutName(routine,t)}</b><small>{clock(duration(routine))}{flag && " · " + t("studio." + flag)}</small></span><ChevronRight size={17}/>
          </button>)}
      </section>)}</div>
  </div>;
}

function Guide({ open }: Props) {
  const { t } = useT();
  const [choice, select] = useState("");
  const [text, search] = useState("");
  const [move, pick] = useState<Move>();
  const items = exercises.filter(m => (!choice || choice === (gear(m) || "none")) &&
    t("move." + m).toLowerCase().includes(text.trim().toLowerCase()));
  if (move) return <div className="studio-columns">
    <div className="fit-card studio-stack">
      <button className="work-text studio-back" onClick={() => pick(undefined)}><ChevronLeft size={18}/>{t("studio.moves")}</button>
      <Demo move={move}/><h2>{t("move." + move)}</h2><p>{t("cue." + move)}</p>
      <small>{t("studio.guideHint")}</small>
    </div>
    <div className="fit-card">
      <h2>{t("studio.quick")}</h2>
      {programs.filter(p => routineMoves(p).includes(move)).map(r => <button key={r.id} className="work-pick" onClick={() => open(r)}>
        <CirclePlay size={22}/><span><strong>{workoutName(r,t)}</strong><small>{clock(duration(r))}</small></span><ChevronRight size={18}/>
      </button>)}
    </div>
  </div>;
  return <div className="studio-stack">
    <div className="fit-row studio-search">
      <p>{t("studio.guide")}</p>
      <input type="search" value={text} placeholder={t("work.exercises")} aria-label={t("work.exercises")} onChange={e => search(e.target.value)}/>
      <GearPicker value={choice} select={select}/>
    </div>
    <div className="studio-moves">{items.map(m => <button key={m} className="fit-card" onClick={() => { pick(m); window.scrollTo(0,0); }}>
      <img loading="lazy" src={"/fit/" + m + ".jpg"} alt="" width="160" height="160"/>
      <b>{t("move." + m)}</b><small>{t("work." + (gear(m) || "none"))}</small>
    </button>)}</div>
    {!items.length && <p>{t("studio.none")}</p>}
  </div>;
}

function Progress({ get, visit }: Props) {
  const { t, lang } = useT();
  const now = new Date();
  const days = Array.from({ length: 28 }, (_, i) => {
    const date = shiftDay(now, i - 27);
    const entries = get(date).entries;
    return { date, entries, ...totals(entries) };
  });
  const food = days.slice(-7).filter(d => d.entries.some(e => e.type === "food"));
  const peak = Math.max(1, ...days.map(d => d.minutes));
  const history = days.flatMap(d => d.entries.filter(e => e.type === "sport").map(e => ({ date: d.date, entry: e })));
  const best = new Map<Move, SetLog>();
  for (const { entry } of history) {
    if (!entry.result) continue;
    const list = steps(entry.result.routine);
    for (const set of entry.result.sets) {
      if (!set.kg && !set.reps) continue;
      const m = list[set.index].move;
      const prev = best.get(m);
      if (!prev || set.kg > prev.kg || (set.kg === prev.kg && set.reps > prev.reps)) best.set(m, set);
    }
  }
  const short = (d: Date) => d.toLocaleDateString(lang, { day: "numeric", month: "short" });
  return <div className="studio-stack">
    <section className="fit-card studio-stack">
      <div className="fit-row"><h2>{t("studio.period")}</h2><small>{short(days[0].date)} – {short(now)}</small></div>
      <div className="work-line">
        <span>{t("studio.active")}<b>{days.filter(d => d.minutes > 0).length} / 28</b></span>
        <span>{t("studio.count")}<b>{history.length}</b></span>
        <span>{t("studio.minutes")}<b>{clock(Math.round(days.reduce((n,d) => n + d.minutes, 0) * 60))}</b></span>
      </div>
      <div className="studio-bars" aria-label={t("studio.activity")}>{days.map((d,i) => {
        const label = short(d.date) + " · " + clock(Math.round(d.minutes*60));
        return <button key={i} title={label} aria-label={label} onClick={() => visit(d.date, "")}>
          <i><span style={{ height: 100*d.minutes/peak + "%" }}/></i>
          {i % 7 === 0 && <small>{short(d.date)}</small>}
        </button>;
      })}</div>
    </section>
    <div className="studio-columns">
      <section className="fit-card">
        <h2>{t("studio.history")}</h2>
        {!history.length && <><p>{t("studio.historyEmpty")}</p><button className="work-text" onClick={() => visit(now, "1")}>{t("work.choose")}<ArrowRight size={17}/></button></>}
        {history.reverse().map(({date, entry}) => <button key={entry.id} className="work-history" onClick={() => visit(date,"")}>
          <span>{short(date)}</span><b>{entry.result ? workoutName(entry.result.routine,t) : t("fit." + entry.activity)}</b>
          <small>{clock(Math.round(entry.minutes * 60))}</small><ChevronRight size={17}/>
        </button>)}
      </section>
      <div className="studio-stack">
        <section className="fit-card studio-stack">
          <h2>{t("studio.best")}</h2><p>{t(best.size ? "studio.highlight" : "studio.noSets")}</p>
          {Array.from(best).map(([m, set]) => <div key={m} className="fit-row">
            <span>{t("move." + m)}</span><b>{[set.reps ? set.reps + " " + t("work.reps") : "", set.kg ? set.kg + " " + t("work.kg") : ""].filter(Boolean).join(" × ")}</b>
          </div>)}
        </section>
        <section className="fit-card studio-stack">
          <h2>{t("studio.food")}</h2>
          {food.length ? <>
            <small>{t("studio.foodHint")} · {food.length}/7</small>
            <div className="work-line">{fields.map(k => <span key={k}>{t("fit." + k)}
              <b>{Math.round(food.reduce((v,d) => v+d[k],0)/food.length)}{k !== "kcal" && " " + t("fit.g")}</b>
            </span>)}</div>
          </> : <p>{t("studio.foodEmpty")}</p>}
          <button className="work-text studio-back" onClick={() => visit(now, "")}>{t("work.diary")}<ArrowRight size={17}/></button>
        </section>
      </div>
    </div>
    <small className="fit-local"><LockKeyhole size={15}/>{t("fit.local")}</small>
  </div>;
}

export function FitnessStudio(props: Props) {
  if (props.view === "courses") return <Courses {...props}/>;
  if (props.view === "moves") return <Guide {...props}/>;
  return <Progress {...props}/>;
}
