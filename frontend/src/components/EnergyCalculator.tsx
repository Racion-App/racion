import { useId, useState } from "react";
import { Baby, Bike, Calculator, ChevronDown, Footprints, PersonStanding, RotateCcw, TrendingUp, Zap } from "lucide-react";
import { intlLocale, useT } from "../i18n";
import { estimateEnergy, palBounds, palLevel, type EnergyStage } from "../lib/energy";
import { sharesTable } from "../lib/familyEnergy";
import { ageLabel, ymNow } from "../lib/kids";
import { MOM_STATES, type Child, type Member } from "../lib/types";
import { Select } from "./Select";
import { Sheet } from "./Sheet";

const source = "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html";
const levels = ["inactive", "low", "active", "very"] as const;
const icons = [PersonStanding, Footprints, Bike, Zap];
const stages = ["", "pregnant1", "pregnant2", "pregnant3", "nursing1", "nursing2"] as const;
type Sex = "female" | "male";
type Props = { label: string } & (
  | { member: Member; child?: never; change: (patch: Partial<Member>) => void }
  | { child: Child; member?: never; hasAdults: boolean; change: (patch: Partial<Child>) => void }
);

export function EnergyCalculator(props: Props) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const target = props.child ? props.child.eer : props.member.kcalTarget;
  const title = t(props.child ? "energy.child" : "energy.title");
  return (
    <div className="energy-profile">
      {!!target && <div className="energy-profile__value ym-hide-content">
        <div><small>{t("energy.personal")}</small>
          <strong>≈ {target.toLocaleString(intlLocale(lang))} {t("energy.daily")}</strong>
        </div>
        <button type="button" aria-label={t("energy.reset")} title={t("energy.reset")}
          onClick={() => props.child ? props.change({ eer: undefined }) : props.change({ kcalTarget: undefined })}>
          <RotateCcw size={17} aria-hidden />
        </button>
      </div>}
      <button type="button" className="btn btn-soft energy-trigger" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {props.child ? <Baby size={19} aria-hidden /> : <Calculator size={18} aria-hidden />} {title}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} closeLabel={t("close")}>
        {/* Мерки и PAL живут только в открытом листе. */}
        {open && <EnergyFields {...props} close={() => setOpen(false)} />}
      </Sheet>
    </div>
  );
}

function parse(raw: string, min: number, max: number, integer = false) {
  const s = raw.trim();
  if (!(integer ? /^\d+$/ : /^\d+(?:[.,]\d+)?$/).test(s)) return null;
  const n = Number(s.replace(",", "."));
  return n >= min && n <= max ? n : null;
}

function EnergyFields(props: Props & { close: () => void }) {
  const { t, lang } = useT();
  const id = useId();
  const locale = intlLocale(lang);
  const { child, member } = props;
  const mom = member?.mom ?? "";
  const [sex, setSex] = useState<Sex | null>(mom || child?.sex === "f" ? "female" : child?.sex === "m" ? "male" : null);
  const [stageChoice, setStage] = useState<EnergyStage | "nursing">(
    MOM_STATES.find(s => s === mom) ?? ""
  );
  const [level, setLevel] = useState<number>();
  const [values, setValues] = useState({
    age: child ? String(Math.floor(child.ageMonths / 12)) : "",
    months: child ? String(child.ageMonths % 12) : "0",
    height: "", weight: "", preWeight: "", pregnancyWeeks: "", pal: "",
  });
  const ageLimits = [mom ? 18 : 0, child ? 17 : 120] as const;
  const age = parse(values.age, ...ageLimits, true);
  const withMonths = !!child || (age !== null && age < 19);
  const months = withMonths ? parse(values.months, 0, 11, true) : 0;
  const ageMonths = age !== null && months !== null ? age * 12 + months : null;
  const minor = age !== null && age < 18;
  const infant = age !== null && age < 3;
  const growing = age !== null && age < 19;
  const showStage = sex === "female" && (!!mom || (age !== null && age >= 14));
  const stage = showStage ? stageChoice : "";
  const needsWeeks = stage === "pregnant2" || stage === "pregnant3";
  const limits = {
    age: ageLimits, months: [0, 11],
    height: [minor || age === null ? 20 : 80, 250], weight: [minor || age === null ? 1 : 20, 450], preWeight: [20, 450],
    pregnancyWeeks: stage === "pregnant3" ? [28, 44] : [13, 27],
  };
  type Field = keyof typeof limits;
  const whole = (key: Field) => key === "age" || key === "months" || key === "pregnancyWeeks";
  const number = (key: Field) => parse(values[key], limits[key][0], limits[key][1], whole(key));
  const field = (key: Field, label = t(`energy.${key}`)) => {
    const invalid = !!values[key] && number(key) === null;
    return <label>
      <span>{label}</span>
      <input type="text" inputMode={whole(key) ? "numeric" : "decimal"} autoComplete="off" spellCheck={false}
        name={key} className="form-control ym-disable-keys" aria-invalid={invalid} value={values[key]}
        maxLength={8} placeholder={key === "pregnancyWeeks" ? limits[key].join("–") : undefined}
        onChange={e => setValues({ ...values, [key]: e.target.value })} />
      {invalid && <small>{limits[key].join("–")}</small>}
    </label>;
  };
  const bounds = ageMonths !== null ? palBounds(ageMonths) : null;
  const pal = parse(values.pal, 1, 2.5);
  const byPal = pal !== null && ageMonths !== null ? palLevel(ageMonths, pal) : null;
  const selected = values.pal ? byPal ?? undefined : level;
  const formatPAL = (n: number) => n.toLocaleString(locale, { minimumFractionDigits: 2 });
  const height = number("height"), weight = number("weight");
  const preWeight = needsWeeks ? number("preWeight") : null;
  const weeks = needsWeeks ? number("pregnancyWeeks") : null;
  const ready = sex && ageMonths !== null && height && weight && (infant || selected !== undefined)
    && stage !== "nursing" && (!needsWeeks || (preWeight && weeks));
  const kcal = ready
    ? estimateEnergy({
        sex, ageMonths, height, weight, stage, level: infant ? undefined : selected,
        preWeight: preWeight ?? undefined, gestationWeeks: weeks ?? undefined,
      })
    : null;
  const canShare = child && props.hasAdults && sharesTable(child) && child.ageMonths >= 36 && !infant && !stage;
  const previewOnly = child ? !canShare : minor;
  const fits = kcal !== null && kcal >= (child ? 500 : 1000) && kcal <= 6000;
  const apply = () => {
    if (!fits || previewOnly || !sex || ageMonths === null) return;
    if (props.child) {
      props.change({ eer: kcal, sex: sex === "female" ? "f" : "m", ageMonths, ageAt: ymNow() });
    } else {
      props.change({ kcalTarget: kcal, goal: "healthy", mom: stage.startsWith("nursing") ? "nursing" : stage });
    }
    props.close();
  };

  return <div className="energy ym-hide-content">
    <header>
      <h2>{t("energy.title")}</h2>
      <div className="energy__who">
        <span>{props.label}{child && ageMonths !== null && " · " + ageLabel(t, lang, ageMonths)}</span>
        <a href={source} target="_blank" rel="noopener noreferrer">Health Canada · EER</a>
      </div>
      {!child && <p>{t("energy.scope")}</p>}
    </header>
    <fieldset>
      <legend>{t("energy.sex")}</legend>
      <div className="energy__choices">
        {(["female", "male"] as const).map(value => (
          <label key={value}>
            <input className="visually-hidden ym-disable-keys" autoComplete="off" type="radio" name={id + "-sex"}
              disabled={!!mom && value === "male"} checked={sex === value} onChange={() => { setSex(value); setStage(""); }} />
            <span>{t(child ? "kid.sex." + value[0] : `energy.${value}`)}</span>
          </label>
        ))}
      </div>
    </fieldset>
    <div className={"energy__numbers" + (withMonths ? " energy__numbers--age" : "")}>
      {field("age", t(withMonths ? "energy.years" : "energy.ageYears"))}
      {withMonths && field("months")}
      {field("height")}{field("weight")}
    </div>
    {showStage && <div className="energy__stage">
      <span>{t("member.mom")}</span>
      <Select aria-label={t("member.mom")} value={stage} placeholder={t("energy.nursingPeriod")}
        options={stages.map(value => ({
          value, label: t(value.startsWith("nursing") ? "energy." + value : "member.mom." + (value || "none")),
        }))}
        onChange={v => setStage(v as EnergyStage)} />
      {needsWeeks && <div className="energy__numbers energy__numbers--pairs">{field("pregnancyWeeks")}{field("preWeight")}</div>}
    </div>}
    {infant ? <p>{t("energy.activityHint")}</p> : <fieldset>
      <legend>{t("energy.activity")}</legend>
      <div className="energy__choices energy__choices--active">
        {levels.map((key, index) => {
          const Icon = icons[index];
          return <label key={key}>
            <input className="visually-hidden ym-disable-keys" autoComplete="off" type="radio" name={id + "-activity"}
              checked={selected === index} onChange={() => { setValues({ ...values, pal: "" }); setLevel(index); }} />
            <span><Icon size={18} aria-hidden />{t(`energy.${key}`)}</span>
          </label>;
        })}
      </div>
      {bounds && <details className="energy__pal">
        <summary>{t("energy.pal")}<ChevronDown size={16} aria-hidden /></summary>
        <p>{t("energy.palHint")}</p>
        <input type="text" inputMode="decimal" autoComplete="off" className="form-control ym-disable-keys" maxLength={8}
          aria-label={t("energy.pal")} aria-invalid={!!values.pal && byPal === null} placeholder="PAL"
          value={values.pal} onChange={e => { setValues({ ...values, pal: e.target.value }); setLevel(undefined); }} />
        {levels.map((key, i) => <div key={key} className={selected === i ? "is-current" : ""}>
          <span>{t(`energy.${key}`)}</span><span>{formatPAL(bounds[i])} ≤ PAL &lt; {formatPAL(bounds[i + 1])}</span>
        </div>)}
        {!growing && !stage && <section>
          <strong>{t("energy.adultExamples")}</strong>
          {levels.map(key => <p key={key}><b>{t(`energy.${key}`)}</b> · {t(`energy.example.${key}`)}</p>)}
        </section>}
      </details>}
    </fieldset>}
    <div className="energy__result" role="status">
      {kcal !== null && <div className="energy__estimate">
        <span>{t(growing && !stage ? "energy.growth" : stage ? "energy.estimate" : "energy.standard")}</span>
        <strong><TrendingUp size={21} aria-hidden /> ≈ {kcal.toLocaleString(locale)} <small>{t("energy.daily")}</small></strong>
      </div>}
      {ready && kcal === null && <p>{t("energy.invalid")}</p>}
      {stage === "nursing" && <p>{t("energy.nursingPeriod")}</p>}
      {minor && !stage && <p>{t("energy.childHint")}</p>}
      {stage && <p>{t("energy.pregnancyHint")}</p>}
      {infant && <p>{t("energy.infantHint")}</p>}
      {!child && minor && <p>{t("energy.childRoute")}</p>}
      {child && !infant && <p>{t(canShare ? "energy.shared" : "energy.infoOnly")}</p>}
      {kcal !== null && !previewOnly && !fits && <p>{t(child ? "energy.childRange" : "energy.range")}</p>}
      {kcal !== null && fits && !previewOnly && member && member.goal !== "healthy" && <p>{t("energy.replacing")}</p>}
    </div>
    {previewOnly
      ? <button type="button" className="btn btn-soft" onClick={props.close}>{t("close")}</button>
      : <button type="button" className="btn btn-primary" disabled={!fits} onClick={apply}>{t("energy.apply")}</button>}
    <p className="energy__privacy">{t("energy.privacy")}</p>
  </div>;
}
