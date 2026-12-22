package http

import (
	"bytes"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
)

func TestTranslatedProductsOnlyForChangedText(t *testing.T) {
	cat := &planner.Catalog{Ingredients: map[string]planner.Ingredient{
		"tea":  {Name: "Чай", Names: map[string]string{"en": "Tea", "it": "Tè", "de": "Tee"}},
		"rice": {Name: "Рис", Names: map[string]string{"en": "Rice", "ja": "米"}},
	}}
	rc := planner.Recipe{Ingredients: []planner.RecipeIngredient{{IngredientID: "rice"}, {IngredientID: "tea"}}}
	for _, l := range []i18n.Lang{"ru", "en", "de", "fr"} {
		if got := translatedProducts(cat, rc, l); got != nil {
			t.Errorf("%s: unexpected lastmod change %v", l, got)
		}
	}
	if got := translatedProducts(cat, rc, "it"); len(got) != 2 || got[0] != "" || got[1] != "Tè" {
		t.Errorf("unexpected Italian ingredients %v", got)
	}
}

func TestRecipePlannerLinks(t *testing.T) {
	for _, l := range i18n.Langs {
		prefix := "/" + string(l)
		if l == i18n.RU {
			prefix = ""
		}
		home := prefix
		if home == "" {
			home = "/"
		}
		for _, kind := range []string{"normal", "own", "party", "airfryer"} {
			eligible := kind == "normal" || kind == "airfryer"
			var out bytes.Buffer
			rc := planner.Recipe{ID: "oatmeal_banana", Image: "/oatmeal.webp", Slot: "breakfast", Own: kind == "own", I18n: map[string]planner.RecipeText{string(l): {Title: "Dish"}}}
			if kind == "party" {
				rc.Tags = []string{"bar"}
			}
			if kind == "airfryer" {
				rc.Equipment = []string{"airfryer"}
			}
			entry := recipeEntry(rc, l)
			entry.addTopic("new-year-table", l)
			err := pageTpl.ExecuteTemplate(&out, "recipe.html", map[string]any{
				"Base": pageBase{}, "L": l, "P": prefix, "Country": planner.CountryOf(langCountry(l)),
				"R": rc, "Stats": domain.RecipeStats{}, "StarsOn": 0,
				"Steps": []stepView{{Number: 1, Text: "Step", HTML: "Step"}},
				"Kcal":  100.0, "Protein": 0.0, "Fat": 0.0, "Carb": 0.0, "Per100": 100.0,
				"PlanFromRecipe": planner.CanPlanFromRecipe(rc), "Entry": entry,
			})
			if err != nil {
				t.Fatalf("%s: %v", l, err)
			}
			h := out.String()
			want := home + "?s=1&amp;source=recipe"
			if l == i18n.RU {
				want += "&amp;lang=ru"
			}
			if eligible {
				want += "&amp;dish=" + rc.ID
				if translatedCatalog(l) && kind == "airfryer" {
					want += "&amp;equipment=airfryer"
				}
			}
			for _, needle := range []string{
				`href="` + want + `"`, `href="` + prefix + `/cook/` + rc.ID + `"`,
				`href="` + prefix + `/me?tab=family"`, `sitefoot__cta" href="` + home + `"`,
				`data-dec="` + i18n.Meta(l).Decimal + `"`,
			} {
				if !strings.Contains(h, needle) {
					t.Fatalf("%s (eligible %v): missing %s", l, eligible, needle)
				}
			}
			if strings.Count(h, `class="rpage__plan"`) != 1 || strings.Contains(h, "&amp;dish=") != eligible {
				t.Fatalf("%s: bad planner link", l)
			}
			table := kind == "party" && (l == "de" || l == "it")
			if strings.Contains(h, `data-table-start="`+rc.ID+`"`) != table || strings.Contains(h, `data-table-href="`+prefix+`/table"`) != table {
				t.Fatalf("%s (%s): wrong shopping list action", l, kind)
			}
			if table && !strings.Contains(h, `href="`+prefix+`/collection/new-year-table"`) {
				t.Fatalf("%s: missing seasonal link", l)
			}
			if translatedCatalog(l) && kind == "airfryer" && !strings.Contains(h, `href="`+prefix+`/collection/airfryer"`) {
				t.Fatalf("%s: missing air fryer link", l)
			}
			if strings.Contains(h, `class="sr-plan-entry"`) != (translatedCatalog(l) && eligible || table) {
				t.Fatalf("%s: unexpected second entry for eligible=%v", l, eligible)
			}
			if translatedCatalog(l) && eligible && strings.Count(h, `href="`+want+`"`) != 2 {
				t.Fatal("both entry points must select the same dish")
			}
		}
	}
}
