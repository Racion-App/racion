import type { DinnerPref } from "../lib/types";

type DinnerText = {
  title: string;
  dinners: string;
  family: string;
  individual: string;
  soft: string;
  combined: string;
  catalog: string;
  apply: string;
  hint: string;
  frequency: string;
  any: string;
  styles: Record<DinnerPref["style"], string>;
  frequencies: Record<DinnerPref["frequency"], string>;
  priority: string;
  pantry: string;
  pantryHint: string;
  unavailable: string;
};

const messages: Record<string, DinnerText> = {
  ru: {
    title: "Какие кухни нравятся?", dinners: "Кухня на ужин",
    family: "Для всей семьи", individual: "Для каждого", catalog: "Рецепты по кухням", apply: "Заменить выбор для семьи",
    hint: "Выбери одну или несколько кухонь. Подойдёт любая из них, в том числе блюда в её стиле.",
    combined: "Считаем ужины по всем выбранным кухням вместе. Для остальных приёмов учтём пожелания по возможности.",
    soft: "Без ужинов учтём пожелания по возможности, без строгого выбора и частоты.",
    frequency: "Как часто на ужин", any: "Без пожеланий",
    styles: {
      home: "Домашняя", europe: "Европейская", asia: "Азиатская", georgia: "Грузинская", fast_food: "Фастфуд",
      japan: "Японская", china: "Китайская", italy: "Итальянская", france: "Французская", korea: "Корейская", thailand: "Тайская",
      india: "Индийская", mexico: "Мексиканская", russia: "Русская", germany: "Немецкая", greece: "Греческая", usa: "Американская",
    },
    frequencies: { once: "Один раз", twice: "Два раза", often: "Почаще", only: "Каждый ужин" },
    priority: "Если несколько человек выбрали «Каждый ужин», блюдо должно подойти всем. Если подходящих блюд мало, они могут повторяться.",
    pantry: "Купить и базовые продукты",
    pantryHint: "Добавим в список и бюджет масло, соль, специи и другие запасы. Вычтем то, что отметишь ниже.",
    unavailable: "Не получается подобрать общий ужин. Проверьте строгий выбор кухни, исключения и технику.",
  },
  en: {
    title: "Which cuisines do you like?", dinners: "Dinner preferences",
    family: "Whole family", individual: "Per person", catalog: "Recipes by cuisine", apply: "Replace family choices",
    hint: "Pick one or more. Any of them will do, including dishes inspired by that cuisine.",
    combined: "The frequency covers all selected cuisines together. We’ll consider them for other meals when possible.",
    soft: "Without dinners, these are preferences only. No frequency or strict rules apply.",
    frequency: "How often for dinner", any: "No preference",
    styles: {
      home: "Home cooking", europe: "European", asia: "Asian", georgia: "Georgian", fast_food: "Fast food",
      japan: "Japanese", china: "Chinese", italy: "Italian", france: "French", korea: "Korean", thailand: "Thai",
      india: "Indian", mexico: "Mexican", russia: "Russian", germany: "German", greece: "Greek", usa: "American",
    },
    frequencies: { once: "Once", twice: "Twice", often: "As often as possible", only: "Every dinner" },
    priority: "If several people choose “Every dinner”, each dinner must suit them all. Dishes may repeat if there are few options.",
    pantry: "Buy pantry staples too",
    pantryHint: "Include oil, salt, spices and other staples in the list and budget. We’ll deduct what you mark below.",
    unavailable: "We couldn’t find a shared dinner. Check required cuisines, exclusions and equipment.",
  },
  uk: {
    title: "Які кухні подобаються?", dinners: "Кухня на вечерю",
    family: "Для всієї родини", individual: "Для кожного", catalog: "Рецепти за кухнями", apply: "Замінити вибір родини",
    hint: "Вибери одну чи кілька кухонь. Підійде будь-яка з них, зокрема страви в її стилі.",
    combined: "Рахуємо вечері для всіх вибраних кухонь разом. Інші прийоми їжі врахуємо за можливості.",
    soft: "Без вечерь врахуємо побажання за можливості, без суворих вимог і частоти.",
    frequency: "Як часто на вечерю", any: "Без побажань",
    styles: {
      home: "Домашня", europe: "Європейська", asia: "Азійська", georgia: "Грузинська", fast_food: "Фастфуд",
      japan: "Японська", china: "Китайська", italy: "Італійська", france: "Французька", korea: "Корейська", thailand: "Тайська",
      india: "Індійська", mexico: "Мексиканська", russia: "Російська", germany: "Німецька", greece: "Грецька", usa: "Американська",
    },
    frequencies: { once: "Один раз", twice: "Двічі", often: "Якомога частіше", only: "Кожна вечеря" },
    priority: "Якщо кілька людей обрали «Кожна вечеря», страва має підходити всім. Якщо страв на вибір мало, вони можуть повторюватися.",
    pantry: "Купити й базові продукти",
    pantryHint: "Додамо до списку й бюджету олію, сіль, спеції та інші запаси. Віднімемо те, що позначиш нижче.",
    unavailable: "Не вдається підібрати спільну вечерю. Перевір обов’язкову кухню, виключення й техніку.",
  },
  kk: {
    title: "Қай елдің тағамдары ұнайды?", dinners: "Кешкі асқа арналған асүй",
    family: "Бүкіл отбасына", individual: "Әр адамға", catalog: "Асүй бойынша рецепттер", apply: "Отбасы таңдауын өзгерту",
    hint: "Бір не бірнеше асүйді таңдаңыз. Кез келгені, соның ішінде сол үлгідегі тағамдар да жарайды.",
    combined: "Жиілік барлық таңдалған асүйге ортақ. Өзге асқа да мүмкіндігінше ескереміз.",
    soft: "Кешкі ас болмаса, жиілік пен қатаң талап қоймай, талғамды мүмкіндігінше ескереміз.",
    frequency: "Кешкі асқа қаншалықты жиі", any: "Талғам жоқ",
    styles: {
      home: "Үй тағамдары", europe: "Еуропа", asia: "Азия", georgia: "Грузия", fast_food: "Фастфуд",
      japan: "Жапон", china: "Қытай", italy: "Итальян", france: "Француз", korea: "Корей", thailand: "Тай",
      india: "Үнді", mexico: "Мексика", russia: "Орыс", germany: "Неміс", greece: "Грек", usa: "Америка",
    },
    frequencies: { once: "Бір рет", twice: "Екі рет", often: "Мүмкіндігінше жиі", only: "Әр кешкі асқа" },
    priority: "Бірнеше адам әр кешкі асқа міндетті талап қойса, тағам олардың бәріне сай келуі керек. Сәйкес тағам аз болса, кейбірі қайталануы мүмкін.",
    pantry: "Негізгі азықты да сатып алу",
    pantryHint: "Май, тұз, дәмдеуіштер мен басқа азықты тізімге және бюджетке қосамыз. Төменде белгілеген қорды шегереміз.",
    unavailable: "Ортақ кешкі ас табылмады. Міндетті асүйді, шектеулерді және асүй техникасын тексеріңіз.",
  },
  de: {
    title: "Welche Küchen magst du?", dinners: "Abendessen nach Geschmack",
    family: "Für alle", individual: "Pro Person", catalog: "Rezepte nach Küche", apply: "Familienauswahl ersetzen",
    hint: "Wähle eine oder mehrere Küchen. Jede passt, auch Gerichte in ihrem Stil.",
    combined: "Die Häufigkeit gilt für alle gewählten Küchen zusammen. Für andere Mahlzeiten berücksichtigen wir sie nach Möglichkeit.",
    soft: "Ohne Abendessen gelten die Küchen als Wunsch, ohne feste Häufigkeit oder Pflicht.",
    frequency: "Wie oft zum Abendessen", any: "Kein Wunsch",
    styles: {
      home: "Hausmannskost", europe: "Europäisch", asia: "Asiatisch", georgia: "Georgisch", fast_food: "Fast Food",
      japan: "Japanisch", china: "Chinesisch", italy: "Italienisch", france: "Französisch", korea: "Koreanisch", thailand: "Thailändisch",
      india: "Indisch", mexico: "Mexikanisch", russia: "Russisch", germany: "Deutsch", greece: "Griechisch", usa: "Amerikanisch",
    },
    frequencies: { once: "Einmal", twice: "Zweimal", often: "So oft wie möglich", only: "Jeden Abend" },
    priority: "Wenn mehrere Personen jeden Abend eine bestimmte Küche möchten, muss das Gericht allen passen. Bei wenig Auswahl können sich Gerichte wiederholen.",
    pantry: "Grundvorräte mitkaufen",
    pantryHint: "Öl, Salz, Gewürze und andere Vorräte zählen zur Einkaufsliste und zum Budget. Was du unten markierst, ziehen wir ab.",
    unavailable: "Kein gemeinsames Abendessen gefunden. Prüfe feste Küchenwünsche, ausgeschlossene Zutaten und Küchengeräte.",
  },
  es: {
    title: "¿Qué cocinas te gustan?", dinners: "Preferencias para la cena",
    family: "Toda la familia", individual: "Por persona", catalog: "Recetas por cocina", apply: "Reemplazar la selección familiar",
    hint: "Elige una o varias. Vale cualquiera, incluidos los platos inspirados en ella.",
    combined: "La frecuencia se aplica al conjunto de cocinas. En otras comidas las tendremos en cuenta cuando sea posible.",
    soft: "Sin cenas, son preferencias sin frecuencia ni requisitos estrictos.",
    frequency: "Frecuencia en las cenas", any: "Sin preferencia",
    styles: {
      home: "Casera", europe: "Europea", asia: "Asiática", georgia: "Georgiana", fast_food: "Comida rápida",
      japan: "Japonesa", china: "China", italy: "Italiana", france: "Francesa", korea: "Coreana", thailand: "Tailandesa",
      india: "India", mexico: "Mexicana", russia: "Rusa", germany: "Alemana", greece: "Griega", usa: "Estadounidense",
    },
    frequencies: { once: "Una vez", twice: "Dos veces", often: "Siempre que se pueda", only: "Cada cena" },
    priority: "Si varias personas eligen «Cada cena», cada plato debe encajar con todas sus preferencias obligatorias. Si hay pocas opciones, algunos platos pueden repetirse.",
    pantry: "Comprar también los básicos",
    pantryHint: "Sumaremos aceite, sal, especias y otros básicos a la lista y al presupuesto. Descontaremos lo que marques abajo.",
    unavailable: "No encontramos una cena común. Revisa las cocinas obligatorias, las exclusiones y los utensilios.",
  },
  fr: {
    title: "Quelles cuisines aimez-vous ?", dinners: "Préférences pour le dîner",
    family: "Toute la famille", individual: "Par personne", catalog: "Recettes par cuisine", apply: "Remplacer le choix familial",
    hint: "Choisissez une ou plusieurs cuisines. Toutes conviennent, y compris les plats qui s’en inspirent.",
    combined: "La fréquence vaut pour toutes les cuisines choisies ensemble. Pour les autres repas, nous en tenons compte si possible.",
    soft: "Sans dîner, ce sont des préférences sans fréquence ni obligation.",
    frequency: "Fréquence au dîner", any: "Sans préférence",
    styles: {
      home: "Familiale", europe: "Européenne", asia: "Asiatique", georgia: "Géorgienne", fast_food: "Restauration rapide",
      japan: "Japonaise", china: "Chinoise", italy: "Italienne", france: "Française", korea: "Coréenne", thailand: "Thaïlandaise",
      india: "Indienne", mexico: "Mexicaine", russia: "Russe", germany: "Allemande", greece: "Grecque", usa: "Américaine",
    },
    frequencies: { once: "Une fois", twice: "Deux fois", often: "Le plus souvent possible", only: "Chaque soir" },
    priority: "Si plusieurs personnes imposent un choix pour chaque dîner, le plat doit convenir à toutes. Si le choix est limité, certains plats peuvent revenir plusieurs fois.",
    pantry: "Acheter aussi les produits de base",
    pantryHint: "Huile, sel, épices et autres produits de base entrent dans la liste et le budget. Nous déduirons ce que vous cochez ci-dessous.",
    unavailable: "Aucun dîner commun trouvé. Vérifiez les cuisines imposées, les exclusions et les équipements.",
  },
  it: {
    title: "Quali cucine ti piacciono?", dinners: "Preferenze per la cena",
    family: "Tutta la famiglia", individual: "Per persona", catalog: "Ricette per cucina", apply: "Sostituisci la scelta familiare",
    hint: "Scegli una o più cucine. Va bene una qualsiasi, compresi i piatti che ne traggono ispirazione.",
    combined: "La frequenza vale per tutte le cucine scelte insieme. Per gli altri pasti ne terremo conto se possibile.",
    soft: "Senza cene, le preferenze non hanno frequenza né vincoli.",
    frequency: "Frequenza a cena", any: "Nessuna preferenza",
    styles: {
      home: "Casalinga", europe: "Europea", asia: "Asiatica", georgia: "Georgiana", fast_food: "Fast food",
      japan: "Giapponese", china: "Cinese", italy: "Italiana", france: "Francese", korea: "Coreana", thailand: "Thailandese",
      india: "Indiana", mexico: "Messicana", russia: "Russa", germany: "Tedesca", greece: "Greca", usa: "Americana",
    },
    frequencies: { once: "Una volta", twice: "Due volte", often: "Il più spesso possibile", only: "Ogni cena" },
    priority: "Se più persone scelgono «Ogni cena», il piatto deve andare bene per tutte. Se la scelta è limitata, alcuni piatti possono ripetersi.",
    pantry: "Comprare anche i prodotti di base",
    pantryHint: "Aggiungeremo olio, sale, spezie e altri prodotti alla lista e al budget. Sottrarremo ciò che indichi sotto.",
    unavailable: "Non troviamo una cena per tutti. Controlla la cucina obbligatoria, le esclusioni e l’attrezzatura.",
  },
  pl: {
    title: "Jakie kuchnie lubisz?", dinners: "Preferencje na kolację",
    family: "Dla całej rodziny", individual: "Dla każdej osoby", catalog: "Przepisy według kuchni", apply: "Zastąp wybór rodziny",
    hint: "Wybierz jedną lub kilka kuchni. Pasuje każda z nich, także dania nią inspirowane.",
    combined: "Częstotliwość dotyczy wszystkich wybranych kuchni łącznie. Przy innych posiłkach uwzględnimy je w miarę możliwości.",
    soft: "Bez kolacji są to preferencje bez ustalonej częstotliwości i wymagań.",
    frequency: "Jak często na kolację", any: "Bez preferencji",
    styles: {
      home: "Domowa", europe: "Europejska", asia: "Azjatycka", georgia: "Gruzińska", fast_food: "Fast food",
      japan: "Japońska", china: "Chińska", italy: "Włoska", france: "Francuska", korea: "Koreańska", thailand: "Tajska",
      india: "Indyjska", mexico: "Meksykańska", russia: "Rosyjska", germany: "Niemiecka", greece: "Grecka", usa: "Amerykańska",
    },
    frequencies: { once: "Raz", twice: "Dwa razy", often: "Jak najczęściej", only: "Każda kolacja" },
    priority: "Jeśli kilka osób ma wymagania dotyczące każdej kolacji, danie musi pasować do wszystkich. Przy małym wyborze dania mogą się powtarzać.",
    pantry: "Kup też podstawowe produkty",
    pantryHint: "Dodamy olej, sól, przyprawy i inne produkty do listy i budżetu. Odejmujemy to, co zaznaczysz poniżej.",
    unavailable: "Nie udało się dobrać wspólnej kolacji. Sprawdź wymagane kuchnie, wykluczenia i sprzęt.",
  },
  pt: {
    title: "De que cozinhas gosta?", dinners: "Preferências para o jantar",
    family: "Toda a família", individual: "Por pessoa", catalog: "Receitas por cozinha", apply: "Substituir a escolha da família",
    hint: "Escolha uma ou várias cozinhas. Qualquer uma serve, incluindo pratos inspirados nela.",
    combined: "A frequência vale para todas as cozinhas selecionadas em conjunto. Nas outras refeições, tentaremos incluí-las.",
    soft: "Sem jantares, as preferências não têm frequência nem regras rígidas.",
    frequency: "Frequência ao jantar", any: "Sem preferência",
    styles: {
      home: "Caseira", europe: "Europeia", asia: "Asiática", georgia: "Georgiana", fast_food: "Fast food",
      japan: "Japonesa", china: "Chinesa", italy: "Italiana", france: "Francesa", korea: "Coreana", thailand: "Tailandesa",
      india: "Indiana", mexico: "Mexicana", russia: "Russa", germany: "Alemã", greece: "Grega", usa: "Americana",
    },
    frequencies: { once: "Uma vez", twice: "Duas vezes", often: "Sempre que possível", only: "Todo jantar" },
    priority: "Se várias pessoas fizerem escolhas obrigatórias para todos os jantares, o prato tem de servir a todas. Se houver poucas opções, alguns pratos podem repetir-se.",
    pantry: "Comprar também os itens básicos",
    pantryHint: "Incluiremos óleo, sal, temperos e outros itens na lista e no orçamento. Vamos descontar o que você marcar abaixo.",
    unavailable: "Não encontramos um jantar para todos. Verifique a cozinha obrigatória, as exclusões e os utensílios.",
  },
  tr: {
    title: "Hangi mutfakları seversin?", dinners: "Akşam yemeği tercihleri",
    family: "Tüm aile", individual: "Kişiye özel", catalog: "Mutfağa göre tarifler", apply: "Aile seçimini değiştir",
    hint: "Bir veya daha fazla mutfak seç. Seçtiklerinden herhangi biri ve o mutfaktan esinlenen yemekler uygundur.",
    combined: "Sıklık tüm seçimler için ortaktır. Diğer öğünlerde de mümkünse tercihlerini dikkate alırız.",
    soft: "Akşam yemeği yoksa sıklık ve zorunluluk olmadan tercihlerini dikkate alırız.",
    frequency: "Akşam yemeğinde ne sıklıkta", any: "Tercih yok",
    styles: {
      home: "Ev yemekleri", europe: "Avrupa", asia: "Asya", georgia: "Gürcü", fast_food: "Fast food",
      japan: "Japon", china: "Çin", italy: "İtalyan", france: "Fransız", korea: "Kore", thailand: "Tay",
      india: "Hint", mexico: "Meksika", russia: "Rus", germany: "Alman", greece: "Yunan", usa: "Amerikan",
    },
    frequencies: { once: "Bir kez", twice: "İki kez", often: "Mümkün olduğunca sık", only: "Her akşam" },
    priority: "Birden fazla kişi her akşam için şart koyarsa yemek hepsine uygun olmalı. Seçenek azsa yemekler tekrarlanabilir.",
    pantry: "Temel gıdaları da satın al",
    pantryHint: "Yağ, tuz, baharat ve diğer temel ürünleri listeye ve bütçeye ekleriz. Aşağıda işaretlediklerinizi düşeriz.",
    unavailable: "Herkese uygun akşam yemeği bulunamadı. Zorunlu mutfağı, hariç tutulanları ve mutfak aletlerini kontrol edin.",
  },
  nl: {
    title: "Welke keukens vind je lekker?", dinners: "Voorkeuren voor het avondeten",
    family: "Hele gezin", individual: "Per persoon", catalog: "Recepten per keuken", apply: "Gezinskeuze vervangen",
    hint: "Kies een of meer keukens. Elke keuze telt, ook gerechten die erop geïnspireerd zijn.",
    combined: "De frequentie geldt voor alle keuzes samen. Bij andere maaltijden houden we er waar mogelijk rekening mee.",
    soft: "Zonder avondeten zijn dit voorkeuren zonder vaste frequentie of verplichting.",
    frequency: "Hoe vaak bij het avondeten", any: "Geen voorkeur",
    styles: {
      home: "Huiselijk", europe: "Europees", asia: "Aziatisch", georgia: "Georgisch", fast_food: "Fastfood",
      japan: "Japans", china: "Chinees", italy: "Italiaans", france: "Frans", korea: "Koreaans", thailand: "Thais",
      india: "Indiaas", mexico: "Mexicaans", russia: "Russisch", germany: "Duits", greece: "Grieks", usa: "Amerikaans",
    },
    frequencies: { once: "Eén keer", twice: "Twee keer", often: "Zo vaak mogelijk", only: "Elke avond" },
    priority: "Als meerdere mensen voor elke avond een eis stellen, moet het gerecht voor iedereen passen. Bij weinig keuze kunnen gerechten vaker terugkomen.",
    pantry: "Ook basisproducten kopen",
    pantryHint: "Olie, zout, kruiden en andere basisproducten tellen mee voor de lijst en het budget. We trekken af wat je hieronder aanvinkt.",
    unavailable: "Geen gezamenlijk avondeten gevonden. Controleer verplichte keukens, uitgesloten ingrediënten en apparatuur.",
  },
  cs: {
    title: "Jaké kuchyně máte rádi?", dinners: "Přání k večeři",
    family: "Celá rodina", individual: "Každý zvlášť", catalog: "Recepty podle kuchyně", apply: "Nahradit výběr rodiny",
    hint: "Vyberte jednu nebo více kuchyní. Hodí se kterákoli z nich i jídla v jejím stylu.",
    combined: "Četnost platí pro všechny vybrané kuchyně dohromady. U dalších jídel je zohledníme podle možností.",
    soft: "Bez večeří jde o přání bez pevné četnosti či povinných pravidel.",
    frequency: "Jak často k večeři", any: "Bez preference",
    styles: {
      home: "Domácí", europe: "Evropská", asia: "Asijská", georgia: "Gruzínská", fast_food: "Fast food",
      japan: "Japonská", china: "Čínská", italy: "Italská", france: "Francouzská", korea: "Korejská", thailand: "Thajská",
      india: "Indická", mexico: "Mexická", russia: "Ruská", germany: "Německá", greece: "Řecká", usa: "Americká",
    },
    frequencies: { once: "Jednou", twice: "Dvakrát", often: "Co nejčastěji", only: "Každá večeře" },
    priority: "Pokud má více lidí požadavky na každou večeři, musí jídlo vyhovovat všem. Při malém výběru se jídla mohou opakovat.",
    pantry: "Koupit i základní potraviny",
    pantryHint: "Na seznam a do rozpočtu přidáme olej, sůl, koření a další zásoby. Odečteme, co označíte níže.",
    unavailable: "Společnou večeři se nepodařilo vybrat. Zkontrolujte povinnou kuchyni, vyloučené potraviny a vybavení.",
  },
  ja: {
    title: "好きな料理のジャンルは？", dinners: "夕食の好み",
    family: "家族全員", individual: "一人ずつ", catalog: "ジャンル別レシピ", apply: "家族の選択を置き換える",
    hint: "複数選べます。選んだいずれかのジャンルや、そのスタイルを取り入れた料理が対象です。",
    combined: "頻度は選んだジャンル全体で数えます。ほかの食事でも可能な範囲で考慮します。",
    soft: "夕食がない場合、頻度や必須条件なしで希望を考慮します。",
    frequency: "夕食の頻度", any: "こだわりなし",
    styles: {
      home: "家庭料理", europe: "ヨーロッパ料理", asia: "アジア料理", georgia: "ジョージア料理", fast_food: "ファストフード",
      japan: "日本料理", china: "中華料理", italy: "イタリア料理", france: "フランス料理", korea: "韓国料理", thailand: "タイ料理",
      india: "インド料理", mexico: "メキシコ料理", russia: "ロシア料理", germany: "ドイツ料理", greece: "ギリシャ料理", usa: "アメリカ料理",
    },
    frequencies: { once: "週1回", twice: "週2回", often: "できるだけ多く", only: "毎晩" },
    priority: "複数の人が「毎晩」を指定した場合は、全員の条件に合う料理を選びます。候補が少ないと、同じ料理が何度か出ることがあります。",
    pantry: "基本の調味料も購入する",
    pantryHint: "油、塩、香辛料などを買い物リストと予算に含めます。下で選んだ在庫は差し引きます。",
    unavailable: "全員に合う夕食が見つかりません。必須の料理、除外食材、調理器具を確認してください。",
  },
  zh: {
    title: "喜欢哪些菜系？", dinners: "晚餐偏好",
    family: "全家一起", individual: "分别选择", catalog: "按菜系找食谱", apply: "替换全家的选择",
    hint: "可多选。任一所选菜系都可以，也包括相应风味的菜品。",
    combined: "所有选中菜系统一计算频率。其他餐次也会尽量考虑。",
    soft: "没有晚餐时，仅尽量满足喜好，不设频率或硬性要求。",
    frequency: "晚餐频率", any: "不限",
    styles: {
      home: "家常菜", europe: "欧洲菜", asia: "亚洲菜", georgia: "格鲁吉亚菜", fast_food: "快餐",
      japan: "日本菜", china: "中国菜", italy: "意大利菜", france: "法国菜", korea: "韩国菜", thailand: "泰国菜",
      india: "印度菜", mexico: "墨西哥菜", russia: "俄罗斯菜", germany: "德国菜", greece: "希腊菜", usa: "美国菜",
    },
    frequencies: { once: "一次", twice: "两次", often: "尽量多安排", only: "每顿晚餐" },
    priority: "如果多人选择每顿晚餐都要满足偏好，每道晚餐都要符合他们各自的要求。可选菜品较少时，可能会有重复。",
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
