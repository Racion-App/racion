package planner

import (
	"strings"
	"unicode"
)

// CuisineIDs задаёт порядок в ответе и позиции битов dinnerMask.
// Первые пять позиций совпадают с метками в dinner_labels.go.
func CuisineIDs() []string {
	return []string{
		"home", "europe", "asia", "georgia", "fast_food",
		"japan", "china", "italy", "france", "korea", "thailand",
		"india", "mexico", "russia", "germany", "greece", "usa",
	}
}

const (
	cuisineJapan dinnerMask = 1 << (5 + iota)
	cuisineChina
	cuisineItaly
	cuisineFrance
	cuisineKorea
	cuisineThailand
	cuisineIndia
	cuisineMexico
	cuisineRussia
	cuisineGermany
	cuisineGreece
	cuisineUSA
)

var cuisineAliases = map[string]dinnerMask{
	"asian": dinnerAsia, "european": dinnerEurope, "georgian": dinnerGeorgia,
	"japanese": cuisineJapan, "chinese": cuisineChina, "italian": cuisineItaly,
	"french": cuisineFrance, "korean": cuisineKorea, "thai": cuisineThailand,
	"indian": cuisineIndia, "mexican": cuisineMexico, "russian": cuisineRussia,
	"german": cuisineGermany, "greek": cuisineGreece, "american": cuisineUSA,
}

// RecipeCuisines возвращает метки каталога в порядке CuisineIDs. Результат
// может принадлежать кешу каталога, изменять срез нельзя. Допуск в меню,
// приём пищи и доступность гарнира проверяет сам планировщик.
func RecipeCuisines(r Recipe) []string {
	if r.Own || r.Hidden {
		return nil
	}
	if r.cuisines != nil {
		return r.cuisines
	}
	// Редакторская разметка важнее догадки по названию. Например,
	// «Мясо по-французски» относится к домашним блюдам.
	m := dinnerLabels(r.ID) | reviewedCuisines(r.ID)
	const europe = cuisineItaly | cuisineFrance | cuisineGermany | cuisineGreece
	const asia = cuisineJapan | cuisineChina | cuisineKorea | cuisineThailand | cuisineIndia
	const countries = europe | asia | cuisineMexico | cuisineRussia | cuisineUSA | dinnerGeorgia
	if m == 0 {
		m = inferCuisines(r)
	} else if m&countries == 0 {
		// Если у проверенного блюда указан лишь регион, его можно
		// уточнить до страны, не меняя уже выбранный регион и формат.
		guess := inferCuisines(r)
		if m&dinnerEurope != 0 {
			m |= guess & europe
		}
		if m&dinnerAsia != 0 {
			m |= guess & asia
		}
		if m&dinnerHome != 0 {
			m |= guess & cuisineRussia
		}
		if m == dinnerFastFood {
			m |= guess & countries
		}
	}
	for _, tag := range r.Tags {
		tag = strings.TrimPrefix(strings.TrimPrefix(tag, "cuisine:"), "cuisine_")
		m |= dinnerBit(tag) | cuisineAliases[tag]
	}
	if m&europe != 0 {
		m |= dinnerEurope
	}
	if m&asia != 0 {
		m |= dinnerAsia
	}
	return m.styles()
}

func inferCuisines(r Recipe) dinnerMask {
	// Сопоставляем целые слова и фразы. «Корейка» не относится к корейской
	// кухне, греческий йогурт в составе не делает блюдо греческим.
	words := strings.FieldsFunc(strings.ToLower(r.Title), func(ch rune) bool { return !unicode.IsLetter(ch) })
	title := " " + strings.ReplaceAll(strings.Join(words, " "), "ё", "е") + " "
	named := func(phrases ...string) bool {
		for _, phrase := range phrases {
			if strings.Contains(title, " "+phrase+" ") {
				return true
			}
		}
		return false
	}
	has := func(ids ...string) bool {
		for _, id := range ids {
			for _, ing := range r.Ingredients {
				if ing.IngredientID == id && ing.Amount > 0 {
					return true
				}
			}
		}
		return false
	}
	var m dinnerMask
	if named("по грузински", "по аджарски", "по мегрельски", "по имеретински", "хачапури", "хинкали",
		"чахохбили", "чашушули", "лобио", "лобиани", "харчо", "пхали", "сациви", "шкмерули", "чкмерули",
		"аджапсандали", "чурчхела", "сацебели", "оджахури", "бадриджани", "в грузинском стиле") {
		m |= dinnerGeorgia
	}
	if named("по японски", "в японском стиле", "рамен", "рамэн", "гедза", "онигири", "окономияки", "темпура", "кацу", "кацудон",
		"такояки", "нигири", "мисо суп", "мисо глазури", "терияки", "удон", "соба", "японский омлет") ||
		named("суши") && !named("к суши", "для суши") ||
		named("роллы", "маки") && has("seaweed_nori") && has("rice_round") && has("rice_vinegar") {
		m |= cuisineJapan
	}
	if named("по китайски", "на китайский манер", "в китайском стиле", "кунг пао", "гунбао", "гун бао", "мапо тофу",
		"цзяоцзы", "баоцзы", "димсам", "дим сам", "вонтоны", "конджи", "утка по пекински", "по сычуаньски") {
		m |= cuisineChina
	}
	switch {
	case named("морковь по корейски", "морковью по корейски", "морковка по корейски", "корейская морковь"):
		m |= dinnerHome
	case named("по корейски", "в корейском стиле", "кимчи", "бибимбап", "пибимпап", "чапче", "пулькоги", "булгоги", "кимпаб", "токпокки"):
		m |= cuisineKorea
	}
	if named("по тайски", "в тайском стиле", "пад тай", "падтай", "том ям", "том кха", "тайский салат", "тайское карри") ||
		named("карри") && has("curry_paste") && has("coconut_milk") && has("lime", "fish_sauce") {
		m |= cuisineThailand
	}
	if named("по индийски", "в индийском стиле", "бирьяни", "бириани", "тандури", "тикка масала", "дал из маша", "дал из чечевицы",
		"чана масала", "палак панир", "индийское карри", "масала чай", "чай масала") ||
		named("карри") && has("chickpeas", "chickpeas_can", "lentils") && has("ginger") && has("curry", "garam_masala") ||
		named("чатни из манго") && has("mango") && has("cumin") && has("ginger") {
		m |= cuisineIndia
	}
	if named("по азиатски", "в азиатском стиле", "стир фрай", "стирфрай", "вок", "лагман", "плов", "фо бо",
		"спринг роллы", "сатай", "по вьетнамски", "по узбекски") ||
		named("карри") && has("coconut_milk", "rice_basmati", "ginger", "turmeric") ||
		!named("поке") && has("soy_sauce") && has("ginger", "sesame_oil", "oyster_sauce") &&
			(has("rice_noodles", "egg_noodles", "buckwheat_noodles", "udon", "tofu") ||
				has("rice", "rice_basmati") && has("sesame", "green_onion", "oyster_sauce")) {
		m |= dinnerAsia
	}
	if named("по итальянски", "в итальянском стиле", "по милански", "по сицилийски", "ризотто", "карбонара", "болоньезе", "лазанья",
		"каннеллони", "ньокки", "минестроне", "равиоли", "фриттата", "фокачча", "тирамису", "панна котта",
		"паннакотта", "брускетта", "брускетты", "карпаччо", "кальцоне", "пицца маргарита") ||
		named("капрезе") && !named("по русски") ||
		named("паста", "спагетти", "фетучини", "пенне", "тальятелле") && has("pasta", "spaghetti") &&
			has("parmesan", "pesto", "basil", "white_wine", "olive_oil", "tomatoes_can", "cream_20") && !has("soy_sauce") {
		m |= cuisineItaly
	}
	if named("рататуй", "киш", "гратен", "нисуаз", "круассан", "круассаны", "буйабес", "фрикассе", "во французском стиле",
		"французский луковый суп", "французские тосты", "по бургундски", "крок месье", "крок мадам") ||
		named("крем брюле") && !named("мороженое") {
		m |= cuisineFrance
	}
	if named("по немецки", "по баварски", "немецкий", "немецкая", "брецель", "брецели", "штоллен", "шпецле", "фламмкухен",
		"братвурст", "айсбайн", "кенигсбергские клопсы", "шварцвальдский торт") {
		m |= cuisineGermany
	}
	if named("по гречески", "греческий салат", "греческий боул", "греческая мусака", "гирос", "сувлаки", "спанакопита") ||
		named("салат") && has("cheese_feta") && has("olives") && has("cucumber") && has("tomato", "cherry_tomatoes") {
		m |= cuisineGreece
	}
	if named("по европейски", "гаспачо", "паэлья", "по испански", "драники", "штрудель", "борщ", "по венски",
		"финский суп", "венский шницель", "венгерский гуляш") {
		m |= dinnerEurope
	}
	if named("по мексикански", "тако", "такос", "буррито", "бурито", "фахитас", "кесадилья", "кесадильи",
		"энчилада", "энчиладас", "начос", "гуакамоле", "мексиканский боул") && !named("для тако") {
		m |= cuisineMexico
	}
	if named("по американски", "по нью йоркски", "нью йоркский чизкейк", "панкейки", "брауни", "чизбургер",
		"гамбургер", "хот дог", "корн дог", "крылышки баффало", "крылья баффало", "мак энд чиз") ||
		named("бургер", "бургеры") && has("burger_buns") && has("ground_beef", "cheese_cheddar") {
		m |= cuisineUSA
	}
	if named("бургер", "бургеры", "гамбургер", "чизбургер", "шаурма", "шаверма", "наггетсы", "хот дог", "корн дог",
		"картофель фри", "картошка фри", "пицца", "кальцоне", "сэндвич", "сэндвичи", "кесадилья", "буррито",
		"тако", "начос") && !named("боул", "салат", "для тако") {
		m |= dinnerFastFood
	}
	if named("по русски", "бефстроганов", "по строгановски", "пельмени", "пельменей", "оливье", "уха", "щи",
		"окрошка", "винегрет", "солянка", "рассольник", "кулебяка", "курник", "макароны по флотски",
		"селедка под шубой", "сельдь под шубой", "гречка по купечески") {
		m |= cuisineRussia | dinnerHome
	}
	if m == 0 && (named("вареники", "сырники", "блины", "блинчики", "оладьи", "голубцы", "тефтели", "зразы",
		"свекольник", "творожная запеканка", "запеканка творожная", "гречневая каша", "пшенная каша",
		"манная каша", "рисовая каша", "овсяная каша", "мясо по французски", "суп с фрикадельками",
		"котлеты с картофельным пюре", "суп с пельменями", "тушеная капуста", "тушеный картофель",
		"пышки на кефире", "манник", "шарлотка с яблоками", "печеные яблоки с творогом", "печеное яблоко с творогом",
		"гречка с молоком", "гречка с яйцом", "геркулесовая каша", "овсянка на воде", "овсянка на молоке",
		"молочный суп с вермишелью", "гречневый суп", "гороховый суп", "грибной суп с перловкой",
		"куриный бульон с яйцом", "куриный суп с рисом", "куриный суп с сердечками", "суп с тефтелями",
		"куриная печень в сметане", "куриные сердечки в сметане", "минтай в кляре", "похлебка с картофелем") ||
		named("котлеты", "отбивные", "в подливе") && named("с картофельным пюре", "с гречкой") ||
		named("гречка", "с гречкой") && has("buckwheat") && has("chicken_breast", "chicken_thigh", "mushrooms", "turkey_fillet", "beef_stew")) {
		m |= dinnerHome
	}
	return m
}
