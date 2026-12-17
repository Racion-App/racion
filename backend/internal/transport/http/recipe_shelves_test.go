package http

import (
	"slices"
	"testing"

	"racion/internal/planner"
)

func TestShelfCriteria(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["food"] = planner.Ingredient{ID: "food", Kcal: 100, Unit: "g"}
	rc := planner.Recipe{ID: "supper", Image: "/supper.webp", Slot: "dinner", Ingredients: []planner.RecipeIngredient{{IngredientID: "food", Amount: 300}}}
	g := recipeShelf{Section: "calories", Slug: "dinner-300", Target: 300}
	for _, tc := range []struct {
		amount float64
		ok     bool
	}{{249, false}, {249.8, true}, {300, true}, {350, true}, {351, false}} {
		rc.Ingredients[0].Amount = tc.amount
		if got := g.matches(cat, rc); got != tc.ok {
			t.Errorf("%v kcal: %t", tc.amount, got)
		}
	}
	rc.Ingredients[0].Amount = 300
	rc.Slot = "lunch"
	if g.matches(cat, rc) {
		t.Error("wrong meal")
	}
	oven := recipeShelf{Equipment: "oven"}
	if oven.matches(cat, rc) {
		t.Error("missing equipment")
	}
	rc.Equipment = []string{"stove", "oven"}
	if !oven.matches(cat, rc) {
		t.Error("oven should match")
	}
	rc.Hidden = true
	if oven.matches(cat, rc) {
		t.Error("hidden recipe")
	}
	rc.Hidden = false
	rc.Own = true
	if oven.matches(cat, rc) {
		t.Error("user recipe")
	}
}

func TestShelfAvailabilityAndLinks(t *testing.T) {
	cat := planner.NewCatalog()
	for _, id := range budgetShelf.IDs[:4] {
		cat.RecipeByID[id] = planner.Recipe{ID: id, Slot: "breakfast", Image: "/photo.webp"}
		cat.Recipes = append(cat.Recipes, cat.RecipeByID[id])
	}
	if ids := budgetShelf.members(cat); !slices.Equal(ids, budgetShelf.IDs[:4]) {
		t.Errorf("available %v", ids)
	}
	hasBudget := func(l recipeMenuLink) bool { return l.Href == "/recipes/budget" }
	hasNoCook := func(l recipeMenuLink) bool { return l.Href == "/recipes/method/nocook" }
	got := shelfLinks(cat, budgetShelf.IDs[0])
	if !slices.ContainsFunc(got, hasBudget) || !slices.ContainsFunc(got, hasNoCook) {
		t.Errorf("backlinks %+v", got)
	}
	delete(cat.RecipeByID, budgetShelf.IDs[3])
	cat.Recipes = cat.Recipes[:3]
	if len(budgetShelf.members(cat)) != 0 || slices.ContainsFunc(shelfLinks(cat, budgetShelf.IDs[0]), hasBudget) {
		t.Error("sparse shelf must not appear")
	}
}

func TestTopicGroups(t *testing.T) {
	groups := map[string]string{}
	for _, group := range topicGroups {
		for _, slug := range group.Slugs {
			if prev, exists := groups[slug]; exists {
				t.Errorf("duplicate %s in %s and %s", slug, prev, group.Key)
			}
			groups[slug] = group.Key
		}
	}
	for _, topic := range topics {
		if groups[topic.Slug] == "" {
			t.Errorf("missing group for %s", topic.Slug)
		}
		delete(groups, topic.Slug)
	}
	if len(groups) != 0 {
		t.Errorf("unknown products %v", groups)
	}
}

func TestShelfDefinitions(t *testing.T) {
	paths := map[string]bool{}
	for _, g := range allRecipeShelves {
		if paths[g.path()] || (g.Section != "method" && len(g.IDs) < 4) || (g.Section == "method" && (g.Equipment == "" || g.CoverID == "")) || g.Title == "" || g.Description == "" || g.Tip == "" {
			t.Errorf("invalid shelf %s", g.path())
		}
		ids := map[string]bool{}
		for _, id := range g.IDs {
			if ids[id] {
				t.Errorf("duplicate %s in %s", id, g.path())
			}
			ids[id] = true
		}
		paths[g.path()] = true
	}
	for _, topic := range topics {
		path := "/recipes/from/" + topic.Slug
		if paths[path] {
			t.Errorf("duplicate %s", path)
		}
		paths[path] = true
		for _, l := range topicLangs {
			if topic.Name[string(l)] == "" || topic.Of[string(l)] == "" {
				t.Errorf("missing %s in %s", l, path)
			}
		}
	}
}
