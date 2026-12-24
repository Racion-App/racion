import { useEffect, useId, useRef, useState, type ComponentType } from "react";
import { Apple, UsersRound, Baby, Check, ChevronDown, Circle, CircleCheck, Coffee, Minus, Moon, Plus, SlidersHorizontal, Sun, UserRound, Utensils } from "lucide-react";
import { intlLocale, useT } from "../i18n";
import { APPETITES, MOM_STATES, type Child, type Member, type Meta, type Params } from "../lib/types";
import { ageOptions, feedingOptions, formulaMlByAge, medicalFormula, ymNow } from "../lib/kids";
import { nextGoalIndex, sharedGoal } from "../lib/quizMode";
import { removeDinnerGuest } from "../lib/dinner";
import { EnergyCalculator } from "./EnergyCalculator";
import { FormulaFeeds } from "./FormulaFeeds";
import { KidAllergens } from "./KidAllergens";
import { KidAway } from "./KidAway";
import { KidSex } from "./KidSex";
import { MealSources } from "./MealSources";
import { Select } from "./Select";
import { WeaningPicker } from "./Weaning";

export type QuizHouseholdProps = {
  p: Params;
  meta: Meta | null | undefined;
  set: (patch: Partial<Params>) => void;
  focusKid: number | null;
  setMembers: (members: Member[], removed?: number) => void;
  updateMember: (index: number, patch: Partial<Member>) => void;
  toggleMemberSlot: (index: number, slot: string) => void;
  setMemberGoal: (index: number, goal: string) => void;
  presetKcal: (member: Member, base: number) => number;
  updateKid: (index: number, patch: Partial<Child>) => void;
  addKid: () => void;
  Switch: ComponentType<{ label: string; sub?: string; checked: boolean; onChange: (value: boolean) => void }>;
};

// В словаре quiz.child — подпись одного ребёнка. Для счётчика нужна форма множественного числа.
const kidsLabel: Record<string, string> = {
  ru: "Дети", en: "Children", uk: "Діти", kk: "Балалар", de: "Kinder", es: "Niños", fr: "Enfants",
  it: "Bambini", pl: "Dzieci", pt: "Crianças", tr: "Çocuklar", nl: "Kinderen", cs: "Děti", ja: "子ども", zh: "儿童",
};

function Avatar({ child }: { child: boolean }) {
  const clip = useId();
  return <svg viewBox="0 0 56 56" width="43" height="43" aria-hidden="true">
    <circle cx="28" cy="28" r="28" fill={child ? "#ffebc5" : "#e0efff"} />
    <clipPath id={clip}><circle cx="28" cy="28" r="28" /></clipPath>
    <g clipPath={`url(#${clip})`}>
      <path d="M7 56 Q12 38 28 39 Q44 38 49 56" fill={child ? "#159783" : "#1c72e8"} />
      <path d="M24 35v7q4 5 8 0v-7" fill="#ec986b" />
      <g fill="#ffc297">
        <ellipse cx="28" cy={child ? 28 : 25} rx="14.4" ry="15.3" />
        <circle cx="14" cy="28" r="3.3" /><circle cx="42" cy="28" r="3.3" />
      </g>
      {child
        ? <path d="M14 24 C12 9 32 7 28 4 Q34 3 35 12 Q45 14 42 23 L36 17 Q26 23 25 17 Q21 22 17 20" fill="#ab511e" />
        : <path d="M14 27Q6 10 18 10 C19 3 39 5 41 12 Q47 13 42 28 L38 16 Q32 22 18 18Z" fill="#352a38" />}
      <g fill="#3e2e29"><ellipse cx="22" cy="27" rx="1.45" ry="1.9" /><ellipse cx="34" cy="27" rx="1.45" ry="1.9" /></g>
      <path d="M25 33q3 3.2 6 0" fill="none" stroke="#903d37" strokeLinecap="round" strokeWidth="1.6" />
    </g>
  </svg>;
}

type Profile = { label: string; child?: boolean; goal?: string };

function Profiles({ people, selected, choose }: { people: Profile[]; selected: number; choose: (i: number) => void }) {
  const { t } = useT();
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const active = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!row || !active) return;
    if (active.offsetLeft < row.scrollLeft) row.scrollLeft = active.offsetLeft;
    else if (active.offsetLeft + active.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollLeft = active.offsetLeft + active.offsetWidth - row.clientWidth;
    }
  }, [selected, people.length]);
  if (people.length < 2) return null;
  return <div className="qh-people" role="group" aria-label={t("account.family")} ref={strip}>
    {people.map(({ label, child, goal }, i) => {
      const Icon = goal === undefined ? child ? Baby : UserRound : goal ? CircleCheck : Circle;
      return <button key={i} type="button" aria-pressed={i === selected} onClick={() => choose(i)} title={label}>
        <Icon size={18} aria-hidden />
        <span>{label}{goal !== undefined && <small>{goal ? t(`goal.${goal}`) : t("quiz.q3")}</small>}</span>
      </button>;
    })}
  </div>;
}

function Counter({ child, count, canRemove, add, remove }: {
  child: boolean; count: number; canRemove: boolean; add: () => void; remove: () => void;
}) {
  const { t, lang } = useT();
  const name = child ? kidsLabel[lang] ?? t("quiz.child") : t("quiz.adults");
  return <div className="qh-counter" role="group" aria-label={name}>
    <Avatar child={child} />
    <span>{name}</span>
    <button type="button" disabled={!canRemove || !count} onClick={remove} aria-label={t(child ? "quiz.child.remove" : "quiz.member.remove")}>
      <Minus size={20} aria-hidden />
    </button>
    <b className="num" aria-live="polite">{count}</b>
    <button type="button" disabled={count >= 8} onClick={add} aria-label={t(child ? "quiz.child.add" : "quiz.member.add")}>
      <Plus size={20} aria-hidden />
    </button>
  </div>;
}

// В локальном состоянии только выделение. Все ответы сразу уходят в общую анкету.
export function QuizHousehold(props: QuizHouseholdProps) {
  const { p, set, focusKid, setMembers, addKid } = props;
  const { t } = useT();
  const adults = p.members.length;
  const total = adults + p.kids.length;
  const [active, choose] = useState(0);
  useEffect(() => {
    if (focusKid !== null) choose(adults + focusKid);
  }, [focusKid]); // eslint-disable-line react-hooks/exhaustive-deps
  const i = Math.max(0, Math.min(active, total - 1));
  const people: Profile[] = [
    ...p.members.map((m, n) => ({ label: m.name?.trim() || t("quiz.member.name", { n: n + 1 }) })),
    ...p.kids.map((k, n) => ({ label: k.name?.trim() || t("quiz.child") + " " + (n + 1), child: true })),
  ];
  const remove = (child: boolean) => {
    // Минус снимает выбранного человека своего типа, иначе последнего этого типа.
    const index = child ? (i >= adults ? i - adults : p.kids.length - 1) : Math.min(i, adults - 1);
    if (index < 0 || total < 2) return;
    if (child) set({ kids: p.kids.filter((_, n) => n !== index), dinnerPrefs: removeDinnerGuest(p, "child", index) });
    else setMembers(p.members.filter((_, n) => n !== index), index);
    const removed = child ? adults + index : index;
    choose(Math.min(i > removed ? i - 1 : i, total - 2));
  };
  return <div className="qh-family">
    <div className="qh-tallies">
      <Counter child={false} count={adults} canRemove={total > 1} remove={() => remove(false)}
        add={() => { setMembers([...p.members, { name: "", appetite: "normal", slots: [], goal: "" }]); choose(adults); }} />
      <Counter child count={p.kids.length} canRemove={total > 1} remove={() => remove(true)}
        add={() => { addKid(); choose(total); }} />
    </div>
    {!adults && <p className="quiz__note">{t("quiz.kidsonly")}</p>}
    <Profiles people={people} selected={i} choose={choose} />
    {i < adults && <AdultProfile key={i} {...props} i={i} />}
    {p.kids[i - adults] && <ChildProfile key={p.kids[i - adults].id ?? i} {...props} i={i - adults} />}
  </div>;
}

const slotIcons: Record<string, typeof Coffee> = { breakfast: Coffee, lunch: Sun, dinner: Moon, snack: Apple };

function AdultProfile({ p, meta, i, updateMember, toggleMemberSlot }: QuizHouseholdProps & { i: number }) {
  const { t } = useT();
  const m = p.members[i];
  return <div className="qh-adult">
    <div>
      <div className="qh-label">{t("quiz.appetite")}</div>
      <div className="qh-appetite" role="radiogroup" aria-label={t("quiz.appetite")}>
        {APPETITES.map(a => <button key={a} type="button" role="radio" aria-checked={m.appetite === a}
          onClick={() => updateMember(i, { appetite: a })}>{t(`appetite.${a}`)}</button>)}
      </div>
      {!!m.kcalTarget && <p className="quiz__note">{m.kcalTarget} {t("energy.daily")}. {t("energy.profileHint")}</p>}
    </div>
    <div>
      <div className="qh-label">{t("quiz.member.slots")}</div>
      <div className="qh-meals" role="group" aria-label={t("quiz.member.slots")}>
        {meta?.slots.map(slot => {
          const Icon = slotIcons[slot.id] ?? Utensils;
          const on = !m.slots.length || m.slots.includes(slot.id);
          return <button type="button" key={slot.id} aria-pressed={on} onClick={() => toggleMemberSlot(i, slot.id)}>
            <Icon size={21} strokeWidth={1.8} aria-hidden />{slot.label}
          </button>;
        })}
      </div>
    </div>
    <details className="qh-extra">
      <summary><SlidersHorizontal size={17} aria-hidden />{t("account.name")} · {m.mom ? t(`member.mom.${m.mom}`) : t("member.mom")}<ChevronDown size={16} aria-hidden /></summary>
      <label className="qh-field">
        {t("account.name")}
        <input className="form-control ym-disable-keys" value={m.name} maxLength={40}
          placeholder={t("quiz.member.name", { n: i + 1 })} onChange={e => updateMember(i, { name: e.target.value })}
          aria-label={t("quiz.member.name.aria", { n: i + 1 })} />
      </label>
      <div className="qh-field">
        {t("member.mom")}
        <Select aria-label={t("member.mom")} value={m.mom ?? ""} onChange={mom => updateMember(i, { mom })}
          options={MOM_STATES.map(s => ({ value: s, label: t(s ? `member.mom.${s}` : "member.mom.none") }))} />
      </div>
    </details>
  </div>;
}

function ChildProfile({ p, meta, focusKid, i, updateKid, Switch }: QuizHouseholdProps & { i: number }) {
  const { t, lang } = useT();
  const k = p.kids[i];
  return <div className={"kid qh-child" + (focusKid === i ? " kid--focus" : "")}>
    <label className="kid__row">
      <span>{t("quiz.age")}</span>
      <Select
        aria-label={t("quiz.age")}
        value={String(k.ageMonths)}
        options={ageOptions(t, lang, k.ageMonths).map((a) => ({ value: String(a.months), label: a.label }))}
        onChange={(v) => {
          const m = Number(v);
          const opts = feedingOptions(m);
          updateKid(i, { ageMonths: m, ageAt: ymNow(), feeding: opts.includes(k.feeding) ? k.feeding : opts[0], sharesMeals: false, formula: m < 36 ? k.formula : false });
        }}
      />
    </label>
    <EnergyCalculator child={k} hasAdults={p.members.length > 0} label={k.name?.trim() || t("quiz.child") + " " + (i + 1)}
      change={patch => updateKid(i, patch)} />
    {k.ageMonths >= 4 && (
      <div className="kid__feeding" role="radiogroup" aria-label={t("quiz.feeding")}>
        {feedingOptions(k.ageMonths).map((f) => (
          <button key={f} type="button" role="radio" aria-checked={k.feeding === f} className="option option--compact" onClick={() => updateKid(i, { feeding: f })}>
            <span>
              <span className="option__title">{t(`feeding.${f}`)}</span>
              <span className="option__sub">{t(`feeding.${f}.sub`)}</span>
            </span>
          </button>
        ))}
      </div>
    )}
    {k.feeding === "mix" && <MealSources month={k.ageMonths} value={k.meals ?? {}} onChange={(meals) => updateKid(i, { meals })} />}
    {k.ageMonths >= 12 && k.feeding !== "milk" && k.feeding !== "weaning" && <KidAway month={k.ageMonths} value={k.away ?? ""} onChange={(away) => updateKid(i, { away })} />}
    {k.ageMonths >= 132 && <KidSex value={k.sex ?? ""} onChange={(sex) => updateKid(i, { sex })} />}
    {meta?.allergens && <KidAllergens options={meta.allergens} value={k.allergens ?? []} onChange={(allergens) => updateKid(i, { allergens, ...medicalFormula(k, allergens) })} />}
    {(k.feeding === "weaning" || ((k.feeding === "jars" || k.feeding === "mix") && k.ageMonths < 12)) && meta?.weaningFoods && (
      <WeaningPicker foods={meta.weaningFoods} month={k.ageMonths} value={k.introduced ?? []} onChange={(introduced) => updateKid(i, { introduced })} />
    )}
    {k.ageMonths < 36 && (
      <Switch label={t("quiz.formula")} sub={k.ageMonths < 6 ? t("quiz.formula.sub.young") : t("quiz.formula.sub")} checked={k.formula} onChange={(v) => updateKid(i, { formula: v, formulaBrand: v && !k.formulaBrand ? "other" : k.formulaBrand })} />
    )}
    {k.formula && k.ageMonths < 36 && (
      <>
        <label className="kid__row">
          <span>{t("quiz.formula.brand")}</span>
          <Select aria-label={t("quiz.formula.brand")} value={k.formulaBrand} onChange={(v) => updateKid(i, { formulaBrand: v })} options={(meta?.formulaBrands ?? []).map((b) => ({ value: b.id, label: b.name, sub: b.note }))} />
        </label>
        <FormulaFeeds kid={k} onChange={(patch) => updateKid(i, patch)} />
        <label className="kid__row">
          <span>
            {t("quiz.formula.ml")} <small>{t("quiz.formula.ml.sub", { n: formulaMlByAge(k.ageMonths, k.breast || k.ageMonths >= 12 ? k.formulaFeeds : undefined) })}</small>
          </span>
          <input className="form-control kid__num" type="number" inputMode="numeric" min={100} max={1500} step={50} placeholder={String(formulaMlByAge(k.ageMonths, k.breast || k.ageMonths >= 12 ? k.formulaFeeds : undefined))} value={k.formulaMl || ""} onChange={(e) => updateKid(i, { formulaMl: Number(e.target.value) || 0 })} />
        </label>
      </>
    )}
  </div>;
}

const goalPhotos: Record<string, string> = {
  lose: "bowl_chicken_greek", healthy: "bowl_chicken_teriyaki", gain: "pasta_bolognese", none: "pancakes_kefir",
};

export function QuizGoals({ p, meta, presetKcal, setMemberGoal, setMembers, set, updateMember }: QuizHouseholdProps) {
  const { t, lang } = useT();
  const inputId = useId();
  const [selected, choose] = useState(() => Math.max(0, p.members.findIndex(m => !m.goal)));
  const heading = useRef<HTMLDivElement>(null);
  const [lastPicked, remember] = useState<number | null>(null);
  if (!p.members.length) return <p className="quiz__note">{t("quiz.kidsonly")}</p>;
  const i = Math.min(selected, p.members.length - 1);
  const m = p.members[i];
  const solo = p.members.length === 1;
  const people = p.members.map((member, n) => ({
    label: member.name?.trim() || t("quiz.member.name", { n: n + 1 }), goal: member.goal || "",
  }));
  const filled = people.filter(person => meta?.goals.some(g => g.id === person.goal));
  // После автоматического перехода предлагаем только что выбранную цель.
  const source = m.goal || (lastPicked !== null && people[lastPicked]?.goal) || filled[0]?.goal;
  const shared = meta?.goals.find(g => g.id === source);
  const canShare = shared && people.some(person => person.goal !== shared.id);
  const base = meta?.goals.find(g => g.id === m.goal)?.kcal ?? 0;
  const invalid = !!p.kcalTarget && (p.kcalTarget < 1000 || p.kcalTarget > 6000 || !Number.isInteger(p.kcalTarget));

  return <div className="qh-goals">
    {!solo && <div ref={heading}>
      <div className="qh-progress">
        <span aria-live="polite" aria-atomic="true">
          <strong>{people[i].label}</strong>{t("quiz.goal")} · {filled.length} / {people.length}
        </span>
        {canShare && <button type="button" onClick={() => setMembers(sharedGoal(p, shared.id))}>
          <UsersRound size={18} aria-hidden />
          <span>{t("quiz.goal.all")}<small>{shared.label}</small></span>
        </button>}
      </div>
      <Profiles people={people} selected={i} choose={choose} />
    </div>}
    <div className="qh-goals__choices" role="radiogroup" aria-label={people[i].label}>
      {meta?.goals.map(g => {
        const on = m.goal === g.id;
        const custom = on && (m.kcalTarget || (solo && p.kcalTarget));
        const kcal = custom || Math.round(presetKcal(m, g.kcal));
        return <button key={g.id} type="button" role="radio" aria-checked={on} className="qh-goal"
          onClick={() => {
            setMemberGoal(i, g.id);
            remember(i);
            const next = nextGoalIndex(p, meta, i);
            if (next !== i) {
              choose(next);
              // На коротких экранах текущий профиль и общее действие могли уйти за край.
              heading.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
            }
          }}>
          {goalPhotos[g.id] && <img src={`/images/recipes/${goalPhotos[g.id]}.webp`} width={64} height={56} alt="" />}
          <span className="qh-goal__body">
            <strong>{g.label}</strong>
            <small>{g.kcal > 0
              ? <>{!custom && "≈ "}{kcal.toLocaleString(intlLocale(lang))} {t("plan.sum.kcal")}</>
              : t(`goal.${g.id}.sub`)}</small>
          </span>
          <span className="qh-goal__check" aria-hidden>{on && <Check size={14} strokeWidth={3} />}</span>
        </button>;
      })}
    </div>
    {solo && m.goal && m.goal !== "none" && <p className="quiz__note">{t(`goal.${m.goal}.sub`)}</p>}
    <div className="qh-energy">
      <EnergyCalculator key={i} member={m} label={people[i].label} change={patch => updateMember(i, patch)} />
      {solo && m.goal && m.goal !== "none" && <details className="qh-extra" open={!!p.kcalTarget}>
        <summary><SlidersHorizontal size={17} aria-hidden />{t("fit.manual")}<ChevronDown size={16} aria-hidden /></summary>
        <label className="qh-field" htmlFor={inputId}>
          <span>{t("quiz.kcal")} <small>{t("quiz.optional")}</small></span>
          <input id={inputId} className="form-control ym-disable-keys" type="number" inputMode="numeric"
            min={1000} max={6000} step={1} placeholder={String(m.kcalTarget || Math.round(presetKcal(m, base)))} value={p.kcalTarget || ""}
            aria-invalid={invalid} aria-describedby={invalid ? inputId + "-error" : undefined}
            onChange={e => set({ members: [{ ...m, kcalTarget: undefined }], kcalTarget: Number(e.target.value) || 0 })} />
        </label>
        {invalid && <p className="error-inline" id={inputId + "-error"} role="alert">{t("energy.range")}</p>}
      </details>}
    </div>
  </div>;
}
