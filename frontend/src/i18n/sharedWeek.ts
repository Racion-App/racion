const copy: Record<string, [string, string]> = {
  ru: ["Взять за основу это меню", "Учтём ваши порции, бюджет и ограничения. Неподходящие блюда заменим."],
  en: ["Use dishes from the shared menu", "We’ll favour dishes that fit your preferences, portions and budget."],
  uk: ["Врахувати страви з надісланого меню", "Виберемо страви за вашими уподобаннями, порціями й бюджетом."],
  kk: ["Жіберілген мәзірдегі тағамдарды ескеру", "Талғамыңызға, порцияңызға және бюджетіңізге сай тағамдарға басымдық береміз."],
  de: ["Gerichte aus dem geteilten Menü berücksichtigen", "Wir bevorzugen Gerichte, die zu deinen Vorlieben, Portionen und deinem Budget passen."],
  es: ["Incluir platos del menú compartido", "Daremos prioridad a los que se ajusten a tus preferencias, raciones y presupuesto."],
  fr: ["Reprendre des plats du menu partagé", "Nous privilégions les plats adaptés à vos goûts, vos portions et votre budget."],
  it: ["Considera i piatti del menu condiviso", "Daremo la priorità ai piatti adatti ai tuoi gusti, alle tue porzioni e al tuo budget."],
  pl: ["Uwzględnij dania z udostępnionego menu", "Pierwszeństwo mają dania pasujące do Twoich preferencji, porcji i budżetu."],
  pt: ["Considerar os pratos do menu partilhado", "Damos prioridade aos pratos adequados às suas preferências, porções e orçamento."],
  tr: ["Paylaşılan menüdeki yemekleri dikkate al", "Tercihlerinize, porsiyonlarınıza ve bütçenize uyan yemeklere öncelik veririz."],
  nl: ["Gerechten uit het gedeelde menu gebruiken", "Gerechten die bij je voorkeuren, porties en budget passen krijgen voorrang."],
  cs: ["Zohlednit jídla ze sdíleného jídelníčku", "Upřednostníme jídla, která odpovídají vašim preferencím, porcím a rozpočtu."],
  ja: ["共有メニューの料理を優先", "好みや分量、予算に合う料理を優先します。"],
  zh: ["优先考虑分享菜单中的菜品", "我们会优先选择符合您的偏好、份量和预算的菜品。"],
};

export function sharedWeekText(lang: string) {
  return copy[lang] ?? copy.en;
}
