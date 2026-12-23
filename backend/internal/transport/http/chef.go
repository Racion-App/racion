package http

import (
	"bytes"
	"encoding/json"
	"html/template"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/seed"
	"racion/internal/service"
)

const chefPath = "/recipes/chef/shef-marat"
const chefProfile = "https://www.instagram.com/shef.marat/"
const chefPageSize = 24

type chefDish struct {
	seed.ChefRecipe
	Path  string
	match service.RecipeText
}

func (d chefDish) Unmeasured() bool {
	for _, line := range d.Ingredients {
		if strings.ContainsAny(line, "0123456789½¼¾") {
			return false
		}
	}
	return true
}

func chefCount(n int, one, few, many string) string {
	word := many
	switch i18n.PluralForm(i18n.RU, n) {
	case "one":
		word = one
	case "few":
		word = few
	}
	return strconv.Itoa(n) + " " + word
}

func (d chefDish) Summary() string {
	return chefCount(len(d.Ingredients), "ингредиент", "ингредиента", "ингредиентов") + " · " +
		chefCount(len(d.Steps), "шаг", "шага", "шагов")
}

type chefSection struct{ Label, Key string }

var chefSections = []chefSection{
	{"горячее", "main"}, {"завтрак", "breakfast"}, {"суп", "soup"}, {"салат", "salad"}, {"закуска", "starter"},
	{"гарнир", "side"}, {"выпечка", "baking"}, {"десерт", "dessert"}, {"соус", "sauce"}, {"напиток", "drink"},
}

type chefBook struct {
	recipes []chefDish
	bySlug  map[string]int
}

func chefNorm(s string) string { return strings.ReplaceAll(strings.ToLower(s), "ё", "е") }
func chefLoad() chefBook {
	rows, err := seed.MaratRecipes()
	if err != nil {
		panic(err)
	}
	book := chefBook{bySlug: make(map[string]int, len(rows))}
	for i, r := range rows {
		book.bySlug[r.Slug] = i
		book.recipes = append(book.recipes, chefDish{r, chefPath + "/" + r.Slug, service.NewRecipeText(r.Title, r.Category+" "+strings.Join(r.Ingredients, " "))})
	}
	return book
}

var chefs = chefLoad()

func chefURL(query, group string, page int) string {
	p := url.Values{}
	if query != "" {
		p.Set("q", query)
	}
	if group != "" {
		p.Set("type", group)
	}
	if page > 1 {
		p.Set("page", strconv.Itoa(page))
	}
	if len(p) == 0 {
		return chefPath
	}
	return chefPath + "?" + p.Encode()
}
func chefQuery(raw string) service.RecipeQuery {
	words := strings.Fields(chefNorm(raw))
	keep := words[:0]
	for _, w := range words {
		switch w {
		case "марат", "марата", "шеф", "шефа", "@shef.marat", "shef.marat":
			continue
		}
		keep = append(keep, w)
	}
	if len(keep) < len(words) {
		parts := keep[:0]
		for _, w := range keep {
			if w != "от" && w != "рецепты" && w != "рецепт" {
				parts = append(parts, w)
			}
		}
		keep = parts
	}
	return service.NewRecipeQuery(strings.Join(keep, " "))
}

func chefSearch(query, category string) []chefDish {
	q := chefQuery(query)
	var found []chefDish
	for _, d := range chefs.recipes {
		if (category == "" || d.Category == category) && q.Score(d.match) >= 0 {
			found = append(found, d)
		}
	}
	return found
}

func (d chefDish) Image() string { return "/images/chefs/marat/" + d.Slug + ".webp" }

func (d chefDish) Card() recipeCard {
	return recipeCard{Title: d.Title, Href: d.Path, Image: d.Image(), Guide: true, SelectionLabel: d.Summary()}
}

// Guide recipes have quantities for the whole dish. Only use filters we can
// verify without assuming portions, preparation times or nutritional values.
func (d chefDish) matches(filters service.ActiveFilters) bool {
	for key, values := range filters {
		for _, v := range values {
			switch key {
			case "slot":
				switch v {
				case "breakfast":
					if d.Category != "завтрак" {
						return false
					}
				case "lunch":
					if d.Category != "суп" && d.Category != "горячее" {
						return false
					}
				case "dinner":
					if d.Category != "горячее" {
						return false
					}
				case "snack":
					if d.Category != "закуска" && d.Category != "десерт" {
						return false
					}
				case "cocktail":
					if d.Category != "напиток" || !strings.Contains(chefNorm(d.Title), "коктейль") {
						return false
					}
				default:
					return false
				}
			case "tag":
				if !(v == "soup" && d.Category == "суп" ||
					v == "salad" && d.Category == "салат" ||
					v == "sweet" && d.Category == "десерт") {
					return false
				}
			default:
				return false
			}
		}
	}
	return true
}

// Merge before pagination. Keep these out of the planner and the dish API,
// which both require a portion size and mapped product IDs.
func withChefRecipes(cards []recipeCard, q string, filters service.ActiveFilters, scores map[string]int) []recipeCard {
	before := len(cards)
	query := chefQuery(q)
	if scores == nil && q != "" {
		scores = make(map[string]int)
	}
	for _, d := range chefs.recipes {
		if !d.matches(filters) {
			continue
		}
		score := query.Score(d.match)
		if score < 0 {
			continue
		}
		if scores != nil {
			scores[d.Path] = score
		}
		cards = append(cards, d.Card())
	}
	if len(cards) == before {
		return cards
	}
	rank := func(c recipeCard) int {
		if c.Guide {
			return scores[c.Href]
		}
		return scores[c.ID]
	}
	sort.SliceStable(cards, func(i, j int) bool {
		a, b := cards[i], cards[j]
		if x, y := rank(a), rank(b); x != y {
			return x > y
		}
		if a.Title != b.Title {
			return a.Title < b.Title
		}
		return a.Href < b.Href
	})
	return cards
}

// A guide is for the whole dish. Send only the visible page's instructions,
// never substitute a serving size or expose unneeded source image metadata.
type miniGuide struct {
	Slug        string   `json:"slug"`
	Ingredients []string `json:"ingredients"`
	Steps       []string `json:"steps"`
	Source      string   `json:"source"`
}

type miniCard struct {
	recipeCard
	Instructions *miniGuide `json:"guide,omitempty"`
}

func miniCards(cards []recipeCard) []miniCard {
	items := make([]miniCard, len(cards))
	for i, card := range cards {
		items[i].recipeCard = card
		if !card.Guide {
			continue
		}
		if idx, ok := chefs.bySlug[strings.TrimPrefix(card.Href, chefPath+"/")]; ok {
			d := chefs.recipes[idx]
			items[i].Instructions = &miniGuide{d.Slug, d.Ingredients, d.Steps, d.Source}
		}
	}
	return items
}

type chefFacet struct {
	Label, Href string
	N           int
	Active      bool
}

func chefFacets(q, group string) ([]chefFacet, string, bool) {
	all := chefSearch(q, "")
	counts := map[string]int{}
	for _, d := range all {
		counts[d.Category]++
	}
	fields := []chefFacet{{"Все", chefURL(q, "", 1), len(all), group == ""}}
	current := ""
	for _, g := range chefSections {
		active := g.Key == group
		if active {
			current = g.Label
		}
		if counts[g.Label] > 0 || active {
			fields = append(fields, chefFacet{g.Label, chefURL(q, g.Key, 1), counts[g.Label], active})
		}
	}
	return fields, current, current != "" || group == ""
}
func chefList(r *http.Request, base string, data map[string]any) (pageBase, bool) {
	params := r.URL.Query()
	q := strings.Join(strings.Fields(params.Get("q")), " ")
	group := params.Get("type")
	if !utf8.ValidString(q) || utf8.RuneCountInString(q) > 100 {
		return pageBase{}, false
	}
	facets, cat, ok := chefFacets(q, group)
	if !ok {
		return pageBase{}, false
	}
	found := chefSearch(q, cat)
	n := len(found)
	pages := max(1, (n+chefPageSize-1)/chefPageSize)
	page := 1
	if raw := params.Get("page"); raw != "" {
		num, err := strconv.Atoi(raw)
		if err != nil || num <= 0 || num > pages {
			return pageBase{}, false
		}
		page = num
	}
	lo := (page - 1) * chefPageSize
	cards := found[lo:min(lo+chefPageSize, n)]
	data["Cards"], data["Count"], data["Facets"] = cards, recipeCount(n), facets
	data["Q"], data["Group"], data["Page"], data["Pages"] = q, group, page, pages
	addRecipePager(data, page, pages, func(i int) string { return chefURL(q, group, i) })
	filtered := q != "" || group != ""
	title := "Рецепты · " + recipeCount(n)
	if page > 1 {
		title += ", страница " + strconv.Itoa(page)
	}
	canonical := base + chefURL("", "", page)
	if filtered {
		canonical = base + chefPath
	}
	var entries []map[string]any
	for idx, v := range cards {
		entries = append(entries, map[string]any{"@type": "ListItem", "position": idx + lo + 1, "name": v.Title, "url": base + v.Path})
	}
	ld, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@type": "ItemList", "name": title, "numberOfItems": n, "itemListElement": entries})
	return pageBase{Title: title + " · Рацион", Description: "Поиск по названию и продуктам. Список ингредиентов и пошаговое приготовление.", Canonical: canonical, NoIndex: true, JSONLD: template.JS(ld)}, true
}
func chefDetail(d chefDish, base string, data map[string]any) pageBase {
	data["Dish"] = d
	data["KitchenGuides"] = cookingLinks[d.Path]
	var related []chefDish
	for offset := 1; offset < len(chefs.recipes) && len(related) < 3; offset++ {
		v := chefs.recipes[(chefs.bySlug[d.Slug]+offset)%len(chefs.recipes)]
		if v.Category == d.Category {
			related = append(related, v)
		}
	}
	data["Related"] = related
	canonical := base + d.Path
	desc := d.Title + ". " + d.Summary() + ". Пошаговый рецепт и список продуктов для покупки."
	steps := make([]map[string]any, 0, len(d.Steps))
	for i, x := range d.Steps {
		steps = append(steps, map[string]any{"@type": "HowToStep", "position": i + 1, "text": x})
	}
	recipe := map[string]any{"@type": "Recipe", "url": canonical, "name": d.Title, "inLanguage": "ru", "description": desc,
		"author":    map[string]string{"@type": "Person", "name": "Шеф Марат", "url": chefProfile},
		"publisher": map[string]string{"@type": "Organization", "name": "Рацион", "url": base},
		"image":     base + d.Image(), "isBasedOn": d.Source, "recipeCategory": d.Category, "recipeIngredient": d.Ingredients, "recipeInstructions": steps}
	crumbs := [][2]string{{"Рацион", base + "/"}, {"Рецепты", base + "/recipes"}, {d.Title, ""}}
	ld, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": []any{recipe, breadcrumbLD(crumbs)}})
	return pageBase{Title: d.Title + " — пошаговый рецепт · Рацион", Description: desc, Canonical: canonical, OGType: "article", OGImage: base + strings.TrimSuffix(d.Image(), ".webp") + ".jpg", OGImageType: "image/jpeg", JSONLD: template.JS(ld)}
}
func (s *Server) chefPage(w http.ResponseWriter, r *http.Request) {
	pl, ok := s.stableLocale(r)
	if !ok || pl.L != i18n.RU {
		s.notFoundPage(w, r)
		return
	}
	base := s.baseURL(r)
	data := map[string]any{"L": pl.L, "Country": pl.Country, "P": pl.P, "NavRecipes": true, "Hub": chefPath}
	var meta pageBase
	if slug := r.PathValue("slug"); slug != "" {
		id, found := chefs.bySlug[slug]
		if !found {
			s.notFoundPage(w, r)
			return
		}
		meta = chefDetail(chefs.recipes[id], base, data)
	} else {
		meta, ok = chefList(r, base, data)
		if !ok {
			s.notFoundPage(w, r)
			return
		}
	}
	if meta.OGImage == "" {
		meta.OGImage = brandOG(base, pl.L)
	}
	meta.User = currentUser(r) != nil
	data["Base"] = meta
	var buf bytes.Buffer
	if err := pageTpl.ExecuteTemplate(&buf, "chef.html", data); err != nil {
		s.log.Error("chef page", zap.Error(err))
		s.errorPage(w, r, 500)
		return
	}
	rememberCountry(w, r)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = buf.WriteTo(w)
}
