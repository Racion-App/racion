package http

import (
	"racion/internal/i18n"
	"racion/internal/planner"
	"slices"
	"testing"
)

func TestHintBelongsToPublicStep(t *testing.T) {
	for id, h := range cookingHints {
		if h.Step < 1 || h.Question == "" || h.Answer == "" || h.Match == "" {
			t.Fatalf("incomplete hint %s", id)
		}
		rc := planner.Recipe{ID: id, Steps: make([]string, h.Step)}
		rc.Steps[h.Step-1] = h.Match
		if recipeHint(rc, i18n.RU) == nil || recipeHint(rc, "en") != nil {
			t.Errorf("language for %s", id)
		}
		rc.Own = true
		if recipeHint(rc, i18n.RU) != nil {
			t.Fatal("own recipe received a hint")
		}
		rc.Own = false
		rc.Steps[h.Step-1] = ""
		if recipeHint(rc, i18n.RU) != nil {
			t.Fatal("hint stayed after editing a step")
		}
		rc.Steps = nil
		if recipeHint(rc, i18n.RU) != nil {
			t.Fatal("hint stayed with no steps")
		}
	}
}

func TestProofreadLeavesOriginalSteps(t *testing.T) {
	tx := planner.RecipeText{Steps: []string{"В小кастрюле нагреть воду."}}
	edited := proofreadRecipe("kid_milk_noodle_soup", tx)
	if edited.Steps[0] != "В небольшой кастрюле нагреть воду." || tx.Steps[0] != "В小кастрюле нагреть воду." {
		t.Fatal("step copy")
	}
}

func TestRelatedIngredients(t *testing.T) {
	makeDish := func(id string, tags []string, ids ...string) planner.Recipe {
		r := planner.Recipe{ID: id, Title: id, Slot: "snack", Tags: tags}
		for _, id := range ids {
			r.Ingredients = append(r.Ingredients, planner.RecipeIngredient{IngredientID: id})
		}
		return r
	}
	source := makeDish("current", []string{"salad"}, "beans", "tomato", "salt")
	hidden := makeDish("hidden", []string{"salad"}, "beans", "tomato")
	hidden.Hidden = true
	best := makeDish("other", []string{"salad"}, "tomato", "beans")
	best.Slot = "dinner"
	cat := planner.NewCatalog()
	cat.Recipes = []planner.Recipe{
		source, hidden, makeDish("brownie", []string{"sweet"}, "beans"),
		makeDish("only salt", nil, "potato", "salt"), makeDish("soup", []string{"soup"}, "beans", "tomato"),
		makeDish("bean paste", nil, "beans"), best,
	}
	got := relatedRecipes(cat, source, i18n.RU)
	if len(got) != 2 || got[0].ID != "other" || got[1].ID != "bean paste" {
		t.Fatalf("unexpected order: %+v", got)
	}
	if len(relatedRecipes(cat, source, "en")) != 0 {
		t.Fatal("untranslated suggestion")
	}
	kid := makeDish("child", []string{"kidmenu", "age12"}, "apple")
	cat.Recipes = []planner.Recipe{makeDish("older", []string{"kidmenu", "age18"}, "apple"), makeDish("adult", nil, "apple")}
	if len(relatedRecipes(cat, kid, i18n.RU)) > 0 {
		t.Fatal("unrelated child suggestion")
	}
}

func TestCollectionGroupsKeepNewSlugs(t *testing.T) {
	cards := []collectionCard{{Slug: "kids-1-3"}, {Slug: "future"}, {Slug: "soups"}}
	var got []string
	for _, g := range groupTurkishCollections(cards) {
		for _, c := range g.Cards {
			got = append(got, c.Slug)
		}
	}
	if !slices.Equal(got, []string{"soups", "kids-1-3", "future"}) {
		t.Fatalf("sections: %v", got)
	}
}

func TestPortionTotals(t *testing.T) {
	c := planner.Country{Symbol: "₽"}
	totals := portionTotals(c, 12.4)
	if len(totals) != 12 || totals[0] != "На 1 порцию ≈ "+c.Money(12.4) || totals[3] != "На 4 порции ≈ "+c.Money(49.6) || totals[11] != "На 12 порций ≈ "+c.Money(148.8) {
		t.Errorf("wrong total: %v", totals)
	}
}
