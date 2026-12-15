import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { Select } from "../components/Select";
import { useT } from "../i18n";
import { blockTemplates, blockTime, clock, duration, type Block, type Intervals, type SeriesRoutine } from "../lib/workouts";
import { Technique } from "./WorkoutDemo";

const values = {
  rounds: [1, 2, 3, 4, 5],
  work: [10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 90, 100, 120],
  rest: [0, 10, 15, 20, 25, 30, 35, 40, 45, 60, 90],
};

export function Timing({ value, change }: { value: Intervals; change: (patch: Partial<Intervals>) => void }) {
  const { t } = useT();
  return <div className="work-config">
    {(["rounds", "work", "rest"] as const).map(key => <label key={key}>{t("work.input." + key)}
      <Select className="apple-select--compact" aria-label={t("work.input." + key)} value={String(value[key])} searchable={false}
        onChange={v => change({ [key]: Number(v) })}
        options={values[key].map(n => ({ value: String(n), label: String(n) }))}/>
    </label>)}
  </div>;
}

export function BlockEditor({ blocks, change }: { blocks: Block[]; change: (v: Block[]) => void }) {
  const { t } = useT();
  const [template, pick] = useState(blockTemplates[0]);
  const full = blocks.length >= 12;
  function shift(i: number, d: number) {
    const next = [...blocks];
    if (d === 0) next.splice(i, 1);
    else [next[i], next[i+d]] = [next[i+d], next[i]];
    change(next);
  }
  return <>
    <h3>{t("series.blocks")} · {blocks.length}/12</h3>
    {blocks.map((b, i) => <details className="series-edit" key={b.focus + i}>
      <summary>{i + 1}. {t("block." + b.focus)} · {clock(blockTime(b))}</summary>
      <p>{b.moves.map(m => t("move." + m)).join(" · ")}</p>
      <Timing value={b} change={patch => change(blocks.map((v, j) => i === j ? { ...v, ...patch } : v))}/>
      <div className="work-order">
        <button type="button" aria-label={t("work.up")} disabled={!i} onClick={() => shift(i,-1)}><ArrowUp size={18}/></button>
        <button type="button" aria-label={t("work.down")} disabled={i === blocks.length - 1} onClick={() => shift(i,1)}><ArrowDown size={18}/></button>
        <button type="button" aria-label={t("work.remove")} onClick={() => shift(i,0)}><Trash2 size={18}/></button>
      </div>
    </details>)}
    {!full && <>
      <div className="fit-row">
        <Select aria-label={t("series.block")} value={template.focus}
          onChange={v => pick(blockTemplates.find(b => b.focus === v)!)}
          options={blockTemplates.map(b => ({ value: b.focus, label: t("block." + b.focus) + " · " + clock(blockTime(b)) }))}/>
        <button type="button" className="fit-icon" aria-label={t("series.add")} onClick={() => change([...blocks,template])}><Plus size={20}/></button>
      </div>
      <p>{template.moves.map(m => t("move." + m)).join(" · ")}</p>
    </>}
    {blocks.reduce((sum,b) => sum + blockTime(b), 0) > 7200 && <p role="alert">{t("series.limit")}</p>}
  </>;
}

export function BlockOverview({ routine }: { routine: SeriesRoutine }) {
  const { t } = useT();
  const total = duration(routine);
  const rest = routine.blocks.reduce((sum,b) => sum + b.moves.length * b.rounds * b.rest, 0);
  const moving = total - rest;
  return <div className="series-overview">
    <div className="series-meter" aria-hidden="true">
      {routine.warm && <i className="edge" style={{ flex: 300 }}/>}
      {routine.blocks.map((b,i) => <i key={i} style={{ flex: blockTime(b) }}/>)}
      {routine.warm && <i className="edge" style={{ flex: 300 }}/>}
    </div>
    <div className="series-meta">
      <span>{t("series.blocks")} <b>{routine.blocks.length}</b></span>
      <span>{t("series.moving")} <b>{clock(moving)}</b></span>
      <span>{t("work.rest")} <b>{clock(rest)}</b></span>
    </div>
  </div>;
}

function OutlineBlock({ block, index }: { block: Block; index: number }) {
  const { t } = useT();
  const [open, toggle] = useState(false);
  return <details className="series-block" onToggle={e => toggle(e.currentTarget.open)}>
    <summary>
      <img loading="lazy" src={"/fit/" + block.moves[0] + ".jpg"} alt="" width="50" height="50"/>
      <span><b>{index + 1}. {t("block." + block.focus)}</b>
        <small>{t("work.input.rounds")} · {block.rounds}　{clock(block.work)} / {clock(block.rest)}</small>
      </span>
      <strong>{clock(blockTime(block))}</strong><ChevronDown size={17}/>
    </summary>
    {open && <div>
      <p>{t("work.work")} · {clock(block.work)}　{t("work.rest")} · {clock(block.rest)}</p>
      {block.moves.map((move,i) => <Technique key={i} index={i} move={move}/>)}
    </div>}
  </details>;
}

export function BlockList({ routine }: { routine: SeriesRoutine }) {
  const { t } = useT();
  return <div className="series-list">
    {routine.warm && <small>{t("work.warm")} <b>05:00</b></small>}
    {routine.blocks.map((b, i) => <OutlineBlock key={i} block={b} index={i}/>)}
    {routine.warm && <small>{t("work.cool")} <b>05:00</b></small>}
  </div>;
}
