package http

import (
	"math"
	"testing"

	"racion/internal/i18n"
	"racion/internal/planner"
)

func TestShoppingPacksAndLeftovers(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["oats"] = planner.Ingredient{ID: "oats", Unit: "g", Pack: 400, Price: 47}
	cat.RecipeByID["other"] = planner.Recipe{ID: "other", Ingredients: []planner.RecipeIngredient{{IngredientID: "oats", Amount: 80}}}
	for _, tc := range []struct {
		grams               float64
		purchase, remainder string
		total               float64
		next                bool
	}{
		{70, "1 × 400 г", "330 г", 47, true},
		{320, "1 × 400 г", "80 г", 47, true},
		{380, "1 × 400 г", "20 г", 47, false},
		{400, "1 × 400 г", "", 47, false},
		{420, "2 × 400 г", "380 г", 94, true},
	} {
		lines := []ingredientLine{{Pantry: true}, {ID: "oats", Name: "Хлопья", Unit: "g", Amount: tc.grams, Cost: tc.grams * 47 / 400}}
		basket := shoppingFor(cat, lines, []recipeCard{{ID: "other"}}, pageLocale{L: i18n.RU})
		if basket == nil || len(basket.Items) != 1 || math.Abs(basket.Total-tc.total) > 1e-6 {
			t.Fatalf("%v г: %+v", tc.grams, basket)
		}
		item := basket.Items[0]
		if item.Purchase != tc.purchase || item.Remainder != tc.remainder || item.ShowNext != tc.next || item.NextAmount != 80 {
			t.Errorf("%v г: %+v", tc.grams, item)
		}
	}
}

func TestShoppingLooseAndMissingPrices(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["apple"] = planner.Ingredient{ID: "apple", Pack: 1000, Unit: "g", Loose: true}
	cat.Ingredients["lemon"] = planner.Ingredient{ID: "lemon", Pack: 1, Unit: "pcs", Loose: true}
	lines := []ingredientLine{{ID: "apple", Amount: 250, Unit: "g", Cost: 35}, {ID: "lemon", Amount: 1.5, Unit: "pcs", Cost: 30}}
	pl := pageLocale{L: i18n.RU}
	basket := shoppingFor(cat, lines, nil, pl)
	if basket == nil || len(basket.Items) != 2 || basket.Total != 75 || basket.Items[0].Remainder != "" || basket.Items[1].Cost != 40 {
		t.Fatalf("%+v", basket)
	}
	if shoppingFor(cat, lines, nil, pageLocale{L: "en"}) != nil {
		t.Fatal("untranslated estimate")
	}
	lines[1].Cost = 0
	if shoppingFor(cat, lines, nil, pl) != nil {
		t.Fatal("partial estimate")
	}
}

func TestPantryOnlyPrice(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["flour"] = planner.Ingredient{ID: "flour", Pantry: true, Pack: 1000, Unit: "g", Price: 60}
	r := planner.Recipe{Ingredients: []planner.RecipeIngredient{{IngredientID: "flour", Amount: 200}}}
	if _, ok := recipePrice(cat, r, "RU"); ok {
		t.Fatal("missing price book")
	}
	cat.SetPriceBook(&planner.PriceBook{})
	if cost, ok := recipePrice(cat, r, "RU"); !ok || math.Abs(cost-12) > 1e-6 {
		t.Errorf("got %v, %v", cost, ok)
	}
	cat.Ingredients["egg"] = planner.Ingredient{ID: "egg", Pack: 10, Unit: "pcs", Price: 90}
	r.Ingredients = append(r.Ingredients, planner.RecipeIngredient{IngredientID: "egg", Amount: 1})
	if cost, ok := recipePrice(cat, r, "RU"); !ok || math.Abs(cost-9) > 1e-6 {
		t.Errorf("mixed recipe: %v, %v", cost, ok)
	}
}
