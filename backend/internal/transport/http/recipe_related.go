package http

import (
	"slices"
	"strings"

	"racion/internal/i18n"
	"racion/internal/planner"
)

// Учитываем продукты и вид блюда. Соль, масло для жарки
// и специи сами по себе не делают два рецепта похожими.
func relatedRecipes(cat *planner.Catalog, rc planner.Recipe, l i18n.Lang) []planner.Recipe {
	ingredients := make(map[string]int, len(rc.Ingredients))
	for i, ri := range rc.Ingredients {
		id := ri.IngredientID
		if id == "" || cat.Ingredients[id].Pantry {
			continue
		}
		switch id {
		case "water", "salt", "sunflower_oil", "olive_oil", "black_pepper", "sugar", "garlic", "onion", "butter":
			if i != 0 {
				continue
			}
		}
		ingredients[id] = i + 1
	}
	if len(ingredients) == 0 {
		return nil
	}

	kid, jar := hasTag(rc, "kidmenu"), rc.IsJar()
	salad, soup, sweet := hasTag(rc, "salad"), hasTag(rc, "soup"), hasTag(rc, "sweet")
	// Салаты и супы в каталоге встречаются в разных приёмах пищи.
	// Десерт и несладкую закуску не объединяем даже при одной основе.
	type match struct{ index, score int }
	var top []match
	for i := range cat.Recipes {
		x := &cat.Recipes[i]
		sameKind := (salad && slices.Contains(x.Tags, "salad")) || (soup && slices.Contains(x.Tags, "soup"))
		if x.ID == rc.ID || x.Hidden || x.Own || (x.Slot != rc.Slot && !sameKind) || x.IsJar() != jar ||
			(!kid && !jar && sweet != slices.Contains(x.Tags, "sweet")) ||
			(salad && slices.Contains(x.Tags, "soup")) || (soup && slices.Contains(x.Tags, "salad")) ||
			!hasLang(*x, l) || slices.Contains(x.Tags, "kidmenu") != kid ||
			(jar && hasTag(*x, "preserve") != hasTag(rc, "preserve")) ||
			(kid && strings.HasPrefix(rc.ID, "wean_") != strings.HasPrefix(x.ID, "wean_")) {
			continue
		}
		score, common := 0, 0
		for j, ri := range x.Ingredients {
			rank := ingredients[ri.IngredientID]
			if rank == 0 {
				continue
			}
			common++
			score += 4
			if rank == 1 {
				score += 6
			}
			if j == 0 {
				score += 4
			}
		}
		if common == 0 {
			continue
		}
		if sameKind {
			score += 6
		}
		for _, tag := range []string{"sweet", "vegetarian", "vegan", "airfryer"} {
			if slices.Contains(rc.Tags, tag) && slices.Contains(x.Tags, tag) {
				score += 2
			}
		}
		// Одного второстепенного продукта без сходства блюд мало.
		if common == 1 && score < 8 {
			continue
		}
		if kid && kidMinAge(*x) > kidMinAge(rc) {
			continue
		}
		if strings.EqualFold(rc.LocalTitle(l), x.LocalTitle(l)) {
			continue
		}
		ix := 0
		for ix < len(top) && (top[ix].score > score || (top[ix].score == score && cat.Recipes[top[ix].index].ID < x.ID)) {
			ix++
		}
		if ix < 4 {
			top = slices.Insert(top, ix, match{i, score})
			if len(top) > 4 {
				top = top[:4]
			}
		}
	}
	out := make([]planner.Recipe, 0, len(top))
	for _, m := range top {
		out = append(out, cat.Recipes[m.index])
	}
	return out
}
