package http

import (
	"encoding/json"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"racion/internal/service"
)

func TestCatalogSelection(t *testing.T) {
	// Both routes use the website's single and multi-select rules.
	for _, route := range []string{"/recipes?", "/api/recipes?view=mini&"} {
		r := httptest.NewRequest("GET", route+"eq=airfryer&eq=oven&tag=pp&tag=pp&tag=unknown&tag=protein&slot=breakfast&price=123.50&time=20&kcal=300&main=veg", nil)
		want := service.ActiveFilters{
			"eq": {"airfryer"}, "tag": {"pp", "protein"}, "slot": {"breakfast"},
			"price": {"123.5"}, "time": {"20"}, "kcal": {"300"}, "main": {"veg"},
		}
		if got := catalogSelection(r); !reflect.DeepEqual(got, want) {
			t.Errorf("%s filters = %#v, want %#v", route, got, want)
		}
	}
}

func TestMiniCardsKeepGuideInstructionsSeparate(t *testing.T) {
	d := chefs.recipes[0]
	cards := []recipeCard{{ID: "rice"}, d.Card()}
	page := miniCards(cards)
	if page[0].Instructions != nil || page[0].ID != "rice" || page[1].ID != "" {
		t.Fatal("guide and planner cards mixed")
	}
	g := page[1].Instructions
	if g == nil || g.Slug != d.Slug || !reflect.DeepEqual(g.Steps, d.Steps) || !reflect.DeepEqual(g.Ingredients, d.Ingredients) || g.Source != d.Source {
		t.Fatal("missing instructions or attribution")
	}
	buf, err := json.Marshal(page)
	if err != nil || strings.Count(string(buf), `"guide":`) != 1 || strings.Contains(string(buf), `"pictures":`) || !strings.Contains(string(buf), `"ID":"rice"`) {
		t.Fatal("unexpected mini catalog response")
	}
}
