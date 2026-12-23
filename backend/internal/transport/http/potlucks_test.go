package http

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strconv"
	"strings"
	"testing"
	"time"

	"racion/internal/domain"
	"racion/internal/planner"
	"racion/internal/service"
)

func TestPotluckGuestCookie(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "https://racion.app/api/potlucks/example", nil)
	w := httptest.NewRecorder()
	first := potluckActor(w, req, true)
	cookies := w.Result().Cookies()
	if first == "" || len(cookies) != 1 {
		t.Fatal("missing participant")
	}
	c := cookies[0]
	if !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.Path != "/api/potlucks" || first == c.Value {
		t.Fatal("participant credential must be private")
	}
	stranger := httptest.NewRecorder()
	if potluckActor(stranger, req, false) != "" || len(stranger.Result().Cookies()) > 0 {
		t.Fatal("write without an established browser")
	}
	if potluckActor(stranger, req, true) == first {
		t.Fatal("shared identity")
	}
	req.AddCookie(c)
	if potluckActor(httptest.NewRecorder(), req, false) != first {
		t.Fatal("returning guest not recognized")
	}
}

func TestEmbeddedParticipant(t *testing.T) {
	for _, scope := range []string{"potlucks", "taste"} {
		getActor := potluckActor
		if scope == "taste" {
			getActor = tasteActor
		}
		path := "/api/" + scope
		req := httptest.NewRequest(http.MethodGet, "http://racion.app"+path, nil)
		req.Header.Set("X-Racion-VK", "iframe")
		req.Header.Set("Sec-Fetch-Site", "same-origin")
		req.Header.Set("X-Forwarded-Proto", "https")
		w := httptest.NewRecorder()
		id := getActor(w, req, true)
		c := w.Result().Cookies()[0]
		if !c.HttpOnly || !c.Secure || !c.Partitioned || c.SameSite != http.SameSiteNoneMode || c.Path != path || id == "" {
			t.Fatalf("incorrect embedded participant attributes for %s", scope)
		}
		req.AddCookie(c)
		if getActor(httptest.NewRecorder(), req, false) != id {
			t.Fatal("returning embedded participant not recognized")
		}
		for _, header := range []string{"X-Racion-VK", "X-Forwarded-Proto", "Sec-Fetch-Site"} {
			other := req.Clone(req.Context())
			other.Header.Set(header, "cross-site")
			if getActor(httptest.NewRecorder(), other, false) != "" {
				t.Fatalf("partition visible outside embedded scope after changing %s", header)
			}
		}
	}
}

type guestCountBoards struct {
	service.PotluckRepo
	menu planner.PotluckMenu
}

func (b *guestCountBoards) Insert(_ context.Context, board *domain.Potluck) error {
	b.menu = board.Menu
	return nil
}

type guestCountPlans struct {
	service.PlanRepo
	plan planner.Plan
}

func (p *guestCountPlans) Get(_ context.Context, id string) (domain.PlanRecord, error) {
	return domain.PlanRecord{ID: id, Plan: p.plan}, nil
}

func TestPotluckGuestCount(t *testing.T) {
	previous := planner.Occasions(time.Now())
	feastCache.Clear()
	t.Cleanup(func() {
		planner.SetOccasions(previous)
		feastCache.Clear()
	})
	planner.SetOccasions([]planner.Occasion{{
		ID: "newyear", Guests: 6,
		Courses: []planner.OccasionCourse{
			{Key: "salads", Base: 2, Pool: []string{"salad1", "salad2"}},
			{Key: "hot", Base: 1, Pool: []string{"hot"}},
		},
	}})
	cat := planner.NewCatalog()
	for _, id := range []string{"salad1", "salad2", "hot", "mandarin", "sparkling_wine", "red_wine"} {
		ing := planner.Ingredient{ID: id, Name: id, Unit: "g", Pack: 100, Price: 50}
		if strings.HasSuffix(id, "_wine") {
			ing.Unit, ing.Pack = "ml", 750
		}
		cat.Ingredients[id] = ing
	}
	for _, id := range []string{"salad1", "salad2", "hot"} {
		r := planner.Recipe{ID: id, Title: id, Slot: "dinner", Ingredients: []planner.RecipeIngredient{{IngredientID: id, Amount: 100}}}
		cat.RecipeByID[id] = r
		cat.Recipes = append(cat.Recipes, r)
	}
	boards, plans := &guestCountBoards{}, &guestCountPlans{}
	s := &Server{catalog: cat, svc: service.New(service.Repos{Potlucks: boards, Plans: plans}, planner.NewCatalogRef(cat), "", "")}
	request := func(method, query string, status int) service.PotluckView {
		t.Helper()
		path := "/api/potlucks"
		if method == http.MethodGet {
			path += "/preview"
		}
		r := httptest.NewRequest(method, path+"?country=RU&lang=ru&"+query, strings.NewReader("{}"))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		s.startPotluck(w, r)
		if w.Code != status {
			t.Fatalf("%s %s: got %d, want %d", method, query, w.Code, status)
		}
		var view service.PotluckView
		if status < 400 {
			if err := json.Unmarshal(w.Body.Bytes(), &view); err != nil {
				t.Fatal(err)
			}
		}
		return view
	}

	for _, v := range feastVariants {
		if board := request("GET", "variant="+v.Key, 200); board.Guests != v.Guests {
			t.Fatal("wrong preset", v.Key, board.Guests)
		}
	}
	for _, n := range []int{1, 2, 7, 24, 40} {
		query := "guests=" + strconv.Itoa(n)
		preview := request("GET", query, 200)
		saved := request("POST", query, 201)
		if preview.Guests != n || saved.Guests != n || !reflect.DeepEqual(preview.Dishes, saved.Dishes) || len(saved.Dishes) != 6 {
			t.Fatalf("preview and creation disagree for %d guests", n)
		}
		salad := (n + 1) / 2
		if saved.Dishes[0].Servings != salad || saved.Dishes[1].Servings != salad || saved.Dishes[2].Servings != n {
			t.Fatalf("wrong servings for %d guests: %+v", n, saved.Dishes)
		}
		amounts := map[string]int{
			"salad1": salad * 100, "salad2": salad * 100, "hot": n * 100,
			"mandarin": n * 200, "sparkling_wine": (n + 5) / 6 * 750, "red_wine": (n + 7) / 8 * 750,
		}
		for _, item := range boards.menu.Shopping([]int{0, 1, 2, 3, 4, 5}) {
			if item.Amount != float64(amounts[item.ID]) {
				t.Fatalf("wrong amount for %d guests: %+v", n, item)
			}
			delete(amounts, item.ID)
		}
		if len(amounts) > 0 {
			t.Fatal("missing items", amounts)
		}
	}
	if board := request("GET", "variant=cheap&guests=24", 200); board.Guests != 24 {
		t.Fatal("guest override ignored on an explicit preset")
	}
	count := 0
	feastCache.Range(func(_, _ any) bool { count++; return true })
	if count != len(feastVariants) || request("GET", "", 200).Guests != 6 || request("GET", "variant=cheap", 200).Guests != 6 {
		t.Fatal("guest overrides changed the cached presets")
	}
	for _, query := range []string{"variant=unknown", "guests=", "guests=0", "guests=-1", "guests=41", "guests=2.5", "guests=abc", "guests=4&guests=6"} {
		request("GET", query, 400)
		request("POST", query, 400)
	}
	var ok bool
	plans.plan, ok = s.feastPlanForGuests(feastVariant{Key: "6", Guests: 6}, pageLocale{L: "ru", Country: planner.CountryOf("RU")}, 7)
	if !ok {
		t.Fatal("cannot create saved menu")
	}
	plans.plan.Days[0].Dishes[2].Servings = 5
	for _, query := range []string{"guests=24", "guests=bad"} {
		board := request("GET", "plan=00000000-0000-4000-8000-000000000001&"+query, 200)
		if board.Guests != 7 || len(board.Dishes) < 3 || board.Dishes[2].Servings != 5 {
			t.Fatal("saved portions were overridden")
		}
	}
}
