package http

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"racion/internal/i18n"
	"racion/internal/planner"
	"strings"
	"testing"
)

func TestKitchenNoAccountOrCrossOrigin(t *testing.T) {
	for _, tc := range []struct {
		body, origin string
		status       int
	}{
		{`{"week":true,"message":"моя неделя"}`, "same-origin", 401},
		{`{"favorites":true,"message":"что люблю"}`, "same-origin", 401},
		{`{"message":"блюда"}`, "cross-site", 400},
		{`{"message":" "}`, "same-origin", 400},
	} {
		r := httptest.NewRequest("POST", "/api/assistant", strings.NewReader(tc.body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Sec-Fetch-Site", tc.origin)
		w := httptest.NewRecorder()
		(&Server{}).askKitchen(w, r)
		if w.Code != tc.status || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Errorf("status %d", w.Code)
		}
	}
}
func TestKitchenOnlyVisible(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["oats"] = planner.Ingredient{ID: "oats", Name: "Хлопья", Category: planner.CategoryOrder[0], Unit: "g", Pack: 400, Price: 40, Kcal: 350}
	for _, id := range []string{"good", "hidden", "owned", "blocked"} {
		r := planner.Recipe{ID: id, Slot: "breakfast", Title: id, Hidden: id == "hidden", Own: id == "owned", Ingredients: []planner.RecipeIngredient{{IngredientID: "oats", Amount: 75}}}
		cat.RecipeByID[id] = r
		cat.Recipes = append(cat.Recipes, r)
	}
	a := &kitchenSession{s: &Server{catalog: cat}, pl: pageLocale{L: i18n.RU, Country: planner.CountryOf("RU")}, allowed: map[string]kitchenDish{}, blocked: map[string]bool{"blocked": true}}
	for _, id := range []string{"hidden", "owned", "blocked", "unknown"} {
		if _, ok := a.public(id); ok {
			t.Fatal(id)
		}
		if a.basket([]planner.BasketItem{{RecipeID: id}}, 1) != nil {
			t.Fatal(id)
		}
	}
	a.run(context.Background(), "basket", json.RawMessage(`{"ids":["good"],"people":6}`))
	if a.out.Shopping == nil || len(a.out.Shopping.Items) != 1 || a.out.Shopping.Items[0].Quantity != "800 г" {
		t.Fatalf("expected two packs: %+v", a.out.Shopping)
	}
	a.out = kitchenReply{}
	a.localCalc(context.Background(), kitchenInput{Message: "Что купить для этого блюда на четыре порции?", Recipes: []string{"good"}}, nil)
	if a.out.Shopping == nil || a.out.Shopping.People != 4 {
		t.Fatal("wrong number of servings")
	}
	a.out = kitchenReply{}
	a.render("[[good]] [[owned]] [[unknown]]")
	if len(a.out.Cards) != 1 || a.out.Cards[0].ID != "good" {
		t.Fatalf("unsafe cards: %+v", a.out.Cards)
	}
}
func TestKitchenIndex(t *testing.T) {
	paths := map[string]bool{}
	for _, entry := range kitchenPages() {
		if paths[entry.path()] || entry.Title == "" || entry.Intro == "" {
			t.Fatal(entry.path())
		}
		paths[entry.path()] = true
		if entry.Slug != "" && (entry.Ratio <= 0 || len(entry.measures()) < 4 || entry.Ingredient == "") {
			t.Fatal(entry.Slug)
		}
	}
	if len(kitchenLookup("гречка")) == 0 {
		t.Fatal("missing entry")
	}
}

func TestKitchenLocalLimits(t *testing.T) {
	for _, s := range []string{"меню на неделю для двоих без молока", "меню на неделю на 13 человек", "меню на неделю для 3 человек до 50 долларов"} {
		if kitchenWeekText.MatchString(s) {
			t.Fatalf("lost restrictions for %q", s)
		}
	}
	parts := kitchenWeekText.FindStringSubmatch("составь меню на неделю для двоих до 5 000 ₽")
	if len(parts) != 4 || kitchenCount(parts[1]) != 2 || parts[2] != "5 000" || parts[3] != "₽" {
		t.Fatal(parts)
	}
	a := kitchenSession{pl: pageLocale{Country: planner.CountryOf("US")}}
	a.localCalc(context.Background(), kitchenInput{Message: "меню на неделю на 2 человек до 5000 рублей"}, nil)
	if a.out.Shopping != nil {
		t.Fatal("unexpected conversion")
	}
}

func TestKitchenEventsOnlySendKnownStageNames(t *testing.T) {
	for _, stream := range []bool{false, true} {
		r := httptest.NewRequest("POST", "/api/assistant", nil)
		if stream {
			r.Header.Set("Accept", "application/x-ndjson")
		}
		w := httptest.NewRecorder()
		event, done := kitchenEvents(&statusWriter{ResponseWriter: w}, r)
		event("catalog")
		event("unexpected model tool name")
		if stream != w.Flushed {
			t.Fatal("incorrect flush")
		}
		if stream && (w.Header().Get("X-Accel-Buffering") != "no" || w.Body.String() != "{\"stage\":\"catalog\"}\n") {
			t.Fatal(w.Body.String())
		}
		if !stream && w.Body.Len() > 0 {
			t.Fatal(w.Body.String())
		}
		done(kitchenReply{Reply: "готово", Source: "catalog"})
		parts := strings.Split(strings.TrimSpace(w.Body.String()), "\n")
		var reply kitchenReply
		if json.Unmarshal([]byte(parts[len(parts)-1]), &reply) != nil || reply.Reply != "готово" {
			t.Fatal(w.Body.String())
		}
	}
}

func TestKitchenVisualWeek(t *testing.T) {
	a := kitchenSession{out: kitchenReply{Source: "gigachat", Reply: "Пн: блюда\nВт: блюда", Shopping: &kitchenList{}, Budget: "5000", Week: [][]kitchenDish{{{ID: "first"}}}, Cards: []kitchenDish{{ID: "first"}}}}
	a.finishWeek()
	if len(a.out.Cards) > 0 || strings.Contains(a.out.Reply, "Пн") || !strings.Contains(a.out.Reply, "бюджет") {
		t.Fatal(a.out)
	}
	a.out.Warning = "превышение"
	a.finishWeek()
	if strings.Contains(a.out.Reply, "укладывается") {
		t.Fatal(a.out)
	}
	a.out.Source = "catalog"
	a.out.Reply = "Модель занята"
	a.finishWeek()
	if a.out.Reply != "Модель занята" {
		t.Fatal(a.out)
	}
	for _, entry := range kitchenArticles {
		if !strings.HasPrefix(entry.Photo(), "/images/") || (entry.Kind == "grains" && entry.Minutes() <= 0) {
			t.Fatal(entry.Slug)
		}
	}
}
