package http

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strconv"
	"strings"
	"time"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
)

// pagesLoop — сверка страниц с записанными версиями (service.PageVersions) при старте и раз в 10 минут:
// так дату и пинг в IndexNow получают и рецепты нового деплоя, и правки из админки, и готовые переводы.
func (s *Server) pagesLoop() {
	if s.svc.Pages == nil {
		return
	}
	for {
		ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		if n, err := s.svc.Pages.Sync(ctx, s.pageList()); err != nil {
			s.log.Warn("pages sync", zap.Error(err))
		} else if n > 0 {
			s.log.Info("pages changed", zap.Int("count", n))
		}
		cancel()
		time.Sleep(10 * time.Minute)
	}
}

// Названия продуктов хранятся отдельно от JSON рецепта. У новых переводов
// меняем lastmod только там, где текст отличается от прежнего английского
// варианта. Русский, английский и немецкий словари уже выводились раньше.
func translatedProducts(cat *planner.Catalog, rc planner.Recipe, l i18n.Lang) []string {
	if l == i18n.RU || l == "en" || l == "de" {
		return nil
	}
	var names []string
	for i, ri := range rc.Ingredients {
		ing := cat.Ingredients[ri.IngredientID]
		if name := ing.LocalName(l); name != ing.LocalName("en") {
			if names == nil {
				names = make([]string, len(rc.Ingredients))
			}
			names[i] = name
		}
	}
	return names
}

// pageList — рецепты базы и страницы банок с хешем содержимого. Хеш рецепта — весь его JSON с переводами:
// поправили шаг, фото или перевод — страница сменилась. Хеш страницы банок — хеши её рецептов по порядку.
func (srv *Server) pageList() []service.Page {
	s := *srv
	cat := srv.svc.Catalog.Base()
	s.catalog = cat
	hashes := make(map[string]string, len(cat.Recipes))
	pages := make([]service.Page, 0, len(cat.Recipes)+len(jarHubs))
	localized := func(path string, l i18n.Lang, content any) {
		raw, _ := json.Marshal(content)
		sum := sha1.Sum(raw)
		pages = append(pages, service.LocalPage(path, hex.EncodeToString(sum[:]), l))
	}
	localized("/collection/new-year-table", i18n.RU, quickPartyMenu)
	localized("/collections", "tr", turkishSections)
	if s.svc.Collections != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		cols := s.svc.Collections.Curated(ctx)
		cancel()
		for _, col := range cols {
			if !col.Public {
				continue
			}
			for _, lang := range []string{"ja", "de", "it"} {
				if col.HasText(lang) {
					localized("/collection/"+col.Slug, i18n.Lang(lang), []any{col.Names[lang], col.Descriptions[lang], col.SEO[lang], col.Recipes})
				}
			}
		}
	}
	var weaning []string
	for _, rc := range cat.Recipes {
		if rc.Hidden {
			continue
		}
		for _, l := range i18n.Langs {
			if rc.Own || !hasLang(rc, l) {
				continue
			}
			names := translatedProducts(cat, rc, l)
			if _, shop := shoppingLabels[l]; !shop {
				if len(names) > 0 {
					localized("/recipe/"+rc.ID, l, names)
				}
				continue
			}
			var guides []recipeMenuLink
			if l == i18n.RU {
				guides = kitchenRecipeLinks(rc)
			}
			version := shoppingVersion(cat, rc, l)
			if rows := recipeNutrients(cat, rc, l); len(rows) > 0 {
				if version == nil {
					version = recipeHint(rc, l)
				}
				version = []any{version, rows}
			}
			if len(names) > 0 {
				version = []any{version, names}
			}
			if version != nil {
				if len(guides) > 0 {
					version = []any{version, guides}
				}
				if l == i18n.RU {
					if links := shelfLinks(cat, rc.ID); len(links) > 0 {
						version = []any{version, links}
					}
				}
				localized("/recipe/"+rc.ID, l, version)
			} else if len(guides) > 0 {
				localized("/recipe/"+rc.ID, l, []any{guides, recipeHint(rc, l)})
			} else if hint := recipeHint(rc, l); hint != nil {
				localized("/recipe/"+rc.ID, l, hint)
			}
		}
		if strings.HasPrefix(rc.ID, "wean_") {
			weaning = append(weaning, rc.ID+"-"+strconv.Itoa(kidMinAge(rc)))
		}
		raw, _ := json.Marshal(rc)
		sum := sha1.Sum(raw)
		h := hex.EncodeToString(sum[:])
		hashes[rc.ID] = h
		var langs []i18n.Lang
		for _, l := range i18n.Langs {
			if hasLang(rc, l) {
				langs = append(langs, l)
			}
		}
		pages = append(pages, service.Page{Path: "/recipe/" + rc.ID, Hash: h, Langs: langs, Created: rc.Created})
	}
	if len(weaning) > 0 {
		slices.Sort(weaning)
		localized("/weaning", i18n.RU, weaning)
	}
	for _, hub := range jarHubs {
		sum := sha1.New()
		for _, sd := range jarSections[hub.Key] {
			for _, id := range sd.Recipes {
				sum.Write([]byte(id + hashes[id]))
			}
		}
		pages = append(pages, service.Page{Path: hub.Path, Hash: hex.EncodeToString(sum.Sum(nil)), Langs: topicLangs})
	}
	parents := map[string]bool{}
	for _, g := range recipeSelections {
		parents[g.Parent] = true
	}
	localized("/collections", i18n.RU, []any{s.selectionIndex(), discoveryLinks})
	localized("/recipes", i18n.RU, []any{discoveryLinks, kitchenRoot, kitchenChat, chefs.recipes})
	for _, dish := range chefs.recipes {
		version := []any{dish, dish.Image()}
		if guides := cookingLinks[dish.Path]; len(guides) > 0 {
			version = append(version, guides)
		}
		localized(dish.Path, i18n.RU, version)
	}
	productSync(cat, hashes, localized)
	for _, entry := range kitchenPages() {
		if entry.Kind == "index" {
			localized(entry.path(), i18n.RU, []any{entry, kitchenGroups(entry), "/products"})
		} else if entry.Slug != "" {
			ev := kitchenEvidence(cat, entry)
			var linked []string
			for _, ex := range ev.Examples {
				linked = append(linked, hashes[ex.ID])
			}
			data := []any{entry, entry.Photo(), entry.Note(), entry.Source(), ev, linked}
			if dishes := cookingLinks[entry.path()]; len(dishes) > 0 {
				data = append(data, dishes)
			}
			if links := productLinks(cat, entry.Ingredient); len(links) > 0 {
				data = append(data, links)
			}
			if calc, ok := kitchenMath[entry.Slug]; ok {
				data = append(data, calc)
			}
			localized(entry.path(), i18n.RU, data)
		} else {
			localized(entry.path(), i18n.RU, []any{entry, entry.Photo(), "kitchen-visual-1"})
		}
	}
	for _, hub := range shelfHubs {
		if tiles := s.shelfTiles(hub.Section); len(tiles) > 0 {
			localized(hub.path(), i18n.RU, []any{hub, tiles, discoveryLinks, "browse-shelves-1"})
		}
	}
	for _, g := range allRecipeShelves {
		ids := g.members(cat)
		if len(ids) == 0 {
			continue
		}
		version := []any{g}
		if g.Section == "budget" {
			version = append(version, "budget-layout-2")
		} else {
			version = append(version, "browse-shelves-1")
		}
		for _, id := range ids {
			kcal, protein, _, _ := cat.Nutrition(cat.RecipeByID[id])
			version = append(version, hashes[id], kcal, protein)
		}
		localized(g.path(), i18n.RU, version)
	}
	for _, l := range topicLangs {
		var ingredients []any
		for _, topic := range topics {
			recipes := s.topicRecipes(topic, l)
			if len(recipes) < 4 {
				continue
			}
			version := []any{topic}
			for _, rc := range recipes {
				version = append(version, hashes[rc.ID])
			}
			ingredients = append(ingredients, topic, len(recipes), s.topicIngredientImage(topic), s.topicCover(topic, recipes))
			if l == i18n.RU {
				version = append(version, ingredientGuideIntro[topic.Slug], s.selectionsForTopic(topic.Slug))
				if guides := topicGuides(topic); len(guides) > 0 {
					version = append(version, guides)
				}
				if dishes := cookingLinks["/recipes/from/"+topic.Slug]; len(dishes) > 0 {
					version = append(version, dishes)
				}
				if links := productLinks(cat, topic.IDs...); len(links) > 0 {
					version = append(version, links)
				}
			}
			localized("/recipes/from/"+topic.Slug, l, version)
		}
		if l == i18n.RU {
			ingredients = append(ingredients, "/products")
		}
		localized("/recipes/from", l, ingredients)
	}
	for id := range parents {
		if id == "new-year-table" {
			continue
		} // У этой страницы есть собственное меню выше.
		if links := s.selectionLinks(id, ""); len(links) > 0 {
			localized("/collection/"+id, i18n.RU, links)
		}
	}
	for _, g := range recipeSelections {
		if !g.available(cat) {
			continue
		}
		raw, _ := json.Marshal(g)
		sum := sha1.New()
		sum.Write(raw)
		for _, section := range g.Sections {
			for _, id := range section.IDs {
				sum.Write([]byte(hashes[id]))
			}
		}
		pages = append(pages, service.Page{Path: g.Path(), Hash: hex.EncodeToString(sum.Sum(nil)), Langs: []i18n.Lang{i18n.RU}})
	}
	for _, guide := range cocktailGuides {
		raw, _ := json.Marshal(guide)
		sum := sha1.New()
		sum.Write(raw)
		for _, section := range guide.Sections {
			for _, id := range section.Recipes {
				sum.Write([]byte(hashes[id]))
			}
		}
		pages = append(pages, service.Page{Path: guide.Path(), Hash: hex.EncodeToString(sum.Sum(nil)), Langs: []i18n.Lang{i18n.RU}})
	}
	return pages
}
