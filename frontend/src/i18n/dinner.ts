import type { DinnerPref } from "../lib/types";

type DinnerText = {
  title: string;
  intro: string;
  hint: string;
  style: string;
  frequency: string;
  any: string;
  styles: Record<DinnerPref["style"], string>;
  frequencies: Record<DinnerPref["frequency"], string>;
  priority: string;
  conflict: string;
  pantry: string;
  pantryHint: string;
  unavailable: string;
};

const messages: Record<string, DinnerText> = {
  ru: {
    title: "Кухня на ужин", intro: "Что кому хочется и как часто",
    hint: "Ужин общий. Учитываем и блюда в стиле выбранной кухни.",
    style: "Кухня", frequency: "Как часто", any: "Без пожеланий",
    styles: { home: "Домашняя", europe: "Европейская", asia: "Азиатская", georgia: "Грузинская", fast_food: "Фастфуд" },
    frequencies: { once: "Один раз", twice: "Два раза", often: "Почаще", only: "Каждый ужин" },
    priority: "«Каждый ужин» обязателен. Остальные пожелания учтём по возможности.",
    conflict: "Для всех ужинов выбраны разные кухни. Оставь «Каждый ужин» у одной кухни или измени частоту.",
    pantry: "Купить и базовые продукты",
    pantryHint: "Добавим в список и бюджет масло, соль, специи и другие запасы. Вычтем то, что отметишь ниже.",
    unavailable: "Не получается подобрать общий ужин. Проверьте строгий выбор кухни, исключения и технику.",
  },
  en: {
    title: "Dinner preferences", intro: "Choose a cuisine and frequency for each person",
    hint: "Everyone shares dinner. Dishes inspired by the selected cuisine count too.",
    style: "Cuisine", frequency: "How often", any: "No preference",
    styles: { home: "Home cooking", europe: "European", asia: "Asian", georgia: "Georgian", fast_food: "Fast food" },
    frequencies: { once: "Once", twice: "Twice", often: "As often as possible", only: "Every dinner" },
    priority: "“Every dinner” is required. We’ll fit other preferences around it.",
    conflict: "Different cuisines are required for every dinner. Pick one or change how often you want them.",
    pantry: "Buy pantry staples too",
    pantryHint: "Include oil, salt, spices and other staples in the list and budget. We’ll deduct what you mark below.",
    unavailable: "We couldn’t find a shared dinner. Check required cuisines, exclusions and equipment.",
  },
  uk: {
    title: "Кухня на вечерю", intro: "Улюблена кухня й частота для кожного",
    hint: "Вечеря спільна. Враховуємо й страви у стилі вибраної кухні.",
    style: "Кухня", frequency: "Як часто", any: "Без побажань",
    styles: { home: "Домашня", europe: "Європейська", asia: "Азійська", georgia: "Грузинська", fast_food: "Фастфуд" },
    frequencies: { once: "Один раз", twice: "Двічі", often: "Якомога частіше", only: "Кожна вечеря" },
    priority: "«Кожна вечеря» обов’язкова. Інші побажання врахуємо за можливості.",
    conflict: "Для всіх вечерь вибрано різні кухні. Залиш «Кожна вечеря» для однієї кухні або зміни частоту.",
    pantry: "Купити й базові продукти",
    pantryHint: "Додамо до списку й бюджету олію, сіль, спеції та інші запаси. Віднімемо те, що позначиш нижче.",
    unavailable: "Не вдається підібрати спільну вечерю. Перевір обов’язкову кухню, виключення й техніку.",
  },
  kk: {
    title: "Кешкі асқа арналған асүй", intro: "Әркімге ұнайтын асүй мен жиілікті таңдаңыз",
    hint: "Кешкі ас бәріне ортақ. Таңдалған асүй үлгісіндегі тағамдар да есепке алынады.",
    style: "Асүй", frequency: "Қаншалықты жиі", any: "Талғам жоқ",
    styles: { home: "Үй тағамдары", europe: "Еуропа", asia: "Азия", georgia: "Грузия", fast_food: "Фастфуд" },
    frequencies: { once: "Бір рет", twice: "Екі рет", often: "Мүмкіндігінше жиі", only: "Әр кешкі асқа" },
    priority: "«Әр кешкі асқа» міндетті. Өзге тілектерді де мүмкіндігінше ескереміз.",
    conflict: "Әр кешкі асқа әртүрлі асүй таңдалды. Біреуін қалдырыңыз немесе жиілікті өзгертіңіз.",
    pantry: "Негізгі азықты да сатып алу",
    pantryHint: "Май, тұз, дәмдеуіштер мен басқа азықты тізімге және бюджетке қосамыз. Төменде белгілеген қорды шегереміз.",
    unavailable: "Ортақ кешкі ас табылмады. Міндетті асүйді, шектеулерді және асүй техникасын тексеріңіз.",
  },
  de: {
    title: "Abendessen nach Geschmack", intro: "Für jeden Küche und Häufigkeit wählen",
    hint: "Alle essen gemeinsam. Auch Gerichte im Stil der gewählten Küche zählen.",
    style: "Küche", frequency: "Wie oft", any: "Kein Wunsch",
    styles: { home: "Hausmannskost", europe: "Europäisch", asia: "Asiatisch", georgia: "Georgisch", fast_food: "Fast Food" },
    frequencies: { once: "Einmal", twice: "Zweimal", often: "So oft wie möglich", only: "Jeden Abend" },
    priority: "„Jeden Abend“ ist verbindlich. Weitere Wünsche berücksichtigen wir nach Möglichkeit.",
    conflict: "Für jeden Abend sind verschiedene Küchen vorgegeben. Wähle eine oder ändere die Häufigkeit.",
    pantry: "Grundvorräte mitkaufen",
    pantryHint: "Öl, Salz, Gewürze und andere Vorräte zählen zur Einkaufsliste und zum Budget. Was du unten markierst, ziehen wir ab.",
    unavailable: "Kein gemeinsames Abendessen gefunden. Prüfe feste Küchenwünsche, ausgeschlossene Zutaten und Küchengeräte.",
  },
  es: {
    title: "Preferencias para la cena", intro: "Elige la cocina y la frecuencia para cada persona",
    hint: "La cena es común. También cuentan los platos inspirados en la cocina elegida.",
    style: "Cocina", frequency: "Frecuencia", any: "Sin preferencia",
    styles: { home: "Casera", europe: "Europea", asia: "Asiática", georgia: "Georgiana", fast_food: "Comida rápida" },
    frequencies: { once: "Una vez", twice: "Dos veces", often: "Siempre que se pueda", only: "Cada cena" },
    priority: "«Cada cena» es obligatorio. Intentaremos incluir las demás preferencias.",
    conflict: "Hay varias cocinas obligatorias para cada cena. Elige una o cambia la frecuencia.",
    pantry: "Comprar también los básicos",
    pantryHint: "Sumaremos aceite, sal, especias y otros básicos a la lista y al presupuesto. Descontaremos lo que marques abajo.",
    unavailable: "No encontramos una cena común. Revisa las cocinas obligatorias, las exclusiones y los utensilios.",
  },
  fr: {
    title: "Préférences pour le dîner", intro: "Choisissez la cuisine et la fréquence pour chacun",
    hint: "Le dîner est commun. Les plats inspirés de la cuisine choisie comptent aussi.",
    style: "Cuisine", frequency: "Fréquence", any: "Sans préférence",
    styles: { home: "Familiale", europe: "Européenne", asia: "Asiatique", georgia: "Géorgienne", fast_food: "Restauration rapide" },
    frequencies: { once: "Une fois", twice: "Deux fois", often: "Le plus souvent possible", only: "Chaque soir" },
    priority: "« Chaque soir » est impératif. Nous tiendrons compte des autres souhaits si possible.",
    conflict: "Plusieurs cuisines sont imposées chaque soir. Gardez-en une ou changez la fréquence.",
    pantry: "Acheter aussi les produits de base",
    pantryHint: "Huile, sel, épices et autres produits de base entrent dans la liste et le budget. Nous déduirons ce que vous cochez ci-dessous.",
    unavailable: "Aucun dîner commun trouvé. Vérifiez les cuisines imposées, les exclusions et les équipements.",
  },
  it: {
    title: "Preferenze per la cena", intro: "Scegli cucina e frequenza per ciascuno",
    hint: "La cena è comune. Contano anche i piatti ispirati alla cucina scelta.",
    style: "Cucina", frequency: "Frequenza", any: "Nessuna preferenza",
    styles: { home: "Casalinga", europe: "Europea", asia: "Asiatica", georgia: "Georgiana", fast_food: "Fast food" },
    frequencies: { once: "Una volta", twice: "Due volte", often: "Il più spesso possibile", only: "Ogni cena" },
    priority: "«Ogni cena» è un vincolo. Terremo conto degli altri desideri se possibile.",
    conflict: "Per ogni cena sono richieste cucine diverse. Scegline una o cambia la frequenza.",
    pantry: "Comprare anche i prodotti di base",
    pantryHint: "Aggiungeremo olio, sale, spezie e altri prodotti alla lista e al budget. Sottrarremo ciò che indichi sotto.",
    unavailable: "Non troviamo una cena per tutti. Controlla la cucina obbligatoria, le esclusioni e l’attrezzatura.",
  },
  pl: {
    title: "Preferencje na kolację", intro: "Wybierz kuchnię i częstotliwość dla każdej osoby",
    hint: "Kolacja jest wspólna. Liczą się też dania inspirowane wybraną kuchnią.",
    style: "Kuchnia", frequency: "Jak często", any: "Bez preferencji",
    styles: { home: "Domowa", europe: "Europejska", asia: "Azjatycka", georgia: "Gruzińska", fast_food: "Fast food" },
    frequencies: { once: "Raz", twice: "Dwa razy", often: "Jak najczęściej", only: "Każda kolacja" },
    priority: "„Każda kolacja” to wymóg. Inne życzenia uwzględnimy w miarę możliwości.",
    conflict: "Na każdą kolację wybrano różne kuchnie. Zostaw jedną lub zmień częstotliwość.",
    pantry: "Kup też podstawowe produkty",
    pantryHint: "Dodamy olej, sól, przyprawy i inne produkty do listy i budżetu. Odejmujemy to, co zaznaczysz poniżej.",
    unavailable: "Nie udało się dobrać wspólnej kolacji. Sprawdź wymagane kuchnie, wykluczenia i sprzęt.",
  },
  pt: {
    title: "Preferências para o jantar", intro: "Escolha a cozinha e a frequência para cada pessoa",
    hint: "O jantar é para todos. Também valem pratos inspirados na cozinha escolhida.",
    style: "Cozinha", frequency: "Frequência", any: "Sem preferência",
    styles: { home: "Caseira", europe: "Europeia", asia: "Asiática", georgia: "Georgiana", fast_food: "Fast food" },
    frequencies: { once: "Uma vez", twice: "Duas vezes", often: "Sempre que possível", only: "Todo jantar" },
    priority: "“Todo jantar” é obrigatório. Atenderemos às outras preferências quando possível.",
    conflict: "Há várias cozinhas obrigatórias para todo jantar. Escolha uma ou mude a frequência.",
    pantry: "Comprar também os itens básicos",
    pantryHint: "Incluiremos óleo, sal, temperos e outros itens na lista e no orçamento. Vamos descontar o que você marcar abaixo.",
    unavailable: "Não encontramos um jantar para todos. Verifique a cozinha obrigatória, as exclusões e os utensílios.",
  },
  tr: {
    title: "Akşam yemeği tercihleri", intro: "Herkes için mutfak ve sıklık seçin",
    hint: "Akşam yemeği ortaktır. Seçilen mutfaktan esinlenen yemekler de sayılır.",
    style: "Mutfak", frequency: "Sıklık", any: "Tercih yok",
    styles: { home: "Ev yemekleri", europe: "Avrupa", asia: "Asya", georgia: "Gürcü", fast_food: "Fast food" },
    frequencies: { once: "Bir kez", twice: "İki kez", often: "Mümkün olduğunca sık", only: "Her akşam" },
    priority: "“Her akşam” zorunludur. Diğer istekleri mümkün olduğunca dikkate alırız.",
    conflict: "Her akşam için farklı mutfaklar seçildi. Birini seçin veya sıklığı değiştirin.",
    pantry: "Temel gıdaları da satın al",
    pantryHint: "Yağ, tuz, baharat ve diğer temel ürünleri listeye ve bütçeye ekleriz. Aşağıda işaretlediklerinizi düşeriz.",
    unavailable: "Herkese uygun akşam yemeği bulunamadı. Zorunlu mutfağı, hariç tutulanları ve mutfak aletlerini kontrol edin.",
  },
  nl: {
    title: "Voorkeuren voor het avondeten", intro: "Kies per persoon een keuken en hoe vaak",
    hint: "Iedereen eet samen. Gerechten in de stijl van de gekozen keuken tellen ook mee.",
    style: "Keuken", frequency: "Hoe vaak", any: "Geen voorkeur",
    styles: { home: "Huiselijk", europe: "Europees", asia: "Aziatisch", georgia: "Georgisch", fast_food: "Fastfood" },
    frequencies: { once: "Eén keer", twice: "Twee keer", often: "Zo vaak mogelijk", only: "Elke avond" },
    priority: "‘Elke avond’ is verplicht. We houden waar mogelijk rekening met andere wensen.",
    conflict: "Voor elke avond zijn verschillende keukens verplicht. Kies er één of pas de frequentie aan.",
    pantry: "Ook basisproducten kopen",
    pantryHint: "Olie, zout, kruiden en andere basisproducten tellen mee voor de lijst en het budget. We trekken af wat je hieronder aanvinkt.",
    unavailable: "Geen gezamenlijk avondeten gevonden. Controleer verplichte keukens, uitgesloten ingrediënten en apparatuur.",
  },
  cs: {
    title: "Přání k večeři", intro: "Vyberte kuchyni a četnost pro každého",
    hint: "Večeře je společná. Počítají se i jídla ve stylu vybrané kuchyně.",
    style: "Kuchyně", frequency: "Jak často", any: "Bez preference",
    styles: { home: "Domácí", europe: "Evropská", asia: "Asijská", georgia: "Gruzínská", fast_food: "Fast food" },
    frequencies: { once: "Jednou", twice: "Dvakrát", often: "Co nejčastěji", only: "Každá večeře" },
    priority: "„Každá večeře“ je závazná. Ostatní přání zohledníme podle možností.",
    conflict: "Pro každou večeři je vyžadováno více kuchyní. Nechte jednu nebo změňte četnost.",
    pantry: "Koupit i základní potraviny",
    pantryHint: "Na seznam a do rozpočtu přidáme olej, sůl, koření a další zásoby. Odečteme, co označíte níže.",
    unavailable: "Společnou večeři se nepodařilo vybrat. Zkontrolujte povinnou kuchyni, vyloučené potraviny a vybavení.",
  },
  ja: {
    title: "夕食の好み", intro: "一人ずつ料理の種類と頻度を選択",
    hint: "夕食は全員共通です。選んだ料理のアレンジも含みます。",
    style: "料理の種類", frequency: "頻度", any: "こだわりなし",
    styles: { home: "家庭料理", europe: "ヨーロッパ料理", asia: "アジア料理", georgia: "ジョージア料理", fast_food: "ファストフード" },
    frequencies: { once: "週1回", twice: "週2回", often: "できるだけ多く", only: "毎晩" },
    priority: "「毎晩」は必須です。他の希望は可能な範囲で反映します。",
    conflict: "「毎晩」に異なる料理が指定されています。1種類に絞るか、頻度を変更してください。",
    pantry: "基本の調味料も購入する",
    pantryHint: "油、塩、香辛料などを買い物リストと予算に含めます。下で選んだ在庫は差し引きます。",
    unavailable: "全員に合う夕食が見つかりません。必須の料理、除外食材、調理器具を確認してください。",
  },
  zh: {
    title: "晚餐偏好", intro: "为每个人选择菜系和频率",
    hint: "大家共进同一份晚餐，也可选择该菜系的改良菜。",
    style: "菜系", frequency: "频率", any: "不限",
    styles: { home: "家常菜", europe: "欧洲菜", asia: "亚洲菜", georgia: "格鲁吉亚菜", fast_food: "快餐" },
    frequencies: { once: "一次", twice: "两次", often: "尽量多安排", only: "每顿晚餐" },
    priority: "“每顿晚餐”是硬性要求，其他偏好将尽量满足。",
    conflict: "不同菜系都设为了“每顿晚餐”。请只保留一种或更改频率。",
    pantry: "同时购买基础食材",
    pantryHint: "将油、盐、香料等计入购物清单和预算，扣除下方勾选的已有食材。",
    unavailable: "找不到适合所有人的晚餐。请检查必选菜系、排除的食材和厨具。",
  },
};

export function dinnerText(lang: string): DinnerText {
  return messages[lang] ?? messages.en;
}

export function dinnerStyle(lang: string, style: string) {
  const values = dinnerText(lang).styles;
  return Object.hasOwn(values, style) ? values[style as DinnerPref["style"]] : "";
}

export function dinnerFrequency(lang: string, frequency: string) {
  const values = dinnerText(lang).frequencies;
  return Object.hasOwn(values, frequency) ? values[frequency as DinnerPref["frequency"]] : "";
}
