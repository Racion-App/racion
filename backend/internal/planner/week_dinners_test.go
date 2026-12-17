package planner

import (
	"reflect"
	"slices"
	"testing"
)

func dinnerTestCatalog() *Catalog {
	c := NewCatalog()
	c.Ingredients["rice"] = Ingredient{ID: "rice", Unit: "g", Pack: 500, Price: 100, Kcal: 350}
	c.Ingredients["spice"] = Ingredient{ID: "spice", Unit: "g", Pack: 10, Price: 80, Pantry: true}
	c.Ingredients["nut"] = Ingredient{ID: "nut", Unit: "g", Pack: 100, Price: 20, Allergens: []string{"nuts"}}
	for _, id := range []string{"ge_tabaka", "ge_chashushuli_pork", "ge_chicken_walnut_sauce_bazhe", "tofu_stirfry", "lasagna_home", "ordinary"} {
		r := Recipe{ID: id, Slot: "dinner", Title: id, Ingredients: []RecipeIngredient{{"rice", 150}, {"spice", 2}}}
		if id == "ge_chicken_walnut_sauce_bazhe" {
			r.Ingredients = append(r.Ingredients, RecipeIngredient{"nut", 30})
		}
		c.Recipes = append(c.Recipes, r)
		c.RecipeByID[id] = r
	}
	return c
}

func TestWeekStrictCuisineThroughRepairSwapAndRepeat(t *testing.T) {
	c := dinnerTestCatalog()
	p := baseParams()
	p.Slots = []string{"dinner"}
	p.Kids = []Child{{AgeMonths: 108, Feeding: FeedShared, Allergens: []string{"nuts"}}}
	p.BudgetMode, p.BudgetValue = "week", 100
	p.DinnerPrefs = []DinnerPref{{"child:0", "georgia", "only"}, {"adult:1", "asia", "twice"}}
	plan := c.Build(p)
	assertWeek := func(q Plan) {
		t.Helper()
		if len(q.Days) != 7 || q.MissingRequiredDinner() {
			t.Fatal("missing dinner")
		}
		for _, day := range q.Days {
			if len(day.Dishes) != 1 {
				t.Fatalf("no dinner on %d", day.Index)
			}
			x := day.Dishes[0]
			if !slices.Equal(x.DinnerStyles, []string{"georgia"}) || (x.RecipeID != "ge_tabaka" && x.RecipeID != "ge_chashushuli_pork") {
				t.Fatalf("unexpected dinner: %+v", x)
			}
		}
	}
	assertWeek(plan)
	next, err := c.Swap(plan, 0, "dinner")
	if err != nil || next.Days[0].Dishes[0].RecipeID == plan.Days[0].Dishes[0].RecipeID {
		t.Fatal("swap", err)
	}
	assertWeek(next)
	if _, err := c.Swap(next, 0, "dinner"); err == nil {
		t.Error("suggested rejected or forbidden dish")
	}
	repeated, err := c.Repeat(next, "2027-01-18")
	if err != nil {
		t.Fatal(err)
	}
	assertWeek(repeated)
	repeated.Anonymize()
	if repeated.Params.DinnerPrefs != nil {
		t.Error("shared individual preferences")
	}
	if matchesSwapDinner(repeated.Params, repeated.Days[0].Dishes[0], c.RecipeByID["tofu_stirfry"]) {
		t.Error("could swap the Georgian dinner in a shared copy for a non-Georgian recipe")
	}
	p.ExcludeRecipes = []string{"ge_tabaka", "ge_chashushuli_pork"}
	if !c.Build(p).MissingRequiredDinner() {
		t.Fatal("no safe options, expected conflict")
	}
	p.ExcludeRecipes = nil
	p.DinnerPrefs[1].Frequency = "only"
	if !c.Build(p).MissingRequiredDinner() {
		t.Error("ignored conflicting mandatory styles")
	}
}

func TestWeekPantryPriceAndStock(t *testing.T) {
	c := dinnerTestCatalog()
	p := baseParams()
	p.Members = []Member{{Goal: "healthy", Appetite: "normal"}}
	p.Kids = nil
	p.Slots = []string{"dinner"}
	p.BudgetValue = 0
	p.DinnerPrefs = []DinnerPref{{"adult:0", "asia", "only"}}
	a := c.Build(p)
	p.BuyPantry = true
	b := c.Build(p)
	if a.Totals.PantryCost != 160 || b.Totals.PantryCost != 0 || b.Totals.Cost != a.Totals.Cost+160 || a.Seed == b.Seed {
		t.Fatalf("stock and purchase: %+v, %+v", a.Totals, b.Totals)
	}
	p.Have = []string{"spice"}
	withStock := c.Build(p)
	if withStock.Totals.Cost != b.Totals.Cost-80 {
		t.Fatalf("expected one pack already at home: %+v", withStock.Totals)
	}
	if !c.Ingredients["spice"].Pantry {
		t.Fatal("changed catalog")
	}
	repriced := c.Localize(withStock, "en")
	if repriced.Totals.Cost != withStock.Totals.Cost || repriced.Totals.PantryCost != 0 {
		t.Fatal("price changed on localization")
	}
	if !reflect.DeepEqual(withStock.Days, c.Build(p).Days) {
		t.Fatal("non-deterministic dinner plan")
	}
}

func TestWeekSchoolMealsAndMovingBetweenDays(t *testing.T) {
	c := testCatalog(t)
	for _, tc := range []struct {
		away             string
		breakfast, lunch bool
	}{
		{AwaySchool, false, true}, {AwaySchoolBreakfast, true, false}, {AwaySchoolBoth, true, true},
	} {
		p := baseParams()
		p.Kids = []Child{{AgeMonths: 108, Feeding: FeedShared, Away: tc.away}}
		p.Slots = []string{"breakfast", "lunch", "dinner"}
		q := c.Build(p)
		k := q.Params.Kids[0]
		if k.AwayOn(1, "breakfast") != tc.breakfast || k.AwayOn(3, "lunch") != tc.lunch || k.AwayOn(6, "breakfast") || k.AwayOn(6, "lunch") || k.AwayOn(2, "dinner") {
			t.Fatalf("bad school meals %v", tc)
		}
		check := func(plan Plan) {
			t.Helper()
			for i, day := range plan.Days {
				for _, dish := range day.Dishes {
					want := plan.SlotPortions[dish.Slot]
					if k.AwayOn(i, dish.Slot) {
						want = 2
					}
					if plan.portionsForDish(dish) != want {
						t.Fatalf("%s %d %s: %v want %v", tc.away, i, dish.Slot, plan.portionsForDish(dish), want)
					}
				}
			}
		}
		check(q)
		moved, err := c.Move(q, 1, 6, "breakfast")
		if err != nil {
			t.Fatal(err)
		}
		check(moved)
	}
}
