package http

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"
	"unicode"

	"racion/internal/planner"
	"racion/internal/service"
)

//go:embed kitchen_guides.json
var kitchenGuideData []byte

type kitchenNote struct {
	Slug, Kind, Ingredient, Name, Title, Short, Intro, Tip string
	Steps                                                  []string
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
}

var kitchenArticles, kitchenNotes = readKitchenNotes()

func readKitchenNotes() ([]kitchenEntry, map[string]kitchenNote) {
	var rows []kitchenNote
	if err := json.Unmarshal(kitchenGuideData, &rows); err != nil {
		panic(err)
	}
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

func (e kitchenEntry) Note() kitchenNote { return kitchenNotes[e.Slug] }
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
	case "barley-groats":
		return recipeMenuLink{"Ячневая каша в «Рационе»", "/recipe/kid_barley_porridge"}
	case "lentils", "lentils-green":
		return recipeMenuLink{"Время варки разных видов чечевицы · Lentils.org", "https://www.lentils.org/recipes-cooking/how-to-cook-lentils"}
	case "yeast":
		return recipeMenuLink{"Работа с дрожжевым тестом · King Arthur Baking", "https://www.kingarthurbaking.com/learn/guides/yeast-baking"}
	case "spinach", "chicken-breast", "chicken-thigh", "turkey", "ground-beef", "ground-chicken", "beef", "salmon", "cod", "shrimp", "sausages":
		return recipeMenuLink{"Температура готовности продуктов · FoodSafety.gov", "https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures"}
	}
	if e.Kind == "vegetables" || e.Kind == "fruit" && e.Ingredient != "walnuts" && !strings.Contains(e.Ingredient, "frozen") && e.Ingredient != "raisins" {
		return recipeMenuLink{"Как подготовить овощи и фрукты · FDA", "https://www.fda.gov/food/buy-store-serve-safe-food/selecting-and-serving-produce-safely"}
	}
	return recipeMenuLink{}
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
	candidates := []guideCandidate{}
	stem := []rune(service.Norm(e.Name))
	if len(stem) > 5 {
		stem = stem[:5]
	}
	for _, r := range cat.Recipes {
		if r.Hidden || r.Own || r.Image == "" || r.Slot == "cocktail" || r.IsJar() || strings.HasPrefix(r.ID, "wean_") {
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
		if e.matches(service.Norm(r.Title)) {
			score += 2
		}
		if strings.Contains(service.Norm(r.Title), string(stem)) {
			score += .65
		}
		if len(r.Ingredients) < 2 {
			score -= 1
		}
		candidates = append(candidates, guideCandidate{r.ID, amount, score})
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
	// Соседние темы подбираются по совместному использованию продуктов в блюдах.
	for _, other := range kitchenArticles {
		if other.Ingredient == e.Ingredient || shared[other.Ingredient] == 0 {
			continue
		}
		out.Related = append(out.Related, other)
	}
	sort.SliceStable(out.Related, func(i, j int) bool {
		return shared[out.Related[i].Ingredient] > shared[out.Related[j].Ingredient]
	})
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
		if name == query || e.Slug == query {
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
	title := service.Norm(r.Title)
	var links []recipeMenuLink
	for _, e := range kitchenArticles {
		if !e.matches(title) {
			continue
		}
		for _, ri := range r.Ingredients {
			if ri.IngredientID == e.Ingredient && ri.Amount > 0 {
				links = append(links, recipeMenuLink{e.Title, e.path()})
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
