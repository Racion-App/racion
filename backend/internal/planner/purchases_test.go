package planner

import (
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"testing"
)

// Делаем покупку через обычную сборку стола. Цены для проверок задаём
// отдельно, чтобы обновление прайс-листа не меняло ожидаемые суммы.
func purchaseTestCatalog(t *testing.T) *Catalog {
	t.Helper()
	c := testCatalog(t)
	store := c.Stores["pyaterochka"]
	store.PriceIndex = 1
	c.Stores[store.Code] = store
	for id, price := range map[string]float64{"cheese_hard": 220, "eggplant": 156, "tomato_paste": 75} {
		ing := c.Ingredients[id]
		ing.Price = price
		ing.Names = map[string]string{"en": "Translated " + id}
		c.Ingredients[id] = ing
	}
	return c
}

func purchaseBasket(t *testing.T, c *Catalog, params Params, ingredients ...RecipeIngredient) Plan {
	t.Helper()
	dish := Recipe{ID: fmt.Sprintf("purchase_%d", len(c.Recipes)), Slot: "dinner", Title: "Запеканка",
		I18n: map[string]RecipeText{"en": {Title: "Casserole"}}, Ingredients: ingredients}
	c.Recipes = append(c.Recipes, dish)
	c.RecipeByID[dish.ID] = dish
	params.Country, params.Lang = "RU", "ru"
	if params.Store == "" {
		params.Store = "pyaterochka"
	}
	p, err := c.BuildBasket([]BasketItem{{dish.ID, 1}}, params, 1)
	if err != nil {
		t.Fatal(err)
	}
	checkShopAmounts(t, p)
	if p.ShoppingVersion != 1 {
		t.Fatalf("new shopping version = %d", p.ShoppingVersion)
	}
	var items []ShopItem
	for _, g := range p.Shopping {
		items = append(items, g.Items...)
	}
	if got := c.ListCost(items, p.Country.Code, p.Store.Code); got != p.Totals.Cost {
		t.Fatalf("ListCost = %v, receipt = %v", got, p.Totals.Cost)
	}
	pr := c.pricerFor(p.Params)
	var added float64
	for _, it := range items {
		ing := c.Ingredients[it.IngredientID]
		// Вторая половина порции может не потребовать новой упаковки.
		half := it.Needed / 2
		cost := addedCost(pr, ing, 0, half, p.Params.Have) + addedCost(pr, ing, half, half, p.Params.Have)
		if cost != it.Cost {
			t.Errorf("%s increment = %v, item cost = %v", it.IngredientID, cost, it.Cost)
		}
		added += cost
	}
	if added != p.Totals.Cost {
		t.Fatalf("addedCost = %v, receipt = %v", added, p.Totals.Cost)
	}
	return p
}

func TestPurchaseCheeseAndStorePacks(t *testing.T) {
	c := purchaseTestCatalog(t)
	cheese := RecipeIngredient{"cheese_hard", 203}
	estimated := purchaseBasket(t, c, Params{}, cheese)
	it := shopItemByID(t, estimated, "cheese_hard")
	if !it.ByWeight || !it.Loose || it.Store || it.Needed != 203 || it.Buy != 203 || it.Packs != 0 || it.Cost != 223 {
		t.Fatalf("cheese sold by weight: %+v", it)
	}
	c.SetStorePrices(&StorePrices{Store: "vkusvill", Items: map[string]StoreItem{
		"cheese_hard":  {Unit: "шт", Pack: 180, Price: 193},
		"tomato_paste": {Unit: "шт", Pack: 70, Price: 49},
		"eggplant":     {Unit: "шт", Pack: 600, Price: 225},
	}})
	selection := Params{Store: "vkusvill"}
	p := purchaseBasket(t, c, selection, cheese, RecipeIngredient{"tomato_paste", 120}, RecipeIngredient{"eggplant", 100})
	for _, tc := range []struct {
		id    string
		pack  float64
		packs int
		cost  float64
	}{
		{"cheese_hard", 180, 2, 386}, {"tomato_paste", 70, 2, 98}, {"eggplant", 600, 1, 225},
	} {
		it = shopItemByID(t, p, tc.id)
		if !it.Store || it.ByWeight || it.Loose || it.Pieces != 0 || len(it.Parts) != 0 ||
			it.Pack != tc.pack || it.Packs != tc.packs || it.Buy != float64(tc.packs)*tc.pack || it.Cost != tc.cost {
			t.Errorf("%s: wrong store purchase %+v", tc.id, it)
		}
	}
	c.SetStorePrices(&StorePrices{Store: "vkusvill", Items: map[string]StoreItem{"cheese_hard": {Unit: "кг", Price: 1200}}})
	it = shopItemByID(t, purchaseBasket(t, c, selection, cheese), "cheese_hard")
	if !it.Store || !it.Loose || it.Packs != 0 || it.Buy != 210 || it.Cost != 252 {
		t.Errorf("store weight step: %+v", it)
	}
}

func TestPurchaseWholeProduce(t *testing.T) {
	c := purchaseTestCatalog(t)
	p := purchaseBasket(t, c, Params{}, RecipeIngredient{"eggplant", 100}, RecipeIngredient{"bell_pepper", 70},
		RecipeIngredient{"tomato", 240}, RecipeIngredient{"cucumber", 90}, RecipeIngredient{"zucchini", 599})
	for _, tc := range []struct {
		id                  string
		needed, buy, weight float64
		pieces              int
	}{
		{"eggplant", 100, 250, 250, 1}, {"bell_pepper", 70, 150, 150, 1},
		{"tomato", 240, 240, 120, 2}, {"cucumber", 90, 120, 120, 1}, {"zucchini", 599, 600, 300, 2},
	} {
		x := shopItemByID(t, p, tc.id)
		if !x.Loose || x.Packs != 0 || x.Needed != tc.needed || x.Buy != tc.buy || x.PieceWeight != tc.weight || x.Pieces != tc.pieces {
			t.Errorf("%s wrong produce amount: %+v", tc.id, x)
		}
	}
	if x := shopItemByID(t, p, "eggplant"); x.Cost != 65 || x.Uses[0].Amount != 100 {
		t.Errorf("eggplant: %+v", x)
	}
}

func TestPurchaseTomatoPaste(t *testing.T) {
	c := purchaseTestCatalog(t)
	for _, tc := range []struct {
		need, buy float64
		packs     int
	}{
		{1, 50, 1}, {50, 50, 1}, {50.1, 70, 1}, {70, 70, 1}, {70.1, 100, 2},
		{100, 100, 2}, {100.1, 120, 2}, {120, 120, 2}, {120.1, 140, 1},
		{140, 140, 1}, {140.1, 150, 3}, {190, 190, 2}, {190.1, 200, 4},
		{210, 210, 2}, {210.1, 220, 4}, {260, 260, 3}, {350, 350, 3},
	} {
		p := purchaseBasket(t, c, Params{}, RecipeIngredient{"tomato_paste", tc.need})
		x := shopItemByID(t, p, "tomato_paste")
		if x.Needed != tc.need || x.Buy != tc.buy || x.Packs != tc.packs || x.Loose || x.Cost != math.Round(tc.buy*75/140) {
			t.Errorf("%v g: %+v", tc.need, x)
		}
		parts := x.Parts
		if len(parts) == 0 {
			parts = []ShopPack{{x.Pack, x.Packs}}
		}
		grams, count := 0.0, 0
		for _, part := range parts {
			grams += part.Size * float64(part.Count)
			count += part.Count
		}
		if grams != x.Buy || count != x.Packs {
			t.Errorf("%v g: inconsistent pack breakdown %+v", tc.need, x)
		}
		if tc.need == 120 && !(len(parts) == 2 && slices.Contains(parts, ShopPack{70, 1}) && slices.Contains(parts, ShopPack{50, 1})) {
			t.Errorf("120 g pack mix: %+v", parts)
		}
	}
}

func TestPurchaseMarketScope(t *testing.T) {
	c := purchaseTestCatalog(t)
	pr := c.pricerFor(Params{Country: "DE"})
	for _, tc := range []struct {
		id        string
		need, buy float64
		packs     int
	}{
		{"tomato_paste", 120, 140, 1},
		{"cheese_hard", 203, 400, 2},
	} {
		x := pr.purchaseFor(c.Ingredients[tc.id], tc.need)
		if x.buy != tc.buy || x.packs != tc.packs || x.byWeight || x.loose {
			t.Errorf("RU packaging applied outside RU for %s: %+v", tc.id, x)
		}
	}
}

func TestPurchaseAfterStock(t *testing.T) {
	c := purchaseTestCatalog(t)
	p := purchaseBasket(t, c, Params{Have: []string{"cheese_hard", "tomato_paste", "eggplant"}},
		RecipeIngredient{"cheese_hard", 203}, RecipeIngredient{"tomato_paste", 110}, RecipeIngredient{"tomato_paste", 150}, RecipeIngredient{"eggplant", 100})
	for _, tc := range []struct {
		id              string
		home, buy, cost float64
	}{
		{"cheese_hard", 200, 3, 3}, {"tomato_paste", 140, 120, 64}, {"eggplant", 100, 0, 0},
	} {
		x := shopItemByID(t, p, tc.id)
		if x.Home != tc.home || x.Buy != tc.buy || x.Cost != tc.cost || x.AtHome != (tc.buy == 0) {
			t.Errorf("after stock %s: %+v", tc.id, x)
		}
	}
	paste := shopItemByID(t, p, "tomato_paste")
	if len(paste.Parts) != 2 || paste.Needed != 260 || paste.Uses[0].Amount != 260 {
		t.Errorf("purchase before combining needs: %+v", paste)
	}
	if p.Totals.Cost != 67 || p.Totals.HomeSaved != 220+75+65 {
		t.Errorf("stock savings: %+v", p.Totals)
	}
}

func TestPurchaseLegacyPlanAndEdit(t *testing.T) {
	c := purchaseTestCatalog(t)
	params := c.Normalize(Params{Country: "RU", Lang: "ru", Store: "pyaterochka", Adults: 1, Slots: []string{"dinner"}})
	plan := Plan{ID: "saved", Params: params, Lang: "ru", Country: CountryOf("RU"), Store: c.Stores[params.Store], Portions: 1}
	for day, recipe := range []Recipe{
		{ID: "eggplant_main", Title: "Баклажаны с сыром", Slot: "dinner", I18n: map[string]RecipeText{"en": {Title: "Baked eggplant"}},
			Ingredients: []RecipeIngredient{{"cheese_hard", 203}, {"tomato_paste", 120}, {"eggplant", 100}}},
		{ID: "eggplant_side", Title: "Рагу", Slot: "dinner", I18n: map[string]RecipeText{"en": {Title: "Stew"}},
			Ingredients: []RecipeIngredient{{"eggplant", 100}}},
	} {
		c.RecipeByID[recipe.ID] = recipe
		dish := c.dish(recipe, "dinner", c.pricerFor(params))
		plan.Days = append(plan.Days, Day{Index: day, Dishes: []Dish{dish}})
	}
	c.finish(&plan)
	// До появления версий покупали две пачки сыра и банку пасты.
	// Подробного расхода по каждому блюду в записи ещё не было.
	plan.ShoppingVersion = 0
	plan.PriceSource.Period = "2026-09"
	plan.Totals.Cost = 0
	for i := range plan.Shopping {
		g := &plan.Shopping[i]
		g.Cost = 0
		for j := range g.Items {
			x := &g.Items[j]
			x.Uses, x.Parts, x.UsedIn = nil, nil, nil
			x.Pieces, x.PieceWeight, x.ByWeight = 0, 0, false
			switch x.IngredientID {
			case "cheese_hard":
				x.Loose, x.Pack, x.Packs, x.Buy, x.Cost = false, 200, 2, 400, 410
			case "tomato_paste":
				x.Pack, x.Packs, x.Buy, x.Cost = 140, 1, 140, 68
			case "eggplant":
				x.Buy, x.Cost = 200, 50
			}
			g.Cost += x.Cost
		}
		plan.Totals.Cost += g.Cost
	}
	slices.Reverse(plan.Shopping)
	raw, err := json.Marshal(plan)
	if err != nil {
		t.Fatal(err)
	}
	var saved Plan
	if err := json.Unmarshal(raw, &saved); err != nil {
		t.Fatal(err)
	}
	local := c.Localize(saved, "en")
	checkShopAmounts(t, local)
	if local.ShoppingVersion != 0 || local.Totals.Cost != 528 || local.Totals != saved.Totals || local.PriceSource.Period != saved.PriceSource.Period {
		t.Fatalf("changed historical receipt: %+v %+v", local.Totals, local.PriceSource)
	}
	for _, g := range local.Shopping {
		var sum float64
		for _, x := range g.Items {
			old := shopItemByID(t, saved, x.IngredientID)
			if x.Cost != old.Cost || x.Buy != old.Buy || x.Packs != old.Packs || x.Pack != old.Pack || x.Loose != old.Loose ||
				x.Name != "Translated "+x.IngredientID || len(old.Uses) != 0 || x.Uses[0].Title != "Baked eggplant" || len(x.UsedIn) == 0 || x.UsedIn[0] != "Baked eggplant" {
				t.Fatalf("legacy item lost quantity, cost or new translation: %+v", x)
			}
			sum += x.Cost
		}
		if g.Cost != sum {
			t.Errorf("%s group = %v, items = %v", g.Category, g.Cost, sum)
		}
	}
	oldCheese := shopItemByID(t, local, "cheese_hard")
	oldPaste := shopItemByID(t, local, "tomato_paste")
	oldFruit := shopItemByID(t, local, "eggplant")
	if !oldCheese.ByWeight || oldFruit.Pieces != 1 || len(oldFruit.Uses) != 2 || len(oldPaste.Parts) != 0 ||
		len(oldPaste.SuggestedPacks) != 2 || !slices.Contains(oldPaste.SuggestedPacks, ShopPack{70, 1}) || !slices.Contains(oldPaste.SuggestedPacks, ShopPack{50, 1}) {
		t.Errorf("missing legacy shopping hints: %+v %+v %+v", oldCheese, oldPaste, oldFruit)
	}

	// Поменялся только расход баклажана. Не смешиваем старые цены сыра
	// и пасты с новыми ни при правке, ни при чтении устаревшей записи.
	edited, err := c.SetSkip(local, 1, true)
	if err != nil {
		t.Fatal(err)
	}
	saved.Days[1].Skipped = true
	for _, p := range []Plan{edited, c.Localize(edited, "ru"), c.Localize(saved, "en")} {
		checkShopAmounts(t, p)
		fruit := shopItemByID(t, p, "eggplant")
		paste := shopItemByID(t, p, "tomato_paste")
		if p.ShoppingVersion != 1 || p.Totals.Cost != 223+64+65 || fruit.Needed != 100 || fruit.Buy != 250 || len(fruit.Uses) != 1 ||
			shopItemByID(t, p, "cheese_hard").Buy != 203 || paste.Buy != 120 || len(paste.Parts) != 2 || len(paste.SuggestedPacks) != 0 {
			t.Fatalf("stale receipt after edit: %+v %+v %+v", p.Totals, fruit, paste)
		}
	}
}
