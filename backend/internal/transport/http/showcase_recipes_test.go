package http

import (
	"slices"
	"strings"
	"testing"
)

func TestShowcaseRecipes(t *testing.T) {
	recipe := func(id string, minutes int) recipeCard {
		return recipeCard{ID: id, Title: id, Image: id + ".webp", TimeMin: minutes, Href: "/en/recipe/" + id, Money: "€2"}
	}
	cards := []recipeCard{
		recipe("first", 21), recipe("pasta_pesto_chicken", 20),
		recipe("no_photo", 10), recipe("drink", 5), recipe("jar", 20), recipe("kid", 5),
		recipe("lasagna_classic", 50), recipe("as_ramen_chicken_egg", 40),
		recipe("syrniki", 20), recipe("salmon_rice", 35),
		recipe("caesar_shrimp", 25), // Changed recipe: no longer quick.
		recipe("avocado_toast", 12), recipe("new", 17), recipe("new", 17),
		recipe("extra", 10), recipe("also_quick", 4),
	}
	cards[2].Image = ""
	cards[3].Slot = "cocktail"
	cards[4].Jar = true
	cards[5].Kid = true
	original := slices.Clone(cards)
	features, quick := showcaseRecipes(cards)
	ids := func(list []recipeCard) []string {
		var got []string
		for _, card := range list {
			if card.Href != "/en/recipe/"+card.ID || card.Money != "€2" {
				t.Errorf("lost localized fields for %s", card.ID)
			}
			got = append(got, card.ID)
		}
		return got
	}
	if got := ids(features); !slices.Equal(got, []string{"as_ramen_chicken_egg", "syrniki", "salmon_rice", "lasagna_classic"}) {
		t.Errorf("features = %v", got)
	}
	if got := ids(quick); !slices.Equal(got, []string{"pasta_pesto_chicken", "avocado_toast", "new", "extra"}) {
		t.Errorf("quick = %v", got)
	}
	if !slices.Equal(ids(cards), ids(original)) {
		t.Error("catalog reordered")
	}
	if featured, fast := showcaseRecipes(cards[:6]); len(featured) != 2 || len(fast) != 0 {
		t.Errorf("small catalog should not repeat cards: %v, %v", ids(featured), ids(fast))
	}
}

func TestShowcaseResultActions(t *testing.T) {
	guide := chefs.recipes[0].Card()
	for _, tc := range []struct {
		name       string
		card       recipeCard
		want, omit []string
	}{
		{
			"recipe",
			recipeCard{ID: "rice", Href: "/en/recipe/rice", Image: "/rice.webp", TimeLabel: "20 min", KcalLabel: "145 kcal", Money: "€2", Have: "Have all ingredients"},
			[]string{`href="/en/recipe/rice"`, `src="/rice.webp"`, "20 min", "145 kcal", "€2", "Have all ingredients", `data-table-add="rice"`},
			[]string{"data-guide", "#steps"},
		},
		{
			"guide",
			guide,
			[]string{"data-guide", guide.Href + "#steps", guide.SelectionLabel},
			[]string{"data-table-add", "sr-slot"},
		},
		{
			"preserve without photo",
			recipeCard{Jar: true, Slot_: "500 ml", KcalLabel: "6 months"},
			[]string{"sr-placeholder", "500 ml", "6 months"},
			[]string{"data-table-add", "data-guide", "<img"},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var out strings.Builder
			if err := pageTpl.ExecuteTemplate(&out, "sr-result", tc.card); err != nil {
				t.Fatal(err)
			}
			for _, s := range tc.want {
				if !strings.Contains(out.String(), s) {
					t.Errorf("missing %q", s)
				}
			}
			for _, s := range tc.omit {
				if strings.Contains(out.String(), s) {
					t.Errorf("unexpected %q", s)
				}
			}
		})
	}
}
