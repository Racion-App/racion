package http

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"html/template"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/seed"
)

//go:embed product_notes.json
var productNotesData []byte

type productNote struct {
	Portion                       float64
	Season, Pick, Use, Keep, Swap string
}

var productNotes = func() map[string]productNote {
	var notes map[string]productNote
	if err := json.Unmarshal(productNotesData, &notes); err != nil {
		panic(err)
	}
	for id, n := range notes {
		if n.Portion <= 0 || n.Season == "" || n.Pick == "" || n.Use == "" || n.Keep == "" || n.Swap == "" {
			panic("incomplete product guide: " + id)
		}
	}
	return notes
}()
var productReplacements = seed.Substitutes()

func productPath(id string) string { return "/products/" + strings.ReplaceAll(id, "_", "-") }
func isFood(i planner.Ingredient) bool {
	return i.ID != "" && i.Name != "" && !strings.HasPrefix(i.ID, "bar_") && i.Pack > 0 && (i.Unit == "g" || i.Unit == "ml" || i.Unit == "pcs")
}
func productLinks(c *planner.Catalog, ids ...string) []recipeMenuLink {
	var out []recipeMenuLink
	for _, id := range ids {
		if i := c.Ingredients[id]; isFood(i) {
			if _, ok := productNotes[id]; ok {
				out = append(out, recipeMenuLink{Label: i.Name, Href: productPath(id)})
			}
		}
	}
	return out
}

func productDirectory(c *planner.Catalog) []planner.Ingredient {
	var list []planner.Ingredient
	for _, i := range c.Ingredients {
		if isFood(i) {
			list = append(list, i)
		}
	}
	sort.Slice(list, func(a, b int) bool {
		x, y := list[a], list[b]
		if x.Name == y.Name {
			return x.ID < y.ID
		}
		return x.Name < y.Name
	})
	return list
}

type productTile struct {
	ID, Name, Href, Image, Category, Basis, Kcal string
	Detailed                                     bool
}

func foodBasis(i planner.Ingredient) float64 {
	if i.Unit == "pcs" {
		return 1
	}
	return 100
}
func foodValue(x float64) string {
	return strings.ReplaceAll(strconv.FormatFloat(math.Round(x*100)/100, 'f', -1, 64), ".", ",")
}

func foodPrice(c planner.Country, value float64) string {
	if c.Code == "JP" {
		if value > 0 && c.RoundMoney(value) == 0 {
			return "< " + c.Money(1)
		}
		return c.Money(value)
	}
	return foodValue(value) + " " + c.Symbol
}

func tileFor(i planner.Ingredient) productTile {
	_, detail := productNotes[i.ID]
	return productTile{i.ID, i.Name, productPath(i.ID), i.Image, i.Category, guideQty(foodBasis(i), i.Unit), foodValue(i.Kcal), detail}
}

type productSwap struct {
	Name, Href, Text, Amount, Unit string
	Ratio                          float64
}
type productInfo struct {
	Food     planner.Ingredient
	Note     productNote
	Examples guideEvidence
	Guides   []recipeMenuLink
	Swaps    []productSwap
}

func productDetail(c *planner.Catalog, i planner.Ingredient) productInfo {
	p := productInfo{Food: i, Note: productNotes[i.ID]}
	p.Examples = kitchenEvidence(c, kitchenEntry{Ingredient: i.ID, Name: i.Name})
	for _, e := range kitchenArticles {
		if e.Ingredient == i.ID {
			p.Guides = append(p.Guides, recipeMenuLink{e.Title, e.path()})
		}
	}
	for _, sub := range productReplacements[i.ID] {
		alt := c.Ingredients[sub.ID]
		// Вне конкретного рецепта нельзя проверить ограничения по его тегам.
		if !isFood(alt) || sub.ID == i.ID || sub.Ratio <= 0 || len(sub.Not) != 0 || sub.Note == "" {
			continue
		}
		p.Swaps = append(p.Swaps, productSwap{alt.Name, productPath(alt.ID), sub.Note, guideQty(foodBasis(i)*sub.Ratio, alt.Unit), i18n.T(i18n.RU, "unit."+alt.Unit), sub.Ratio})
		if len(p.Swaps) == 3 {
			break
		}
	}
	return p
}

func productSource(i planner.Ingredient) recipeMenuLink {
	switch {
	case i.Category == "meat" || i.Category == "fish" || i.ID == "eggs":
		return recipeMenuLink{"Температура готовности · FoodSafety.gov", "https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures"}
	case i.Category == "vegetables" || i.Category == "fruits":
		return recipeMenuLink{"Как подготовить овощи и фрукты · FDA", "https://www.fda.gov/food/buy-store-serve-safe-food/selecting-and-serving-produce-safely"}
	}
	return recipeMenuLink{"Хранение продуктов · FoodKeeper", "https://www.foodsafety.gov/keep-food-safe/foodkeeper-app"}
}

// Быстрые карточки без редакционного разбора доступны посетителям, в карту сайта попадают только полные статьи.
func productSync(c *planner.Catalog, hashes map[string]string, add func(string, i18n.Lang, any)) {
	var tiles []productTile
	for _, i := range productDirectory(c) {
		t := tileFor(i)
		tiles = append(tiles, t)
		if !t.Detailed {
			continue
		}
		detail := productDetail(c, i)
		var linked []string
		for _, ex := range detail.Examples.Examples {
			linked = append(linked, hashes[ex.ID])
		}
		price, _ := c.IngredientPrice(i, "RU")
		add(t.Href, i18n.RU, []any{detail, price, linked, productSource(i)})
	}
	add("/products", i18n.RU, tiles)
}

type productGroup struct {
	ID, Name string
	Tiles    []productTile
}

func (s *Server) productPage(w http.ResponseWriter, r *http.Request) {
	pl, ok := s.stableLocale(r)
	if !ok || pl.L != i18n.RU {
		s.notFoundPage(w, r)
		return
	}
	cat := s.catalog
	base := s.baseURL(r)
	path := r.URL.Path
	canonical := base + path
	hero := "Справочник продуктов"
	crumb := [][2]string{{"Рацион", base + "/"}, {"Кулинарная энциклопедия", base + "/kitchen"}}
	b := pageBase{User: currentUser(r) != nil, Canonical: canonical, OGImage: brandOG(base, i18n.RU), OGWide: true, OGType: "website"}
	ld := map[string]any{"url": canonical, "inLanguage": "ru"}
	d := map[string]any{"L": pl.L, "P": pl.P, "Country": pl.Country}
	if path == "/products" {
		foods := productDirectory(cat)
		groups := map[string][]productTile{}
		var sections []productGroup
		var links []any
		for _, i := range foods {
			tile := tileFor(i)
			groups[i.Category] = append(groups[i.Category], tile)
			if tile.Detailed {
				links = append(links, map[string]any{"@type": "ListItem", "url": base + tile.Href, "name": tile.Name, "position": len(links) + 1})
			}
		}
		for _, key := range planner.CategoryOrder {
			tiles := groups[key]
			if len(tiles) == 0 {
				continue
			}
			sort.SliceStable(tiles, func(i, j int) bool { return tiles[i].Detailed && !tiles[j].Detailed })
			sections = append(sections, productGroup{key, i18n.T(pl.L, "category."+key), tiles})
		}
		d["Groups"], d["Total"], d["Detailed"] = sections, len(foods), len(links)
		b.Title = "Справочник продуктов с калькулятором калорий и стоимости · Рацион"
		b.Description = "Узнайте, сколько белка, жиров и углеводов в вашей порции, во сколько обойдётся покупка и что приготовить из продукта. Советы по выбору, хранению и замене."
		crumb = append(crumb, [2]string{hero, ""})
		ld["@type"] = "CollectionPage"
		ld["mainEntity"] = map[string]any{"@type": "ItemList", "name": "Подробные статьи о продуктах", "itemListElement": links, "numberOfItems": len(links)}
	} else {
		id := strings.ReplaceAll(r.PathValue("slug"), "-", "_")
		i := cat.Ingredients[id]
		if !isFood(i) || path != productPath(i.ID) {
			s.notFoundPage(w, r)
			return
		}
		tile := tileFor(i)
		p := productDetail(cat, i)
		amount := foodBasis(i)
		price, official := cat.IngredientPrice(i, pl.Country.Code)
		ref := "Оценка по каталогу «Рациона»"
		if official {
			ref = "Расчёт по справочным ценам страны"
			if pl.Country.Code == "JP" {
				ref = i18n.T(pl.L, "price.jp")
				if period := cat.LocalPrices("JP").PeriodLabel(pl.L); period != "" {
					ref += ", " + period
				}
			}
			if pl.Country.Code == "RU" {
				ref = "Оценка по данным Росстата"
				if period := cat.PriceBook().PeriodLabel(pl.L); period != "" {
					ref += ", " + period
				}
			}
		}
		unit := i18n.T(pl.L, "unit."+i.Unit)
		var cards []recipeCard
		for _, ex := range p.Examples.Examples {
			cards = append(cards, s.card(cat.RecipeByID[ex.ID], pl))
		}
		d["Product"], d["Tile"], d["Cards"], d["Source"] = p, tile, cards, productSource(i)
		d["Unit"], d["Amount"], d["Pack"], d["Price"], d["Reference"] = unit, amount, guideQty(i.Pack, i.Unit), price, ref
		d["PackPrice"] = foodPrice(pl.Country, price)
		d["AmountPrice"] = foodPrice(pl.Country, amount*price/i.Pack)
		d["Portion"] = strings.ReplaceAll(strconv.FormatFloat(p.Note.Portion, 'f', -1, 64), ".", ",")
		d["Values"] = []string{foodValue(i.Kcal), foodValue(i.Protein), foodValue(i.Fat), foodValue(i.Carb)}
		b.NoIndex = !tile.Detailed
		b.Title = fmt.Sprintf("%s — калорийность и БЖУ на %s, цена и рецепты · Рацион", i.Name, tile.Basis)
		b.Description = fmt.Sprintf("%s, на %s — %s ккал и %s г белка. Посчитайте калории и стоимость своей порции.", i.Name, tile.Basis, tile.Kcal, foodValue(i.Protein))
		crumb = append(crumb, [2]string{hero, base + "/products"}, [2]string{i.Name, ""})
		ld["@type"] = "WebPage"
		if tile.Detailed {
			b.Description += " " + strings.SplitAfterN(p.Note.Pick, ". ", 2)[0]
			ld["@type"] = "Article"
			ld["headline"] = i.Name
			ld["articleSection"] = "Продукты"
			ld["articleBody"] = strings.Join([]string{p.Note.Pick, p.Note.Use, p.Note.Keep, p.Note.Swap}, " ")
			ld["author"] = map[string]any{"@type": "Organization", "name": "Рацион", "url": base + "/"}
			ld["isPartOf"] = map[string]any{"@type": "CollectionPage", "url": base + "/products", "name": hero}
			ld["citation"] = productSource(i).Href
		}
		if i.Image != "" {
			b.OGImage = base + i.Image
			b.OGWide = false
			ld["image"] = b.OGImage
		}
	}
	ld["name"], ld["description"] = b.Title, b.Description
	raw, _ := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": []any{ld, breadcrumbLD(crumb)}})
	b.JSONLD = template.JS(raw)
	d["Base"] = b
	var buf bytes.Buffer
	if err := pageTpl.ExecuteTemplate(&buf, "products.html", d); err != nil {
		s.log.Error("product page", zap.Error(err))
		s.errorPage(w, r, http.StatusInternalServerError)
		return
	}
	rememberCountry(w, r)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "private, no-cache")
	_, _ = buf.WriteTo(w)
}
