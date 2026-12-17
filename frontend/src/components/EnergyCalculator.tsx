import { useId, useState } from "react";
import { Calculator } from "lucide-react";
import { intlLocale, useT } from "../i18n";
import { Sheet } from "./Sheet";

const source = "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html";

// Health Canada, EER, Adults 19+. Константа, возраст (годы), рост (см), масса (кг).
// Порядок строк соответствует четырём уровням активности в таблице.
const equations = {
  female: [
    [584.90, -7.01, 5.72, 11.71],
    [575.77, -7.01, 6.60, 12.14],
    [710.25, -7.01, 6.54, 12.34],
    [511.83, -7.01, 9.07, 12.56],
  ],
  male: [
    [753.07, -10.83, 6.50, 14.10],
    [581.47, -10.83, 8.30, 14.94],
    [1004.82, -10.83, 6.52, 15.91],
    [-517.88, -10.83, 15.61, 19.11],
  ],
} as const;
const levels = ["inactive", "low", "active", "very"] as const;
const fields = [
  { name: "age", min: 19, max: 120 },
  { name: "height", min: 80, max: 260 },
  { name: "weight", min: 20, max: 450 },
] as const;

type Props = { onApply: (kcal: number) => void };
type Sex = keyof typeof equations;

function estimate(sex: Sex, level: number, age: number, height: number, weight: number) {
  const [base, years, cm, kg] = equations[sex][level];
  return Math.round(base + years * age + cm * height + kg * weight);
}

export function EnergyCalculator({ onApply }: Props) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-soft energy-trigger" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Calculator size={18} aria-hidden /> {t("energy.title")}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("energy.title")} closeLabel={t("close")}>
        {/* С закрытием листа удаляем все исходные данные. В анкету уходит только подтверждённое число. */}
        {open && <EnergyFields onApply={(kcal) => { onApply(kcal); setOpen(false); }} />}
      </Sheet>
    </>
  );
}

function EnergyFields({ onApply }: Props) {
  const { t, lang } = useT();
  const id = useId();
  const [sex, setSex] = useState<Sex | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const [values, setValues] = useState({ age: "", height: "", weight: "" });
  const inputs = fields.map(({ name, min, max }) => {
    const raw = values[name].trim();
    const n = Number(raw.replace(",", "."));
    const valid = (name === "age" ? /^\d+$/ : /^\d+([.,]\d+)?$/).test(raw) && n >= min && n <= max;
    return { name, min, max, n, valid, invalid: !!raw && !valid };
  });
  const kcal = sex && level !== null && inputs.every((x) => x.valid)
    ? estimate(sex, level, inputs[0].n, inputs[1].n, inputs[2].n)
    : null;
  const fits = kcal !== null && kcal >= 1000 && kcal <= 6000;

  return (
    <div className="energy ym-hide-content">
      <div>
        <h2>{t("energy.title")}</h2>
        <p>{t("energy.scope")} <a href={source} target="_blank" rel="noopener noreferrer">Health Canada · EER</a></p>
      </div>
      <fieldset>
        <legend>{t("energy.sex")}</legend>
        <div className="energy__choices">
          {(["female", "male"] as const).map((value) => (
            <label key={value}>
              <input className="visually-hidden ym-disable-keys" autoComplete="off" type="radio" name={id + "-sex"}
                checked={sex === value} onChange={() => setSex(value)} />
              <span>{t(`energy.${value}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="energy__numbers">
        {inputs.map(({ name, invalid, min, max }) => (
          <label key={name}>
            {t(name === "age" ? "quiz.age" : `energy.${name}`)}
            <input type="text" inputMode={name === "age" ? "numeric" : "decimal"} autoComplete="off" spellCheck={false}
              className="form-control ym-disable-keys" aria-invalid={invalid} value={values[name]} maxLength={8}
              onChange={(e) => setValues({ ...values, [name]: e.target.value })} />
            {invalid && <small>{min}–{max}</small>}
          </label>
        ))}
      </div>
      <fieldset>
        <legend>{t("energy.activity")}</legend>
        <div className="energy__choices">
          {levels.map((key, index) => (
            <label key={key}>
              <input className="visually-hidden ym-disable-keys" autoComplete="off" type="radio" name={id + "-activity"}
                checked={level === index} onChange={() => setLevel(index)} />
              <span>{t(`energy.${key}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="energy__result" role="status">
        {kcal !== null && <b>≈ {kcal.toLocaleString(intlLocale(lang))} {t("plan.sum.kcal")}</b>}
        <p>{kcal !== null && !fits ? t("energy.range") : t("energy.privacy")}</p>
      </div>
      <button type="button" className="btn btn-primary" disabled={!fits} onClick={() => { if (fits) onApply(kcal); }}>
        {t("energy.apply")}
      </button>
    </div>
  );
}
