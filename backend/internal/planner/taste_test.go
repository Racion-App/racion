package planner

import (
	"slices"
	"testing"
)

func TestTasteDeckAndWeek(t *testing.T) {
	c := testCatalog(t)
	for i, r := range c.Recipes {
		r.Image = "/images/recipes/" + r.ID + ".webp"
		c.Recipes[i], c.RecipeByID[r.ID] = r, r
	}
	p := baseParams()
	p.Kids = nil
	p.Slots = []string{"breakfast", "lunch", "dinner"}
	deck := c.TasteDeck(p, nil)
	if len(deck) != 15 {
		t.Fatalf("deck size %d", len(deck))
	}
	var ids []string
	for i, card := range deck {
		if card.Slot != p.Slots[i%3] || slices.Contains(ids, card.ID) || len(card.Ingredients) == 0 || card.Image == "" {
			t.Fatal(card)
		}
		ids = append(ids, card.ID)
	}
	for _, card := range c.TasteDeck(p, ids) {
		if slices.Contains(ids, card.ID) {
			t.Fatal("repeated", card.ID)
		}
	}
	for _, n := range []int{1, 7, 15} {
		week, ok := c.BuildTaste(p, ids[:n], ids[n:])
		if !ok || len(week.Shopping) == 0 || len(week.Days) != 7 {
			t.Fatal("incomplete week")
		}
		chosen := map[string]bool{}
		for _, day := range week.Days {
			if len(day.Dishes) != 3 {
				t.Fatal("missing meal", day.Index)
			}
			for _, dish := range day.Dishes {
				if slices.Contains(ids[n:], dish.RecipeID) {
					t.Fatal("passed dish appears in week")
				}
				if dish.Picked {
					chosen[dish.RecipeID] = true
				}
			}
		}
		if len(chosen) != n {
			t.Fatalf("got %d of %d choices", len(chosen), n)
		}
	}
	p.ExcludeRecipes = ids
	if _, ok := c.BuildTaste(p, ids, nil); ok {
		t.Fatal("banned recipe")
	}
	p.ExcludeRecipes = nil
	p.Exclude = []string{c.RecipeByID[ids[0]].Ingredients[0].IngredientID}
	if _, ok := c.BuildTaste(p, ids[:1], nil); ok {
		t.Fatal("excluded ingredient")
	}
}

func TestTasteWeekEligibleOnly(t *testing.T) {
	for _, r := range []Recipe{{Hidden: true}, {Own: true}, {Tags: []string{"festive"}}, {Tags: []string{"filling"}}, {Tags: []string{"alcohol"}}, {Tags: []string{"sauce"}}, {Tags: []string{"bar"}}, {Jar: 1}} {
		r.Image, r.Slot = "photo", "dinner"
		if tasteRecipe(r) {
			t.Fatal(r)
		}
	}
}
