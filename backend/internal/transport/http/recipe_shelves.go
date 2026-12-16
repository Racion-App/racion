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
	Section, Slug, Title, Description, Tip, Equipment string
	Target                                            int
	IDs                                               []string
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
	{Section: "method", Title: "Рецепты по способу приготовления", Description: "Что есть под рукой — сковорода, духовка или мультиварка? Выберите, в чём будете готовить. Время на карточках включает подготовку продуктов."},
}

var discoveryLinks = []recipeMenuLink{
	{"По калорийности", "/recipes/calories"},
	{"По бюджету", "/recipes/budget"},
	{"По продуктам", "/recipes/from"},
	{"По способу готовки", "/recipes/method"},
}

func (g recipeShelf) matches(cat *planner.Catalog, r planner.Recipe) bool {
	if r.ID == "" || r.Hidden || r.Own || r.Image == "" || r.IsJar() || r.Slot == "cocktail" {
		return false
	}
	if g.Equipment != "" && !slices.Contains(r.Equipment, g.Equipment) {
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

func shelfLinks(cat *planner.Catalog, id string) []recipeMenuLink {
	var links []recipeMenuLink
	for _, g := range allRecipeShelves {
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
		detail := strconv.Itoa(len(ids)) + " " + i18n.Plural(i18n.RU, len(ids), "catalog.recipe")
		fastest := cover.TimeMin
		for _, id := range ids[1:] {
			fastest = min(fastest, s.catalog.RecipeByID[id].TimeMin)
		}
		detail += " · от " + i18n.Minutes(i18n.RU, fastest)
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
	var more []recipeMenuLink
	if g.Section != "budget" {
		tiles = s.shelfTiles(g.Section)
		if len(tiles) == 0 {
			s.notFoundPage(w, r)
			return
		}
		if g.Slug != "" {
			for _, t := range tiles {
				if t.Href != g.path() {
					more = append(more, recipeMenuLink{t.Title, t.Href})
				}
			}
			tiles = nil
		}
		if g.Section == "method" {
			more = append(more, recipeMenuLink{"Блюда в аэрогриле", "/collection/airfryer"}, recipeMenuLink{"На мангале и гриле", "/collection/dacha-grill"})
		} else {
			more = append(more, recipeMenuLink{"Дневник питания", "/fitness"})
		}
	} else {
		more = []recipeMenuLink{{"Недорогие блюда на неделю", "/collection/budget-week"}, {"Меню на двоих", "/menu/budget"}}
	}
	minKcal, maxKcal := 0, 0
	if len(g.IDs) > 0 {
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
	} else {
		cover = ogImage(base, tiles[0].Cover)
	}
	list := map[string]any{"@type": "ItemList", "name": g.Title, "url": canonical, "description": g.Description, "inLanguage": "ru", "numberOfItems": len(entries), "itemListElement": entries}
	ld, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": []any{list, breadcrumbLD(crumbs)}})
	title := g.Title
	if len(cards) > 0 {
		title += " — " + strconv.Itoa(len(cards)) + " " + i18n.Plural(i18n.RU, len(cards), "catalog.recipe") + " с фото"
	}
	data := map[string]any{
		"Base":    pageBase{User: currentUser(r) != nil, Title: title + " · Рацион", Description: g.Description, Canonical: canonical, OGImage: cover, OGType: "article", JSONLD: template.JS(ld)},
		"Country": pl.Country, "L": pl.L, "P": pl.P, "NavRecipes": true, "DiscoveryPath": g.path(), "Guide": g, "Parent": parent, "Tiles": tiles, "Cards": cards, "More": more, "Min": minKcal, "Max": maxKcal, "Priced": priced,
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
