package http

import (
	"slices"
	"strings"

	"racion/internal/i18n"
	"racion/internal/planner"
)

// Step считается с единицы. Если редактор переставит шаги или заменит рецепт,
// проверка Match не даст показать старый совет рядом с чужой инструкцией.
type cookingHint struct {
	Step                    int
	Match, Question, Answer string
}

func recipeHint(rc planner.Recipe, l i18n.Lang) *cookingHint {
	if l != i18n.RU || rc.Own || rc.Hidden {
		return nil
	}
	h, ok := cookingHints[rc.ID]
	if !ok || h.Step < 1 || h.Step > len(rc.Steps) || !strings.Contains(strings.ToLower(rc.Steps[h.Step-1]), h.Match) {
		return nil
	}
	return &h
}

// Исправляем только известные фрагменты русской версии. У каталога и
// параллельных запросов может быть общий срез шагов.
func proofreadRecipe(id string, tx planner.RecipeText) planner.RecipeText {
	var from, to string
	switch id {
	case "salat_starikovskaya_eda":
		from, to = "Руккколу", "Рукколу"
	case "kid_milk_noodle_soup":
		from, to = "В小кастрюле", "В небольшой кастрюле"
	case "gribnoy_sup_letnee_nastroenie":
		from, to = "ореховго", "орехового"
	case "salat_iz_krasnoy_fasoli_s_bekonom":
		from, to = "в бекон-жире", "на вытопившемся из бекона жире"
	case "kid_pear_pumpkin_puree":
		from, to = "Груше снять кожицу", "Снять с груши кожицу"
	default:
		return tx
	}
	tx.Steps = slices.Clone(tx.Steps)
	for i, step := range tx.Steps {
		tx.Steps[i] = strings.ReplaceAll(step, from, to)
	}
	return tx
}
