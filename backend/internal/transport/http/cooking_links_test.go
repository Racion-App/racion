package http

import (
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"go.uber.org/zap"

	"racion/internal/planner"
)

func TestCookingLinks(t *testing.T) {
	for source, next := range kitchenNext {
		for i, slug := range next {
			if kitchenBySlug[source].Slug == "" || kitchenBySlug[slug].Slug == "" || kitchenBySlug[source].Kind == kitchenBySlug[slug].Kind || slices.Contains(next[:i], slug) || len(next) > 2 {
				t.Errorf("invalid continuation from %s to %s", source, slug)
			}
		}
	}
	for _, pair := range cookingPairs {
		if pair.topic != "" {
			if _, ok := topicBySlug(pair.topic); !ok {
				t.Errorf("unknown topic %s", pair.topic)
			}
		}
		dish, guide := chefPath+"/"+pair.dish, "/kitchen/"+pair.guide
		has := func(from, to string) bool {
			return slices.ContainsFunc(cookingLinks[from], func(l recipeMenuLink) bool {
				return l.Href == to && l.Label != ""
			})
		}
		if !has(dish, guide) || !has(guide, dish) || pair.topic != "" && !has("/recipes/from/"+pair.topic, dish) {
			t.Errorf("missing link for %+v", pair)
		}
	}
	for path, links := range cookingLinks {
		seen := map[string]bool{}
		for _, l := range links {
			if l.Href == path || seen[l.Href] || len(links) > 3 {
				t.Errorf("invalid links from %s: %v", path, links)
			}
			seen[l.Href] = true
		}
	}
}

func TestCookingGuideSelection(t *testing.T) {
	r := planner.Recipe{ID: "test", Title: "Плов с курицей", Ingredients: []planner.RecipeIngredient{{IngredientID: "cumin", Amount: 0.5}}}
	if links := kitchenRecipeLinks(r); len(links) != 1 || links[0].Href != "/kitchen/cumin" {
		t.Errorf("missing spice guide: %v", links)
	}
	r.Ingredients[0].Amount = 0
	if links := kitchenRecipeLinks(r); len(links) != 0 {
		t.Errorf("guide for absent ingredient: %v", links)
	}
	for _, tpc := range topics {
		guides := topicGuides(tpc)
		for _, guide := range guides {
			if len(guides) > 3 || !slices.ContainsFunc(kitchenArticles, func(e kitchenEntry) bool {
				return e.path() == guide.Href && slices.Contains(tpc.IDs, e.Ingredient)
			}) {
				t.Errorf("invalid guide for %s: %v", tpc.Slug, guide)
			}
		}
	}
}

func TestCookingLinksHTML(t *testing.T) {
	s := &Server{catalog: planner.NewCatalog(), log: zap.NewNop()}
	s.catalog.Ingredients["potato"] = planner.Ingredient{ID: "potato", Name: "Картофель", Unit: "g", Pack: 1000, Price: 70}
	for _, id := range []string{"a", "b", "c", "d"} {
		r := planner.Recipe{ID: id, Title: id, Slot: "dinner", Image: "/food.webp", TimeMin: 30,
			I18n: map[string]planner.RecipeText{"en": {Title: id}}, Ingredients: []planner.RecipeIngredient{{IngredientID: "potato", Amount: 120}}}
		s.catalog.RecipeByID[id] = r
		s.catalog.Recipes = append(s.catalog.Recipes, r)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET "+chefPath+"/{slug}", s.chefPage)
	mux.HandleFunc("GET /kitchen/{slug}", s.kitchenPage)
	mux.HandleFunc("GET /recipes/from/{slug}", s.cookPage)
	mux.HandleFunc("GET /en/recipes/from/{slug}", s.cookPage)
	dish := chefPath + "/kartofel-fri-v-dukhovke-s-olivkovym-maslom"
	for from, targets := range map[string][]string{
		"/kitchen/oven-potato":    {dish, "/kitchen/potato-type"},
		dish:                      {"/kitchen/oven-potato"},
		"/recipes/from/potato":    {dish, "/kitchen/potato"},
		"/en/recipes/from/potato": nil,
	} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "https://racion.app"+from, nil))
		if w.Code != http.StatusOK {
			t.Fatalf("%s returned %d", from, w.Code)
		}
		body := w.Body.String()
		for _, to := range targets {
			if !strings.Contains(body, `<a href="`+to+`">`) {
				t.Errorf("missing anchor from %s to %s", from, to)
			}
		}
		if targets == nil && (strings.Contains(body, chefPath) || strings.Contains(body, `href="/kitchen/`)) {
			t.Error("Russian links leaked to translated topic")
		}
	}
}
