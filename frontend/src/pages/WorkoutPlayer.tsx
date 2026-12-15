import { Demo } from "./WorkoutDemo";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ChevronLeft, Pause, Play, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useT } from "../i18n";
import { useConfirm } from "../components/Confirm";
import { advance, clock, duration, remainingTime, seconds, steps, type Result, type Routine, type Run, type SetLog } from "../lib/workouts";

type Translate = ReturnType<typeof useT>["t"];
export const workoutName = (r: Routine, t: Translate) => r.name || t("work." + r.id);

function Summary({ result }: { result: Result }) {
  const { t } = useT();
  const list = steps(result.routine);
  const rest = list.reduce((sum,s,i) => sum + (s.phase === "rest" ? result.spent[i] : 0), 0);
  const activeSeconds = seconds(result) - Math.floor(rest / 1000);
  return <div className="work-line series-result">
    <span>{t("work.elapsed")}<b>{clock(seconds(result))}</b></span>
    <span>{t("series.moving")}<b>{clock(activeSeconds)}</b></span>
    <span>{t("work.rest")}<b>{clock(Math.floor(rest / 1000))}</b></span>
  </div>;
}

function Sets({ result, edit }: { result: Result; edit?: (sets: SetLog[]) => void }) {
  const { t } = useT();
  const list = steps(result.routine);
  function update(index: number, field: "kg" | "reps", value: number) {
    const current = result.sets.find(s => s.index === index) ?? { index, kg: 0, reps: 0 };
    const next = { ...current, [field]: value };
    edit?.([...result.sets.filter(s => s.index !== index), next]);
  }
  return <div className="work-sets">
    {edit && result.routine.activity === "gym" && <p>{t("work.optional")}</p>}
    {list.map((step, index) => {
      const ms = result.spent[index];
      if (ms < 1000 || step.phase === "rest") return null;
      const item = result.sets.find(x => x.index === index);
      const fields = edit && step.phase === "work" && result.routine.activity === "gym";
      return <div className="work-set" key={index}>
        <div><strong>{t("move." + step.move)}</strong>
          <small>{result.routine.blocks?.[step.block] && t("block." + result.routine.blocks[step.block].focus) + " · "}
            {step.round ? t("work.round") + " " + step.round : t("work." + step.phase)} · {clock(Math.floor(ms / 1000))}</small>
          {!edit && item && <small>{[item.reps ? item.reps + " " + t("work.reps") : "", item.kg ? item.kg.toLocaleString() + " " + t("work.kg") : ""].filter(Boolean).join(" · ")}</small>}
        </div>
        {fields && (["reps", "kg"] as const).map(f => <label key={f}>{t("work." + f)}
          <input type="number" inputMode={f === "kg" ? "decimal" : "numeric"} step={f === "kg" ? .01 : 1} min={0} max={999}
            defaultValue={item?.[f] || ""} onChange={e => update(index, f, Number(e.target.value) || 0)} />
        </label>)}
      </div>;
    })}
  </div>;
}

export function ResultView({ result, remove }: { result: Result; remove: () => void }) {
  const { t } = useT();
  return <div className="work-result">
    <Summary result={result}/>
    <Sets result={result}/>
    <button className="fit-delete" onClick={remove}>{t("fit.remove")}</button>
  </div>;
}

function tone(audio: AudioContext, hz: number) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  osc.frequency.value = hz;
  osc.connect(gain).connect(audio.destination);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(.12, now + .025);
  gain.gain.exponentialRampToValueAtTime(.0001, now + .42);
  osc.start(now);
  osc.stop(now + .44);
}

export function Player({ initial, saveDraft, leave, finish, autoplay }: {
  initial: Result; saveDraft: (d: Result | null) => void; leave: () => void;
  finish: (r: Result) => void; autoplay: boolean;
}) {
  const { t } = useT();
  const ask = useConfirm();
  const list = useMemo(() => steps(initial.routine), [initial.routine]);
  const [run, setRun] = useState<Run>(initial);
  const [sets, setSets] = useState(initial.sets);
  const [review, setReview] = useState(false);
  const [playing, play] = useState(autoplay && initial.index < list.length);
  const [sound, enable] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const last = useRef(performance.now());
  const current = list[run.index];
  const next = list[run.index + 1];
  const elapsed = seconds(run);
  const remaining = current ? Math.ceil(current.seconds - run.spent[run.index] / 1000) : 0;
  const remainingAll = remainingTime(run, list);
  const blocks = run.routine.blocks;
  const block = current && blocks?.[current.block];
  const summary = review || !current;
  const previous = useRef(run.index);
  useEffect(() => {
    if (!playing || summary || !navigator.wakeLock) return;
    let active = true;
    let lock: WakeLockSentinel | undefined;
    void navigator.wakeLock.request("screen").then(handle => {
      if (active) lock = handle;
      else void handle.release();
    }).catch(() => { /* При экономии заряда браузер может отказать. */ });
    return () => { active = false; void lock?.release(); };
  }, [playing, summary]);
  useEffect(() => {
    if (!playing || summary) return;
    last.current = performance.now();
    const tick = () => {
      const now = performance.now();
      const diff = now - last.current;
      last.current = now;
      setRun(r => advance(r, list, diff));
    };
    const hide = () => {
      if (document.hidden) {
        tick();
        play(false);
      }
    };
    const timer = setInterval(tick, 150);
    document.addEventListener("visibilitychange", hide);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", hide); };
  }, [playing, summary, list]);
  useEffect(() => {
    if (previous.current !== run.index && sound && ctx.current) tone(ctx.current, !current ? 990 : current.phase === "rest" ? 440 : 740);
    previous.current = run.index;
  }, [run.index, sound, current]);
  useEffect(() => {
    if (sound && playing && !summary && remaining > 0 && remaining <= 3 && ctx.current) tone(ctx.current, 530);
  }, [sound, playing, summary, remaining]);
  useEffect(() => () => { void ctx.current?.close(); }, []);
  const draft = { ...run, sets };
  // Контрольная точка раз в секунду и на границах шагов, восстановление всегда с паузы.
  const snapshot = useRef(draft);
  snapshot.current = draft;
  useEffect(() => { saveDraft(snapshot.current); }, [elapsed, run.index, playing, sets, saveDraft]);
  async function discard() {
    if (elapsed && !await ask({ title: t("work.discardTitle"), text: t("work.discardHint"), ok: t("work.discard"), danger: true })) return;
    saveDraft(null);
    leave();
  }
  function toggleSound() {
    if (!sound) {
      ctx.current ??= new AudioContext();
      void ctx.current.resume();
      tone(ctx.current, 670);
    }
    enable(!sound);
  }
  const name = workoutName(run.routine, t);
  return <div className="work-player">
    <div className="fit-row">
      <button className="work-text" onClick={() => { saveDraft(draft); leave(); }}><ChevronLeft size={18}/>{t("work.later")}</button>
      {typeof AudioContext !== "undefined" && !summary && <button className="fit-icon" onClick={toggleSound}
        aria-label={t("work.sound")} aria-pressed={sound}>{sound ? <Volume2 size={20}/> : <VolumeX size={20}/>}</button>}
    </div>
    {summary ? <form className="fit-card work-result" onSubmit={e => {
      e.preventDefault();
      if (elapsed > 0) { finish(draft); saveDraft(null); }
    }}>
      <h2>{name}</h2><Summary result={draft}/>
      {blocks ? <details className="series-log">
        <summary>{t(run.routine.activity === "gym" ? "series.sets" : "work.exercises")}</summary>
        <Sets result={draft} edit={setSets}/>
      </details> : <Sets result={draft} edit={setSets}/>}
      <div className="work-actions">
        <button className="fit-btn" disabled={!elapsed}><Check size={18}/>{t("work.record")}</button>
        {current && <button type="button" className="fit-btn outline" onClick={() => setReview(false)}>{t("work.back")}</button>}
        <button className="fit-delete" type="button" onClick={discard}>{t("work.discard")}</button>
      </div>
    </form> : <>
      <div className={"work-stage is-" + current.phase}>
        <div className="fit-row series-position">
          <span>{block && blocks ? t("series.block") + " " + (current.block + 1) + "/" + blocks.length : t("work." + current.phase)}
            {current.rounds > 1 && " · " + t("work.round") + " " + current.round + "/" + current.rounds}
            {block && <b>{t("block." + block.focus)}</b>}</span>
          <span>{t("series.left")} {clock(remainingAll)}</span>
        </div>
        <div className="work-track"><i style={{width: 100 * (1 - remainingAll / duration(run.routine)) + "%"}}/></div>
        <h2 aria-live="polite">{t("move." + current.move)}</h2>
        <strong role="timer">{clock(remaining)}</strong>
        {current.move === "rest" ? <div className="studio-preview">{next ? <>
          <img width="100" height="100" src={"/fit/" + next.move + ".jpg"} alt=""/>
          <span>{blocks && blocks[next.block] && next.block !== current.block ? t("block." + blocks[next.block].focus) : t("studio.next")}<b>{t("move." + next.move)}</b></span>
        </> : t("work.finish")}</div> : <Demo move={current.move} running={playing}/>}
        <div className="work-controls">
          <button onClick={() => play(!playing)}>{playing ? <Pause/> : <Play/>}{t(playing ? "fit.stop" : "work.resume")}</button>
          <button onClick={() => setRun(r => ({ ...r, index: r.index + 1 }))}><SkipForward size={18}/>{t("work.skip")}</button>
        </div>
        <p>{t("cue." + current.move)}</p>
      </div>
      <div className="fit-card work-next"><div><small>{t("work.elapsed")}</small><strong>{clock(elapsed)}</strong></div>
        <div><small>{t("work.next")}</small><strong>{next ? t("move." + next.move) + " · " + clock(next.seconds) : t("work.finish")}</strong></div>
      </div>
      <button className="work-text" onClick={() => { play(false); setReview(true); }}>{t("work.finish")}<ArrowRight size={17}/></button>
      <p>{t("work.hold")}</p>
    </>}
  </div>;
}
