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

func TestRobotsPublicDictionaries(t *testing.T) {
	w := httptest.NewRecorder()
	(&Server{}).robots(w, httptest.NewRequest("GET", "https://example.org/robots.txt", nil))
	general, yandex, ok := strings.Cut(w.Body.String(), "User-agent: Yandex\n")
	if !ok {
		t.Fatal("Yandex rules missing")
	}
	for agent, rules := range map[string]string{"*": general, "Yandex": yandex} {
		for _, rule := range []string{"Disallow: /api/", "Allow: /api/locales$", "Allow: /api/locales/ru$", "Allow: /api/locales/ru?v=", "Allow: /api/locales/kk?v="} {
			if !strings.Contains(rules, rule+"\n") {
				t.Errorf("%s missing %s", agent, rule)
			}
		}
		for _, rule := range []string{"Allow: /api/", "Allow: /api/lang", "Allow: /api/locales", "Allow: /api/locales/"} {
			if strings.Contains(rules, rule+"\n") {
				t.Errorf("%s unexpectedly permits %s", agent, rule)
			}
		}
	}
	if !strings.Contains(general, "Allow: /api/locales/en?v=") || strings.Contains(yandex, "Allow: /api/locales/en") {
		t.Fatal("dictionary rules do not match language exclusions")
	}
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
