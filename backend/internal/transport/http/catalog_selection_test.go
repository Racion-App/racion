package http

import (
	"net/http/httptest"
	"reflect"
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
