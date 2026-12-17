package planner

import (
	"math"
	"slices"
	"testing"
)

func TestWeeklySlotEnergy(t *testing.T) {
	if k := energyTarget(Day{}, "dinner", []string{"dinner"}, 2200); math.Abs(k-660) > .01 {
		t.Fatalf("dinner target=%f", k)
	}
	slots := []string{"breakfast", "lunch", "dinner"}
	var total float64
	for _, s := range slots {
		total += energyTarget(Day{}, s, slots, 2200)
	}
	if math.Abs(total-2200) > .01 {
		t.Fatalf("three meals=%f", total)
	}
	d := Day{Dishes: []Dish{{Slot: "breakfast", Kcal: 450}, {Slot: "lunch", Kcal: 880}, {Slot: "dinner", Kcal: 430}}}
	if k := energyTarget(d, "dinner", slots, 2200); math.Abs(k-870) > .01 {
		t.Fatalf("replace dinner=%f", k)
	}
	if k := energyTarget(d, "snack", SlotOrder, 2200); k > 300 {
		t.Fatalf("make-up snack=%f", k)
	}
}

func TestWeeklyPortionsMatchShopping(t *testing.T) {
	c := testCatalog(t)
	p := baseParams()
	p.Adults, p.Kids = 1, nil
	p.KcalTarget, p.Goal = 2232, "healthy"
	p.BudgetMode, p.BudgetValue = "week", 3000
	p.StartDate = "2026-12-21"
	p.Equipment = []string{"stove", "oven", "microwave"}
	p.Slots = SlotOrder[:3]
	plan := c.Build(p)
	checkWeeklyPortions(t, c, plan, normalPortionLimit, .15)
	t.Logf("target 3000, bought %.0f, %.0f kcal", plan.Totals.Cost, plan.Totals.KcalPerDay)
}

func TestHighWeeklyTarget(t *testing.T) {
	c := testCatalog(t)
	p := baseParams()
	p.Adults, p.Kids = 1, nil
	p.KcalTarget, p.Goal = 4800, "gain"
	p.BudgetMode, p.BudgetValue = "week", 2800
	p.StartDate = "2026-12-21"
	p.Equipment = []string{"stove", "oven", "microwave"}
	for _, slots := range [][]string{SlotOrder[:3], SlotOrder} {
		p.Slots = slots
		plan := c.Build(p)
		t.Logf("%d meals, bought %.0f, %.0f kcal", len(slots), plan.Totals.Cost, plan.Totals.KcalPerDay)
		if plan.Goal.KcalTarget != p.KcalTarget || plan.Budget.TargetWeek != p.BudgetValue || math.Abs(plan.Totals.KcalPerDay-p.KcalTarget) > .05*p.KcalTarget {
			t.Fatalf("target changed or missed: %v, %v, %v", plan.Goal.KcalTarget, plan.Budget.TargetWeek, plan.Totals.KcalPerDay)
		}
		checkWeeklyPortions(t, c, plan, 3.5, .10)
		next, err := c.Swap(plan, 0, "dinner")
		if err != nil {
			t.Fatal(err)
		}
		checkWeeklyPortions(t, c, next, 3.5, .10)
	}
}

func TestHighPortionLimits(t *testing.T) {
	c := testCatalog(t)
	p := Params{Adults: 1, KcalTarget: 4800}
	limit := weeklyPortionLimit(p)
	r := Recipe{Slot: "breakfast", Ingredients: []RecipeIngredient{{"eggs", .5}}}
	if c.Ingredients["eggs"].Unit != "pcs" {
		t.Fatal("expected an egg sold by the piece")
	}
	if x := c.portionScale(r, 500, 1400, limit, 1); x != 2 {
		t.Errorf("half an egg must scale to an integer, got %.2f", x)
	}
	if x := c.portionScale(r, 500, 1500, limit, 2); x != 3 {
		t.Errorf("two adults can share three eggs, got %.2f", x)
	}
	r.Ingredients = []RecipeIngredient{{"milk", 700}}
	if x := c.portionScale(r, 500, 1400, limit, 1); x*700 > 900 {
		t.Errorf("too large a volume, got %.2f", x)
	}
	p.Kids = []Child{{AgeMonths: 60, Feeding: FeedShared}}
	if weeklyPortionLimit(p) != 1 {
		t.Fatal("a custom adult target changed a child's portions")
	}
}

func checkWeeklyPortions(t *testing.T, c *Catalog, plan Plan, limit, tolerance float64) {
	t.Helper()
	p := plan.Params
	need := map[string]float64{}
	scaled := false
	for _, day := range plan.Days {
		if len(day.Dishes) != len(p.Slots) || math.Abs(day.Kcal-p.KcalTarget) > tolerance*p.KcalTarget {
			t.Fatalf("day %d: %v kcal from %d dishes", day.Index, day.Kcal, len(day.Dishes))
		}
		if len(day.PerMember) != 1 || day.PerMember[0] != day.Kcal {
			t.Fatalf("individual total: %v, day %v", day.PerMember, day.Kcal)
		}
		var cost float64
		for _, dish := range day.Dishes {
			count := plan.portionsForDish(dish)
			main := c.RecipeByID[dish.RecipeID]
			if dish.PortionScale > 1 {
				scaled = true
				k, prot, fat, carb := c.Nutrition(main)
				if count != dish.PortionScale || count > limit || math.Round(k*count) != dish.Kcal || math.Round(prot*count) != dish.Protein || math.Round(fat*count) != dish.Fat || math.Round(carb*count) != dish.Carb {
					t.Fatalf("incorrect portion of %s: %v", dish.Title, count)
				}
				for _, ri := range main.Ingredients {
					n := ri.Amount * count
					if c.Ingredients[ri.IngredientID].Unit == "pcs" && (limit == normalPortionLimit || math.Abs(n-math.Round(n)) > 1e-8) {
						t.Fatalf("scaled units in %s", dish.Title)
					}
				}
			}
			cost += dish.Cost
			// Отдельно суммируем съеденное, включая второй день, и сверяем с покупкой.
			add := func(r Recipe) {
				for _, ri := range r.Ingredients {
					need[ri.IngredientID] += count * ri.Amount
				}
			}
			add(main)
			if dish.Side != nil {
				add(c.RecipeByID[dish.Side.RecipeID])
			}
		}
		if math.Abs(day.Cost-cost) > .01 {
			t.Fatalf("price counted twice, %v vs %v", day.Cost, cost)
		}
	}
	if !scaled {
		t.Fatal("expected an adjusted portion")
	}
	for _, group := range plan.Shopping {
		for _, item := range group.Items {
			if math.Abs(item.Needed-need[item.IngredientID]) > .051 {
				t.Fatalf("%s: shopping=%v consumed=%v", item.Name, item.Needed, need[item.IngredientID])
			}
			delete(need, item.IngredientID)
		}
	}
	if len(need) > 0 {
		t.Fatalf("missing ingredients: %v", need)
	}
	var cost float64
	for _, group := range plan.Shopping {
		cost += group.Cost
	}
	if math.Abs(cost-plan.Totals.Cost) > .01 {
		t.Fatalf("packs cost %v, displayed %v", cost, plan.Totals.Cost)
	}
}

func TestWeeklyNoOneHome(t *testing.T) {
	c := testCatalog(t)
	p := baseParams()
	p.Kids = nil
	p.Members = []Member{{Goal: "healthy", Slots: []string{"lunch", "dinner", "snack"}}}
	plan := c.Build(p)
	for _, day := range plan.Days {
		if len(day.Dishes) != 3 || dishIndex(day, "breakfast") >= 0 || day.PerMember[0] != day.Kcal {
			t.Fatalf("day %d includes a meal nobody eats", day.Index)
		}
	}
	p.Slots = []string{"dinner"}
	p.Members = []Member{{Goal: "none", Slots: []string{"breakfast"}}, {Goal: "none", Slots: []string{"dinner"}}}
	plan = c.Build(p)
	if plan.SlotPortions["dinner"] != 1 || plan.Days[0].PerMember[0] != 0 {
		t.Fatalf("unexpected second diner: %v", plan.SlotPortions)
	}
}

func TestMarginalPackageCost(t *testing.T) {
	pr := testCatalog(t).pricerFor(Params{Country: "RU"})
	ing := Ingredient{ID: "beef", Pack: 600, Price: 628}
	for _, tc := range []struct {
		prev, add, want float64
		home            bool
	}{
		{0, 70, 628, false}, {70, 530, 0, false}, {600, 70, 628, false}, {0, 70, 0, true}, {600, 70, 628, true}, {0, 1200, 1256, false},
	} {
		var have []string
		if tc.home {
			have = []string{"beef"}
		}
		if got := addedCost(pr, ing, tc.prev, tc.add, have); got != tc.want {
			t.Errorf("%+v => %v", tc, got)
		}
	}
	ing.Loose = true
	ing.Price = 600
	if got := addedCost(pr, ing, 80, 40, nil); got != 100 {
		t.Errorf("loose item: %v", got)
	}
}

func TestWeeklySpecialDishesAndSides(t *testing.T) {
	p := Params{Wants: []string{"beet"}}
	r := Recipe{ID: "beet_snack", Slot: "dinner", Ingredients: []RecipeIngredient{{"beet", 250}, {"salt", 2}}}
	if weeklyCandidate(r, p, nil) || !weeklyCandidate(r, p, map[string]bool{r.ID: true}) {
		t.Fatal("product preference is not a request for a specific recipe")
	}
	for _, title := range []string{"Подлива из сока индейки", "Хрустящее чили-масло к любому блюду", "Тесто для пиццы на кефире", "Рис с маслом"} {
		if weeklySide(Recipe{Title: title, Tags: []string{"side"}}) != (title == "Рис с маслом") {
			t.Fatalf("side filter: %s", title)
		}
	}
	c := testCatalog(t)
	for _, id := range []string{"sesame_oil", "teriyaki", "seaweed_nori", "chocolate_spread", "protein_powder", "flour"} {
		if ing, ok := c.Ingredients[id]; !ok || ing.Pantry {
			t.Fatalf("should be included in the bill: %s", id)
		}
	}
	for _, id := range []string{"salt", "black_pepper", "sunflower_oil"} {
		if !c.Ingredients[id].Pantry {
			t.Fatalf("not a pantry staple: %s", id)
		}
	}
	p = baseParams()
	p.Kids = nil
	p.BudgetMode, p.BudgetValue = "week", 300
	p.Allergens = []string{"nuts", "fish"}
	p.Exclude = []string{"chicken_breast"}
	plan := c.Build(p)
	if plan.Totals.Cost <= p.BudgetValue || plan.Budget.TargetWeek != 300 {
		t.Fatalf("impossible budget masked: %+v", plan.Budget)
	}
	for _, day := range plan.Days {
		if len(day.Dishes) != len(p.Slots) {
			t.Fatalf("missing a meal on day %v", day.Index)
		}
		for _, dish := range day.Dishes {
			r := c.RecipeByID[dish.RecipeID]
			if !c.Allowed(r, plan.Params) || slices.Contains(r.Tags, "sauce") {
				t.Fatalf("forbidden recipe %v", r.ID)
			}
		}
	}
}
