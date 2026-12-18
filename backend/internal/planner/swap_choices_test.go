package planner

import (
	"encoding/json"
	"fmt"
	"math"
	"reflect"
	"slices"
	"strings"
	"testing"
)

func checkedSwapChoice(t *testing.T, c *Catalog, before Plan, day int, slot string, v SwapOption) Plan {
	t.Helper()
	after, err := c.SwapTo(before, day, slot, v.Dish.RecipeID)
	if err != nil {
		t.Fatal(err)
	}
	cell, err := findSwapCell(before, day, slot)
	if err != nil {
		t.Fatal(err)
	}
	old, got := before.Days[cell.day].Dishes[cell.index], after.Days[cell.day].Dishes[cell.index]
	if after.Days[cell.day].Kcal != v.DayKcal || !slices.Equal(after.Days[cell.day].PerMember, v.PerMember) {
		t.Fatal("day or family calories differ from preview")
	}
	if !reflect.DeepEqual(got, v.Dish) ||
		v.KcalDelta != got.Kcal-old.Kcal || math.Abs(v.CostDelta-(after.Totals.Cost-before.Totals.Cost)) > 1e-6 {
		t.Fatalf("%s preview differs: cost %v vs %v, kcal %v vs %v", got.RecipeID, v.CostDelta, after.Totals.Cost-before.Totals.Cost, v.KcalDelta, got.Kcal-old.Kcal)
	}
	if v.Paired != (cell.pair >= 0) || (v.SecondDish != nil) != (v.Paired && !got.Batch) {
		t.Fatalf("batch mismatch: %+v", v)
	}
	if v.SecondDish != nil && !reflect.DeepEqual(after.Days[cell.pair].Dishes[cell.pairIndex], *v.SecondDish) {
		t.Fatal("second recipe differs from preview")
	}
	ids := func(p Plan) map[string]bool {
		out := map[string]bool{}
		for _, group := range p.Shopping {
			for _, item := range group.Items {
				if !item.AtHome && !item.Pantry && item.Buy > 0 {
					out[item.IngredientID] = true
				}
			}
		}
		return out
	}
	newIDs := ids(after)
	for id := range ids(before) {
		delete(newIDs, id)
	}
	if v.NewProducts != len(newIDs) || after.Swaps != before.Swaps+1 || after.Params.TasteMemory != nil || after.Params.taste != nil {
		t.Fatalf("%s new products %d vs %d, swaps %d", got.RecipeID, v.NewProducts, len(newIDs), after.Swaps)
	}
	return after
}

func TestSwapChoicesIncludeSelectedPantry(t *testing.T) {
	c, plan := swapWeekFixture(t)
	rice := c.Ingredients["rice"]
	rice.Pantry = true
	c.Ingredients["rice"] = rice
	c.finish(&plan)
	swapWeekAdd(c, Recipe{ID: "chicken", Title: "Курица", Slot: "lunch", TimeMin: 25, Batch: true,
		Ingredients: []RecipeIngredient{{"chicken_breast", 180}}})
	for _, selected := range [][]string{nil, {"rice"}} {
		page, err := c.SwapOptions(plan, 2, "lunch", "all", "", 0, selected...)
		if err != nil || len(page.Items) != 1 {
			t.Fatalf("no preview: %v", err)
		}
		after, err := c.SwapTo(plan, 2, "lunch", "chicken")
		if err != nil {
			t.Fatal(err)
		}
		want := swapTotal(after, selected) - swapTotal(plan, selected)
		if got := page.Items[0].CostDelta; got != want || (len(selected) > 0 && got >= 0) {
			t.Fatalf("pantry %v: got %v, want %v", selected, got, want)
		}
	}
}

func TestSwapChoicesPairAndFilters(t *testing.T) {
	c, p := swapWeekFixture(t)
	for _, r := range []Recipe{
		{ID: "rice", Title: "Тушёная курица с рисом", Slot: "lunch", TimeMin: 25, Batch: true, Image: "/rice.webp",
			Ingredients: []RecipeIngredient{{"chicken_breast", 160}, {"rice", 70}}},
		{ID: "lighter", Title: "Плов с рисом", Slot: "lunch", TimeMin: 20, Batch: true, Ingredients: []RecipeIngredient{{"rice", 75}}},
		{ID: "fresh", Title: "Рисовая каша", Slot: "lunch", TimeMin: 20, Ingredients: []RecipeIngredient{{"rice", 75}}},
		{ID: "cutlets", Title: "Котлеты", Slot: "lunch", TimeMin: 40, Tags: []string{"needs_side"}, Ingredients: []RecipeIngredient{{"chicken_thigh", 200}}},
		{ID: "new_main", Title: "Куриные бёдра", Slot: "lunch", TimeMin: 25, Batch: true, Tags: []string{"poultry", "needs_side"}, Ingredients: []RecipeIngredient{{"chicken_thigh", 150}}},
	} {
		swapWeekAdd(c, r)
	}
	p.Params.Favorites = []string{"rice"}
	p.Params.TasteMemory = []TasteSignal{{RecipeID: "lighter", Member: 1, Favorite: true}, {RecipeID: "cutlets", Member: 3, Favorite: true}}
	before, _ := json.Marshal(p)
	for _, tc := range []struct {
		filter, query string
		want          []string
	}{
		{"all", "", []string{"cutlets", "lighter", "new_main", "rice"}},
		{"same", "", []string{"lighter", "rice"}},
		{"faster", "", []string{"lighter", "new_main", "rice"}},
		{"favorites", "", []string{"lighter", "rice"}},
		{"all", "  ТУШЕНая  филе  ", []string{"rice"}},
		{"all", "котл рис", []string{"cutlets"}},
		{"cheaper", "плов", []string{"lighter"}},
		{"cheaper", "тушёная", []string{}},
	} {
		options, err := c.SwapOptions(p, 3, "lunch", tc.filter, tc.query, 0)
		if err != nil || options.Items == nil || options.Total != len(options.Items) {
			t.Fatalf("%s %q: %+v %v", tc.filter, tc.query, options, err)
		}
		var ids []string
		for _, v := range options.Items {
			ids = append(ids, v.Dish.RecipeID)
			after := checkedSwapChoice(t, c, p, 3, "lunch", v)
			switch v.Dish.RecipeID {
			case "rice":
				if !v.Favorite || v.Image != "/rice.webp" || v.CostDelta != 0 {
					t.Fatalf("same packs with smaller quantity: %+v", v)
				}
			case "new_main":
				assertSwapPair(t, after, "new_main", "rice_side")
			}
		}
		slices.Sort(ids)
		if !slices.Equal(ids, tc.want) {
			t.Fatalf("%s %q: %v, want %v", tc.filter, tc.query, ids, tc.want)
		}
	}
	untouched, _ := json.Marshal(p)
	if string(before) != string(untouched) {
		t.Fatal("preview mutated input")
	}
	if _, err := c.SwapTo(p, 2, "lunch", "fresh"); err == nil {
		t.Fatal("bypassed prep filter")
	}
}

func TestSwapChoicesRejectIneligible(t *testing.T) {
	c := dinnerTestCatalog()
	ing := c.Ingredients["rice"]
	ing.Category = "grains"
	c.Ingredients["rice"] = ing
	p := baseParams()
	p.Slots = []string{"dinner"}
	p.Kids = []Child{{AgeMonths: 108, Feeding: FeedShared, Allergens: []string{"nuts"}}}
	p.DinnerPrefs = []DinnerPref{{"child:0", "georgia", "only"}}
	plan := c.Build(p)
	options, err := c.SwapOptions(plan, 0, "dinner", "all", "", 0)
	if err != nil || options.Total != 1 {
		t.Fatalf("strict dinner: %+v %v", options, err)
	}
	good := options.Items[0]
	after := checkedSwapChoice(t, c, plan, 0, "dinner", good)
	if after.MissingRequiredDinner() {
		t.Fatal("lost dinner preference")
	}
	for _, id := range []string{"", plan.Days[0].Dishes[0].RecipeID, "ge_chicken_walnut_sauce_bazhe", "ordinary", "lasagna_home", "missing"} {
		if got, err := c.SwapTo(plan, 0, "dinner", id); err == nil || !reflect.DeepEqual(got, plan) {
			t.Fatalf("accepted %q or mutated plan", id)
		}
	}
	none, err := c.SwapOptions(after, 0, "dinner", "all", "", 0)
	if err != nil || none.Items == nil || none.Total != 0 {
		t.Fatalf("expected no remaining eligible dinners: %+v, %v", none, err)
	}
	plan.Days[0].Skipped = true
	if _, err := c.SwapTo(plan, 0, "dinner", good.Dish.RecipeID); err == nil {
		t.Fatal("accepted a skipped meal")
	}
}

func TestSwapFavoritesRequireEligibilityAndAttendance(t *testing.T) {
	c, plan := swapWeekFixture(t)
	plan.Params.Slots = []string{"lunch", "dinner"}
	plan.Params.Members = []Member{{}, {Slots: []string{"dinner"}}}
	plan.Params.ExcludeRecipes = []string{"excluded"}
	plan.Params.Exclude = []string{"eggs"}
	for _, id := range []string{"present", "absent", "excluded", "hidden", "blocked", "equipment"} {
		r := Recipe{ID: id, Title: "Плов", Slot: "lunch", TimeMin: 30, Batch: true, Ingredients: []RecipeIngredient{{"rice", 70}}}
		member := 1
		switch id {
		case "absent":
			member = 2
		case "hidden":
			r.Hidden = true
		case "blocked":
			r.Ingredients = append(r.Ingredients, RecipeIngredient{"eggs", 1})
		case "equipment":
			r.Equipment = []string{"blender"}
		}
		swapWeekAdd(c, r)
		plan.Params.TasteMemory = append(plan.Params.TasteMemory, TasteSignal{RecipeID: id, Member: member, Favorite: true})
	}
	options, err := c.SwapOptions(plan, 2, "lunch", "favorites", "", 0)
	if err != nil || len(options.Items) != 1 || options.Items[0].Dish.RecipeID != "present" {
		t.Fatalf("unexpected favorites: %+v %v", options, err)
	}
	for _, id := range []string{"excluded", "hidden", "blocked", "equipment"} {
		if _, err := c.SwapTo(plan, 2, "lunch", id); err == nil {
			t.Errorf("accepted ineligible favorite %q", id)
		}
	}
}

func TestSwapChoicesPagesAndTotals(t *testing.T) {
	c := testCatalog(t)
	p := baseParams()
	p.Have = []string{"rice", "chicken_breast", "eggs"}
	p.Kids = append(p.Kids, Child{AgeMonths: 30, Feeding: FeedSeparate})
	p.BuyPantry = true
	plan := c.Build(p)
	for _, slot := range p.Slots {
		seen := map[string]bool{}
		for offset := 0; ; offset += 6 {
			page, err := c.SwapOptions(plan, 0, slot, "all", "", offset)
			if err != nil || len(page.Items) != min(6, page.Total-offset) {
				t.Fatalf("bad page: %d offset %d: %v", page.Total, offset, err)
			}
			for i, v := range page.Items {
				if seen[v.Dish.RecipeID] {
					t.Fatal("duplicate id")
				}
				seen[v.Dish.RecipeID] = true
				if i == 0 {
					checkedSwapChoice(t, c, plan, 0, slot, v)
				}
			}
			if len(seen) == page.Total {
				break
			}
		}
		if len(seen) == 0 {
			t.Fatalf("no %s choices", slot)
		}
	}
	if _, err := c.SwapOptions(plan, 0, "dinner", "all", strings.Repeat("ё", 81), 0); err == nil {
		t.Fatal("accepted long search")
	}
	page, err := c.SwapOptions(plan, 0, "dinner", "all", "", math.MaxInt)
	if err != nil || len(page.Items) != 0 {
		t.Fatalf("offset: %v %v", page, err)
	}
}

func BenchmarkSwapChoices(b *testing.B) {
	c := testCatalog(b)
	plan := c.Build(baseParams())
	recipes := slices.Clone(c.Recipes)
	for i := 0; len(c.Recipes) < 2500; i++ {
		r := recipes[i%len(recipes)]
		if IsSide(r) {
			continue
		}
		r.ID = fmt.Sprintf("copy_%d", i)
		swapWeekAdd(c, r)
	}
	for i := range MaxTasteSignals {
		plan.Params.TasteMemory = append(plan.Params.TasteMemory, TasteSignal{RecipeID: c.Recipes[i].ID, Cooked: 1})
	}
	b.ReportAllocs()
	for b.Loop() {
		results, err := c.SwapOptions(plan, 0, "dinner", "all", "", 0)
		if err != nil || len(results.Items) != 6 {
			b.Fatal(err)
		}
		b.ReportMetric(float64(results.Total), "choices")
	}
}
