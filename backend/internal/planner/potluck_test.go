package planner

import "testing"

func TestPotluckShoppingAggregatesBeforeRounding(t *testing.T) {
	menu := PotluckMenu{
		Ingredients: map[string]PotluckIngredient{
			"egg":    {Name: "Яйца", Step: 10, Unit: "pcs"},
			"potato": {Name: "Картофель", Step: 100, Unit: "g"},
			"salt":   {Name: "Соль", Step: 1000, Unit: "g", Pantry: true},
		},
		Dishes: []PotluckDish{
			{Parts: []RecipeIngredient{{"egg", 3}, {"potato", 125}, {"salt", 0.5}}},
			{Parts: []RecipeIngredient{{"egg", 4}, {"potato", 110}}},
			{Title: "Лёд", Custom: true},
		},
	}
	if len(menu.Shopping(nil)) != 0 {
		t.Fatal("unassigned participant received groceries")
	}
	items := menu.Shopping([]int{0, 1, 2})
	if len(items) != 4 || !items[3].Pantry || items[3].Amount != 0.5 {
		t.Fatal(items)
	}
	want := map[string]float64{"egg": 10, "potato": 300, "salt": 0.5, "custom:Лёд": 0}
	for _, item := range items {
		v, ok := want[item.ID]
		if !ok || item.Amount != v {
			t.Fatal(item)
		}
		delete(want, item.ID)
	}
}

func TestPotluckOnlyPartyDay(t *testing.T) {
	c := testCatalog(t)
	course := []OccasionCourse{{Key: "salads", Base: 2, Pool: []string{"olivier", "crab_salad"}}}
	p := Params{Lang: "ru", Country: "RU", Equipment: []string{"stove"}, NewYear: &NewYearOptions{January: [3]int{4}, TableWine: true}}
	plan, err := c.BuildOccasionWithSeed(Occasion{ID: "newyear", Courses: course, January: [][]OccasionCourse{course}}, p, 8, 8)
	if err != nil {
		t.Fatal(err)
	}
	menu, ok := c.PotluckMenu(plan, "ru")
	if !ok || len(plan.Days) < 2 || len(menu.Dishes) != len(plan.Days[0].Dishes)+3 {
		t.Fatalf("expected the first day and three extras, got %d dishes", len(menu.Dishes))
	}
	for i, d := range plan.Days[0].Dishes {
		if menu.Dishes[i].Servings != d.Servings || menu.Dishes[i].RecipeID != d.RecipeID {
			t.Fatal(d)
		}
	}
	fruit := menu.Shopping([]int{len(plan.Days[0].Dishes)})
	if len(fruit) != 1 || fruit[0].ID != "mandarin" || fruit[0].Amount != 1600 {
		t.Fatal(fruit)
	}
	plan.Occasion = nil
	if _, ok = c.PotluckMenu(plan, "ru"); ok {
		t.Fatal("weekly plan exposed")
	}
}
