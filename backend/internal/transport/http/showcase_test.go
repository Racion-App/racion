package http

import "testing"

func TestShowcaseNav(t *testing.T) {
	for _, tt := range []struct{ path, prefix, section string }{
		{"/recipes/method/airfryer", "", "recipes"},
		{"/de/recipe/syrniki", "/de", "recipes"},
		{"/recipes?q=/collection", "", "recipes"},
		{"/en/collections", "/en", "collections"},
		{"/collection/cocktails/new-year", "", "collections"},
		{"/kitchen/oven-potato", "", "services"},
		{"/fr/features", "/fr", "services"},
		{"/privacy", "", ""},
		{"/", "", ""},
		{"/plan/123", "", ""},
	} {
		if got := showcaseNav("https://racion.app"+tt.path, tt.prefix); got != tt.section {
			t.Errorf("%s: got %q, want %q", tt.path, got, tt.section)
		}
	}
}
