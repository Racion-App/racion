import { useId, useRef, useState } from "react";
import { ArrowUpRight, Baby, Check, ChevronDown, CookingPot, Users, User, RotateCcw } from "lucide-react";
import { useT } from "../i18n";
import { dinnerText } from "../i18n/dinner";
import { dinnerFrequencies, dinnerGuests, dinnerStyles } from "../lib/dinner";
import type { DinnerPref, Params } from "../lib/types";
import { Select } from "./Select";

type Props = { params: Params; onChange: (prefs: DinnerPref[]) => void; embedded?: boolean; compact?: boolean };

const firstChoices: DinnerPref["style"][] = ["home", "italy", "russia", "georgia", "japan", "europe", "asia"];

export function DinnerPreferences({ params, onChange, embedded, compact }: Props) {
  const { t, lang } = useT();
  const copy = dinnerText(lang);
  const id = useId();
  const prefs = params.dinnerPrefs ?? [];
  const guests = dinnerGuests(params);
  const [open, setOpen] = useState(true);
  const [emptyPersonal, setPersonal] = useState(() => prefs.some(d => d.for !== "family"));
  const [person, setPerson] = useState<string>();
  // Смена вкладки обратима. В анкету и запрос уходит только активный вариант.
  const saved = useRef<{ family: DinnerPref[]; individual: DinnerPref[] }>({ family: [], individual: [] });
  if (!guests.length) return null;
  const multi = guests.length > 1;
  const personal = prefs.length ? prefs.some(d => d.for !== "family") : emptyPersonal;
  const individual = multi && personal;
  const active = guests.find(g => g.id === person) ?? guests.find(g => prefs.some(d => d.for === g.id)) ?? guests[0];
  const family = multi ? !personal : prefs.some(d => d.for === "family");
  const owner = family ? "family" : active.id;
  const dinner = family ? guests.some(g => g.dinner) : active.dinner;
  const selected = prefs.filter(d => d.for === owner);
  const others = prefs.filter(d => d.for !== owner);
  const summary = [...new Set(prefs.map(d => copy.styles[d.style]))].join(", ");
  const frequency = selected[0]?.frequency ?? "often";
  const styles = compact ? firstChoices : dinnerStyles;
  const extra = compact ? dinnerStyles.filter(style => !firstChoices.includes(style)) : [];

  function switchScope(next: boolean) {
    if (next === personal) return;
    saved.current[personal ? "individual" : "family"] = prefs;
    setPersonal(next);
    onChange(saved.current[next ? "individual" : "family"]);
  }
  function toggle(style: DinnerPref["style"]) {
    setPerson(active.id);
    setPersonal(personal);
    const next = selected.some(d => d.style === style)
      ? selected.filter(d => d.style !== style)
      : selected.concat({ for: owner, style, frequency });
    onChange([...others, ...next]);
  }

  function styleButton(style: DinnerPref["style"]) {
    const checked = selected.some(d => d.style === style);
    return (
      <button type="button" data-cuisine={style} key={style} className="chip"
        aria-pressed={checked} onClick={() => toggle(style)}>
        {(!compact || checked) && <Check size={15} strokeWidth={2.8} aria-hidden />}{copy.styles[style]}
      </button>
    );
  }

  return (
    <div className={"dinner-prefs" + (embedded ? " dinner-prefs--embedded" : "") + (compact ? " dinner-prefs--compact" : "")}>
      {!embedded && <button type="button" className="dinner-prefs__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <CookingPot size={22} aria-hidden />
        <span>
          <strong>{copy.title}</strong>
          {!open && <small>{summary || copy.any}</small>}
        </span>
        <ChevronDown size={18} aria-hidden />
      </button>}
      <div id={id} hidden={!embedded && !open} className="dinner-prefs__body">
        {multi && (
          <div className="dinner-prefs__scope" role="group" aria-label={copy.title}>
            <button type="button" data-scope="family" aria-pressed={!individual} onClick={() => switchScope(false)}>
              <Users size={17} aria-hidden />{copy.family}
            </button>
            <button type="button" data-scope="individual" aria-pressed={individual} onClick={() => switchScope(true)}>
              <User size={17} aria-hidden />{copy.individual}
            </button>
          </div>
        )}
        {individual && (
          <div className="dinner-prefs__people" role="group" aria-label={copy.individual}>
            {guests.map(g => {
              const name = g.name?.trim() || (g.kind === "adult" ? t("quiz.member.name", { n: g.index + 1 }) : t("quiz.child") + " " + (g.index + 1));
              const count = prefs.filter(d => d.for === g.id).length;
              const Icon = g.kind === "adult" ? User : Baby;
              return (
                <button type="button" className="ym-hide-content" key={g.id} data-person={g.id}
                  aria-pressed={active.id === g.id} onClick={() => setPerson(g.id)}>
                  <Icon size={16} aria-hidden />{name}{count > 0 && <b>{count}</b>}
                </button>
              );
            })}
          </div>
        )}
        <p>{copy.hint}</p>
        <div className="dinner-prefs__styles" role="group" aria-label={copy.title}>
          {styles.map(styleButton)}
        </div>
        {compact && (
          <details className="dinner-prefs__extra">
            <summary>{t("more")} {extra.length} <ChevronDown size={17} aria-hidden /></summary>
            <div className="dinner-prefs__styles" role="group" aria-label={copy.title}>
              {extra.map(styleButton)}
            </div>
          </details>
        )}
        <div className="dinner-prefs__selection">
          <span aria-live="polite">{selected.map(d => copy.styles[d.style]).join(", ") || copy.any}</span>
          {selected.length > 0 && (
            <button type="button" className="dinner-prefs__clear" onClick={() => {
              setPerson(active.id);
              setPersonal(personal);
              onChange(others);
            }}>
              <RotateCcw size={14} aria-hidden /><span>{t("catalog.reset").trim()}</span>
            </button>
          )}
        </div>
        {dinner && selected.length > 0 && (
          <div className="dinner-prefs__frequency">
            <label htmlFor={id + "-frequency"}>{copy.frequency}</label>
            <Select id={id + "-frequency"} aria-label={copy.frequency} value={frequency}
              options={dinnerFrequencies.map(value => ({ value, label: copy.frequencies[value] }))}
              onChange={v => {
                const f = dinnerFrequencies.find(value => value === v);
                if (f) onChange([...others, ...selected.map(d => ({ ...d, frequency: f }))]);
              }} />
          </div>
        )}
        {!dinner ? <p>{copy.soft}</p> : selected.length > 0 && <p>{copy.combined} {frequency === "only" && copy.priority}</p>}
        <a className="dinner-prefs__catalog" href="/recipes/cuisine" target="_blank" rel="noopener noreferrer">
          {copy.catalog} <ArrowUpRight size={16} aria-hidden />
        </a>
      </div>
    </div>
  );
}
