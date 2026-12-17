package http

import (
	"bytes"
	"encoding/json"
	"html/template"
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/planner"
)

type recipeShelf struct {
	Section, Slug, Title, Description, Tip, Equipment, CoverID string
	Target                                                     int
	IDs                                                        []string
}

func (g recipeShelf) path() string {
	path := "/recipes/" + g.Section
	if g.Slug != "" {
		path += "/" + g.Slug
	}
	return path
}

var shelfHubs = []recipeShelf{
	{Section: "calories", Title: "Рецепты по калорийности", Description: "Выберите приём пищи и примерную калорийность одной порции. Внутри можно сравнить блюда по количеству белка, цене и времени приготовления."},
	{Section: "method", Title: "Рецепты по способу приготовления", Description: "Выберите технику, которой будете пользоваться. Если для блюда нужны и плита, и духовка, вы найдёте его в обоих разделах."},
}

var discoveryLinks = []recipeMenuLink{
	{"По калорийности", "/recipes/calories"},
	{"По бюджету", "/recipes/budget"},
	{"По продуктам", "/recipes/from"},
	{"По способу готовки", "/recipes/method"},
}

func (g recipeShelf) matches(cat *planner.Catalog, r planner.Recipe) bool {
	if !methodDish(r) || (r.Image == "" && g.Section != "method") {
		return false
	}
	if g.Equipment == "nocook" {
		return len(r.Equipment) == 0
	}
	if g.Equipment != "" && !slices.Contains(r.Equipment, g.Equipment) {
		return false
	}
	if g.Slug == "pan" && !usesPan(r) {
		return false
	}
	if g.Target != 0 {
		kcal, _, _, _ := cat.Nutrition(r)
		return math.Abs(math.Round(kcal)-float64(g.Target)) <= 50 && strings.HasPrefix(g.Slug, r.Slot+"-")
	}
	return true
}

func (g recipeShelf) members(cat *planner.Catalog) []string {
	var ids []string
	if g.Section == "method" {
		// Вначале обложка, затем блюда, которым достаточно одной техники.
		var rest []string
		cover := false
		for _, r := range cat.Recipes {
			if !g.matches(cat, r) {
				continue
			}
			switch {
			case r.ID == g.CoverID:
				cover = true
			case len(r.Equipment) <= 1:
				ids = append(ids, r.ID)
			default:
				rest = append(rest, r.ID)
			}
		}
		if cover {
			ids = append([]string{g.CoverID}, ids...)
		}
		return append(ids, rest...)
	}
	for _, id := range g.IDs {
		if r, ok := cat.RecipeByID[id]; ok && g.matches(cat, r) {
			ids = append(ids, id)
		}
	}
	if len(ids) < 4 {
		return nil
	}
	return ids
}

func (g recipeShelf) available(cat *planner.Catalog) bool {
	if g.Section == "method" {
		return slices.ContainsFunc(cat.Recipes, func(r planner.Recipe) bool { return g.matches(cat, r) })
	}
	return len(g.members(cat)) > 0
}

func shelfLinks(cat *planner.Catalog, id string) []recipeMenuLink {
	var links []recipeMenuLink
	for _, g := range allRecipeShelves {
		if g.Section == "method" {
			if g.matches(cat, cat.RecipeByID[id]) {
				links = append(links, recipeMenuLink{g.Title, g.path()})
			}
			continue
		}
		if slices.Contains(g.IDs, id) && slices.Contains(g.members(cat), id) {
			links = append(links, recipeMenuLink{g.Title, g.path()})
		}
	}
	return links
}

var allRecipeShelves = append(slices.Clone(recipeShelves), budgetShelf)

type shelfTile struct {
	Title, Href, Cover, Detail string
}

func (s *Server) shelfTiles(section string) []shelfTile {
	var tiles []shelfTile
	for _, g := range recipeShelves {
		if g.Section != section {
			continue
		}
		ids := g.members(s.catalog)
		if len(ids) == 0 {
			continue
		}
		cover := s.catalog.RecipeByID[ids[0]]
		detail := recipeCount(len(ids))
		fastest := cover.TimeMin
		for _, id := range ids[1:] {
			r := s.catalog.RecipeByID[id]
			if cover.Image == "" && r.Image != "" {
				cover = r
			}
			if fastest <= 0 || r.TimeMin > 0 && r.TimeMin < fastest {
				fastest = r.TimeMin
			}
		}
		if fastest > 0 {
			detail += " · от " + i18n.Minutes(i18n.RU, fastest)
		}
		tiles = append(tiles, shelfTile{g.Title, g.path(), cover.Image, detail})
	}
	return tiles
}

func (s *Server) shelfPage(w http.ResponseWriter, r *http.Request) {
	pl, ok := s.stableLocale(r)
	if !ok || pl.L != i18n.RU {
		s.notFoundPage(w, r)
		return
	}
	var g, parent recipeShelf
	for _, hub := range shelfHubs {
		if hub.path() == r.URL.Path {
			g = hub
		}
		if strings.HasPrefix(r.URL.Path, hub.path()+"/") {
			parent = hub
		}
	}
	for _, shelf := range allRecipeShelves {
		if shelf.path() == r.URL.Path {
			g = shelf
			break
		}
	}
	if g.Section == "" {
		s.notFoundPage(w, r)
		return
	}
	var cards []recipeCard
	var tiles []shelfTile
	var more, calorieLinks []recipeMenuLink
	if g.Section != "budget" {
		if g.Slug == "" {
			tiles = s.shelfTiles(g.Section)
			if len(tiles) == 0 {
				s.notFoundPage(w, r)
				return
			}
		} else {
			for _, other := range recipeShelves {
				if other.Section != g.Section || !other.available(s.catalog) {
					continue
				}
				link := recipeMenuLink{other.Title, other.path()}
				if g.Target != 0 {
					calorieLinks = append(calorieLinks, link)
				} else if other.Slug != g.Slug {
					more = append(more, link)
				}
			}
		}
		if g.Section == "method" {
			more = append(more, recipeMenuLink{"Подборки для аэрогриля", "/collection/airfryer"}, recipeMenuLink{"Идеи для пикника", "/collection/dacha-grill"})
		} else if g.Slug != "" {
			more = append(more, recipeMenuLink{"Дневник питания", "/fitness"})
		}
	} else {
		more = []recipeMenuLink{{"Недорогие блюда на неделю", "/collection/budget-week"}, {"Меню на двоих", "/menu/budget"}}
	}
	var results *methodResult
	minKcal, maxKcal := 0, 0
	if g.Section == "method" && g.Slug != "" {
		ids := g.members(s.catalog)
		results, ok = s.methodResults(g, ids, pl, r.URL.Query())
		if len(ids) == 0 || !ok {
			s.notFoundPage(w, r)
			return
		}
		cards = results.Cards
	} else if len(g.IDs) > 0 {
		ids := g.members(s.catalog)
		if len(ids) == 0 {
			s.notFoundPage(w, r)
			return
		}
		for _, id := range ids {
			rc := s.catalog.RecipeByID[id]
			card := s.card(rc, pl)
			if g.Target != 0 {
				_, protein, _, _ := s.catalog.Nutrition(rc)
				card.ProteinGrams = int(math.Round(protein))
				card.SelectionLabel = strconv.Itoa(card.ProteinGrams) + " г белка"
				kcal := int(math.Round(card.Kcal))
				if minKcal == 0 || kcal < minKcal {
					minKcal = kcal
				}
				maxKcal = max(maxKcal, kcal)
			}
			cards = append(cards, card)
		}
	}
	base := s.baseURL(r)
	canonical := base + g.path()
	noIndex := false
	if results != nil {
		f := results.Options
		noIndex = f.Query != "" || f.Slot != "" || f.Order != ""
		if !noIndex {
			canonical = base + f.href(g.path())
		}
	}
	crumbs := [][2]string{{"Рацион", base + "/"}, {"Рецепты", base + "/recipes"}}
	if parent.Title != "" {
		crumbs = append(crumbs, [2]string{parent.Title, base + parent.path()})
	}
	crumbs = append(crumbs, [2]string{g.Title, ""})
	var cover string
	var entries []map[string]any
	add := func(href, name string) {
		entries = append(entries, map[string]any{"@type": "ListItem", "position": len(entries) + 1, "url": base + href, "name": name})
	}
	for _, tile := range tiles {
		add(tile.Href, tile.Title)
	}
	priced := 0
	for _, c := range cards {
		if c.Money != "" {
			priced++
		}
		add(c.Href, c.Title)
	}
	if len(cards) > 0 {
		cover = ogImage(base, cards[0].Image)
	} else if len(tiles) > 0 {
		cover = ogImage(base, tiles[0].Cover)
	} else {
		cover = brandOG(base, pl.L)
	}
	list := map[string]any{"@type": "ItemList", "name": g.Title, "url": canonical, "description": g.Description, "inLanguage": "ru", "numberOfItems": len(entries), "itemListElement": entries}
	ld, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": []any{list, breadcrumbLD(crumbs)}})
	title := g.Title
	if results != nil {
		title += " — " + recipeCount(results.Total)
		if results.Options.Page > 1 {
			title += ", страница " + strconv.Itoa(results.Options.Page)
		}
	} else if len(cards) > 0 {
		title += " — " + strconv.Itoa(len(cards)) + " " + i18n.Plural(i18n.RU, len(cards), "catalog.recipe") + " с фото"
	}
	data := map[string]any{
		"Base":    pageBase{User: currentUser(r) != nil, NoIndex: noIndex, Title: title + " · Рацион", Description: g.Description, Canonical: canonical, OGImage: cover, OGType: "article", JSONLD: template.JS(ld)},
		"Country": pl.Country, "L": pl.L, "P": pl.P, "NavRecipes": true, "DiscoveryPath": g.path(), "Guide": g, "Parent": parent, "Tiles": tiles, "Cards": cards, "More": more, "Min": minKcal, "Max": maxKcal, "Priced": priced,
	}
	if parent.Section != "" {
		data["DiscoveryPath"] = parent.path()
		data["ShelfPath"] = g.path()
		data["CalorieLinks"] = calorieLinks
	}
	if results != nil {
		data["Method"] = results
		results.pager(data, g.path())
	}
	if g.Section == "method" && g.Slug == "" {
		n := 0
		for _, rc := range s.catalog.Recipes {
			if methodDish(rc) {
				n++
			}
		}
		data["MethodTotal"] = recipeCount(n)
	}
	var buf bytes.Buffer
	if err := pageTpl.ExecuteTemplate(&buf, "recipe_shelf.html", data); err != nil {
		s.log.Error("recipe shelf", zap.Error(err))
		s.errorPage(w, r, http.StatusInternalServerError)
		return
	}
	rememberCountry(w, r)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = buf.WriteTo(w)
}
