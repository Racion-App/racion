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
	if a.out.Shopping == nil || len(a.out.Shopping.Items) != 1 || a.out.Shopping.Items[0].Quantity != "2 × 400 г · нужно 450 г" {
		t.Fatalf("expected purchase and recipe amounts: %+v", a.out.Shopping)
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
		if entry.Slug != "" && (entry.Ingredient == "" || entry.Ratio > 0 && len(entry.measures()) < 4 || len(entry.Note().Steps) != 3) {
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

func TestKitchenLibrary(t *testing.T) {
	seen, titles := map[string]bool{}, map[string]bool{}
	if len(kitchenArticles) < 500 || len(kitchenNotes) != len(kitchenArticles) {
		t.Fatalf("got %d entries for %d guides", len(kitchenArticles), len(kitchenNotes))
	}
	groups := kitchenGroups(kitchenRoot)
	if len(groups) < 26 {
		t.Errorf("missing sections: got %d", len(groups))
	}
	for _, g := range groups {
		if len(g.Entries) == 0 {
			t.Error("empty section in kitchen index")
		}
		for _, e := range g.Entries {
			n := e.Note()
			if seen[e.Slug] || titles[e.Title] || e.Ingredient == "" || e.Title == "" || e.Intro == "" || e.Tip == "" ||
				len(n.Steps) != 3 || n.Question == "" || n.Answer == "" || n.ExampleTitle == "" || n.Example == "" {
				t.Errorf("incomplete or duplicate guide %q", e.Slug)
			}
			seen[e.Slug], titles[e.Title] = true, true
			for _, section := range kitchenGroups(e) {
				for _, related := range section.Entries {
					if related.Slug == e.Slug || related.Kind != e.Kind {
						t.Errorf("bad related link for %q: %q", e.Slug, related.Slug)
					}
				}
			}
		}
	}
	if len(seen) != len(kitchenArticles) {
		t.Error("not all guides are in the index")
	}
	if len(kitchenMath) < 8 {
		t.Error("missing kitchen calculators")
	}
	for slug, calc := range kitchenMath {
		if !seen[slug] || calc.Title == "" || calc.Method == "" || len(calc.Inputs) == 0 {
			t.Errorf("invalid calculator on %q", slug)
		}
		for _, field := range calc.Inputs {
			if field.Label == "" || field.Default <= 0 {
				t.Errorf("bad field in calculator %q", slug)
			}
		}
	}
	for slug := range kitchenFocus {
		if !seen[slug] {
			t.Errorf("unknown guide on recipe pages: %q", slug)
		}
	}
	for query, path := range map[string]string{"кисель": "/kitchen/starch", "как приготовить зелёную чечевицу": "/kitchen/lentils-green", "пюре как в столовой": "/kitchen/potato"} {
		results := kitchenLookup(query)
		if len(results) == 0 || !strings.Contains(results[0], "[["+path+"]]") {
			t.Errorf("bad guide lookup %q, want %q first", query, path)
		}
	}
}

func TestKitchenEvidence(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["potato"] = planner.Ingredient{ID: "potato", Name: "Картофель", Unit: "g"}
	var article kitchenEntry
	for _, e := range kitchenArticles {
		if e.Slug == "potato" {
			article = e
		}
	}
	for _, id := range []string{"hidden", "private", "no-potato", "plain", "puree"} {
		r := planner.Recipe{ID: id, Image: "example.webp", Title: "Картофельное пюре", Own: id == "private", Hidden: id == "hidden",
			Ingredients: []planner.RecipeIngredient{{IngredientID: "potato", Amount: 80}, {IngredientID: "potato", Amount: 10}}}
		if id == "plain" {
			r.Title = "Картофель с луком"
		}
		if id == "no-potato" {
			r.Ingredients = nil
		}
		cat.Recipes = append(cat.Recipes, r)
		cat.RecipeByID[id] = r
		links := kitchenRecipeLinks(r)
		if id == "puree" {
			if len(links) != 1 || links[0].Href != article.path() {
				t.Fatalf("bad recipe links %v", links)
			}
		} else if len(links) > 0 {
			t.Errorf("irrelevant link: %q", id)
		}
	}
	ev := kitchenEvidence(cat, article)
	if len(ev.Examples) != 2 || ev.Examples[0].ID != "puree" {
		t.Fatalf("unexpected examples %v", ev.Examples)
	}
	qty := ev.Examples[0].Qty
	if len(qty) != 12 || qty[0] != "90 г" || qty[11] != "1080 г" || guideQty(0.5, "pcs") != "0,5 шт." {
		t.Errorf("wrong quantities: %v", qty)
	}
}

func TestKitchenEvidenceJars(t *testing.T) {
	cat := planner.NewCatalog()
	cat.Ingredients["daikon"] = planner.Ingredient{ID: "daikon", Name: "Дайкон", Unit: "g"}
	article := kitchenEntry{Slug: "daikon", Name: "Дайкон", Ingredient: "daikon"}
	add := func(id string, jar float64) {
		r := planner.Recipe{ID: id, Title: "Дайкон", Image: "daikon.webp", Jar: jar, Own: id == "private", Hidden: id == "hidden",
			Ingredients: []planner.RecipeIngredient{{IngredientID: "daikon", Amount: 210}}}
		cat.Recipes = append(cat.Recipes, r)
		cat.RecipeByID[id] = r
	}
	add("hidden", 0)
	add("private", 0)
	add("pickles", .5)
	ev := kitchenEvidence(cat, article)
	if !ev.Jars || len(ev.Examples) != 1 || ev.Examples[0].ID != "pickles" || ev.Examples[0].Qty[1] != "420 г" {
		t.Fatalf("unexpected jar amounts: %+v", ev)
	}
	add("salad", 0)
	ev = kitchenEvidence(cat, article)
	if ev.Jars || len(ev.Examples) != 1 || ev.Examples[0].ID != "salad" {
		t.Fatalf("expected servings only: %+v", ev)
	}
}

func TestRecipeQuantitiesMatchGuides(t *testing.T) {
	for _, tc := range []struct {
		v    float64
		unit string
		want string
	}{
		{0.25, "pcs", "0,25 шт"},
		{0.35, "pcs", "0,35 шт"},
		{1.5, "g", "1,5 г"},
		{1080, "g", "1,08 кг"},
		{1001, "ml", "1,001 л"},
		{150, "ml", "150 мл"},
	} {
		if got := recipeQty(i18n.RU, tc.v, tc.unit); got != tc.want {
			t.Errorf("recipeQty(%v, %q) = %q, want %q", tc.v, tc.unit, got, tc.want)
		}
	}
}
