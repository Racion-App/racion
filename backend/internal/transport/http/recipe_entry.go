package http

import (
	"slices"

	"racion/internal/i18n"
	"racion/internal/planner"
)

type recipeEntryLinks struct {
	Prominent bool
	Table     bool
	Airfryer  bool
	Topic     string
	Label     string
}

func recipeEntry(rc planner.Recipe, l i18n.Lang) recipeEntryLinks {
	if !translatedCatalog(l) || !hasLang(rc, l) || rc.Own || rc.Hidden {
		return recipeEntryLinks{}
	}
	e := recipeEntryLinks{Prominent: true, Table: (l == "de" || l == "it") && !rc.IsJar()}
	if slices.Contains(rc.Equipment, "airfryer") {
		e.Airfryer = true
		e.Topic, e.Label = "airfryer", "recipe.more.airfryer"
	}
	return e
}

// Ссылка ведёт в реальную подборку рецепта. Язык страницы не определяет
// наличие прибора и не меняет сохранённые настройки кухни.
func (e *recipeEntryLinks) addTopic(slug string, l i18n.Lang) {
	if !e.Prominent || e.Topic != "" || (l != "de" && l != "it") {
		return
	}
	switch slug {
	case "new-year-table":
		e.Topic, e.Label = slug, "recipe.more.silvester"
	case "soups":
		e.Topic, e.Label = slug, "recipe.more.soups"
	}
}
