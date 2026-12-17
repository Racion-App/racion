const hints: Record<string, string> = {
  ru: "Отмеряй продукты по списку ингредиентов. Там уже учтено количество порций.",
  en: "Use the amounts in the ingredient list for your chosen servings.",
  uk: "Для вибраної кількості порцій відміряйте продукти за списком інгредієнтів.",
  kk: "Таңдалған порция санына сай өнімдерді ингредиенттер тізімінде көрсетілген мөлшермен өлшеңіз.",
  de: "Nimm für deine Portionen die Mengen aus der Zutatenliste.",
  es: "Para las raciones que elegiste, usa las cantidades de la lista de ingredientes.",
  fr: "Pour le nombre de portions choisi, utilisez les quantités de la liste des ingrédients.",
  it: "Per le porzioni scelte, usa le quantità indicate nella lista degli ingredienti.",
  pl: "Dla wybranej liczby porcji użyj ilości podanych na liście składników.",
  pt: "Para as porções escolhidas, use as quantidades da lista de ingredientes.",
  tr: "Seçtiğin porsiyon sayısı için malzeme listesindeki miktarları kullan.",
  nl: "Gebruik voor het gekozen aantal porties de hoeveelheden uit de ingrediëntenlijst.",
  cs: "Pro zvolený počet porcí použijte množství uvedená v seznamu surovin.",
  ja: "選んだ人数分の分量は、材料リストでご確認ください。",
  zh: "请按食材清单中所选份数对应的用量备料。",
};

// Ищем количество продукта. Время, температура, толщина нарезки и номера шагов не зависят от порций.
const measure = /\d\s*(?:мл|кг|г|л|гр|грамм?[а-яії]*|шт|дана|яйц[а-яії]*|яиц|стакан[а-я]*|(?:ч|ст)\.?\s*л|(?:чайную|столовую|чайны[ех]|столовы[ех])\s+лож(?:ку|ки|ек)|g|kg|ml|cl|dl|l|grams?|cups?|tbsp|tsp|(?:table|tea)spoons?|oz|lbs?|pcs|eggs?)(?![\p{Script=Latin}\p{Script=Cyrillic}])/iu;
const cjkMeasure = /\d\s*(?:克|千克|毫升|升|グラム|ミリリットル|カップ|個|个鸡蛋)|(?:大さじ|小さじ)\s*\d/u;

export function portionHint(lang: string, portions: number, steps: readonly string[], step?: number): string | null {
  if (portions === 1) return null;
  // В режиме готовки показываем подсказку только на первом шаге с количеством.
  const first = steps.findIndex(text => {
    const normalized = text.normalize("NFKC");
    return measure.test(normalized) || cjkMeasure.test(normalized);
  });
  if (first < 0 || (step !== undefined && step !== first + 1)) return null;
  return hints[lang] ?? hints.en;
}
