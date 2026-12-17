import { useId, useState } from "react";
import { AlertCircle, Baby, ChevronDown, CookingPot, User } from "lucide-react";
import { useT } from "../i18n";
import { dinnerText } from "../i18n/dinner";
import { dinnerConflict, dinnerFrequencies, dinnerGuests, dinnerStyles } from "../lib/dinner";
import type { DinnerPref, Params } from "../lib/types";
import { Select } from "./Select";

type Props = { params: Params; onChange: (prefs: DinnerPref[]) => void };

export function DinnerPreferences({ params, onChange }: Props) {
  const { t, lang } = useT();
  const copy = dinnerText(lang);
  const id = useId();
  const prefs = params.dinnerPrefs ?? [];
  const [open, setOpen] = useState(() => prefs.length > 0);
  const guests = dinnerGuests(params);
  if (!guests.length) return null;

  const styles = [{ value: "", label: copy.any }, ...dinnerStyles.map((value) => ({ value, label: copy.styles[value] }))];
  const frequencies = dinnerFrequencies.map((value) => ({ value, label: copy.frequencies[value] }));
  const conflict = dinnerConflict(prefs);
  const selected = [...new Set(prefs.map((d) => copy.styles[d.style]))].join(" · ");

  return (
    <div className="dinner-prefs">
      <button type="button" className="dinner-prefs__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <CookingPot size={21} aria-hidden />
        <span>
          <strong>{copy.title}</strong>
          <small>{selected || copy.intro}</small>
        </span>
        <ChevronDown size={18} aria-hidden />
      </button>
      <div id={id} hidden={!open} className="dinner-prefs__body">
        <p>{copy.hint}</p>
        {open && guests.map((guest) => {
          const current = prefs.find((d) => d.for === guest.id);
          const name = guest.name?.trim() || (guest.kind === "adult"
            ? t("quiz.member.name", { n: guest.index + 1 })
            : `${t("quiz.child")} ${guest.index + 1}`);
          const Icon = guest.kind === "adult" ? User : Baby;
          const others = prefs.filter((d) => d.for !== guest.id);
          return (
            <div className="dinner-prefs__row" key={guest.id} role="group" aria-label={name}>
              <span className="dinner-prefs__person ym-hide-content"><Icon size={16} aria-hidden />{name}</span>
              <div className="dinner-prefs__controls">
                <Select aria-label={`${copy.style} · ${name}`} value={current?.style ?? ""} options={styles}
                  onChange={(v) => {
                    const style = dinnerStyles.find((s) => s === v);
                    onChange(style ? [...others, { for: guest.id, style, frequency: current?.frequency ?? "once" }] : others);
                  }} />
                {current && (
                  <Select aria-label={`${copy.frequency} · ${name}`} value={current.frequency} options={frequencies}
                    onChange={(v) => {
                      const frequency = dinnerFrequencies.find((f) => f === v);
                      if (frequency) onChange([...others, { ...current, frequency }]);
                    }} />
                )}
              </div>
            </div>
          );
        })}
        {!conflict && prefs.some((d) => d.frequency === "only") && <p>{copy.priority}</p>}
      </div>
      {conflict && <p className="error-inline" role="alert"><AlertCircle size={18} aria-hidden />{copy.conflict}</p>}
    </div>
  );
}
