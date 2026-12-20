package http

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"sort"
	"strconv"
	"strings"
	"unicode"

	"racion/internal/planner"
	"racion/internal/service"
)

//go:embed kitchen_guides.json
var kitchenGuideData []byte

//go:embed kitchen_lessons.json
var kitchenLessons []byte

type kitchenNote struct {
	Slug, Kind, Ingredient, Name, Title, Short, Intro, Tip string
	Steps                                                  []string
	Recipe, Focus                                          string
	Lesson                                                 bool
	Question, Answer, ExampleTitle, Example                string
}

type kitchenGroup struct {
	ID, Title, Tab string
	Entries        []kitchenEntry
}

var kitchenCategories = []kitchenGroup{
	{ID: "grains", Title: "Сколько варить крупу", Tab: "Время варки"},
	{ID: "weight", Title: "Как отмерить без весов", Tab: "Меры"},
	{ID: "swap", Title: "Чем заменить продукт", Tab: "Замены"},
	{ID: "vegetables", Title: "Овощи и грибы", Tab: "Овощи"},
	{ID: "staples", Title: "Каши, паста и бобовые", Tab: "Гарниры"},
	{ID: "fruit", Title: "Фрукты, ягоды и орехи", Tab: "Фрукты"},
	{ID: "baking", Title: "Выпечка и десерты", Tab: "Выпечка"},
	{ID: "dairy", Title: "Молочные продукты и сыры", Tab: "Сыры и молоко"},
	{ID: "protein", Title: "Мясо, рыба и другие основные блюда", Tab: "Основные блюда"},
	{ID: "seasoning", Title: "Зелень, специи и заправки", Tab: "Приправы"},
	{ID: "equipment", Title: "Кухонная техника и инвентарь", Tab: "Техника"},
	{ID: "breakfast", Title: "Каши и завтраки", Tab: "Завтраки"},
	{ID: "veg-dishes", Title: "Овощные блюда и гарниры", Tab: "Блюда из овощей"},
	{ID: "grains-dishes", Title: "Паста, рис и бобовые", Tab: "Паста и рис"},
	{ID: "soups", Title: "Супы и бульоны", Tab: "Супы"},
	{ID: "salads", Title: "Салаты и нарезка", Tab: "Салаты"},
	{ID: "dough", Title: "Тесто, хлеб и пироги", Tab: "Тесто и хлеб"},
	{ID: "cakes", Title: "Торты, кексы и печенье", Tab: "Торты и печенье"},
	{ID: "snacks", Title: "Блины, вафли и бутерброды", Tab: "Блины и закуски"},
	{ID: "sauces", Title: "Соусы и заправки", Tab: "Соусы"},
	{ID: "desserts", Title: "Кремы и десерты", Tab: "Десерты"},
	{ID: "drinks", Title: "Домашние напитки", Tab: "Напитки"},
	{ID: "produce", Title: "Как выбирать и готовить овощи и фрукты", Tab: "Выбор овощей и фруктов"},
	{ID: "pantry", Title: "Свойства продуктов и отличия сортов", Tab: "Свойства продуктов"},
	{ID: "flavour", Title: "Как сочетать специи и зелень", Tab: "Вкус и аромат"},
	{ID: "technique", Title: "Кулинарные приёмы и расчёты", Tab: "Приёмы и расчёты"},
}

var kitchenArticles, kitchenNotes = readKitchenNotes()

func readKitchenNotes() ([]kitchenEntry, map[string]kitchenNote) {
	var rows, lessons []kitchenNote
	if err := json.Unmarshal(kitchenGuideData, &rows); err != nil {
		panic(err)
	}
	if err := json.Unmarshal(kitchenLessons, &lessons); err != nil {
		panic(err)
	}
	for j := range lessons {
		lessons[j].Lesson = true
	}
	rows = append(rows, lessons...)
	notes := map[string]kitchenNote{}
	entries := append([]kitchenEntry(nil), kitchenCalculators...)
	for _, n := range rows {
		if _, ok := notes[n.Slug]; ok {
			panic("duplicate guide " + n.Slug)
		}
		notes[n.Slug] = n
		if n.Kind != "" {
			entries = append(entries, kitchenEntry{Kind: n.Kind, Slug: n.Slug, Name: n.Name, Ingredient: n.Ingredient, Title: n.Title, Short: n.Short, Intro: n.Intro, Tip: n.Tip})
		}
	}
	return entries, notes
}

// Из рецепта ведём к материалу о конкретном приёме. Остальные статьи с тем же
// ингредиентом остаются доступны через поиск и тематический раздел.
var kitchenRecipeGuides = func() map[string][]kitchenEntry {
	m := make(map[string][]kitchenEntry)
	for _, e := range kitchenArticles {
		if id := e.Note().Recipe; id != "" {
			m[id] = append(m[id], e)
		}
	}
	return m
}()

func (e kitchenEntry) Note() kitchenNote { return kitchenNotes[e.Slug] }
func (e kitchenEntry) IsLesson() bool    { return e.Note().Lesson }
func (e kitchenEntry) Section() string {
	for _, g := range kitchenCategories {
		if g.ID == e.Kind {
			return g.Title
		}
	}
	return ""
}
func (e kitchenEntry) Source() recipeMenuLink {
	switch e.Slug {
	case "convection", "oven-level", "oven-two-trays":
		return recipeMenuLink{"Режимы духовки · KitchenAid", "https://www.kitchenaid.com/pinch-of-help/major-appliances/oven-settings-and-symbols.html"}
	case "blender-soup":
		return recipeMenuLink{"Погружной блендер · инструкция Philips", "https://www.documents.philips.com/assets/20210504/1c76e90a6b4a4cf18863ad1e00b181b7.pdf#page=7"}
	case "dough-rise", "dough-bread", "dough-flour", "dough-pizza", "dough-baguette", "dough-rye":
		return recipeMenuLink{"Руководство по дрожжевому тесту · King Arthur Baking", "https://www.kingarthurbaking.com/learn/guides/yeast-baking"}
	case "mixer-dough":
		return recipeMenuLink{"Скорость замеса крюком · KitchenAid", "https://producthelp.kitchenaid.com/Countertop_Appliances/Stand_Mixers/Product_Info/Stand_Mixer_Tips_and_Tricks/Making_Bread_in_a_KitchenAid_Stand_Mixer"}
	case "blender-smoothie":
		return recipeMenuLink{"Как загрузить кувшин · Vitamix", "https://www.vitamix.com/us/en_us/tips"}
	case "rice-cooker":
		return recipeMenuLink{"Как пользоваться шкалой для риса · Zojirushi", "https://store.zojirushi.com/pages/rice-cookers-recipes/white-rice"}
	case "oven-glass":
		return recipeMenuLink{"Как пользоваться стеклянной формой · Pyrex", "https://pyrexhome.com/pages/frequently-asked-questions"}
	case "barley-groats":
		return recipeMenuLink{"Ячневая каша в «Рационе»", "/recipe/kid_barley_porridge"}
	case "lentils", "lentils-green":
		return recipeMenuLink{"Время варки разных видов чечевицы · Lentils.org", "https://www.lentils.org/recipes-cooking/how-to-cook-lentils"}
	case "yeast":
		return recipeMenuLink{"Работа с дрожжевым тестом · King Arthur Baking", "https://www.kingarthurbaking.com/learn/guides/yeast-baking"}
	case "spinach", "chicken-breast", "chicken-thigh", "turkey", "ground-beef", "ground-chicken", "beef", "salmon", "cod", "shrimp", "sausages":
		return recipeMenuLink{"Температура готовности продуктов · FoodSafety.gov", "https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures"}
	}
	freshProduce := e.Kind == "produce" && e.Ingredient != "dried_apricots" && e.Ingredient != "beet_boiled"
	freshFruit := e.Kind == "fruit" && e.Ingredient != "walnuts" && !strings.Contains(e.Ingredient, "frozen") && e.Ingredient != "raisins"
	if e.Kind == "vegetables" || freshProduce || freshFruit {
		return recipeMenuLink{"Как подготовить овощи и фрукты · FDA", "https://www.fda.gov/food/buy-store-serve-safe-food/selecting-and-serving-produce-safely"}
	}
	return recipeMenuLink{}
}

// Значения по умолчанию воспроизводят пример в статье.
type kitchenCalcField struct {
	Label   string
	Default float64
}
type kitchenCalc struct {
	Title, Method string
	Inputs        []kitchenCalcField
}

var kitchenMath = map[string]kitchenCalc{
	"measure-pan":    {"Из круга в прямоугольник", "tray", []kitchenCalcField{{"Диаметр, см", 20}, {"Длина, см", 30}, {"Ширина, см", 20}, {"Продукт в рецепте, г", 200}}},
	"scale-cake":     {"Новая порция для круглой формы", "circle", []kitchenCalcField{{"Исходный диаметр, см", 18}, {"Новый диаметр, см", 24}, {"Продукт в рецепте, г", 180}}},
	"portion-pizza":  {"Вес теста на каждую пиццу", "pizza", []kitchenCalcField{{"Диаметр одной исходной пиццы, см", 32}, {"Диаметр каждой новой, см", 22}, {"Сколько новых пицц", 2}, {"Тесто на исходную пиццу, г", 400}}},
	"halve-recipe":   {"Уменьшить круглый пирог вдвое", "half", []kitchenCalcField{{"Диаметр формы, см", 24}, {"Продукт в рецепте, г", 200}}},
	"measure-liquid": {"Молоко в мерных ложках", "spoons", []kitchenCalcField{{"Нужный объём, мл", 125}}},
	"measure-grain":  {"Сколько отмерить крупы", "yield", []kitchenCalcField{{"Сухая крупа, г", 160}, {"Готовая крупа, г", 400}, {"Нужно гарнира, г", 600}}},
	"portion-pasta":  {"Сколько отмерить макарон", "yield", []kitchenCalcField{{"Сухие макароны, г", 100}, {"После варки, г", 240}, {"Нужно гарнира, г", 480}}},
	"portion-soup":   {"Сколько приготовить супа", "volume", []kitchenCalcField{{"Одна тарелка, мл", 350}, {"Количество порций", 6}}},
}

type guideServing struct {
	ID  string
	Qty []string
}
type guideExample struct {
	Card recipeCard
	Qty  []string
}
type guideEvidence struct {
	Examples []guideServing
	Related  []kitchenEntry
	Count    int
	Jars     bool
}
type guideCandidate struct {
	id            string
	amount, score float64
}

// Таблица опирается на количество из рецепта на порцию, а не на условную
// норму продукта. Рейтинг учитывает роль ингредиента и название блюда.
func kitchenEvidence(cat *planner.Catalog, e kitchenEntry) (out guideEvidence) {
	if e.Ingredient == "" {
		return
	}
	ing, ok := cat.Ingredients[e.Ingredient]
	if !ok {
		return
	}
	var candidates, jars []guideCandidate
	note := e.Note()
	featured := note.Recipe
	stem := []rune(service.Norm(e.Name))
	if len(stem) > 5 {
		stem = stem[:5]
	}
	for _, r := range cat.Recipes {
		if r.Hidden || r.Own || r.Image == "" || r.Slot == "cocktail" || strings.HasPrefix(r.ID, "wean_") {
			continue
		}
		amount, total := 0., 0.
		for _, ri := range r.Ingredients {
			if ri.IngredientID == e.Ingredient {
				amount += ri.Amount
			}
			total += ri.Amount
		}
		if amount <= 0 {
			continue
		}
		score := amount / max(1., total)
		title := service.Norm(r.Title)
		if r.ID == featured {
			score += 6
		}
		if e.matches(title) || note.Focus != "" && strings.Contains(title, note.Focus) {
			score += 2
		}
		if strings.Contains(title, string(stem)) {
			score += .65
		}
		if len(r.Ingredients) < 2 {
			score -= 1
		}
		v := guideCandidate{r.ID, amount, score}
		if r.IsJar() {
			jars = append(jars, v)
		} else {
			candidates = append(candidates, v)
		}
	}
	// В рецепте заготовки количество указано на банку. Единицы одной таблицы
	// всегда одинаковы, даже когда у продукта есть оба типа рецептов.
	if len(candidates) == 0 && len(jars) > 0 {
		candidates = jars
		out.Jars = true
	}
	out.Count = len(candidates)
	sort.Slice(candidates, func(i, j int) bool {
		a, b := candidates[i], candidates[j]
		if a.score == b.score {
			return a.id < b.id
		}
		return a.score > b.score
	})
	shared := map[string]int{}
	titles := map[string]bool{}
	for _, v := range candidates {
		r := cat.RecipeByID[v.id]
		if titles[r.Title] {
			continue
		}
		titles[r.Title] = true
		row := guideServing{ID: v.id}
		for n := 1; n <= 12; n++ {
			row.Qty = append(row.Qty, guideQty(v.amount*float64(n), ing.Unit))
		}
		out.Examples = append(out.Examples, row)
		for _, ri := range r.Ingredients {
			shared[ri.IngredientID]++
		}
		if len(out.Examples) == 4 {
			break
		}
	}
	// Сначала приёмы, подобранные к статье, затем общие продукты из примеров.
	// Статьи из своего раздела уже показаны под рецептами.
	var tips []kitchenEntry
	for _, slug := range kitchenNext[e.Slug] {
		if tip, ok := kitchenBySlug[slug]; ok {
			tips = append(tips, tip)
		}
	}
	for _, other := range kitchenArticles {
		if slices.Contains(kitchenNext[e.Slug], other.Slug) {
			continue
		}
		if other.Kind == e.Kind || other.Ingredient == e.Ingredient || shared[other.Ingredient] == 0 || other.IsLesson() {
			continue
		}
		out.Related = append(out.Related, other)
	}
	sort.SliceStable(out.Related, func(i, j int) bool {
		return shared[out.Related[i].Ingredient] > shared[out.Related[j].Ingredient]
	})
	out.Related = append(tips, out.Related...)
	if len(out.Related) > 3 {
		out.Related = out.Related[:3]
	}
	return
}

func kitchenGroups(e kitchenEntry) []kitchenGroup {
	var groups []kitchenGroup
	for _, g := range kitchenCategories {
		if e.Slug != "" && g.ID != e.Kind {
			continue
		}
		for _, other := range kitchenArticles {
			if other.Kind == g.ID && other.Slug != e.Slug {
				g.Entries = append(g.Entries, other)
			}
		}
		if len(g.Entries) == 0 {
			continue
		}
		if e.Slug != "" && len(g.Entries) > 6 {
			var start int
			for _, v := range kitchenArticles {
				if v.Kind == e.Kind {
					if v.Slug == e.Slug {
						break
					}
					start++
				}
			}
			g.Entries = append(g.Entries[start:], g.Entries[:start]...)[:6]
		}
		groups = append(groups, g)
	}
	return groups
}

func kitchenLookup(q string) []string {
	query := strings.TrimSpace(service.Norm(q))
	if query == "" {
		return nil
	}
	terms := strings.FieldsFunc(query, func(r rune) bool { return !unicode.IsLetter(r) })
	type match struct {
		entry kitchenEntry
		score int
	}
	var matches []match
	for _, e := range kitchenArticles {
		n := e.Note()
		name, title := service.Norm(e.Name), service.Norm(e.Title+" "+n.Question)
		score := 0
		if title == query || service.Norm(e.Title) == query || e.Slug == query {
			score += 60
		}
		if name == query && !e.IsLesson() {
			score += 40
		}
		if strings.Contains(title, query) {
			score += 15
		}
		for _, term := range terms {
			t := []rune(term)
			if len(t) < 3 || term == "как" || term == "для" {
				continue
			}
			if len(t) > 5 {
				t = t[:len(t)-1]
			}
			if strings.Contains(name, string(t)) {
				score += 8
			}
			if strings.Contains(title, string(t)) {
				score += 3
			}
		}
		if score > 0 {
			matches = append(matches, match{e, score})
		}
	}
	sort.SliceStable(matches, func(i, j int) bool { return matches[i].score > matches[j].score })
	var data []string
	for _, m := range matches[:min(4, len(matches))] {
		e := m.entry
		n := e.Note()
		line := fmt.Sprintf("%s. %s %s %s %s %s %s [[%s]]", e.Title, e.Intro, strings.Join(n.Steps, " "), n.Question, n.Answer, n.ExampleTitle+". "+n.Example, e.Tip, e.path())
		for _, row := range e.measures() {
			line += ". " + row.Label + " ≈ " + row.Amount
		}
		data = append(data, line)
	}
	return data
}

// Сначала показываем рецепты с приёмом из статьи. Из них можно открыть
// соответствующую инструкцию прямо рядом со списком ингредиентов.
var kitchenFocus = map[string][]string{
	"buckwheat": {"гречка", "гречневая каша"}, "brown-rice": {"бурым рисом"}, "quinoa": {"киноа"}, "bulgur": {"булгур"}, "millet": {"пшенная каша"},
	"potato": {"картофельное пюре", "картофельным пюре", "пюре из картофеля"}, "tomato": {"сальса"}, "cucumber": {"битые огурцы", "дзадзики"},
	"cauliflower": {"пюре из цветной", "цветной капусты"}, "zucchini": {"оладьи из кабач", "кабачковые оладьи"}, "beet": {"винегрет"},
	"spinach": {"омлет со шпинатом"}, "cabbage": {"тушеная капуста", "тушеной капуст"}, "eggplant": {"баклажаны"}, "mushrooms": {"жареные грибы", "жареными грибами"},
	"sweet-potato": {"батат"}, "pumpkin": {"печеная тыква", "запеченная тыква", "тыквенное пюре"}, "carrot": {"запеченная морковь", "печеная морковь"},
	"rice": {"отварной рис", "рассыпчатый рис"}, "rice-porridge": {"рисовая каша"}, "pearl-barley": {"рассольник"}, "barley-groats": {"ячневая каша"},
	"lentils": {"суп из красной чечевицы", "чечевичный суп"}, "lentils-green": {"зеленой чечевиц"}, "pasta": {"макароны с сыром", "запеканка из макарон"},
	"chickpeas": {"хумус"}, "couscous": {"кускус"}, "cornmeal": {"полента", "кукурузная каша"}, "semolina": {"манная каша"}, "rice-noodles": {"рисовая лапша", "рисовой лапшой"},
	"apple": {"шарлотк"}, "pear": {"груши с сыром"}, "banana": {"банановые оладьи", "банановый кекс", "оладьи с бананом"}, "berries": {"ягодный пирог"}, "raisins": {"кулич", "запеканка с изюмом"},
	"starch": {"кисель"}, "gelatin": {"панна-котта", "желе"}, "puff-pastry": {"слойк", "из слоеного теста"}, "lavash": {"рулет из лаваша"}, "dark-chocolate": {"шоколадная глазурь", "шоколадный крем"},
	"yeast": {"дрожжевое тесто", "тесто для пиццы"}, "flour": {"тесто для блинов", "блины на молоке"}, "bread-white": {"сухарик", "гренк"}, "kefir": {"оладьи на кефире"},
	"milk": {"молочная каша"}, "cottage-cheese": {"сырники"}, "hard-cheese": {"сырный соус"}, "mozzarella": {"маргарита"}, "cream-cheese": {"крем-чиз"},
	"ground-beef": {"котлеты в аэрогриле"}, "ground-chicken": {"куриные котлеты", "котлеты из курицы"}, "beef": {"гуляш", "тушеная говядина"}, "turkey": {"индейка в сливочном"},
	"chicken-breast": {"куриная грудка на сковороде"}, "chicken-thigh": {"куриные бедра"}, "salmon": {"лосось в духовке", "запеченный лосось"}, "shrimp": {"паста с креветками"},
	"basil": {"песто"}, "mint": {"лимонад"}, "parsley": {"зеленый соус"}, "mustard": {"горчичная заправка"}, "ginger": {"имбирная заправка"}, "dill": {"картофель с укропом"},
	"oven-potato": {"картофель дольками", "картофельные дольки"}, "mushroom-caps": {"фаршированные шампиньоны", "шампиньоны с начинкой"},
	"mandoline": {"салат из капусты", "капустный салат"}, "cabbage-young": {"тушеная капуста", "щи из свежей капусты"},
	"peppers-sweet": {"фаршированный перец", "перцы с начинкой", "фаршированные перцы"}, "tomato-pulp": {"томатный соус", "в томатном соусе"},
	"zucchini-type": {"из кабачков", "кабачковые"}, "pumpkin-type": {"тыквенный суп", "суп из тыквы", "тыквенный пирог"},
	"cucumber-peeled": {"салат из огурцов", "салат с огурцом", "дзадзики"}, "beet-cut": {"винегрет", "салат из свеклы"},
	"apple-type": {"запеченные яблоки", "печеные яблоки", "яблочное пюре", "сушеные яблоки"}, "pear-ripe": {"грушей", "груши с", "из груш"},
	"banana-type": {"банановый хлеб", "коктейль с бананом", "жареные бананы"}, "avocado-type": {"с авокадо", "из авокадо"},
	"milk-choice": {"на молоке", "молочная каша", "молочный соус"}, "oats-water": {"овсянка на воде", "овсяная каша на воде"},
	"oat-type": {"овсяная каша", "овсянка", "из овсяных хлопьев"}, "buckwheat-milk": {"гречка на молоке", "гречневая каша на молоке"},
	"pasta-salad": {"салат с макаронами", "салат из макарон"}, "portion-pasta": {"паста с ", "паста болоньезе", "макароны с "},
	"portion-pizza": {"пицца", "тесто для пиццы"}, "cumin": {"плов"}, "soup-pumpkin": {"тыквенный суп", "суп из тыквы"},
	"sauce-mushroom": {"грибной соус", "грибном соусе"}, "sour-cream-type": {"сметанный соус", "в сметане", "сметанный крем"},
	"fritters-fluffy": {"оладьи на кефире"}, "pancake-edge": {"тонкие блины", "блины на молоке"}, "syrniki-pan": {"сырники на сковороде"},
	"waffle-iron": {"вафли", "вафельнице"}, "cookie-ginger": {"имбирное печенье"}, "dough-short": {"песочное печенье"},
	"cocoa-type": {"какао", "шоколадный бисквит", "шоколадная глазурь"}, "chocolate-type": {"шоколадное печенье", "шоколадный кекс", "брауни"},
	"dough-soda": {"пирог на кефире", "оладьи на кефире"}, "breadcrumbs": {"в сухарях", "в панировке"}, "salad-cucumber": {"битые огурцы"},
	"drink-ginger": {"имбирный чай", "чай с имбирем"}, "drink-berry": {"брусничный морс", "морс из брусники"},
	"drink-sea": {"облепиховый", "из облепихи"}, "drink-mocktail": {"мохито"}, "tea-spiced": {"пряный чай", "чай масала"},
}

func (e kitchenEntry) matches(title string) bool {
	for _, part := range kitchenFocus[e.Slug] {
		if strings.Contains(title, part) {
			return true
		}
	}
	return false
}

func kitchenRecipeLinks(r planner.Recipe) []recipeMenuLink {
	if r.Own || r.Hidden || r.IsJar() || strings.HasPrefix(r.ID, "wean_") {
		return nil
	}
	var links []recipeMenuLink
	add := func(e kitchenEntry) {
		for _, ri := range r.Ingredients {
			if ri.IngredientID == e.Ingredient && ri.Amount > 0 {
				links = append(links, recipeMenuLink{e.Title, e.path()})
				return
			}
		}
	}
	for _, lesson := range kitchenRecipeGuides[r.ID] {
		add(lesson)
		if len(links) >= 3 {
			return links
		}
	}
	title := service.Norm(r.Title)
	for _, e := range kitchenArticles {
		if e.matches(title) && e.Note().Recipe != r.ID {
			add(e)
			if len(links) >= 3 {
				break
			}
		}
	}
	return links
}

func guideQty(v float64, unit string) string {
	label := map[string]string{"g": "г", "ml": "мл", "pcs": "шт."}[unit]
	return strings.ReplaceAll(strconv.FormatFloat(math.Round(v*1000)/1000, 'f', -1, 64), ".", ",") + " " + label
}
