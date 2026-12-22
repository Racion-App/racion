package http

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/planner"
)

func TestProductCalculations(t *testing.T) {
	for _, row := range []struct {
		unit, label string
		base        float64
	}{{"pcs", "1 шт.", 1}, {"ml", "100 мл", 100}, {"g", "100 г", 100}} {
		i := planner.Ingredient{ID: "test", Name: "Тест", Unit: row.unit, Pack: 400, Kcal: 25.5}
		tile := tileFor(i)
		if tile.Basis != row.label || foodBasis(i) != row.base || tile.Kcal != "25,5" {
			t.Errorf("%s: %+v", row.unit, tile)
		}
	}
}

func TestProductJapan(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["milk"] = planner.Ingredient{ID: "milk", Name: "Молоко", Category: "dairy", Unit: "ml", Pack: 930, Price: 85}
	cat.SetLocalPrices(&planner.LocalPrices{Country: "JP", Source: "price.jp", Period: time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC), Pack: map[string]float64{"milk": 247}})
	s := &Server{catalog: cat, log: zap.NewNop()}
	for _, tc := range []struct {
		path, cookie, price string
		remember            bool
	}{
		{"/products/milk?country=JP", "RU", "¥27", true},
		{"/products/milk", "JP", "¥27", false},
		{"/products/milk", "RU", "9,14 ₽", false},
	} {
		req := httptest.NewRequest(http.MethodGet, tc.path, nil)
		req.SetPathValue("slug", "milk")
		req.AddCookie(&http.Cookie{Name: "racion_country", Value: tc.cookie})
		w := httptest.NewRecorder()
		s.productPage(w, req)
		body := w.Body.String()
		if w.Code != 200 || !strings.Contains(body, "data-spend>≈ "+tc.price+"</b>") {
			t.Errorf("%s cookie %s: status=%d, expected %s", tc.path, tc.cookie, w.Code, tc.price)
		}
		if tc.price == "¥27" && (!strings.Contains(body, `data-country="JP"`) || !strings.Contains(body, "¥247") || !strings.Contains(body, i18n.T("ru", "price.jp"))) {
			t.Error("Japan product lacks calculator market, pack price or source")
		}
		cookies := strings.Join(w.Header().Values("Set-Cookie"), "|")
		if strings.Contains(cookies, "racion_country=JP;") != tc.remember || strings.Contains(cookies, "racion_country_chosen=1;") != tc.remember {
			t.Errorf("unexpected country cookies: %s", cookies)
		}
	}
	if got := foodPrice(planner.CountryOf("JP"), .25); got != "< ¥1" {
		t.Errorf("tiny portion: %q", got)
	}
}

func TestCatalogMarketCounts(t *testing.T) {
	s := &Server{catalog: planner.NewCatalog()}
	s.catalog.Recipes = []planner.Recipe{{ID: "first"}, {ID: "second"}, {ID: "hidden", Hidden: true}}
	for path, handler := range map[string]http.HandlerFunc{"/llms.txt": s.llmsTxt, "/.well-known/ard.json": s.ardManifest} {
		w := httptest.NewRecorder()
		handler(w, httptest.NewRequest(http.MethodGet, path, nil))
		body := w.Body.String()
		for _, required := range []string{fmt.Sprintf("%d languages", len(i18n.Langs)), fmt.Sprintf("%d countries", len(planner.Countries))} {
			if !strings.Contains(body, required) {
				t.Errorf("%s: missing %q", path, required)
			}
		}
		if path == "/llms.txt" && (!strings.Contains(body, "/ja/recipes") || !strings.Contains(body, "Retail Price Survey") || strings.Contains(body, "real store prices")) {
			t.Error("llms.txt missing Japanese catalog or incorrect pricing claim")
		}
		if path == "/.well-known/ard.json" && !strings.Contains(body, "2 recipes with ingredients") {
			t.Error("hidden recipe included in catalog size")
		}
	}
}

func TestProductIndex(t *testing.T) {
	if len(productNotes) < 60 {
		t.Fatal("missing guides")
	}
	cat := planner.NewCatalog()
	paths := map[string]bool{}
	for id, n := range productNotes {
		url := productPath(id)
		if paths[url] || strings.Contains(url, "_") || len([]rune(n.Pick+n.Use+n.Keep+n.Swap)) < 260 {
			t.Fatal(id)
		}
		paths[url] = true
		cat.Ingredients[id] = planner.Ingredient{ID: id, Name: id, Category: "grains", Unit: "g", Pack: 100, Price: 100}
	}
	for _, id := range []string{"bar_test", "short"} {
		cat.Ingredients[id] = planner.Ingredient{ID: id, Name: id, Category: "grains", Unit: "g", Pack: 100}
	}
	if got := len(productDirectory(cat)); got != len(paths)+1 {
		t.Errorf("got %d products", got)
	}
	count := 0
	productSync(cat, nil, func(path string, lang i18n.Lang, data any) {
		if lang != i18n.RU || (path != "/products" && !paths[path]) {
			t.Fatal("unexpected page " + path)
		}
		count++
	})
	if count != len(paths)+1 {
		t.Fatal(count)
	}
	links := productLinks(cat, "short", "bar_test", "cottage_cheese")
	if len(links) != 1 || links[0].Href != "/products/cottage-cheese" {
		t.Fatalf("links %+v", links)
	}
}

func TestProductDetail(t *testing.T) {
	c := planner.NewCatalog()
	for _, id := range []string{"sour_cream", "yogurt_plain", "chicken_breast"} {
		c.Ingredients[id] = planner.Ingredient{ID: id, Name: id, Unit: "g", Pack: 300}
	}
	for _, id := range []string{"hidden", "private", "cocktail", "wean_example", "pancakes"} {
		r := planner.Recipe{ID: id, Title: id, Image: "x.webp", Hidden: id == "hidden", Own: id == "private", Ingredients: []planner.RecipeIngredient{{IngredientID: "sour_cream", Amount: 10}}}
		if id == "cocktail" {
			r.Slot = "cocktail"
		}
		c.Recipes = append(c.Recipes, r)
		c.RecipeByID[id] = r
	}
	p := productDetail(c, c.Ingredients["sour_cream"])
	if len(p.Swaps) != 1 || p.Swaps[0].Amount != "100 г" || p.Swaps[0].Href != "/products/yogurt-plain" {
		t.Fatalf("swaps %+v", p.Swaps)
	}
	if len(p.Examples.Examples) != 1 || p.Examples.Examples[0].ID != "pancakes" {
		t.Fatalf("unsafe links: %+v", p.Examples)
	}
}
