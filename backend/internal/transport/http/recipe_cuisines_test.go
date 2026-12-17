package http

import (
	"slices"
	"testing"

	"racion/internal/planner"
)

func TestCuisineShelvesUsePlannerTags(t *testing.T) {
	cat := planner.NewCatalog()
	for _, r := range []planner.Recipe{
		{ID: "first", Slot: "breakfast", Tags: []string{"cuisine:japan"}},
		{ID: "as_ramen_chicken_egg", Slot: "lunch"},
		{ID: "new", Slot: "snack", Tags: []string{"cuisine:japan"}},
		{ID: "unrelated", Slot: "dinner", Tags: []string{"cuisine:china"}},
		{ID: "secret", Slot: "dinner", Hidden: true, Tags: []string{"cuisine:japan"}},
		{ID: "mine", Slot: "lunch", Own: true, Tags: []string{"cuisine:japan"}},
		{ID: "bar", Slot: "cocktail", Tags: []string{"cuisine:japan"}},
	} {
		cat.Recipes = append(cat.Recipes, r)
		cat.RecipeByID[r.ID] = r
	}
	seen := map[string]bool{}
	for _, shelf := range cuisineShelves {
		if !slices.Contains(planner.CuisineIDs(), shelf.Cuisine) || seen[shelf.Cuisine] || shelf.Slug == "" {
			t.Fatalf("invalid category %s", shelf.path())
		}
		seen[shelf.Cuisine] = true
		if shelf.Cuisine == "japan" {
			if ids := shelf.members(cat); !slices.Equal(ids, []string{"as_ramen_chicken_egg", "first", "new"}) {
				t.Fatal("featured, automatic or nonpublic members", ids)
			}
		}
	}
	if len(seen) != len(planner.CuisineIDs()) {
		t.Fatal("missing category")
	}
	tiles := (&Server{catalog: cat}).shelfTiles("cuisine")
	if len(tiles) != 3 {
		t.Fatalf("want two countries and Asia, got %v", tiles)
	}
	links := shelfLinks(cat, "new")
	for _, href := range []string{"/recipes/cuisine/japan", "/recipes/cuisine/asia"} {
		if !slices.ContainsFunc(links, func(l recipeMenuLink) bool { return l.Href == href }) {
			t.Errorf("missing link %s", href)
		}
	}
}
