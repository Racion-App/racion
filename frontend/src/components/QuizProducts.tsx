import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Search, ShoppingBasket, X } from "lucide-react";
import { useT } from "../i18n";
import { dinnerText } from "../i18n/dinner";
import type { Labeled, Meta, Params } from "../lib/types";

type Props = { p: Params; set: (patch: Partial<Params>) => void; meta: Meta | null };
type List = "exclude" | "wants" | "have";
type Product = Labeled & { kind?: "ingredient" | "tag" };
const lists: List[] = ["exclude", "wants", "have"];

// Короткие подписи для узких вкладок и пояснения, которых нет в общем словаре.
type Copy = [exclude: string, wants: string, have: string, intro: string, skip: string, allergies: string, pantry: string];
const messages: Record<string, Copy> = {
  ru: ["Не люблю", "Хочу", "Уже дома", "Можно убрать нелюбимое, добавить пожелания и отметить запасы.", "Эти продукты уберём из меню.", "Отметьте аллергены для всей семьи. Исключим их из общих блюд.", "Масло, соль, сахар и специи"],
  en: ["Dislike", "Want", "At home", "Skip foods, pick favourites and mark what you have.", "We’ll leave these foods off the menu.", "Choose allergens to exclude from shared meals for everyone.", "Oil, salt, sugar and spices"],
  de: ["Mag ich nicht", "Wünsche", "Zu Hause", "Wähle aus, was wegfällt, was du magst und was du schon hast.", "Diese Zutaten lassen wir weg.", "Wähle die Allergene aus, die bei gemeinsamen Mahlzeiten ausgeschlossen werden sollen.", "Öl, Salz, Zucker und Gewürze"],
  fr: ["Je n’aime pas", "Envies", "En stock", "Indiquez vos goûts et ce que vous avez déjà.", "Ces aliments seront exclus du menu.", "Cochez les allergènes à exclure des plats partagés par toute la famille.", "Huile, sel, sucre et épices"],
  es: ["No me gusta", "Quiero", "En casa", "Elige qué evitar, qué te apetece y qué tienes en casa.", "Quitaremos estos alimentos del menú.", "Marca los alérgenos que hay que excluir de las comidas de toda la familia.", "Aceite, sal, azúcar y especias"],
  it: ["Non mi piace", "Vorrei", "In casa", "Indica cosa evitare, cosa preferisci e cosa hai già.", "Escluderemo questi alimenti dal menu.", "Seleziona gli allergeni da escludere dai piatti per tutta la famiglia.", "Olio, sale, zucchero e spezie"],
  pt: ["Não gosto", "Quero", "Em casa", "Escolha o que evitar, o que prefere e o que já tem.", "Vamos retirar estes alimentos do menu.", "Marque os alergénios a excluir das refeições de toda a família.", "Óleo, sal, açúcar e especiarias"],
  nl: ["Liever niet", "Graag", "In huis", "Kies wat je wilt vermijden, graag eet en al in huis hebt.", "We laten deze producten weg uit het menu.", "Kies de allergenen die je uit de gezamenlijke maaltijden wilt weglaten.", "Olie, zout, suiker en kruiden"],
  pl: ["Nie lubię", "Chcę", "Mam w domu", "Zaznacz, czego unikasz, co lubisz i co masz w domu.", "Pominiemy te produkty w menu.", "Wybierz alergeny, które trzeba wykluczyć ze wspólnych posiłków.", "Olej, sól, cukier i przyprawy"],
  cs: ["Nemám rád", "Chci", "Mám doma", "Vyberte, co vynechat, na co máte chuť a co máte doma.", "Tyto potraviny z jídelníčku vynecháme.", "Označte alergeny, které je třeba vynechat ze společných jídel.", "Olej, sůl, cukr a koření"],
  tr: ["Sevmem", "İsterim", "Evde var", "Sevmediklerinizi, istediklerinizi ve evdekileri seçin.", "Bu ürünleri menüden çıkaracağız.", "Aile yemeklerinden çıkarılacak alerjenleri işaretleyin.", "Yağ, tuz, şeker ve baharatlar"],
  uk: ["Не люблю", "Хочу", "Уже вдома", "Можна прибрати нелюбі продукти, додати побажання й позначити запаси.", "Ці продукти приберемо з меню.", "Позначте алергени для всієї родини. Виключимо їх зі спільних страв.", "Олія, сіль, цукор і спеції"],
  kk: ["Ұнатпаймын", "Қалаймын", "Үйде бар", "Ұнатпайтын, қалаған және үйде бар өнімдерді белгілеңіз.", "Бұл өнімдерді мәзірден алып тастаймыз.", "Отбасылық ортақ тағамдарға қоспайтын аллергендерді белгілеңіз.", "Май, тұз, қант және дәмдеуіштер"],
  ja: ["苦手", "食べたい", "家にある", "苦手な食材、食べたい食材、家にある食材を選んでください。", "これらの食材は献立から外します。", "家族で一緒に食べる料理から除くアレルゲンを選んでください。", "油、塩、砂糖、香辛料"],
  zh: ["不喜欢", "想吃", "家里有", "选择不喜欢、想吃和家里已有的食材。", "菜单将排除这些食材。", "请选择全家共享的餐食中需要排除的过敏原。", "油、盐、糖和香料"],
};

export const productLabels = (lang: string) => messages[lang] ?? messages.en;

const allergenImages: Record<string, string> = {
  gluten: "bread_wholegrain", dairy: "milk", eggs: "eggs", nuts: "walnuts", peanuts: "peanuts", fish: "salmon_fillet", seafood: "shrimp", soy: "tofu",
};
const groupImages: Record<string, string> = {
  spicy: "chili_fresh", offal: "liver_chicken", meat: "beef_stew", poultry: "chicken_breast", fish: "salmon_fillet", seafood: "shrimp",
};
const examples = {
  exclude: ["mushrooms", "olives", "beet", "spicy", "eggplant", "cottage_cheese", "liver_chicken", "pumpkin"],
  wants: ["salmon_fillet", "chicken_breast", "cheese_hard", "shrimp", "mushrooms", "cottage_cheese", "avocado", "banana"],
  have: ["eggs", "rice", "buckwheat", "pasta", "potato", "milk", "carrot", "tomato"],
};
// У /api/meta только id и название. За картинкой ходим для известных файлов,
// другие продукты остаются доступными без попыток загрузить отсутствующий WebP.
const illustrated = new Set([
  ...examples.wants, ...examples.have, ...Object.values(allergenImages), ...Object.values(groupImages),
  "olives", "beet", "eggplant", "pumpkin", "pearl_barley", "pork_neck", "sausages", "onion", "apple", "cabbage",
  "oats", "zucchini", "cucumber", "cod_fillet", "garlic", "chicken_thigh", "yogurt_plain", "sour_cream", "orange",
]);

function Picture({ id }: { id?: string }) {
  if (!id || !illustrated.has(id)) return <ShoppingBasket size={19} aria-hidden />;
  return <img src={`/images/ingredients/${id}.webp`} alt="" loading="lazy" decoding="async" width={32} height={32} />;
}

function toggle(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
}

export function QuizAllergies({ p, set, meta }: Props) {
  const { t, lang } = useT();
  const options = meta?.allergens ?? [];
  const selected = options.concat(p.allergens.filter(id => !options.some(a => a.id === id)).map(id => ({ id, label: id })));
  return (
    <>
      <p className="quiz__hint">{productLabels(lang)[5]}</p>
      <div className="quiz-allergies" role="group" aria-label={t("quiz.allergens")}>
        <button type="button" className="quiz-allergies__none" aria-pressed={!p.allergens.length} onClick={() => set({ allergens: [] })}>
          <span>{t("quiz.allergens.none")}</span>
          <i aria-hidden><Check size={14} strokeWidth={3} /></i>
        </button>
        {selected.map(({ id, label }) => (
          <button type="button" key={id} aria-pressed={p.allergens.includes(id)} onClick={() => set({ allergens: toggle(p.allergens, id) })}>
            <Picture id={allergenImages[id]} />
            <span>{label}</span>
            <i aria-hidden><Check size={14} strokeWidth={3} /></i>
          </button>
        ))}
      </div>
    </>
  );
}

function productKey(item: Product) {
  return (item.kind === "tag" ? "tag:" : "id:") + item.id;
}

export function QuizProducts({ p, set, meta }: Props) {
  const { t, lang } = useT();
  const text = productLabels(lang);
  const [list, setList] = useState<List>("exclude");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(8);
  const search = useRef<HTMLInputElement>(null);
  const hint = useId();
  const fields = useMemo(() => new Map(meta?.ingredients.map(i => [i.id, i])), [meta]);
  const presets = meta?.excludePresets ?? [];
  const selected: Product[] = [
    ...(list === "exclude" ? p.excludeTags.map(id => presets.find(i => i.kind === "tag" && i.id === id) ?? { id, label: id, kind: "tag" as const }) : []),
    ...p[list].map(id => fields.get(id) ?? { id, label: id }),
  ];
  const checked = new Set(selected.map(productKey));
  const cap = list === "wants" ? 10 : list === "have" ? 40 : undefined;
  const available = (id: string) => list === "exclude" || !p.exclude.includes(id);
  const norm = (value: string) => value.normalize("NFKC").toLowerCase().replace(/ё/g, "е");
  const q = norm(query.trim());
  const choices = (): Product[] => {
    if (q) {
      // Не теряем точные наименования из справочника при коротких подписях пресетов.
      const hits = new Map<string, Product>();
      for (const i of meta?.ingredients ?? []) {
        if (available(i.id) && norm(i.label).includes(q)) hits.set(productKey(i), i);
      }
      if (list === "exclude") {
        for (const x of presets) {
          if (norm(x.label).includes(q) && !hits.has(productKey(x))) hits.set(productKey(x), x);
        }
      }
      return [...hits.values()].sort((a,b) => Number(norm(b.label).startsWith(q)) - Number(norm(a.label).startsWith(q)));
    }
    const ids = examples[list];
    if (list !== "exclude") return ids.flatMap(id => {
      const row = fields.get(id);
      return row && available(id) ? [row] : [];
    });
    const rank = (id: string) => ids.includes(id) ? ids.indexOf(id) : ids.length;
    return [...presets].sort((a,b) => rank(a.id) - rank(b.id));
  };
  const options = choices();
  const visible = options.slice(0, limit);
  const other = selected.filter(x => !visible.some(y => productKey(y) === productKey(x)));
  const resetSearch = () => { setQuery(""); setLimit(8); };
  const change = ({ id, kind }: Product) => {
    if (kind === "tag") set({ excludeTags: toggle(p.excludeTags, id) });
    else if (list === "exclude") {
      const added = !p.exclude.includes(id);
      set({ exclude: toggle(p.exclude, id), ...(added && p.wants.includes(id) && { wants: p.wants.filter(x => x !== id) }) });
    } else if (p[list].includes(id) || !cap || selected.length < cap) {
      set({ [list]: toggle(p[list], id) });
    }
    if (q) resetSearch();
  };
  const button = (item: Product, removable: boolean) => {
    const on = checked.has(productKey(item));
    return (
      <button key={productKey(item)} type="button" className="quiz-products__item"
        aria-pressed={on} aria-label={removable ? t(`quiz.${list}.remove`, { name: item.label }) : undefined}
        disabled={!on && !!cap && selected.length >= cap} onClick={() => change(item)}>
        <Picture id={item.kind === "tag" ? groupImages[item.id] : item.id} />
        <span>{item.label}</span>
        {on && <X size={14} aria-hidden />}
      </button>
    );
  };
  return (
    <>
      <p className="quiz__hint">{text[3]}</p>
      <div className="quiz-products">
        <div className="quiz-products__tabs" role="group" aria-label={t("cook.products")}>
          {lists.map((key, index) => {
            const count = p[key].length + (key === "exclude" ? p.excludeTags.length : 0);
            return (
              <button type="button" key={key} aria-pressed={list === key} onClick={() => { setList(key); resetSearch(); }}>
                <span>{text[index]}</span>
                {count > 0 && <b>{count}</b>}
              </button>
            );
          })}
        </div>
        <div className="quiz-products__search">
          <Search size={18} aria-hidden />
          <input ref={search} id={`${list === "wants" ? "want" : list}-search`} value={query} autoComplete="off"
            aria-label={t("own.ingredients.search")} placeholder={t("own.ingredients.search")} aria-describedby={hint}
            onChange={event => { setQuery(event.target.value); setLimit(8); }}
            onKeyDown={event => {
              if (event.key === "Escape" && query) { event.preventDefault(); event.stopPropagation(); resetSearch(); }
            }} />
          {query && <button type="button" aria-label={t("catalog.reset")} onClick={() => { resetSearch(); search.current?.focus(); }}><X size={17} aria-hidden /></button>}
        </div>
        {cap && <p id={hint}>{t(`quiz.${list}.hint`)}</p>}
        <div className="quiz-products__total">
          {cap ? <span aria-live="polite">{text[lists.indexOf(list)]} · {selected.length} / {cap}</span> : <span id={hint}>{text[4]}</span>}
          {selected.length > 0 && (
            <button type="button" onClick={() => { set(list === "exclude" ? { exclude: [], excludeTags: [] } : { [list]: [] }); resetSearch(); }}>
              <span>{t("catalog.reset")}</span>
            </button>
          )}
        </div>
        {!q && other.length > 0 && <div className="quiz-products__items">{other.map(x => button(x, true))}</div>}
        {q && !options.length && meta && <p role="status">{t("catalog.empty")}</p>}
        {!!visible.length && (
          <div className="quiz-products__items" role="group" aria-label={q ? t("quiz.exclude.matches") : list === "exclude" ? t("quiz.exclude.presets") : t(`quiz.${list}`)}>
            {visible.map(x => button(x, false))}
            {options.length > limit && (
              <button type="button" className="quiz-products__more" onClick={() => setLimit(limit + 12)}>
                <span>{t("more")} · {options.length-limit}</span><ChevronDown size={16} aria-hidden />
              </button>
            )}
            {limit > 8 && options.length <= limit && (
              <button type="button" className="quiz-products__more" onClick={() => setLimit(8)}>
                <span>{t("collapse")}</span><ChevronUp size={16} aria-hidden />
              </button>
            )}
          </div>
        )}
        <button type="button" className="switch" role="switch" aria-checked={!!p.buyPantry} onClick={() => set({ buyPantry: !p.buyPantry })}>
          <span className="switch__text">{dinnerText(lang).pantry}<span className="switch__sub">{text[6]}</span></span>
          <span className="switch__track" aria-hidden><span className="switch__knob" /></span>
        </button>
      </div>
    </>
  );
}
