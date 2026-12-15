import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useT } from "../i18n";
import type { Move } from "../lib/workouts";

export function Demo({ move, running = true, simple = false }: { move: Move; running?: boolean; simple?: boolean }) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [paused, pause] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const node = video.current;
    if (!node) return;
    let cancelled = false;
    node.playbackRate = slow ? .5 : 1;
    if (paused || !running) node.pause();
    else node.play().catch(() => { if (!cancelled) pause(true); });
    return () => { cancelled = true; node.pause(); };
  }, [paused, running, slow, move]);
  return <div className={"coach" + (simple ? " mini" : "")}>
    <video ref={video} key={move} muted playsInline loop preload="metadata" width="512" height="512"
      aria-label={t("move." + move)} poster={"/fit/" + move + ".jpg"} src={"/fit/" + move + ".mp4"}/>
    <div>
      {running && <button type="button" onClick={() => pause(!paused)} aria-label={t(paused ? "studio.demoOn" : "studio.demoOff")}>
        {paused ? <Play size={16}/> : <Pause size={16}/>}
      </button>}
      {!simple && <button type="button" aria-pressed={slow} aria-label={t(slow ? "studio.regular" : "studio.slow")}
        onClick={() => setSlow(!slow)}>½×</button>}
    </div>
  </div>;
}

export function Technique({ move, index }: { move: Move; index: number }) {
  const { t } = useT();
  const [open, toggle] = useState(false);
  return <details className="work-tech" onToggle={e => toggle(e.currentTarget.open)}>
    <summary>{index + 1}. {t("move." + move)}</summary>
    {open && <><Demo move={move}/><p>{t("cue." + move)}</p></>}
  </details>;
}
