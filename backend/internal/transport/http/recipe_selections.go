package http

import (
	"bytes"
	"net/http"
	"slices"
	"strconv"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/planner"
)

// Подтемы существуют только по явно заданной паре подборка/тема.
// Фильтры каталога и произвольные сочетания параметров адресов не создают.
type recipeSelection struct {
	Topics                                 []string
	Parent, Slug, Name, Description, Intro string
	Sections                               []selectionSection
}

type selectionSection struct {
	Heading, Note string
	IDs           []string
}

func (g recipeSelection) Path() string { return "/collection/" + g.Parent + "/" + g.Slug }

var selectionParents = map[string]string{
	"birthday-table":  "Стол на день рождения",
	"kids-party":      "Детский праздничный стол",
	"dacha-grill":     "Что приготовить на даче",
	"pp-breakfasts":   "Идеи для завтрака",
	"kids-1-3":        "Детское меню от года до трёх лет",
	"breakfast-ideas": "Что приготовить на завтрак",
	"desserts":        "Что приготовить на десерт",
	"new-year-table":  "Новогодний стол",
	"airfryer":        "Рецепты для аэрогриля",
	"protein":         "Белковое меню на неделю",
	"budget-week":     "Недорогие блюда",
	"dinner-ideas":    "Что приготовить на ужин",
	"quick20":         "Ужины за 20 минут",
}

// Один критерий для HTML, входящих ссылок, карты сайта и IndexNow.
// При снятии рецепта с публикации не оставляем пустую часть подборки.
func (g recipeSelection) available(cat *planner.Catalog) bool {
	for _, section := range g.Sections {
		count := 0
		for _, id := range section.IDs {
			if rc, ok := cat.RecipeByID[id]; ok && !rc.Hidden {
				count++
			}
		}
		if count < 2 {
			return false
		}
	}
	return len(g.Sections) > 0
}

func (s *Server) selectionLinks(parent, except string) []recipeMenuLink {
	var links []recipeMenuLink
	for _, g := range recipeSelections {
		if g.Parent == parent && g.Slug != except && g.available(s.catalog) {
			links = append(links, recipeMenuLink{g.Name, g.Path()})
		}
	}
	return links
}

func (s *Server) selectionsForTopic(topic string) []recipeMenuLink {
	var links []recipeMenuLink
	for _, g := range recipeSelections {
		if slices.Contains(g.Topics, topic) && g.available(s.catalog) {
			links = append(links, recipeMenuLink{g.Name, g.Path()})
		}
	}
	return links
}

func (s *Server) selectionsForRecipe(id string) []recipeMenuLink {
	var links []recipeMenuLink
	for _, g := range recipeSelections {
		for _, section := range g.Sections {
			if slices.Contains(section.IDs, id) && g.available(s.catalog) {
				links = append(links, recipeMenuLink{g.Name, g.Path()})
				break
			}
		}
	}
	return links
}

type selectionGroup struct {
	Heading, Note string
	Cards         []recipeCard
}

func (s *Server) selectionPage(w http.ResponseWriter, r *http.Request) {
	pl, ok := s.stableLocale(r)
	if !ok || pl.L != i18n.RU {
		s.notFoundPage(w, r)
		return
	}
	var g recipeSelection
	for _, candidate := range recipeSelections {
		if candidate.Parent == r.PathValue("parent") && candidate.Slug == r.PathValue("selection") {
			g = candidate
			break
		}
	}
	if !g.available(s.catalog) {
		s.notFoundPage(w, r)
		return
	}
	var groups []selectionGroup
	var cards []recipeCard
	var fastest, cheapest recipeCard
	var cover string
	for _, section := range g.Sections {
		group := selectionGroup{Heading: section.Heading, Note: section.Note}
		for _, id := range section.IDs {
			rc, ok := s.catalog.RecipeByID[id]
			if !ok || rc.Hidden {
				continue
			}
			c := s.card(rc, pl)
			if cover == "" {
				cover = c.Image
			}
			switch g.Parent {
			case "protein":
				_, protein, _, _ := s.catalog.Nutrition(rc)
				c.SelectionLabel = strconv.FormatFloat(protein, 'f', 0, 64) + " г белка"
			case "kids-1-3":
				if c.Kid {
					c.SelectionLabel = "от " + strconv.Itoa(kidMinAge(rc)) + " мес."
				}
			case "budget-week":
				if c.Money != "" {
					c.SelectionLabel = "4 порции ≈ " + formatMoney(pl.Country, c.Cost*4)
				}
			}
			if c.TimeMin > 0 && (fastest.ID == "" || c.TimeMin < fastest.TimeMin) {
				fastest = c
			}
			if c.Money != "" && (cheapest.ID == "" || c.Cost < cheapest.Cost) {
				cheapest = c
			}
			group.Cards = append(group.Cards, c)
		}
		groups = append(groups, group)
		cards = append(cards, group.Cards...)
	}
	rememberCountry(w, r)
	base := s.baseURL(r)
	parent := recipeMenuLink{selectionParents[g.Parent], "/collection/" + g.Parent}
	links := s.selectionLinks(g.Parent, g.Slug)
	switch g.Parent {
	case "kids-1-3":
		links = append(links, recipeMenuLink{"Завтраки без молока", "/collection/kids-1-3#breakfasts"})
	case "protein":
		links = append(links, recipeMenuLink{"Дневник питания", "/fitness"})
	case "budget-week":
		links = append(links, recipeMenuLink{"Меню на неделю для двоих", "/menu/budget"}, recipeMenuLink{"Собрать меню на свою сумму", "/collection/budget-week#budget-week"})
	case "new-year-table":
		links = append(links, recipeMenuLink{"Собрать стол по числу гостей", "/event/newyear"})
	}
	links = append(links, parent)
	title := g.Name + " — " + strconv.Itoa(len(cards)) + " " + i18n.Plural(pl.L, len(cards), "catalog.recipe") + " с фото · Рацион"
	desc := g.Description
	if cheapest.ID == "" {
		desc = g.Intro
	}
	data := map[string]any{
		"Base": pageBase{User: currentUser(r) != nil, Title: title, Description: desc,
			Canonical: base + g.Path(), OGImage: ogImage(base, cover), OGType: "article",
			JSONLD: collectionLD(base, pl, g.Name, desc, g.Parent+"/"+g.Slug, cards, nil, [2]string{parent.Label, base + parent.Href})},
		"L": pl.L, "P": pl.P, "Country": pl.Country, "NavRecipes": true, "Guide": g, "Parent": parent,
		"Sections": groups, "Count": len(cards), "Cover": cover, "Fastest": fastest, "Cheapest": cheapest, "Related": links,
	}
	var buf bytes.Buffer
	if err := pageTpl.ExecuteTemplate(&buf, "recipe_selection.html", data); err != nil {
		s.log.Error("recipe selection", zap.Error(err))
		s.errorPage(w, r, http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = buf.WriteTo(w)
}

// Порядок задаётся редакторским списком, в том числе внутри разделов.
type selectionChapter struct {
	Parent recipeMenuLink
	Links  []recipeMenuLink
}

func (s *Server) selectionIndex() []selectionChapter {
	var chapters []selectionChapter
	seen := make(map[string]bool)
	for _, g := range recipeSelections {
		if seen[g.Parent] {
			continue
		}
		seen[g.Parent] = true
		if links := s.selectionLinks(g.Parent, ""); len(links) > 0 {
			chapters = append(chapters, selectionChapter{
				Parent: recipeMenuLink{selectionParents[g.Parent], "/collection/" + g.Parent},
				Links:  links,
			})
		}
	}
	return chapters
}

var ingredientGuideIntro = map[string]string{
	"chicken-breast": "Если готовите грудку для салата, посмотрите сочетания с виноградом, ананасом и огурцом. Для горячего блюда выберите рубленые котлеты или филе с моцареллой.",
	"mince":          "Фарш можно разделить на несколько блюд. Часть пойдёт на тефтели в томатном соусе, остальное — на начинку для кабачков или перцев.",
	"zucchini":       "Для оладий натрите кабачок на тёрке, для лодочек разрежьте вдоль и выньте середину. В подборке есть варианты с сыром, мясной начинкой и рисом.",
}
