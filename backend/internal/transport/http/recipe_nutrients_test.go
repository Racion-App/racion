package http

import (
	"testing"

	"racion/internal/i18n"
	"racion/internal/planner"
)

func TestRecipeNutrients(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["egg"] = planner.Ingredient{ID: "egg", Name: "Яйцо", Unit: "pcs", Kcal: 80, Protein: 6}
	cat.Ingredients["water"] = planner.Ingredient{ID: "water", Name: "Вода", Unit: "ml"}
	cat.Ingredients["flour"] = planner.Ingredient{ID: "flour", Name: "Мука", Unit: "g", Kcal: 340, Protein: 10}
	cat.Ingredients["milk"] = planner.Ingredient{ID: "milk", Name: "Молоко", Unit: "ml", Kcal: 60, Protein: 3}
	r := planner.Recipe{ID: "test", Ingredients: []planner.RecipeIngredient{
		{IngredientID: "egg", Amount: .5},
		{IngredientID: "water", Amount: 10},
		{IngredientID: "flour", Amount: 50},
		{IngredientID: "milk", Amount: 125},
	}}
	rows := recipeNutrients(cat, r, i18n.RU)
	if len(rows) != 3 || rows[0].Line != 3 || rows[1].Line != 4 || rows[2].Line != 1 || rows[0].Name != "Мука" {
		t.Fatalf("ingredient order and links: %+v", rows)
	}
	energy, protein, _, _ := cat.Nutrition(r)
	if energy != 285 || protein != 11.75 || rows[0].Energy+rows[1].Energy+rows[2].Energy != energy || rows[2].Protein != 3 || rows[1].Protein != 3.75 {
		t.Fatalf("per ingredient mismatch: %+v, %v %v", rows, energy, protein)
	}
	if rows[0].EnergyShare(energy) != 59.65 || rows[1].ProteinText() != "3,8" || rows[2].CaloriesText() != "40" || nutrientText(0.01) != "<0,1" || rows[2].EnergyShare(0) != 0 {
		t.Errorf("wrong rounding or fraction")
	}
	if recipeNutrients(cat, r, "en") != nil {
		t.Error("unexpected Russian block")
	}
	r.Own = true
	if recipeNutrients(cat, r, i18n.RU) != nil {
		t.Error("own recipe")
	}
	r.Own = false
	r.Hidden = true
	if recipeNutrients(cat, r, i18n.RU) != nil {
		t.Error("hidden recipe")
	}
	r.Hidden = false
	delete(cat.Ingredients, "milk")
	if recipeNutrients(cat, r, i18n.RU) != nil {
		t.Error("incomplete ingredients")
	}
}

func TestRecipeHintFollowsInstruction(t *testing.T) {
	r := planner.Recipe{ID: "a_lya_fondyu", Steps: []string{"Разогреть духовку до 180 °C. Срезать у булочки верхушку и аккуратно вынуть мякиш, оставив стенки около 1 см."}}
	if h := recipeHint(r, i18n.RU); h == nil || h.Step != 1 {
		t.Fatal("missing bread tip")
	}
	r.Steps[0] = "Разогреть духовку до 180 °C. Подготовить форму."
	if recipeHint(r, i18n.RU) != nil {
		t.Fatal("stale bread tip")
	}
	r.Hidden = true
	r.Steps[0] = cookingHints[r.ID].Match
	if recipeHint(r, i18n.RU) != nil {
		t.Fatal("hidden recipe hint")
	}
}
