import { useT } from "../i18n";

// Старые планы со значением school по-прежнему означают только обед.
export function KidAway({ month, value, onChange }: { month: number; value: string; onChange: (v: string) => void }) {
  const { t } = useT();
  const opts = ["", ...(month < 96 ? ["kindergarten"] : []), ...(month >= 72 ? ["school"] : [])];
  const school = month >= 72 && ["school", "schoolBreakfast", "schoolBoth"].includes(value);
  const place = school ? "school" : opts.includes(value) ? value : "";
  const meals = [
    ["schoolBreakfast", t("slot.breakfast")],
    ["school", t("slot.lunch")],
    ["schoolBoth", t("slot.breakfast") + " + " + t("slot.lunch")],
  ];
  return (
    <>
    <div className="kid__row kid__row--away">
      <span>
        {t("kid.away.title")} {!school && <small>{t(place ? `kid.away.${place}.sub` : "kid.away.home.sub")}</small>}
      </span>
      <div className={`segmented segmented--${opts.length}`} role="radiogroup" aria-label={t("kid.away.title")}>
        {opts.map((o) => (
          <button key={o || "home"} type="button" role="radio" aria-checked={place === o} onClick={() => onChange(o === "school" && school ? value : o)}>
            {t(`kid.away.${o || "home"}`)}
          </button>
        ))}
      </div>
    </div>
    {school && (
      <div className="kid__school" role="group" aria-label={t("kid.away.school")}>
        {meals.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{label}</button>
        ))}
      </div>
    )}
    </>
  );
}
