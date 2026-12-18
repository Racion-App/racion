type Copy = {
  title: string;
  estimate: string;
  cooked: string;
  missing: string;
  limited: string;
  empty: string;
  shared: string;
  daily: string;
};

const labels: Record<string, Copy> = {
  ru: {
    shared: "Общий список. В сумму не входит.", daily: "Средняя сумма за день по сравнению с прошлым месяцем",
    title: "Итоги месяца", estimate: "Оценка по ценам плана для отмеченных товаров.",
    cooked: "По отметкам на этом устройстве. Даты берём из меню.",
    missing: "Товары без цены или валюты в сумму не вошли.",
    limited: "Видна только часть истории. Итоги могут быть неполными.", empty: "Нет отметок",
  },
  en: {
    shared: "Shared list. Excluded from the total.", daily: "Daily average compared with last month",
    title: "Monthly recap", estimate: "Estimated cost of checked items at plan prices.",
    cooked: "Based on meals marked on this device, using menu dates.",
    missing: "Items without a price or currency are excluded from the total.",
    limited: "Only part of your history is available. Totals may be incomplete.", empty: "Nothing marked",
  },
  uk: {
    shared: "Спільний список. До суми не входить.", daily: "Середня сума за день порівняно з минулим місяцем",
    title: "Підсумки місяця", estimate: "Орієнтовна вартість позначених товарів за цінами плану.",
    cooked: "За позначками на цьому пристрої. Дати беремо з меню.",
    missing: "Товари без ціни або валюти до суми не ввійшли.",
    limited: "Видно лише частину історії. Підсумки можуть бути неповними.", empty: "Немає позначок",
  },
  de: {
    shared: "Geteilte Liste. Nicht in der Summe enthalten.", daily: "Tagesdurchschnitt im Vergleich zum Vormonat",
    title: "Monatsrückblick", estimate: "Geschätzter Wert der abgehakten Artikel zu den Preisen im Plan.",
    cooked: "Auf diesem Gerät markierte Gerichte nach Datum im Speiseplan.",
    missing: "Artikel ohne Preis oder Währung sind in der Summe nicht enthalten.",
    limited: "Nur ein Teil des Verlaufs ist verfügbar. Die Summen können unvollständig sein.", empty: "Keine Markierungen",
  },
  fr: {
    shared: "Liste partagée. Hors total.", daily: "Moyenne par jour par rapport au mois dernier",
    title: "Bilan du mois", estimate: "Estimation des articles cochés aux prix du menu.",
    cooked: "Plats cochés sur cet appareil, selon les dates du menu.",
    missing: "Le total exclut les articles sans prix ou sans devise.",
    limited: "Seule une partie de l’historique est disponible. Les totaux peuvent être incomplets.", empty: "Aucune sélection",
  },
  es: {
    shared: "Lista compartida. No se incluye en el total.", daily: "Media diaria respecto al mes pasado",
    title: "Resumen mensual", estimate: "Coste estimado de los productos marcados según los precios del plan.",
    cooked: "Platos marcados en este dispositivo según las fechas del menú.",
    missing: "El total excluye los productos sin precio o moneda.",
    limited: "Solo se muestra parte del historial. Los totales pueden estar incompletos.", empty: "Sin marcas",
  },
  it: {
    shared: "Lista condivisa. Voce esclusa dal totale.", daily: "Media giornaliera rispetto al mese scorso",
    title: "Riepilogo del mese", estimate: "Stima dei prodotti spuntati ai prezzi del piano.",
    cooked: "Piatti segnati su questo dispositivo, in base alle date del menu.",
    missing: "Il totale esclude i prodotti senza prezzo o valuta.",
    limited: "È disponibile solo parte della cronologia. I totali potrebbero essere incompleti.", empty: "Nessuna spunta",
  },
  pl: {
    shared: "Wspólna lista. Pozycja poza sumą.", daily: "Średnia dzienna w porównaniu z poprzednim miesiącem",
    title: "Podsumowanie miesiąca", estimate: "Szacunkowa wartość zaznaczonych produktów według cen z planu.",
    cooked: "Dania zaznaczone na tym urządzeniu według dat z jadłospisu.",
    missing: "Suma nie obejmuje produktów bez ceny lub waluty.",
    limited: "Widać tylko część historii. Podsumowanie może być niepełne.", empty: "Brak zaznaczeń",
  },
  nl: {
    shared: "Gedeelde lijst. Telt niet mee voor het totaal.", daily: "Daggemiddelde vergeleken met vorige maand",
    title: "Maandoverzicht", estimate: "Geschatte kosten van afgevinkte producten tegen de prijzen uit het plan.",
    cooked: "Gerechten die je op dit apparaat hebt afgevinkt, op datum in het menu.",
    missing: "Producten zonder prijs of valuta tellen niet mee in het bedrag.",
    limited: "Slechts een deel van de geschiedenis is beschikbaar. Totalen kunnen onvolledig zijn.", empty: "Niets afgevinkt",
  },
  pt: {
    shared: "Lista partilhada. Não entra no total.", daily: "Média diária em relação ao mês passado",
    title: "Resumo do mês", estimate: "Valor estimado dos itens marcados aos preços do plano.",
    cooked: "Pratos marcados neste dispositivo, pelas datas do menu.",
    missing: "O total exclui itens sem preço ou moeda.",
    limited: "Só está disponível parte do histórico. Os totais podem estar incompletos.", empty: "Nada marcado",
  },
  cs: {
    shared: "Sdílený seznam. Položka není zahrnuta do součtu.", daily: "Denní průměr oproti minulému měsíci",
    title: "Měsíční přehled", estimate: "Odhad ceny označených položek podle cen v plánu.",
    cooked: "Jídla označená na tomto zařízení podle data v jídelníčku.",
    missing: "Do součtu se nezapočítávají položky bez ceny nebo měny.",
    limited: "K dispozici je jen část historie. Součty mohou být neúplné.", empty: "Nic není označeno",
  },
  tr: {
    shared: "Paylaşılan liste. Toplama dahil değil.", daily: "Geçen aya göre günlük ortalama",
    title: "Aylık özet", estimate: "İşaretli ürünlerin plandaki fiyatlara göre tahmini tutarı.",
    cooked: "Bu cihazda işaretlenen yemekler, menü tarihlerine göre sayılır.",
    missing: "Fiyatı veya para birimi eksik olan ürünler toplama dahil edilmedi.",
    limited: "Geçmişin yalnızca bir kısmı görünüyor. Toplamlar eksik olabilir.", empty: "İşaretleme yok",
  },
  kk: {
    shared: "Ортақ тізім. Жалпы сомаға кірмейді.", daily: "Өткен аймен салыстырғандағы күндік орташа сома",
    title: "Ай қорытындысы", estimate: "Белгіленген тауарлардың жоспардағы бағамен есептелген шамамен құны.",
    cooked: "Осы құрылғыда белгіленген тағамдар мәзірдегі күні бойынша саналады.",
    missing: "Бағасы немесе валютасы көрсетілмеген тауарлар сомаға кірмеді.",
    limited: "Тарихтың бір бөлігі ғана көрінеді. Қорытынды толық болмауы мүмкін.", empty: "Белгі жоқ",
  },
  zh: {
    shared: "来自共享清单，不计入总额。", daily: "日均金额与上月相比",
    title: "月度小结", estimate: "按计划中的价格估算已勾选商品的费用。",
    cooked: "按菜单日期统计在此设备上标记为已做的菜肴。",
    missing: "总金额不含缺少价格或币种的商品。",
    limited: "只能查看部分历史记录，统计结果可能不完整。", empty: "暂无标记",
  },
  ja: {
    shared: "共有リストのため合計には含みません。", daily: "1日あたりの平均額の前月比",
    title: "月別のまとめ", estimate: "チェックした商品の金額をプランの価格で見積もっています。",
    cooked: "この端末で作ったと記録した料理を献立の日付で集計します。",
    missing: "価格または通貨が不明な商品は合計に含まれません。",
    limited: "履歴の一部のみを集計しているため、合計に含まれない記録があります。", empty: "記録なし",
  },
};

export function recapText(lang: string) {
  return labels[lang] ?? labels.en;
}
