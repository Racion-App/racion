package http

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestPriceCountryAcrossPages(t *testing.T) {
	s := &Server{}
	for _, tc := range []struct{ path, cookie, want string }{
		{"/recipes", "BY", "BY"},
		{"/en/collections", "KZ", "KZ"},
		{"/de/collection/budget-week", "US", "US"},
		{"/recipes?country=PL", "DE", "PL"},
		{"/collections?country=invalid", "DE", "DE"},
		{"/pt/recipes", "", "PT"},
		{"/ja/recipes", "bad", "JP"},
		{"/ja/recipe/oatmeal_banana", "", "JP"},
		{"/ja/recipe/oatmeal_banana", "IT", "IT"},
		{"/recipes", "JP", "JP"},
		{"/de/recipes?country=JP", "US", "JP"},
		{"/en/collections", "", "US"},
		{"/collections", "", "RU"},
	} {
		req := httptest.NewRequest(http.MethodGet, tc.path, nil)
		req.Header.Set("CF-IPCountry", "SE")
		if tc.cookie != "" {
			req.AddCookie(&http.Cookie{Name: "racion_country", Value: tc.cookie})
		}
		for _, fn := range []func(*http.Request) (pageLocale, bool){s.localeFromPath, s.stableLocale} {
			pl, ok := fn(req)
			if !ok || pl.Country.Code != tc.want {
				t.Errorf("%s cookie %q: got %q, want %q", tc.path, tc.cookie, pl.Country.Code, tc.want)
			}
		}
	}
}
