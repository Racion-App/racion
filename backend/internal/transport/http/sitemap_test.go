package http

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/planner"
	"racion/internal/service"
)

type sitemapCollections struct{ service.CollectionRepo }

func (sitemapCollections) Public(context.Context, bool) ([]domain.Collection, error) {
	return nil, nil
}

type sitemapModeration struct{ service.ModerationRepo }

func (sitemapModeration) Approved(context.Context, int) ([]planner.Recipe, error) {
	return nil, nil
}

func TestSitemapUsesReloadedCatalog(t *testing.T) {
	first := &planner.Catalog{Recipes: []planner.Recipe{
		{ID: "apple", Image: "/media/recipe/old.webp"},
		{ID: "pear"},
	}}
	ref := planner.NewCatalogRef(first)
	svc := service.New(service.Repos{Collections: sitemapCollections{}}, ref, "", "")
	svc.Moderation = service.NewModeration(sitemapModeration{}, nil, nil, nil, nil)
	s := &Server{svc: svc, catalog: first, publicURL: "https://example.test"}
	render := func(lang string) string {
		t.Helper()
		r := httptest.NewRequest("GET", "/sitemap/"+lang+".xml", nil)
		r.SetPathValue("file", lang+".xml")
		w := httptest.NewRecorder()
		s.sitemapLang(w, r)
		if w.Code != 200 {
			t.Fatalf("sitemap %s returned %d", lang, w.Code)
		}
		return w.Body.String()
	}
	if body := render("ru"); !strings.Contains(body, "/media/recipe/old.webp") || !strings.Contains(body, "/recipe/pear") {
		t.Fatal("missing initial recipes")
	}
	ref.Store(&planner.Catalog{Recipes: []planner.Recipe{
		{ID: "apple", Image: "/media/recipe/new.webp", I18n: map[string]planner.RecipeText{"en": {Title: "Apple"}}},
		{ID: "pear", Hidden: true},
	}})
	for _, lang := range []string{"ru", "en"} {
		body := render(lang)
		for _, want := range []string{"<image:loc>https://example.test/media/recipe/new.webp</image:loc>", "/en/recipe/apple"} {
			if !strings.Contains(body, want) {
				t.Errorf("%s sitemap missing %s after reload", lang, want)
			}
		}
		if strings.Contains(body, "/recipe/pear") || strings.Contains(body, "/media/recipe/old.webp") {
			t.Errorf("%s sitemap contains stale recipe data", lang)
		}
	}
	if s.catalog != first {
		t.Fatal("request mutated the shared server")
	}
}
