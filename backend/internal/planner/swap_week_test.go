package planner

import (
	"reflect"
	"slices"
	"testing"
)

// Среда и четверг приходятся на разные сессии заготовок. В тесте оставляем
// только их, чтобы проверить покупки и порции обоих дней без примеси недели.
func swapWeekFixture(t *testing.T) (*Catalog, Plan) {
	t.Helper()
	c := testCatalog(t)
	c.Recipes = []Recipe{
		{ID: "original", Title: "Куриные котлеты", Slot: "lunch", TimeMin: 30, Batch: true,
			Tags: []string{"poultry", "needs_side"}, Ingredients: []RecipeIngredient{{"chicken_breast", 180}}},
		{ID: "rice_side", Title: "Рис", Slot: "dinner", TimeMin: 20,
			Tags: []string{"side"}, Ingredients: []RecipeIngredient{{"rice", 70}}},
	}
	for _, r := range c.Recipes {
		c.RecipeByID[r.ID] = r
	}
	plan := c.Build(Params{Adults: 2, Slots: []string{"lunch"}, Prep: PrepTwo,
		BudgetMode: "week", BudgetValue: 4000, StartDate: "2026-09-21"})
	for d := range plan.Days {
		if d != 2 && d != 3 {
			plan.Days[d].Dishes = nil
		}
	}
	c.finish(&plan)
	if len(plan.Days[2].Dishes) != 1 || !plan.Days[2].Dishes[0].Batch || plan.Days[2].Dishes[0].Side == nil ||
		len(plan.Days[3].Dishes) != 1 || !plan.Days[3].Dishes[0].Leftover {
		t.Fatal("expected a batch lunch with a side and a leftover")
	}
	return c, plan
}

func swapWeekAdd(c *Catalog, r Recipe) {
	c.Recipes = append(c.Recipes, r)
	c.RecipeByID[r.ID] = r
}

func swapWeekNeeds(plan Plan) map[string]float64 {
	out := map[string]float64{}
	for _, group := range plan.Shopping {
		for _, item := range group.Items {
			out[item.IngredientID] = item.Needed
		}
	}
	return out
}

func assertSwapPair(t *testing.T, p Plan, mainID, sideID string) {
	t.Helper()
	a, b := p.Days[2].Dishes[0], p.Days[3].Dishes[0]
	if a.RecipeID != mainID || !a.Batch || a.Leftover || a.Side == nil || a.Side.RecipeID != sideID ||
		b.RecipeID != mainID || b.Batch || !b.Leftover || !b.WhyCode.Leftover || !reflect.DeepEqual(a.Side, b.Side) {
		t.Fatalf("batch and leftover disagree: %+v / %+v", a, b)
	}
	if a.Prep == nil || b.Prep != nil || a.Kcal != b.Kcal || a.Cost != b.Cost || a.Protein != b.Protein ||
		a.Fat != b.Fat || a.Carb != b.Carb || p.Days[3].CookMin != 0 || p.Days[2].Cost != p.Days[3].Cost {
		t.Fatalf("inconsistent leftover totals: %+v / %+v", a, b)
	}
}

func TestSwapWeekPairEitherDay(t *testing.T) {
	c, plan := swapWeekFixture(t)
	swapWeekAdd(c, Recipe{ID: "new_main", Title: "Котлеты из куриных бёдер", Slot: "lunch", TimeMin: 25, Batch: true,
		Tags: []string{"poultry", "needs_side"}, Ingredients: []RecipeIngredient{{"chicken_thigh", 150}}})
	for _, d := range []int{2, 3} {
		after, err := c.Swap(plan, d, "lunch")
		if err != nil {
			t.Fatal(err)
		}
		assertSwapPair(t, after, "new_main", "rice_side")
		if got := swapWeekNeeds(after); got["chicken_thigh"] != 600 || got["rice"] != 280 || got["chicken_breast"] != 0 {
			t.Fatalf("wrong basket: %v", got)
		}
		if got := swapWeekNeeds(plan); got["chicken_breast"] != 720 {
			t.Fatalf("changed original shopping: %v", got)
		}
		for _, key := range []string{"2:lunch", "3:lunch"} {
			if !slices.Contains(after.Rejected[key], "original") {
				t.Fatalf("missing rejection for %s", key)
			}
		}
		if got, err := c.Swap(after, 5-d, "lunch"); err == nil || err.Error() != "plan.noalt" || !reflect.DeepEqual(got, after) {
			t.Fatalf("exhausted swap should preserve the plan, err = %v", err)
		}
	}
}

func TestSwapSideEitherDayNoCycle(t *testing.T) {
	c, plan := swapWeekFixture(t)
	swapWeekAdd(c, Recipe{ID: "buckwheat_side", Title: "Гречка", Slot: "dinner", TimeMin: 25,
		Tags: []string{"side"}, Ingredients: []RecipeIngredient{{"buckwheat", 80}}})
	for _, d := range []int{2, 3} {
		after, err := c.SwapSide(plan, d, "lunch")
		if err != nil {
			t.Fatal(err)
		}
		assertSwapPair(t, after, "original", "buckwheat_side")
		if got := swapWeekNeeds(after); got["buckwheat"] != 320 || got["rice"] != 0 {
			t.Fatalf("wrong side amounts: %v", got)
		}
		if got, err := c.SwapSide(after, 5-d, "lunch"); err == nil || err.Error() != "plan.noalt" || !reflect.DeepEqual(got, after) {
			t.Fatalf("side swap cycled, err = %v", err)
		}
	}
}

func TestSwapWeekPairSplits(t *testing.T) {
	c, plan := swapWeekFixture(t)
	for _, r := range []Recipe{
		{ID: "one", Title: "Котлеты", Slot: "lunch", TimeMin: 35, Tags: []string{"needs_side"}, Ingredients: []RecipeIngredient{{"chicken_thigh", 160}}},
		{ID: "two", Title: "Тефтели", Slot: "lunch", TimeMin: 30, Tags: []string{"needs_side"}, Ingredients: []RecipeIngredient{{"ground_mixed", 120}}},
	} {
		swapWeekAdd(c, r)
	}
	after, err := c.Swap(plan, 3, "lunch")
	if err != nil {
		t.Fatal(err)
	}
	for day, session := range map[int]int{2: -1, 3: 2} {
		dish := after.Days[day].Dishes[0]
		if dish.Batch || dish.Leftover || dish.WhyCode.Batch || dish.WhyCode.Leftover || dish.Side == nil ||
			dish.Side.RecipeID != "rice_side" || dish.Prep == nil || dish.Prep.Session != session {
			t.Fatalf("day %d: %+v", day, dish)
		}
	}
	if got := swapWeekNeeds(after); got["rice"] != 280 || got["ground_mixed"] != 240 || got["chicken_thigh"] != 320 {
		t.Fatalf("wrong split basket: %v", got)
	}
}

func TestSwapWeekNoAlternativeBeforePrep(t *testing.T) {
	c, plan := swapWeekFixture(t)
	swapWeekAdd(c, Recipe{ID: "dessert", Title: "Пирог", Slot: "lunch", TimeMin: 10, Tags: []string{"dessert"}})
	swapWeekAdd(c, Recipe{ID: "blocked", Title: "Запеканка", Slot: "lunch", TimeMin: 10,
		Ingredients: []RecipeIngredient{{"eggs", 1}}})
	plan.Params.Exclude = []string{"eggs"}
	if got, err := c.Swap(plan, 2, "lunch"); err == nil || err.Error() != "plan.noalt" || !reflect.DeepEqual(got, plan) {
		t.Fatalf("no eligible substitute, err = %v", err)
	}
	// Рецепт не годится для хранения до среды, но подходит на каждый день.
	keep := 0
	swapWeekAdd(c, Recipe{ID: "fresh", Title: "Курица на сковороде", Slot: "lunch", KeepDays: &keep,
		TimeMin: 20, Ingredients: []RecipeIngredient{{"chicken_thigh", 140}}})
	after, err := c.Swap(plan, 2, "lunch")
	if err != nil || after.Days[2].Dishes[0].RecipeID != "fresh" || after.Days[3].Dishes[0].RecipeID != "fresh" {
		t.Fatalf("prep fallback missed the sole eligible recipe, err = %v", err)
	}
}

func TestSwapWeekIncompletePair(t *testing.T) {
	c, plan := swapWeekFixture(t)
	for _, d := range []int{2, 3} {
		broken := cloneDays(plan)
		broken.Days[5-d].Dishes = nil
		for _, swap := range []func(Plan, int, string) (Plan, error){c.Swap, c.SwapSide} {
			got, err := swap(broken, d, "lunch")
			if err == nil || !reflect.DeepEqual(got, broken) {
				t.Fatalf("day %d: changed incomplete pair, err = %v", d, err)
			}
		}
	}
}
