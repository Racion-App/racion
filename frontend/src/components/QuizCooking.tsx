import { useId, useState } from "react";
import { AlertCircle, Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { useT } from "../i18n";
import { dinnerText } from "../i18n/dinner";
import { dinnerFrequencies, dinnerGuests, dinnerStyles } from "../lib/dinner";
import type { DinnerPref, Meta, Params } from "../lib/types";
import { DinnerPreferences } from "./DinnerPreferences";
import { EquipmentIcon } from "./EquipmentIcon";
import { Select } from "./Select";
import { Sheet } from "./Sheet";

type Props = {
  p: Params;
  set: (patch: Partial<Params>) => void;
  meta: Meta | null;
  skipGoal: boolean;
  missingMeal: boolean;
  youngCooked: boolean;
  pro: boolean;
};

type Labels = [title: string, intro: string, cuisines: string, multi: string, equipment: string, schedule: string, daily: string, once: string, twice: string];
const messages: Record<string, Labels> = {
  ru: ["Как будем готовить?", "Выбери технику и любимые кухни.", "Любимые кухни", "Можно выбрать несколько", "Выбери хотя бы один прибор.", "Как часто готовить?", "Ежедневно", "Раз в неделю", "Дважды"],
  en: ["How will you cook?", "Choose your appliances and favourite cuisines.", "Favourite cuisines", "Choose as many as you like", "Choose at least one appliance.", "How often will you cook?", "Daily", "Once a week", "Twice"],
  uk: ["Як готуватимемо?", "Вибери техніку й улюблені кухні.", "Улюблені кухні", "Можна вибрати кілька", "Вибери хоча б один прилад.", "Як часто готувати?", "Щодня", "Раз на тиждень", "Двічі"],
  kk: ["Қалай дайындаймыз?", "Техника мен сүйікті асүйлеріңізді таңдаңыз.", "Сүйікті асүйлер", "Бірнешеуін таңдауға болады", "Кемінде бір құрал таңдаңыз.", "Қаншалықты жиі дайындайсыз?", "Күн сайын", "Аптасына бір рет", "Екі рет"],
  de: ["Wie möchtest du kochen?", "Wähle Geräte und Lieblingsküchen.", "Lieblingsküchen", "Mehrfachauswahl möglich", "Wähle mindestens ein Gerät.", "Wie oft kochst du?", "Täglich", "Wöchentlich", "Zweimal"],
  es: ["¿Cómo vas a cocinar?", "Elige tus aparatos y cocinas favoritas.", "Cocinas favoritas", "Puedes elegir varias", "Elige al menos un aparato.", "¿Con qué frecuencia cocinas?", "A diario", "Una vez por semana", "Dos veces"],
  fr: ["Comment cuisiner ?", "Choisissez vos appareils et vos cuisines préférées.", "Cuisines préférées", "Plusieurs choix possibles", "Choisissez au moins un appareil.", "À quelle fréquence cuisiner ?", "Chaque jour", "Une fois par semaine", "Deux fois"],
  it: ["Come cucinerai?", "Scegli gli elettrodomestici e le tue cucine preferite.", "Cucine preferite", "Puoi sceglierne più di una", "Scegli almeno un apparecchio.", "Quanto spesso cucini?", "Ogni giorno", "Una volta a settimana", "Due volte"],
  pl: ["Jak gotujemy?", "Wybierz sprzęt i ulubione kuchnie.", "Ulubione kuchnie", "Możesz wybrać kilka", "Wybierz przynajmniej jedno urządzenie.", "Jak często gotujesz?", "Codziennie", "Raz w tygodniu", "Dwa razy"],
  pt: ["Como vai cozinhar?", "Escolha os aparelhos e as cozinhas favoritas.", "Cozinhas favoritas", "Pode escolher várias", "Escolha pelo menos um aparelho.", "Com que frequência cozinha?", "Todos os dias", "Uma vez por semana", "Duas vezes"],
  tr: ["Nasıl pişireceğiz?", "Mutfak aletlerini ve sevdiğin mutfakları seç.", "Sevdiğin mutfaklar", "Birden fazla seçim yapabilirsin", "En az bir alet seç.", "Ne sıklıkla pişireceksin?", "Her gün", "Haftada bir", "İki kez"],
  nl: ["Hoe ga je koken?", "Kies je apparaten en favoriete keukens.", "Favoriete keukens", "Je kunt er meerdere kiezen", "Kies minstens één apparaat.", "Hoe vaak kook je?", "Dagelijks", "Eens per week", "Twee keer"],
  cs: ["Jak budeme vařit?", "Vyberte spotřebiče a oblíbené kuchyně.", "Oblíbené kuchyně", "Můžete vybrat více možností", "Vyberte alespoň jeden spotřebič.", "Jak často vaříte?", "Denně", "Jednou týdně", "Dvakrát"],
  ja: ["どのように調理しますか？", "調理器具と好きな料理のジャンルを選んでください。", "好きな料理のジャンル", "複数選択できます", "調理器具を1つ以上選んでください。", "調理の頻度", "毎日", "週1回", "週2回"],
  zh: ["怎么做饭？", "选择厨具和喜欢的菜系。", "喜欢的菜系", "可多选", "请至少选择一种厨具。", "多久做一次饭？", "每天", "每周一次", "每周两次"],
};

export function cookingTitle(lang: string) {
  return (messages[lang] ?? messages.en)[0];
}

const photos: Record<DinnerPref["style"], string> = {
  home: "syrniki", italy: "lasagna_classic", asia: "as_beef_teriyaki_udon", europe: "vd_ratatouille_baked",
  georgia: "khachapuri_adjaruli", fast_food: "burger_home", japan: "as_ramen_chicken_egg", china: "as_fried_rice_shrimp",
  france: "vd_ratatouille_baked", korea: "as_bibimbap", thailand: "as_pad_thai_chicken", india: "chicken_curry_chickpea",
  mexico: "ps_taco_salad_beef", russia: "syrniki", germany: "ok_schnitzel_pork", greece: "greek_salad", usa: "burger_home",
};

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter(value => value !== id) : [...list, id];
}

type Editor = { kind: "equipment"; value: string[] } | { kind: "cuisine"; value: DinnerPref[] };

export function QuizCooking({ p, set, meta, skipGoal, missingMeal, youngCooked, pro }: Props) {
  const { t, lang } = useT();
  const [, intro, cuisines, multi, needEquipment, schedule, ...prepLabels] = messages[lang] ?? messages.en;
  const copy = dinnerText(lang);
  const [editor, edit] = useState<Editor | null>(null);
  const id = useId();
  const guests = dinnerGuests(p);
  const prefs = p.dinnerPrefs ?? [];
  const selected = [...new Set(prefs.map(d => d.style))];
  const individual = guests.length > 1 && prefs.some(d => d.for !== "family");
  const owner = prefs[0]?.for;
  const hasDinner = guests.some(g => g.dinner && (!owner || owner === "family" || owner === g.id));
  const openCuisines = () => edit({ kind: "cuisine", value: prefs });
  const openEquipment = () => edit({ kind: "equipment", value: p.equipment });
  const prep = p.prep || "none";
  const mealError = !p.slots.length ? t("quiz.slots.min") : missingMeal ? t("quiz.slots.missing") : "";
  const [equipmentOpen, setEquipmentOpen] = useState(!p.equipment.length);
  const [mealsOpen, setMealsOpen] = useState(!!mealError);

  const equipment = (ids: string[], change: (value: string[]) => void) => (
    <>
      <p className="quiz-cooking__note">{t("quiz.q6.hint")}</p>
      <div className="quiz-cooking__equipment" role="group" aria-label={t("quiz.equipment")}>
        {meta?.equipment.map(e => {
          const checked = ids.includes(e.id);
          return (
            <button type="button" key={e.id} data-equipment={e.id} aria-pressed={checked} onClick={() => change(toggle(ids, e.id))}>
              <EquipmentIcon id={e.id} on={checked} size={24} />
              <span>{e.label}</span>
              {checked && <Check size={16} aria-hidden />}
            </button>
          );
        })}
      </div>
      {!ids.length && <p className="error-inline" role="alert"><AlertCircle size={16} aria-hidden />{needEquipment}</p>}
    </>
  );

  const meals = (
    <>
      <div className="quiz-cooking__chips" role="group" aria-label={t("quiz.slots.aria")}>
        {meta?.slots.map(slot => {
          const checked = p.slots.includes(slot.id);
          return (
            <button key={slot.id} type="button" className="chip" data-meal={slot.id} aria-pressed={checked}
              onClick={() => set({ slots: toggle(p.slots, slot.id) })}>
              {checked && <Check size={15} aria-hidden />}<span>{slot.label}</span>
            </button>
          );
        })}
      </div>
      {mealError && <p className="error-inline" role="alert"><AlertCircle size={16} aria-hidden />{mealError}</p>}
    </>
  );

  const timing = skipGoal ? <p className="quiz-cooking__note">{t("quiz.prep.kids")}</p> : (
    <>
      <div className="quiz-cooking__schedule" role="group" aria-label={schedule}>
        {(["", "one", "two"] as const).map((value, i) => {
          const key = value || "none";
          const title = t("quiz.prep." + key);
          return (
            <button key={key} type="button" data-prep={key} aria-pressed={prep === key}
              aria-label={title} title={title + " · " + t("quiz.prep.days." + key)} onClick={() => set({ prep: value })}>
              {prepLabels[i]}
            </button>
          );
        })}
      </div>
      <p className="quiz-cooking__note" aria-live="polite">{t("quiz.prep.hint." + prep)}</p>
      {youngCooked && <p className="quiz-cooking__note">{t("quiz.prep.kidnote")}</p>}
    </>
  );

  if (pro) return (
    <div className="quiz-cooking quiz-cooking--pro">
      {guests.length > 0 && (
        <div className="quiz-cooking__group">
          <strong className="quiz-cooking__title">{cuisines}</strong>
          <DinnerPreferences embedded compact params={p} onChange={dinnerPrefs => set({ dinnerPrefs })} />
        </div>
      )}
      <details className="quiz-cooking__more" open={equipmentOpen} onToggle={e => setEquipmentOpen(e.currentTarget.open)}>
        <summary data-cooking="equipment">{t("quiz.equipment")} · {p.equipment.length}<ChevronDown size={18} aria-hidden /></summary>
        {equipment(p.equipment, value => set({ equipment: value }))}
      </details>
      {!skipGoal && (
        <details className="quiz-cooking__more" open={mealsOpen} onToggle={e => setMealsOpen(e.currentTarget.open)}>
          <summary data-cooking="meals">{t("quiz.slots.aria")} · {p.slots.length}<ChevronDown size={18} aria-hidden /></summary>
          {meals}
        </details>
      )}
      <details className="quiz-cooking__more">
        <summary data-cooking="prep">{skipGoal ? t("quiz.prep") : t("quiz.prep." + prep)}<ChevronDown size={18} aria-hidden /></summary>
        {timing}
      </details>
    </div>
  );

  return (
    <div className="quiz-cooking">
      <p className="quiz-cooking__note">{guests.length ? intro : t("quiz.q6.hint")}</p>
      <div className="quiz-cooking__group">
        <div className="quiz-cooking__line">
          <strong className="quiz-cooking__title">{t("quiz.equipment")}</strong>
          <button type="button" className="quiz-cooking__edit" data-cooking="equipment" aria-haspopup="dialog" onClick={openEquipment}>
            {t("occ.limits.edit")} <ChevronRight size={16} aria-hidden />
          </button>
        </div>
        <div className="quiz-cooking__chips" role="group" aria-label={t("quiz.equipment")}>
          {meta?.equipment.filter(e => p.equipment.includes(e.id)).map(e => (
            <button type="button" className="chip" key={e.id} data-remove-equipment={e.id} aria-pressed="true"
              onClick={() => set({ equipment: toggle(p.equipment, e.id) })}>
              {e.label} <X size={15} aria-hidden />
            </button>
          ))}
        </div>
        {!p.equipment.length && <p className="error-inline" role="alert"><AlertCircle size={16} aria-hidden />{needEquipment}</p>}
      </div>
      {guests.length > 0 && (
        <div className="quiz-cooking__group">
          <div className="quiz-cooking__line">
            <strong className="quiz-cooking__title">{cuisines}</strong>
            <button type="button" className="quiz-cooking__edit" data-cooking="cuisine" aria-haspopup="dialog" onClick={openCuisines}>
              {t("catalog.all")} {dinnerStyles.length} <ChevronRight size={16} aria-hidden />
            </button>
          </div>
          <div className="quiz-cooking__box">
            <button type="button" className="quiz-cooking__cuisine" aria-haspopup="dialog" onClick={openCuisines}>
              <img src={"/images/recipes/" + photos[selected[0] ?? "home"] + ".webp"} alt="" width="48" height="48" />
              <span>
                <strong>{selected.length ? selected.map(style => copy.styles[style]).join(", ") : copy.title}</strong>
                <small>{guests.length > 1 ? individual ? copy.individual : copy.family : multi}</small>
              </span>
              <ChevronRight size={17} aria-hidden />
            </button>
            {selected.length > 0 && !individual && hasDinner && (
              <div className="quiz-cooking__frequency">
                <label htmlFor={id}>{copy.frequency}</label>
                <Select id={id} value={prefs[0].frequency} aria-label={copy.frequency}
                  options={dinnerFrequencies.map(value => ({ value, label: copy.frequencies[value] }))}
                  onChange={value => {
                    const frequency = dinnerFrequencies.find(f => f === value);
                    if (frequency) set({ dinnerPrefs: prefs.map(d => ({ ...d, frequency })) });
                  }} />
              </div>
            )}
          </div>
          {selected.length > 0 && !guests.some(g => g.dinner) && <p className="quiz-cooking__note">{copy.soft}</p>}
          {prefs.some(d => d.frequency === "only") && <p className="quiz-cooking__note">{copy.priority}</p>}
        </div>
      )}
      {!skipGoal && <div className="quiz-cooking__group">
        <strong className="quiz-cooking__title">{t("quiz.slots.aria")}</strong>
        {meals}
      </div>}
      <div className="quiz-cooking__group">
        <strong className="quiz-cooking__title">{skipGoal ? t("quiz.prep") : schedule}</strong>
        {timing}
      </div>
      {editor && (
        <Sheet open title={editor.kind === "equipment" ? t("quiz.equipment") : cuisines}
          closeLabel={t("close")} onClose={() => edit(null)}>
          <div className="quiz-cooking__sheet">
            <h2>{editor.kind === "equipment" ? t("quiz.equipment") : cuisines}</h2>
            {editor.kind === "equipment"
              ? equipment(editor.value, value => edit({ kind: "equipment", value }))
              : <DinnerPreferences embedded params={{ ...p, dinnerPrefs: editor.value }} onChange={value => edit({ kind: "cuisine", value })} />}
            <div className="quiz-cooking__actions">
              <button type="button" className="btn btn-primary quiz-cooking__done" disabled={editor.kind === "equipment" && !editor.value.length}
                onClick={() => {
                  set(editor.kind === "equipment" ? { equipment: editor.value } : { dinnerPrefs: editor.value });
                  edit(null);
                }}>
                {t("ok")}
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
