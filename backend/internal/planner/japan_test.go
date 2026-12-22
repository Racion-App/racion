package planner

import (
	"encoding/json"
	"math"
	"testing"

	"racion/internal/i18n"
)

func TestJapanMarket(t *testing.T) {
	c := testCatalog(t)
	c.addJapanMarket()
	c.addJapanMarket()
	stores := c.StoresOf("JP")
	if len(stores) != 1 || stores[0].Code != "jp_average" || stores[0].PriceIndex != 1 || stores[0].Name != i18n.T("ja", "store.jp_average") {
		t.Fatalf("unexpected stores: %+v", stores)
	}
	cy := CountryOf("JP")
	if cy.Currency != "JPY" || cy.Decimals != 0 || cy.Locale != "ja-JP" || cy.Money(1234.5) != "¥1,235" || cy.HasRegions {
		t.Fatalf("unexpected JP market: %+v", cy)
	}
	p := c.Normalize(Params{Country: "JP", Region: "643", Lang: "en", Store: "pyaterochka", BudgetMode: "week", BudgetValue: 10999.5})
	if p.Region != "" || p.Store != "jp_average" || p.Lang != "en" || p.BudgetValue != 11000 || c.budget(p, 2).PerDay != 786 {
		t.Fatalf("bad JP defaults: %+v", p)
	}
	if b := c.budget(Params{Country: "JP"}, 2); b.PerDay != 1400 || b.TargetWeek != 19600 {
		t.Fatalf("bad JP budget: %+v", b)
	}
	prices := c.LocalPrices("JP")
	if prices == nil || prices.Source != "price.jp" || prices.Period.Format("2006-01") != "2026-11" || len(prices.Pack) != len(japanQuotes) {
		t.Fatal("duplicate, invalid or missing quotes")
	}
	for _, q := range japanQuotes {
		ing := c.Ingredients[q.id]
		amount, matched := c.IngredientPrice(ing, "JP")
		if !matched || ing.Unit != q.unit || amount != math.Round(q.yen*ing.Pack/q.qty) {
			t.Fatalf("quote %v produced %v (matched=%v)", q, amount, matched)
		}
	}
	for id, expected := range map[string]float64{"milk": 247, "rice_round": 522, "eggs": 321, "chicken_thigh": 1413, "daikon": 110} {
		if price, _ := c.IngredientPrice(c.Ingredients[id], "JP"); price != expected {
			t.Errorf("%s: got ¥%v, want ¥%v", id, price, expected)
		}
	}
	for id, ing := range c.Ingredients {
		price, matched := c.IngredientPrice(ing, "JP")
		if price <= 0 || price != math.Round(price) || matched != (prices.Pack[id] > 0) {
			t.Errorf("%s: ¥%v, matched=%v", id, price, matched)
		}
	}
}

func TestJapanEstimates(t *testing.T) {
	c := NewCatalog()
	for _, id := range []string{"a", "b", "c", "d", "e", "extra", "wrong"} {
		c.Ingredients[id] = Ingredient{ID: id, Unit: "g", Price: 100, Pack: 200, Category: "meat"}
	}
	c.Ingredients["other"] = Ingredient{ID: "other", Unit: "g", Price: 100, Pack: 200, Category: "fish"}
	c.Ingredients["fish"] = Ingredient{ID: "fish", Unit: "g", Price: 100, Pack: 200, Category: "fish"}
	c.Ingredients["manual"] = Ingredient{ID: "manual", Unit: "g", Price: 100, Pack: 200, Category: "meat", Prices: map[string]float64{"JP": 41}}
	c.setJapanPrices([]japanQuote{
		{"a", "g", 100, 50}, {"b", "g", 100, 100}, {"c", "g", 100, 150}, {"other", "g", 100, 200},
		{"wrong", "ml", 100, 900}, {"d", "g", 0, 500}, {"e", "g", 100, -1}, {"missing", "g", 100, 1},
	}, japanPeriod)
	if len(c.LocalPrices("JP").Pack) != 4 {
		t.Fatal("invalid values counted as direct quotes")
	}
	for id, want := range map[string]float64{"extra": 200, "wrong": 200, "d": 200, "e": 200, "manual": 41, "fish": 250} {
		if value, matched := c.IngredientPrice(c.Ingredients[id], "JP"); matched || value != want {
			t.Errorf("%s: price=%v matched=%v", id, value, matched)
		}
	}
}

func TestJapanWeekAndSavedPlans(t *testing.T) {
	c := testCatalog(t)
	p := Params{Country: "RU", Lang: "ru", Store: "pyaterochka", Adults: 2, StartDate: "2026-12-21",
		Slots: []string{"breakfast", "lunch", "dinner"}, Equipment: []string{"stove", "oven", "microwave"}}
	saved := func(plan Plan) Plan {
		t.Helper()
		data, err := json.Marshal(plan)
		if err != nil {
			t.Fatal(err)
		}
		var fromDB Plan
		if err := json.Unmarshal(data, &fromDB); err != nil {
			t.Fatal(err)
		}
		return fromDB
	}
	old := saved(c.Build(p))
	c.addJapanMarket()
	localized := c.Localize(old, "ja")
	if localized.Country.Currency != "RUB" || localized.Store.Code != old.Store.Code || localized.Totals.Cost != old.Totals.Cost || localized.Budget != old.Budget {
		t.Fatal("existing Russian plan changed market, budget or cost")
	}
	p.Country, p.Lang, p.BudgetMode, p.BudgetValue = "JP", "ja", "perPersonDay", 1400
	plan := saved(c.Build(p))
	if plan.Country.Money(1234.5) != "¥1,235" || plan.Budget.TargetWeek != 19600 || plan.Store.Code != "jp_average" || len(plan.Days) != 7 || plan.Totals.Cost <= 0 {
		t.Fatalf("wrong plan: %s %+v, %d days, ¥%v", plan.Store.Code, plan.Budget, len(plan.Days), plan.Totals.Cost)
	}
	for _, day := range plan.Days {
		if len(day.Dishes) != 3 || day.Cost != math.Round(day.Cost) {
			t.Fatalf("bad day: %d", day.Index)
		}
	}
	var list []ShopItem
	var sum, measured float64
	for _, group := range plan.Shopping {
		list = append(list, group.Items...)
		for _, item := range group.Items {
			if item.Cost != math.Round(item.Cost) || item.Rosstat != (c.LocalPrices("JP").Pack[item.IngredientID] > 0) {
				t.Fatalf("bad line: %+v", item)
			}
			if !item.Pantry && !item.AtHome {
				sum += item.Cost
				if item.Rosstat {
					measured += item.Cost
				}
			}
		}
	}
	if plan.Totals.Cost != sum || c.ListCost(list, "JP", plan.Store.Code) != sum || measured <= 0 || measured >= sum || plan.PriceSource.Coverage != math.Round(measured/sum*100)/100 || plan.PriceSource.Name != i18n.T("ja", "price.jp") {
		t.Fatalf("receipt ¥%v, measured ¥%v, total ¥%v, source %+v", sum, measured, plan.Totals.Cost, plan.PriceSource)
	}
	en := c.Localize(plan, "en")
	if en.Country.Currency != "JPY" || en.Totals.Cost != sum || en.Store.Name != i18n.T("en", "store.jp_average") || en.Store.Name == plan.Store.Name {
		t.Fatal("translated Japanese plan changed cost or kept Japanese store name")
	}
}

func TestJapanBasketSource(t *testing.T) {
	c := testCatalog(t)
	c.addJapanMarket()
	for _, id := range []string{"oats", "milk"} {
		r := Recipe{ID: "test_" + id, Title: id, Slot: "breakfast", Ingredients: []RecipeIngredient{{id, 100}}}
		c.Recipes = append(c.Recipes, r)
		c.RecipeByID[r.ID] = r
		plan, err := c.BuildBasket([]BasketItem{{r.ID, 2}}, Params{Country: "JP", Lang: "ja"}, 2)
		if err != nil {
			t.Fatal(err)
		}
		source := plan.PriceSource
		if plan.Budget.PerDay != math.Round(plan.Totals.Cost/2) || plan.Totals.Cost <= 0 {
			t.Fatalf("invalid basket: %+v", plan.Budget)
		}
		if id == "oats" && (source.Name != i18n.T("ja", "price.curated") || source.Coverage != 0 || source.Period != "") {
			t.Errorf("estimate marked as measured: %+v", source)
		}
		if id == "milk" && (source.Name != i18n.T("ja", "price.jp") || source.Coverage != 1 || source.Period == "" || plan.Totals.Cost != 247) {
			t.Errorf("measured item missing: %+v", source)
		}
	}
}
