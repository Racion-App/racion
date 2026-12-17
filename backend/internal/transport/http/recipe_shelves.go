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
	Cuisine                                                    string
	Section, Slug, Title, Description, Tip, Equipment, CoverID string
	Target                                                     int
	Featured                                                   []string
}

func (g recipeShelf) path() string {
	path := "/recipes/" + g.Section
	if g.Slug != "" {
		path += "/" + g.Slug
	}
	return path
}

var shelfHubs = []recipeShelf{
	{Section: "cuisine", Title: "Кухни мира", Description: "Откройте подборку с рецептами или отметьте несколько кухонь для меню на неделю. В подборках есть и классические блюда, и домашние варианты."},
	{Section: "calories", Title: "Рецепты по калорийности", Description: "Выберите приём пищи и калорийность порции. Например, в подборку на 300 ккал входят блюда от 250 до 349 ккал."},
	{Section: "method", Title: "Рецепты по способу приготовления", Description: "Выберите технику, которой будете пользоваться. Если для блюда нужны и плита, и духовка, вы найдёте его в обоих разделах."},
}

var discoveryLinks = []recipeMenuLink{
	{"По кухням", "/recipes/cuisine"},
	{"По калорийности", "/recipes/calories"},
	{"По бюджету", "/recipes/budget"},
	{"По продуктам", "/recipes/from"},
	{"По способу готовки", "/recipes/method"},
}

// Округляем так же, как в карточке. Пограничное блюдо попадает только
// в одну подборку, а крайние диапазоны включают весь хвост распределения.
func calorieTarget(slot string, kcal float64) int {
	target := (int(math.Round(kcal)) + 50) / 100 * 100
	if slot == "snack" {
		return max(100, min(600, target))
	}
	return max(200, min(700, target))
}

func (g recipeShelf) slot() string {
	if g.Section != "calories" {
		return ""
	}
	slot, _, _ := strings.Cut(g.Slug, "-")
	return slot
}

func (g recipeShelf) matches(cat *planner.Catalog, r planner.Recipe) bool {
	if !shelfDish(r) {
		return false
	}
	if g.Cuisine != "" {
		return slices.Contains(planner.RecipeCuisines(r), g.Cuisine)
	}
	if g.Target != 0 {
		if r.Slot != g.slot() {
			return false
		}
		kcal, _, _, _ := cat.Nutrition(r)
		return kcal > 0 && calorieTarget(r.Slot, kcal) == g.Target
	}
	if g.Equipment == "nocook" {
		return len(r.Equipment) == 0
	}
	if g.Equipment != "" && !slices.Contains(r.Equipment, g.Equipment) {
		return false
	}
	return g.Slug != "pan" || usesPan(r)
}

func (g recipeShelf) members(cat *planner.Catalog) []string {
	var ids, rest []string
	first := make(map[string]bool, len(g.Featured))
	for _, id := range g.Featured {
		if r, ok := cat.RecipeByID[id]; ok && !first[id] && g.matches(cat, r) {
			first[id] = true
			ids = append(ids, id)
		}
	}
	cover := false
	for _, r := range cat.Recipes {
		if first[r.ID] || !g.matches(cat, r) {
			continue
		}
		switch {
		case r.ID == g.CoverID:
			cover = true
		case g.Section == "method" && len(r.Equipment) > 1:
			rest = append(rest, r.ID)
		default:
			ids = append(ids, r.ID)
		}
	}
	if cover {
		ids = append([]string{g.CoverID}, ids...)
	}
	return append(ids, rest...)
}

func (g recipeShelf) available(cat *planner.Catalog) bool {
	return slices.ContainsFunc(cat.Recipes, func(r planner.Recipe) bool { return g.matches(cat, r) })
}

func shelfLinks(cat *planner.Catalog, id string) []recipeMenuLink {
	r := cat.RecipeByID[id]
	var links []recipeMenuLink
	for _, g := range allRecipeShelves {
		if g.matches(cat, r) {
			links = append(links, recipeMenuLink{g.Title, g.path()})
		}
	}
	return links
}

var recipeShelves = slices.Concat(standardShelves, cuisineShelves)
var allRecipeShelves = append(slices.Clone(recipeShelves), budgetShelf)

type shelfTile struct {
	Title, Href, Cover, Detail, Slot, Cuisine string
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
		tiles = append(tiles, shelfTile{g.Title, g.path(), cover.Image, detail, g.slot(), g.Cuisine})
	}
	return tiles
}

func (srv *Server) shelfPage(w http.ResponseWriter, r *http.Request) {
	s := *srv
	s.catalog = srv.svc.Catalog.Base()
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
				if other.Section != g.Section || (g.Target != 0 && g.slot() != other.slot()) || !other.available(s.catalog) {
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
		} else if g.Target != 0 {
			more = append(more, recipeMenuLink{"Дневник питания", "/fitness"})
		}
	} else {
		more = []recipeMenuLink{{"Недорогие блюда на неделю", "/collection/budget-week"}, {"Меню на двоих", "/menu/budget"}}
	}
	var results *shelfResult
	if g.Slug != "" || g.Section == "budget" {
		ids := g.members(s.catalog)
		if len(ids) == 0 {
			s.notFoundPage(w, r)
			return
		}
		results, ok = s.shelfResults(g, ids, pl, r.URL.Query())
		if !ok {
			s.notFoundPage(w, r)
			return
		}
		cards = results.Cards
	}
	base := s.baseURL(r)
	canonical := base + g.path()
	noIndex := false
	if results != nil {
		f := results.Options
		noIndex = f.filtered()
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
	for _, c := range cards {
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
	if g.Section == "cuisine" && g.Slug == "" {
		title += " — рецепты по странам и регионам"
	}
	if results != nil {
		title += " — " + recipeCount(results.Total)
		if results.Options.Page > 1 {
			title += ", страница " + strconv.Itoa(results.Options.Page)
		}
	}
	data := map[string]any{
		"Base":    pageBase{User: currentUser(r) != nil, NoIndex: noIndex, Title: title + " · Рацион", Description: g.Description, Canonical: canonical, OGImage: cover, OGType: "article", JSONLD: template.JS(ld)},
		"Country": pl.Country, "L": pl.L, "P": pl.P, "NavRecipes": true, "DiscoveryPath": g.path(), "Guide": g, "Parent": parent, "Tiles": tiles, "Cards": cards, "More": more,
	}
	if parent.Section != "" {
		data["DiscoveryPath"] = parent.path()
		data["CalorieLinks"] = calorieLinks
	}
	if results != nil {
		data["ShelfPath"] = g.path()
		data["Results"] = results
		data["Min"], data["Max"] = results.MinKcal, results.MaxKcal
		data["Priced"] = results.Priced
		if g.Section == "method" || g.Cuisine != "" {
			data["Method"] = results
		}
		results.pager(data, g.path())
	}
	if g.Section == "cuisine" && g.Slug == "" {
		data["CuisineGroups"] = cuisineGroups(tiles)
	}
	if g.Section == "method" && g.Slug == "" {
		n := 0
		for _, rc := range s.catalog.Recipes {
			if shelfDish(rc) {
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
