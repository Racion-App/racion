package http

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
)

type potluckRecipeStore struct {
	service.PotluckRepo
	board domain.Potluck
}

func (s *potluckRecipeStore) Insert(_ context.Context, b *domain.Potluck) error {
	b.ID, b.Version = "00000000-0000-4000-8000-000000000001", 1
	s.board = *b
	return nil
}

func (s *potluckRecipeStore) Get(context.Context, string) (domain.Potluck, error) {
	return s.board, nil
}

func (s *potluckRecipeStore) Save(_ context.Context, b *domain.Potluck) error {
	b.Version++
	s.board = *b
	return nil
}

func TestPotluckRecipesHTTP(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["rice"] = planner.Ingredient{ID: "rice", Name: "Рис", Unit: "g", Pack: 100}
	for _, id := range []string{"a", "b", "c", "private", "hidden"} {
		cat.RecipeByID[id] = planner.Recipe{
			ID: id, Title: "Блюдо " + id, Ingredients: []planner.RecipeIngredient{{IngredientID: "rice", Amount: 50}},
			I18n: map[string]planner.RecipeText{"en": {Title: "Dish " + id}}, Own: id == "private", Hidden: id == "hidden",
		}
	}
	store := &potluckRecipeStore{}
	plans := &guestCountPlans{plan: planner.Plan{
		Occasion: &planner.OccasionInfo{Guests: 9},
		Days:     []planner.Day{{Dishes: []planner.Dish{{RecipeID: "a", Servings: 2}}}},
	}}
	s := &Server{catalog: cat, svc: service.New(service.Repos{Potlucks: store, Plans: plans}, planner.NewCatalogRef(cat), "", "")}
	const source = "?plan=00000000-0000-4000-8000-000000000002"
	call := func(method, query, payload, actor string, status int) service.PotluckView {
		t.Helper()
		r := httptest.NewRequest(method, "/api/potlucks"+query, strings.NewReader(payload))
		r.Header.Set("Content-Type", "application/json")
		if actor != "" {
			r.AddCookie(&http.Cookie{Name: "racion_potluck", Value: strings.Repeat(actor, 64)})
		}
		w := httptest.NewRecorder()
		if method == "POST" {
			s.startPotluck(w, r)
		} else {
			r.SetPathValue("id", store.board.ID)
			s.potluck(w, r)
		}
		if w.Code != status {
			t.Fatalf("%s %s: got %d instead of %d: %s", method, query, w.Code, status, w.Body)
		}
		var view service.PotluckView
		if status < 400 {
			if err := json.Unmarshal(w.Body.Bytes(), &view); err != nil {
				t.Fatal(err)
			}
		}
		return view
	}
	const only = `{"onlyRecipes":true,"recipes":[{"recipeId":"a","servings":4}]}`
	call("POST", source, only, "a", 400)
	call("POST", "", `{"onlyRecipes":true,"recipes":[]}`, "a", 400)
	call("POST", source, `{"recipes":[{"recipeId":"a","servings":1}]}`, "a", 400)
	if store.board.ID != "" {
		t.Fatal("invalid creation reached storage")
	}
	for _, body := range []string{"", `{"recipes":[]}`} {
		v := call("POST", source, body, "a", 201)
		if len(v.Dishes) != 1 || v.Dishes[0].Servings != 2 {
			t.Fatal("original menu changed", v)
		}
	}
	v := call("POST", source, `{"title":"  Ужин  ","recipes":[{"recipeId":"b","servings":7}]}`, "a", 201)
	if v.Title != "Ужин" || v.Guests != 9 || len(v.Dishes) != 2 || v.Dishes[1].Servings != 7 {
		t.Fatal("original dish and addition", v)
	}
	v = call("POST", "?guests=12&lang=en", only, "a", 201)
	if v.Guests != 12 || v.Title != i18n.T("en", "potluck.title") || len(v.Dishes) != 1 || v.Dishes[0].Title != "Dish a" ||
		len(store.board.Menu.Ingredients) != 1 || !v.Host {
		t.Fatal("fresh menu", v)
	}
	call("PUT", "", `{"action":"claim","version":1,"index":0,"name":"Ира"}`, "b", 200)
	const add = `{"version":2,"action":"addRecipes","recipes":[{"recipeId":"b","servings":1},{"recipeId":"c","servings":40}]}`
	call("PUT", "", add, "", 403)
	call("PUT", "", add, "b", 403)
	call("PUT", "", strings.Replace(add, ":2", ":1", 1), "a", 409)
	for _, items := range []string{
		`[]`, `[{"recipeId":"b","servings":0}]`, `[{"recipeId":"b","servings":41}]`,
		`[{"recipeId":"b","servings":1},{"recipeId":"private","servings":2}]`,
		`[{"recipeId":"hidden","servings":2}]`, `[{"recipeId":"a","servings":2}]`,
	} {
		call("PUT", "", `{"version":2,"action":"addRecipes","recipes":`+items+`}`, "a", 400)
	}
	v = call("PUT", "?lang=ru", add, "a", 200)
	if v.Version != 3 || len(v.Dishes) != 3 || v.Dishes[0].Name != "Ира" || v.Dishes[1].Title != "Dish b" || v.Dishes[2].Servings != 40 {
		t.Fatal("lost claim, language, or servings", v)
	}
	v = call("PUT", "", `{"version":3,"action":"claim","index":1,"name":"Ира"}`, "b", 200)
	if len(v.Shopping) != 1 || v.Shopping[0].Amount != 300 {
		t.Fatal("guest shopping list", v.Shopping)
	}
	call("PUT", "", `{"version":4,"action":"add","name":"Вилки"}`, "a", 200)

	// Пакет может быть длиннее прежнего лимита тела в 2 КБ.
	items := make([]planner.PotluckRecipe, 60)
	for i := range items {
		r := cat.RecipeByID["a"]
		r.ID = "dish_" + strconv.Itoa(i)
		cat.RecipeByID[r.ID] = r
		items[i] = planner.PotluckRecipe{RecipeID: r.ID, Servings: 1}
	}
	payload, _ := json.Marshal(map[string]any{"onlyRecipes": true, "recipes": items})
	if v = call("POST", "", string(payload), "a", 201); len(v.Dishes) != 60 {
		t.Fatal("expected 60 dishes")
	}
	call("PUT", "", `{"version":1,"action":"addRecipes","recipes":[{"recipeId":"a","servings":1}]}`, "a", 400)
}
