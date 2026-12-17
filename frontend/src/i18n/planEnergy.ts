type Copy = [below: string, above: string, explanation: string, edit: string];
const copy: Record<string, Copy> = {
  ru: ["Ниже цели на {n}", "Выше цели на {n}", "Разница больше 5%. Можно заменить отдельные блюда или пересмотреть бюджет и число приёмов пищи в анкете.", "Проверить анкету"],
  en: ["{n} below target", "{n} above target", "The dishes and portion sizes in this menu don’t meet the target. Check portion sizes and which meals are included.", "Review your answers"],
  uk: ["На {n} нижче цілі", "На {n} вище цілі", "З цими стравами та розмірами порцій меню не відповідає цілі. Перевір порції та прийоми їжі.", "Перевірити анкету"],
  kk: ["Мақсаттан {n} төмен", "Мақсаттан {n} жоғары", "Бұл тағамдар мен порциялар мақсатқа сай келмейді. Порция көлемін және қай ас мәзірге кіргенін тексеріңіз.", "Сауалнаманы тексеру"],
  de: ["{n} unter dem Ziel", "{n} über dem Ziel", "Mit diesen Gerichten und Portionen weicht der Plan vom Ziel ab. Prüfe die Portionsgrößen und Mahlzeiten.", "Angaben prüfen"],
  es: ["{n} por debajo del objetivo", "{n} por encima del objetivo", "Con estos platos y raciones, el menú se aleja del objetivo. Revisa las raciones y las comidas incluidas.", "Revisar el cuestionario"],
  fr: ["{n} sous l’objectif", "{n} au-dessus de l’objectif", "Avec ces plats et ces portions, le menu s’écarte de l’objectif. Vérifiez les portions et les repas inclus.", "Vérifier mes réponses"],
  it: ["{n} sotto l’obiettivo", "{n} sopra l’obiettivo", "Con questi piatti e queste porzioni il menu si discosta dall’obiettivo. Controlla le porzioni e i pasti inclusi.", "Rivedi le risposte"],
  pl: ["{n} poniżej celu", "{n} powyżej celu", "Przy tych daniach i porcjach jadłospis odbiega od celu. Sprawdź wielkość porcji i wybrane posiłki.", "Sprawdź ankietę"],
  pt: ["{n} abaixo da meta", "{n} acima da meta", "Com estes pratos e porções, o menu fica fora da meta. Confira as porções e as refeições incluídas.", "Rever respostas"],
  tr: ["Hedefin {n} altında", "Hedefin {n} üstünde", "Bu yemekler ve porsiyonlarla menü hedeften sapıyor. Porsiyonları ve seçilen öğünleri kontrol et.", "Yanıtları kontrol et"],
  nl: ["{n} onder het doel", "{n} boven het doel", "Met deze gerechten en porties wijkt het menu af van het doel. Controleer de portiegrootte en de gekozen maaltijden.", "Antwoorden bekijken"],
  cs: ["O {n} pod cílem", "O {n} nad cílem", "S těmito jídly a porcemi se jídelníček liší od cíle. Zkontrolujte velikost porcí a vybraná jídla.", "Zkontrolovat odpovědi"],
  ja: ["目標より{n}少なめ", "目標より{n}多め", "この献立と分量では目標との差があります。分量と対象の食事を確認してください。", "回答を確認"],
  zh: ["低于目标 {n}", "高于目标 {n}", "按这些菜品和分量计算，菜单与目标有差距。请核对分量和所选餐次。", "检查问卷"],
};

export function planEnergyText(lang: string) {
  const [below, above, explanation, edit] = copy[lang] ?? copy.en;
  return { below, above, explanation, edit };
}
