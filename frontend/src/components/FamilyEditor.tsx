import { useState } from "react";
import { Baby, Pencil, Plus, Trash2, User } from "lucide-react";
import { Select } from "./Select";
import type { Child, Member, Meta } from "../lib/types";
import { APPETITES, MOM_STATES } from "../lib/types";
import { ageOptions, feedingOptions, formulaMlByAge, kidId, medicalFormula, ymNow } from "../lib/kids";
import { KidAway } from "./KidAway";
import { KidDiary } from "./KidDiary";
import { FormulaFeeds } from "./FormulaFeeds";
import { MealSources } from "./MealSources";
import { KidAllergens } from "./KidAllergens";
import { KidSex } from "./KidSex";
import { EnergyCalculator } from "./EnergyCalculator";
import { editAdult, editChild } from "../lib/familyEnergy";
import { useT } from "../i18n";

// Состав семьи: взрослые (имя, цель, аппетит, приёмы дома) и дети (имя, возраст, кормление, смесь).
// Одна разметка для раздела «Семья» в кабинете; квиз подставляет этот состав как ответы.

type Props = {
  adults: Member[];
  kids: Child[];
  meta: Meta | null;
  onChange: (next: { adults: Member[]; kids: Child[] }) => void;
  onDiary?: (kidId: string, food: string) => void; // снять отметку дневника прикорма (сразу на сервер)
};

export const EMPTY_ADULT: Member = { name: "", goal: "none", appetite: "normal", slots: [] };
export const EMPTY_KID: Child = { name: "", ageMonths: 60, feeding: "shared", sharesMeals: false, formula: false, formulaBrand: "", formulaMl: 0 };

export function FamilyEditor({ adults, kids, meta, onChange, onDiary }: Props) {
  const { t, lang } = useT();
  const slots = meta?.slots ?? [];
  const [expanded, expand] = useState("");
  const heading = (id: string, label: string, caption: string, meals?: string) =>
    <button className="sc-m-person" type="button" aria-expanded={expanded === id}
      onClick={() => expand(expanded === id ? "" : id)}>
      <span className="account__avatar" aria-hidden>{label.slice(0, 1).toUpperCase()}</span>
      <span><strong>{label}</strong><small>{caption}</small>{meals && <small>{meals}</small>}</span>
      <Pencil size={17} aria-hidden />
    </button>;
  const setAdult = (i: number, patch: Partial<Member>) => onChange({ adults: adults.map((m, j) => (j === i ? editAdult(m, patch) : m)), kids });
  const setKid = (i: number, patch: Partial<Child>) => onChange({ adults, kids: kids.map((k, j) => (j === i ? editChild(k, patch) : k)) });
  const toggleSlot = (i: number, slot: string) => {
    const m = adults[i];
    const all = slots.map((s) => s.id);
    const cur = m.slots.length === 0 ? all : m.slots;
    const next = cur.includes(slot) ? cur.filter((x) => x !== slot) : [...cur, slot];
    if (next.length === 0) return;
    setAdult(i, { slots: next.length === all.length ? [] : next });
  };

  return (
    <div className="family">
      <div className="family__group">
        {adults.map((m, i) => (
          <div className="kid member" key={i}>
            {heading("adult" + i, m.name || t("quiz.member.name", { n: i + 1 }), t("appetite." + m.appetite),
              slots.filter(s => !m.slots.length || m.slots.includes(s.id)).map(s => s.label).join(" · "))}
            {expanded === "adult" + i && <>
            <div className="kid__head">
              <label className="member__name">
                <User size={18} aria-hidden />
                <input className="form-control" value={m.name} maxLength={40} placeholder={t("quiz.member.name", { n: i + 1 })} onChange={(e) => setAdult(i, { name: e.target.value })} aria-label={t("quiz.member.name.aria", { n: i + 1 })} />
              </label>
              <button type="button" className="kid__remove" onClick={() => { expand(""); onChange({ adults: adults.filter((_, j) => j !== i), kids }); }} aria-label={t("quiz.member.remove")}>
                <Trash2 size={16} aria-hidden />
              </button>
            </div>
            <div className="member__row">
              <span className="member__label">{t("quiz.goal")}</span>
              <div className="chips" role="radiogroup" aria-label={t("quiz.goal")}>
                {(meta?.goals ?? []).map((g) => (
                  <button key={g.id} type="button" role="radio" className="chip chip--sm" aria-checked={m.goal === g.id} aria-pressed={m.goal === g.id} onClick={() => setAdult(i, { goal: g.id })}>
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="member__row">
              <span className="member__label">{t("quiz.appetite")}</span>
              <div className="segmented segmented--3 member__seg" role="radiogroup" aria-label={t("quiz.appetite")}>
                {APPETITES.map((a) => (
                  <button key={a} type="button" role="radio" aria-checked={m.appetite === a} onClick={() => setAdult(i, { appetite: a })}>
                    {t(`appetite.${a}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="member__row">
              <span className="member__label">{t("member.mom")}</span>
              <Select aria-label={t("member.mom")} value={m.mom ?? ""} onChange={(v) => setAdult(i, { mom: v })} options={MOM_STATES.map((s) => ({ value: s, label: t(s ? `member.mom.${s}` : "member.mom.none") }))} />
            </div>
            <EnergyCalculator member={m} label={m.name?.trim() || t("quiz.member.name", { n: i + 1 })}
              change={patch => setAdult(i, patch)} />
            <div className="member__row">
              <span className="member__label">{t("quiz.member.slots")}</span>
              <div className="chips" role="group" aria-label={t("quiz.member.slots")}>
                {slots.map((s) => {
                  const on = m.slots.length === 0 || m.slots.includes(s.id);
                  return (
                    <button key={s.id} type="button" className="chip chip--sm" aria-pressed={on} onClick={() => toggleSlot(i, s.id)}>
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
            </>}
          </div>
        ))}
        {adults.length < 8 && (
          <button type="button" className="btn btn-soft" onClick={() => { expand("adult" + adults.length); onChange({ adults: [...adults, { ...EMPTY_ADULT }], kids }); }}>
            <Plus size={18} aria-hidden /> {t("quiz.member.add")}
          </button>
        )}
      </div>

      <div className="family__group">
        {kids.map((k, i) => (
          <div className="kid" key={k.id || i}>
            {heading("child" + i, k.name || t("quiz.child") + " " + (i + 1),
              ageOptions(t, lang, k.ageMonths).find(a => a.months === k.ageMonths)?.label || "")}
            {expanded === "child" + i && <>
            <div className="kid__head">
              <label className="member__name">
                <Baby size={18} aria-hidden />
                <input className="form-control" value={k.name ?? ""} maxLength={40} placeholder={`${t("quiz.child")} ${kids.length > 1 ? i + 1 : ""}`.trim()} onChange={(e) => setKid(i, { name: e.target.value })} aria-label={t("family.kid.name", { n: i + 1 })} />
              </label>
              <button type="button" className="kid__remove" onClick={() => { expand(""); onChange({ adults, kids: kids.filter((_, j) => j !== i) }); }} aria-label={t("quiz.child.remove")}>
                <Trash2 size={16} aria-hidden />
              </button>
            </div>
            <label className="kid__row">
              <span>{t("quiz.age")}</span>
              <Select
                aria-label={t("quiz.age")}
                value={String(k.ageMonths)}
                options={ageOptions(t, lang, k.ageMonths).map((a) => ({ value: String(a.months), label: a.label }))}
                onChange={(v) => {
                  const m = Number(v);
                  const opts = feedingOptions(m);
                  setKid(i, { ageMonths: m, ageAt: ymNow(), feeding: opts.includes(k.feeding) ? k.feeding : opts[0], sharesMeals: false, formula: m < 36 ? k.formula : false });
                }}
              />
            </label>
            {k.ageMonths >= 6 && (
              <div className="kid__feeding" role="radiogroup" aria-label={t("quiz.feeding")}>
                {feedingOptions(k.ageMonths).map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={k.feeding === f} className="option option--compact" onClick={() => setKid(i, { feeding: f })}>
                    <span>
                      <span className="option__title">{t(`feeding.${f}`)}</span>
                      <span className="option__sub">{t(`feeding.${f}.sub`)}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            {k.feeding === "mix" && <MealSources month={k.ageMonths} value={k.meals ?? {}} onChange={(meals) => setKid(i, { meals })} />}
            {k.ageMonths >= 12 && k.feeding !== "milk" && k.feeding !== "weaning" && <KidAway month={k.ageMonths} value={k.away ?? ""} onChange={(away) => setKid(i, { away })} />}
            <EnergyCalculator child={k} hasAdults={adults.length > 0} label={k.name?.trim() || t("quiz.child") + " " + (i + 1)}
              change={patch => setKid(i, patch)} />
            {k.ageMonths >= 132 && <KidSex value={k.sex ?? ""} onChange={(sex) => setKid(i, { sex })} />}
            {meta?.allergens && <KidAllergens options={meta.allergens} value={k.allergens ?? []} onChange={(allergens) => setKid(i, { allergens, ...medicalFormula(k, allergens) })} />}
            <KidDiary kid={k} foods={meta?.weaningFoods ?? []} onUndo={onDiary && k.id ? (food) => onDiary(k.id!, food) : undefined} />
            {k.ageMonths < 36 && (
              <button type="button" className="switch" role="switch" aria-checked={k.formula} onClick={() => setKid(i, { formula: !k.formula, formulaBrand: !k.formula && !k.formulaBrand ? "other" : k.formulaBrand })}>
                <span className="switch__text">
                  {t("quiz.formula")}
                  <span className="switch__sub">{k.ageMonths < 6 ? t("quiz.formula.sub.young") : t("quiz.formula.sub")}</span>
                </span>
                <span className="switch__track" aria-hidden>
                  <span className="switch__knob" />
                </span>
              </button>
            )}
            {k.formula && k.ageMonths < 36 && (
              <>
                <label className="kid__row">
                  <span>{t("quiz.formula.brand")}</span>
                  <Select aria-label={t("quiz.formula.brand")} value={k.formulaBrand} onChange={(v) => setKid(i, { formulaBrand: v })} options={(meta?.formulaBrands ?? []).map((b) => ({ value: b.id, label: b.name, sub: b.note }))} />
                </label>
                      <FormulaFeeds kid={k} onChange={(patch) => setKid(i, patch)} />
                <label className="kid__row">
                  <span>
                    {t("quiz.formula.ml")} <small>{t("quiz.formula.ml.sub", { n: formulaMlByAge(k.ageMonths, k.breast || k.ageMonths >= 12 ? k.formulaFeeds : undefined) })}</small>
                  </span>
                  <input className="form-control kid__num" type="number" inputMode="numeric" min={100} max={1500} step={50} placeholder={String(formulaMlByAge(k.ageMonths, k.breast || k.ageMonths >= 12 ? k.formulaFeeds : undefined))} value={k.formulaMl || ""} onChange={(e) => setKid(i, { formulaMl: Number(e.target.value) || 0 })} />
                </label>
              </>
            )}
            </>}
          </div>
        ))}
        {kids.length < 8 && (
          <button type="button" className="btn btn-soft" onClick={() => { expand("child" + kids.length); onChange({ adults, kids: [...kids, { ...EMPTY_KID, id: kidId() }] }); }}>
            <Plus size={18} aria-hidden /> {t("quiz.child.add")}
          </button>
        )}
      </div>
    </div>
  );
}
