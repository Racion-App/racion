package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"go.uber.org/zap"

	"racion/internal/service"
)

func TestChefCollection(t *testing.T) {
	validSlug := regexp.MustCompile("^[a-z0-9]+(-[a-z0-9]+)*$")
	validSource := regexp.MustCompile("^https://www[.]instagram[.]com/shef[.]marat/(reel|p)/[a-zA-Z0-9_-]+/$")
	validAsset := regexp.MustCompile("^[a-zA-Z0-9_-]+$")
	sources := map[string]bool{}
	categories := map[string]bool{}
	for _, c := range chefSections {
		categories[c.Label] = true
	}
	if len(chefs.recipes) < 300 || len(chefs.bySlug) != len(chefs.recipes) {
		t.Fatal("missing or duplicate recipes")
	}
	for _, d := range chefs.recipes {
		if d.Title == "" || !validSlug.MatchString(d.Slug) || !validSource.MatchString(d.Source) || sources[d.Source] || !categories[d.Category] {
			t.Errorf("bad metadata for %s", d.Slug)
		}
		sources[d.Source] = true
		if len(d.Steps) < 2 || len(d.Ingredients) == 0 {
			t.Errorf("incomplete recipe %s", d.Slug)
		}
		for _, p := range d.Pictures {
			if !validAsset.MatchString(p) {
				t.Errorf("invalid ingredient asset %q", p)
			}
		}
		data := map[string]any{}
		meta := chefDetail(d, "https://racion.app", data)
		if !json.Valid([]byte(meta.JSONLD)) || !strings.Contains(string(meta.JSONLD), d.Source) || !strings.Contains(string(meta.JSONLD), d.Image()) {
			t.Errorf("incomplete attribution for %s", d.Slug)
		}
	}
}

func TestGuideCatalog(t *testing.T) {
	all := withChefRecipes(nil, "рецепты от шефа Марата", nil, nil)
	if len(all) != len(chefs.recipes) {
		t.Fatal("incomplete guide catalog")
	}
	for _, c := range all {
		if !c.Guide || c.Image == "" || c.ID != "" || c.KcalLabel != "" || c.Money != "" {
			t.Fatalf("unexpected planner data for %s", c.Href)
		}
	}
	for _, key := range []string{"kcal", "time", "price", "pmin", "eq", "have"} {
		if matches := withChefRecipes(nil, "", service.ActiveFilters{key: {"1"}}, nil); len(matches) != 0 {
			t.Fatalf("unverified filter %s", key)
		}
	}
	soups := withChefRecipes(nil, "", service.ActiveFilters{"tag": {"soup"}}, nil)
	if len(soups) == 0 || len(soups) != len(chefSearch("", "суп")) {
		t.Fatal("wrong soup count")
	}
	// Prefix matches tie at 8 points. Alphabetical order puts "Плов" before "Плов из …".
	existing := []recipeCard{{ID: "regular", Title: "Плов", Href: "/recipe/regular"}}
	mixed := withChefRecipes(existing, "плов", nil, map[string]int{"regular": 8})
	if len(mixed) <= 1 || mixed[0].ID != "regular" {
		t.Fatal("author overrode title relevance")
	}
	if len(withChefRecipes(nil, "самаркандскей плов", nil, nil)) == 0 {
		t.Fatal("catalog typo tolerance missing")
	}
}

func TestChefPages(t *testing.T) {
	s := &Server{log: zap.NewNop()}
	mux := http.NewServeMux()
	mux.HandleFunc("GET "+chefPath, s.chefPage)
	mux.HandleFunc("GET "+chefPath+"/{slug}", s.chefPage)
	load := func(path string, code int) string {
		t.Helper()
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "https://racion.app"+path, nil))
		if w.Code != code {
			t.Fatalf("%s returned %d, want %d", path, w.Code, code)
		}
		return w.Body.String()
	}
	pages := (len(chefs.recipes) + chefPageSize - 1) / chefPageSize
	for i := 1; i <= pages; i++ {
		body := load(chefURL("", "", i), 200)
		if strings.Count(body, "data-guide") != min(chefPageSize, len(chefs.recipes)-(i-1)*chefPageSize) {
			t.Fatalf("bad page size %d", i)
		}
	}
	for _, suffix := range []string{"?page=0", "?page=-1", "?page=" + strconv.Itoa(pages+1), "?type=unknown", "/missing"} {
		load(chefPath+suffix, 404)
	}
	for _, q := range []string{"Марат", "shef.marat", "шеф Марата"} {
		if len(chefSearch(q, "")) != len(chefs.recipes) {
			t.Fatalf("author not found: %s", q)
		}
	}
	hits := chefSearch("ПЛОВ", "горячее")
	if len(hits) == 0 || !strings.Contains(chefNorm(hits[0].Title), "плов") {
		t.Fatal("expected pilaf first")
	}
	dish := hits[0]
	filtered := load(chefURL("плов", "main", 1), 200)
	if !strings.Contains(filtered, dish.Path) || !strings.Contains(filtered, "noindex") {
		t.Fatal("invalid search page")
	}
	detail := load(dish.Path, 200)
	for _, want := range []string{dish.Source, chefProfile, dish.Title, "isBasedOn", "data-track=\"steps\"", "/chef.js"} {
		if !strings.Contains(detail, want) {
			t.Errorf("detail missing %q", want)
		}
	}
	empty := load(chefURL("<script>alert(1)</script>", "", 1), 200)
	if strings.Contains(empty, "<script>alert(1)</script>") || !strings.Contains(empty, "Попробуй другое") {
		t.Error("empty state")
	}
}
