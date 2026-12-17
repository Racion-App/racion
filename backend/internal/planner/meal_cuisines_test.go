package planner

import (
	"slices"
	"testing"
)

func TestMealCuisinesAttendance(t *testing.T) {
	p := Params{
		Adults: 2, Slots: []string{"breakfast", "lunch", "dinner"},
		Members: []Member{{Slots: []string{"breakfast"}}, {Slots: []string{"lunch", "dinner"}}},
		Kids:    []Child{{AgeMonths: 108, Feeding: FeedShared, Away: AwaySchoolBoth}},
		DinnerPrefs: []DinnerPref{
			{"family", "france", "often"}, {"adult:0", "italy", "only"},
			{"adult:1", "japan", "often"}, {"child:0", "china", "twice"},
		},
	}
	for _, tc := range []struct {
		day  int
		slot string
		want []string
	}{
		{0, "breakfast", []string{"france", "italy"}},
		{1, "lunch", []string{"france", "japan"}},
		{5, "lunch", []string{"france", "japan", "china"}},
		{6, "dinner", nil},
	} {
		if got := mealCuisines(p, tc.day, tc.slot); got != dinnerBits(tc.want) {
			t.Errorf("%d %s: %v, want %v", tc.day, tc.slot, got.styles(), tc.want)
		}
	}
}

func TestMealCuisinesWithoutDinner(t *testing.T) {
	c := testCatalog(t)
	c.Recipes = nil
	for _, id := range []string{"one", "two", "three", "four", "five", "six", "seven", "eight"} {
		r := Recipe{ID: id, Title: id, Slot: "lunch", Tags: []string{"cuisine:japan"}, Ingredients: []RecipeIngredient{{"rice", 70}}}
		c.Recipes = append(c.Recipes, r)
		c.RecipeByID[id] = r
	}
	p := baseParams()
	p.Adults, p.Kids, p.Slots = 1, nil, []string{"lunch"}
	p.DinnerPrefs = []DinnerPref{{"family", "japan", "often"}, {"family", "asia", "often"}}
	plan := c.Build(p)
	if plan.MissingRequiredDinner() || len(plan.Params.DinnerPrefs) != 2 {
		t.Fatal("preferences lost")
	}
	for _, d := range plan.Days {
		if len(d.Dishes) != 1 || !slices.Equal(d.Dishes[0].Cuisines, []string{"asia", "japan"}) || len(d.Dishes[0].DinnerStyles) > 0 {
			t.Fatal("wrong lunch labels", d.Dishes)
		}
	}
	p.DinnerPrefs = []DinnerPref{{"adult:0", "france", "only"}}
	plan = c.Build(p)
	if plan.MissingRequiredDinner() || len(plan.Days[0].Dishes) != 1 || len(plan.Days[0].Dishes[0].Cuisines) > 0 {
		t.Fatal("dinner-only requirement must not remove or mislabel lunch")
	}
}
