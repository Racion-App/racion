package http

import (
	"bytes"
	"encoding/json"
	"html/template"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/service"
)

type kitchenEntry struct {
	Kind, Slug, Title, Name, Intro, Tip, Short string
	Ratio                                      float64
	Input, Output, Ingredient                  string
}

var kitchenChat = kitchenEntry{Kind: "chat", Title: "Кухонный ИИ-помощник", Intro: "Подберите блюда из того, что есть дома, сравните цены или составьте меню и список покупок. Помощник работает с рецептами «Рациона» через GigaChat 4 в Cloud.ru."}
var kitchenRoot = kitchenEntry{Kind: "index", Title: "Кулинарная энциклопедия", Intro: "Сколько воды налить в кастрюлю, как отмерить муку без весов и чем заменить сметану. Откройте продукт и пересчитайте количество под свой рецепт."}
var kitchenArticles = []kitchenEntry{
	{"grains", "buckwheat", "Сколько варить гречку", "Гречка", "На одну меру ядрицы возьмите две меры воды. После закипания убавьте огонь и готовьте под крышкой около 20 минут.", "Для рассыпчатой каши оставьте кастрюлю на несколько минут под крышкой и разрыхлите крупу вилкой. Для гречневого продела время будет другим.", "20 минут", 2, "мл крупы", "мл воды", "buckwheat"},
	{"grains", "brown-rice", "Сколько варить бурый рис", "Бурый рис", "На стакан бурого риса понадобится примерно два с половиной стакана воды. Варите под крышкой на слабом огне от 25 до 45 минут.", "Время зависит от сорта. Начните пробовать через 25 минут. Если вода уже впиталась, а середина зерна твёрдая, добавьте немного горячей воды.", "25–45 минут", 2.5, "мл крупы", "мл воды", "rice_brown"},
	{"grains", "bulgur", "Сколько варить булгур", "Булгур", "Отмерьте две части воды на одну часть булгура. Для крупы среднего помола ориентируйтесь на 10–12 минут после закипания.", "Посмотрите на помол. Мелкий булгур для салата часто достаточно залить кипятком. Для крупного булгура следуйте инструкции на пачке.", "10–12 минут", 2, "мл крупы", "мл воды", "bulgur"},
	{"grains", "quinoa", "Сколько варить киноа", "Киноа", "Промойте киноа в мелком сите. Возьмите вдвое больше воды, чем крупы, доведите до кипения и варите под крышкой 12–15 минут.", "У готовой киноа виден светлый ободок. Если готовите салат, разложите крупу тонким слоем на тарелке, чтобы она быстрее остыла.", "12–15 минут", 2, "мл крупы", "мл воды", "quinoa"},
	{"grains", "millet", "Сколько варить пшено", "Пшено", "Для пшённой каши на воде возьмите две с половиной меры воды на меру промытого пшена. После закипания оставьте на слабом огне на 25–35 минут.", "Для более мягкой каши добавьте в конце немного горячей воды. Если берёте тыкву, учтите, что она тоже даст сок.", "25–35 минут", 2.5, "мл крупы", "мл воды", "millet"},
	{"weight", "flour", "Сколько граммов муки в ложке и стакане", "Пшеничная мука", "В столовой ложке без горки около 7,5 г пшеничной муки. В стакане на 200 мл примерно 100 г.", "Насыпайте муку в меру ложкой и снимайте излишек плоской стороной ножа. Если зачерпнуть прямо из пакета, мука уплотнится.", "7,5 г в столовой ложке", 0.5, "мл", "г", "flour"},
	{"weight", "sugar", "Сколько граммов сахара в ложке и стакане", "Сахар", "В столовой ложке сахарного песка без горки примерно 12,4 г. Стакан на 200 мл вмещает около 165 г.", "Для сахарной пудры или влажного коричневого сахара эта пропорция не подойдёт. Разровняйте сахар по краю ложки.", "12,4 г в столовой ложке", 0.825, "мл", "г", "sugar"},
	{"weight", "honey", "Сколько граммов мёда в ложке и стакане", "Мёд", "Столовая ложка жидкого мёда весит примерно 21 г, чайная — около 7 г. В стакане на 200 мл будет около 280 г.", "Густой мёд распределите в ложке, чтобы внутри не осталось воздуха. Для точного количества взвесьте банку до и после добавления мёда.", "21 г в столовой ложке", 1.4, "мл", "г", "honey"},
	{"weight", "oats", "Сколько граммов овсяных хлопьев в стакане", "Овсяные хлопья", "В стакане на 200 мл примерно 74 г обычных овсяных хлопьев. В столовой ложке без горки около 5,6 г.", "Мелкие и крупные хлопья заполняют стакан по-разному. Не утрамбовывайте их и сверяйтесь с порцией на пачке.", "74 г в стакане 200 мл", 0.37083333333333335, "мл", "г", "oats"},
	{"weight", "cocoa", "Сколько граммов какао в ложке и стакане", "Какао-порошок", "В столовой ложке без горки примерно 5,3 г какао-порошка. В стакане на 200 мл около 70 г.", "Расчёт подходит для какао без сахара. Если порошок слежался, разомните комочки перед измерением.", "5,3 г в столовой ложке", 0.35, "мл", "г", "cocoa"},
	{"weight", "butter", "Сколько граммов сливочного масла в ложке", "Сливочное масло", "В столовой ложке около 14 г сливочного масла, в чайной — чуть меньше 5 г.", "Для измерения ложкой удобнее мягкое масло. Холодное масло из пачки проще поделить по отметкам на обёртке.", "14 г в столовой ложке", 0.9416666666666667, "мл", "г", "butter"},
	{"swap", "sour-cream", "Чем заменить сметану", "Сметана", "Для холодного соуса возьмите столько же густого греческого йогурта без добавок. На 100 г сметаны понадобится около 100 г йогурта.", "Если соус горячий, снимите его с огня и только потом вмешайте йогурт. Вкус будет чуть кислее.", "Греческий йогурт", 1, "г сметаны", "г йогурта", "sour_cream"},
	{"swap", "eggs", "Сколько перепелиных яиц вместо куриного", "Куриные яйца", "Для омлета или теста одно среднее куриное яйцо можно заменить примерно пятью перепелиными.", "Размер яиц различается. Если в рецепте важна точность, сравните вес содержимого без скорлупы.", "5 перепелиных за одно куриное", 5, "шт. куриных", "шт. перепелиных", "eggs"},
	{"swap", "butter-substitute", "Чем заменить сливочное масло для жарки", "Масло для жарки", "Возьмите топлёное масло. Для жарки вместо 20 г сливочного масла обычно хватает 18 г топлёного.", "В топлёном масле меньше воды. Для песочного теста и крема этот пересчёт не подходит.", "Топлёное масло", 0.9, "г сливочного", "г топлёного", "butter"},
	{"swap", "cream", "Чем заменить сливки в соусе", "Сливки", "Вместо 100 мл сливок для соуса можно взять 100 мл молока жирностью 3,2 %. Соус получится более жидким.", "Вливайте молоко частями и следите за густотой. Для взбитого крема такой способ не подойдёт.", "Молоко 3,2 %", 1, "мл сливок", "мл молока", "cream"},
	{"swap", "lemon", "Чем заменить лимонный сок", "Лимонный сок", "В заправке для салата лимонный сок можно заменить соком лайма в том же объёме. На столовую ложку возьмите 15 мл.", "У лайма более выраженный аромат. Начните с половины количества и попробуйте заправку. Для заготовок придерживайтесь исходного рецепта.", "Сок лайма", 1, "мл лимонного сока", "мл сока лайма", "lemon"},
	{"swap", "kefir", "Чем заменить кефир в оладьях", "Кефир", "Для теста на оладьи вместо 100 мл кефира возьмите около 100 г натурального йогурта без сахара.", "Если тесто плохо сползает с ложки, добавляйте воду по одной чайной ложке. С густым йогуртом воды может понадобиться больше.", "Натуральный йогурт", 1, "мл кефира", "г йогурта", "kefir"},
}

func kitchenPages() []kitchenEntry {
	return append([]kitchenEntry{kitchenChat, kitchenRoot}, kitchenArticles...)
}
func (e kitchenEntry) path() string {
	if e.Kind == "chat" {
		return "/assistant"
	}
	if e.Slug != "" {
		return "/kitchen/" + e.Slug
	}
	return "/kitchen"
}

// Для круп показываем готовое блюдо. Для мер и замен важнее сам продукт.
func (e kitchenEntry) Photo() string {
	if name := map[string]string{
		"buckwheat": "kid_buckwheat_porridge", "brown-rice": "edamame_salmon_bowl", "bulgur": "side_bulgur",
		"quinoa": "pp_quinoa_salad_veg", "millet": "millet_pumpkin",
	}[e.Slug]; name != "" {
		return "/images/recipes/" + name + ".webp"
	}
	if e.Ingredient == "" {
		return ""
	}
	return "/images/ingredients/" + e.Ingredient + ".webp"
}

func (e kitchenEntry) Unit() string { unit, _, _ := strings.Cut(e.Input, " "); return unit }
func (e kitchenEntry) Minutes() int {
	if e.Kind != "grains" {
		return 0
	}
	first, _, _ := strings.Cut(strings.Fields(e.Short)[0], "–")
	n, _ := strconv.Atoi(first)
	return n
}
func (e kitchenEntry) Proportion() string {
	return strings.ReplaceAll(strconv.FormatFloat(e.Ratio, 'f', -1, 64), ".", ",")
}

func kitchenLookup(q string) []string {
	var result []string
	query := service.Norm(q)
	for _, e := range kitchenArticles {
		if strings.Contains(service.Norm(e.Name+" "+e.Title+" "+e.Short+" "+e.Intro), query) {
			text := e.Title + ". " + e.Intro + " " + e.Tip + " [[" + e.path() + "]]"
			for _, row := range e.measures() {
				text += ". " + row.Label + " ≈ " + row.Amount
			}
			result = append(result, text)
		}
	}
	return result
}

type kitchenMeasure struct {
	Label, Amount string
	Value         int
}

func (e kitchenEntry) measures() []kitchenMeasure {
	values := []int{50, 100, 150, 200, 250}
	names := map[int]string{}
	if e.Kind == "weight" {
		values = []int{5, 15, 200, 240, 250}
		names = map[int]string{5: "Чайная ложка · ", 15: "Столовая ложка · ", 200: "Стакан · ", 240: "Чашка · ", 250: "Стакан · "}
	}
	if e.Slug == "eggs" {
		values = []int{1, 2, 3, 4, 5}
	}
	if e.Slug == "lemon" || e.Slug == "butter-substitute" {
		values = []int{5, 10, 15, 20, 50}
	}
	var rows []kitchenMeasure
	for _, v := range values {
		amount := strings.ReplaceAll(strconv.FormatFloat(math.Round(float64(v)*e.Ratio*10)/10, 'f', -1, 64), ".", ",")
		rows = append(rows, kitchenMeasure{names[v] + strconv.Itoa(v) + " " + e.Input, amount + " " + e.Output, v})
	}
	return rows
}

func (s *Server) kitchenCards(entry kitchenEntry, pl pageLocale) []recipeCard {
	var cards []recipeCard
	if entry.Ingredient == "" {
		return nil
	}
	for _, r := range s.catalog.Recipes {
		if r.Hidden || r.Own || r.Image == "" || r.Slot == "cocktail" || r.IsJar() || strings.HasPrefix(r.ID, "wean_") {
			continue
		}
		for _, ri := range r.Ingredients {
			if ri.IngredientID == entry.Ingredient && ri.Amount > 0 {
				cards = append(cards, s.card(r, pl))
				break
			}
		}
	}
	sort.SliceStable(cards, func(i, j int) bool { return cards[i].TimeMin < cards[j].TimeMin })
	return cards[:min(4, len(cards))]
}
func (s *Server) kitchenPage(w http.ResponseWriter, r *http.Request) {
	pl, ok := s.stableLocale(r)
	if !ok || pl.L != i18n.RU {
		s.notFoundPage(w, r)
		return
	}
	var e kitchenEntry
	for _, page := range kitchenPages() {
		if page.path() == r.URL.Path {
			e = page
			break
		}
	}
	if e.Kind == "" {
		s.notFoundPage(w, r)
		return
	}
	chat := e.Kind == "chat"
	base := s.baseURL(r)
	canonical := base + e.path()
	crumbs := [][2]string{{"Рацион", base + "/"}}
	if e.Slug != "" {
		crumbs = append(crumbs, [2]string{kitchenRoot.Title, base + "/kitchen"})
	}
	crumbs = append(crumbs, [2]string{e.Title, ""})
	cover := brandOG(base, i18n.RU)
	cards := s.kitchenCards(e, pl)
	if len(cards) > 0 {
		cover = ogImage(base, cards[0].Image)
	}
	ld := map[string]any{"@type": "WebPage", "url": canonical, "name": e.Title, "description": e.Intro, "inLanguage": "ru"}
	if e.Kind == "index" {
		var links []any
		for i, v := range kitchenArticles {
			links = append(links, map[string]any{"@type": "ListItem", "name": v.Title, "position": i + 1, "url": base + v.path()})
		}
		ld["@type"] = "CollectionPage"
		ld["mainEntity"] = map[string]any{"@type": "ItemList", "itemListElement": links, "numberOfItems": len(links)}
	} else if chat {
		ld["@type"] = "WebApplication"
		ld["applicationCategory"] = "LifestyleApplication"
		ld["operatingSystem"] = "Web"
	} else {
		ld["@type"] = "Article"
		ld["headline"] = e.Title
		ld["articleBody"] = e.Intro + " " + e.Tip
		ld["image"] = cover
		ld["author"] = map[string]any{"@type": "Organization", "name": "Рацион", "url": base + "/"}
	}
	raw, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": []any{ld, breadcrumbLD(crumbs)}})
	type group struct {
		ID, Title string
		Entries   []kitchenEntry
	}
	groups := []group{{ID: "grains", Title: "Сколько варить крупу"}, {ID: "weight", Title: "Как отмерить без весов"}, {ID: "swap", Title: "Чем заменить продукт"}}
	for i, g := range groups {
		for _, article := range kitchenArticles {
			if article.Kind == g.ID && article.Slug != e.Slug {
				groups[i].Entries = append(groups[i].Entries, article)
			}
		}
	}
	data := map[string]any{
		"Base": pageBase{User: currentUser(r) != nil, Title: e.Title + " · Рацион", Description: e.Intro, Canonical: canonical, OGImage: cover, OGWide: len(cards) == 0, OGType: "website", NoTracking: chat, JSONLD: template.JS(raw)},
		"L":    pl.L, "P": pl.P, "Country": pl.Country, "Entry": e, "Groups": groups, "Count": len(kitchenArticles), "Cards": cards, "Measures": e.measures(),
	}
	name := "kitchen.html"
	if chat {
		name = "kitchen_chat.html"
		for _, entry := range kitchenArticles {
			if entry.Slug == r.URL.Query().Get("guide") {
				data["Guide"] = entry
				break
			}
		}
		w.Header().Set("Cache-Control", "private, no-store")
		if rc, ok := s.catalog.RecipeByID[r.URL.Query().Get("recipe")]; ok && !rc.Hidden && !rc.Own {
			data["Dish"] = s.card(rc, pl)
		}
	}
	var buf bytes.Buffer
	if err := pageTpl.ExecuteTemplate(&buf, name, data); err != nil {
		s.log.Error("kitchen page", zap.Error(err))
		s.errorPage(w, r, http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = buf.WriteTo(w)
}
