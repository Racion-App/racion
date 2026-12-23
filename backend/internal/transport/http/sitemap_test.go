package http

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
)

type sitemapCollections struct{ service.CollectionRepo }

func (sitemapCollections) Public(context.Context, bool) ([]domain.Collection, error) {
	return []domain.Collection{{Slug: "drinks", Curated: true, Names: map[string]string{"en": "Drinks", "de": "Getränke"}}}, nil
}

func TestRobotsPublicDictionaries(t *testing.T) {
	w := httptest.NewRecorder()
	(&Server{}).robots(w, httptest.NewRequest("GET", "https://example.org/robots.txt", nil))
	general, yandex, ok := strings.Cut(w.Body.String(), "User-agent: Yandex\n")
	if !ok {
		t.Fatal("Yandex rules missing")
	}
	for agent, rules := range map[string]string{"*": general, "Yandex": yandex} {
		for _, rule := range []string{
			"Disallow: /api/", "Disallow: /*?*country=", "Allow: /api/meta?country=",
			"Allow: /api/locales$", "Allow: /api/locales/ru$", "Allow: /api/locales/ru?v=", "Allow: /api/locales/kk?v=",
		} {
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
	if strings.Contains(general, "Clean-param:") || !strings.Contains(yandex, "&WebAppStartParam&hl\n") {
		t.Fatal("Yandex should consolidate launch parameters")
	}
}

func TestSitemapUsesReloadedCatalog(t *testing.T) {
	first := &planner.Catalog{Recipes: []planner.Recipe{
		{ID: "apple", Image: "/media/recipe/old.webp"},
		{ID: "pear"},
	}}
	ref := planner.NewCatalogRef(first)
	svc := service.New(service.Repos{Collections: sitemapCollections{}}, ref, "", "")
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
		{ID: "mine", Own: true},
	}})
	for _, lang := range []string{"ru", "en"} {
		body := render(lang)
		for _, want := range []string{"<image:loc>https://example.test/media/recipe/new.webp</image:loc>", "/en/recipe/apple"} {
			if !strings.Contains(body, want) {
				t.Errorf("%s sitemap missing %s after reload", lang, want)
			}
		}
		if strings.Contains(body, "/recipe/pear") || strings.Contains(body, "/media/recipe/old.webp") || strings.Contains(body, "/recipe/mine") {
			t.Errorf("%s sitemap contains stale recipe data", lang)
		}
		if !strings.Contains(body, "/de/collection/drinks") || strings.Contains(body, "/uk/collection/drinks") || strings.Contains(body, "/de/developers") {
			t.Errorf("%s sitemap alternates do not match the translations", lang)
		}
		if strings.Contains(body, "<loc>https://example.test/partnership</loc>") != (lang == "ru") {
			t.Errorf("%s sitemap has incorrect partnership page availability", lang)
		}
		for _, other := range i18n.Langs {
			if other != i18n.RU && strings.Contains(body, prefix(other)+partnershipPath) {
				t.Errorf("%s sitemap links to a nonexistent %s partnership page", lang, other)
			}
		}
	}
	if body := render("uk"); strings.Contains(body, "/collection/drinks") || strings.Contains(body, "/developers") {
		t.Error("sitemap includes pages using fallback text")
	}
	if s.catalog != first {
		t.Fatal("request mutated the shared server")
	}
}

func TestContentVersions(t *testing.T) {
	s := &Server{publicURL: "https://example.test"}
	r := httptest.NewRequest("GET", "/uk/collection/drinks", nil)
	col := domain.Collection{Names: map[string]string{"en": "Drinks", "de": "Getränke"}}
	m := s.contentVersions(r, "/collection/drinks", "uk", collectionContentLang(col))
	if m.Canonical != "https://example.test/en/collection/drinks" || len(m.Alternates) != 3 || len(m.LanguageOptions) != len(i18n.Langs) {
		t.Fatal("canonical, translations and available interface languages must be independent")
	}
	for l, want := range map[i18n.Lang]string{"uk": "/developers", "de": "/en/developers", "en": "/en/developers"} {
		meta := s.contentVersions(r, "/developers", l, devContentLang)
		if meta.Canonical != "https://example.test"+want || len(meta.Alternates) != 2 {
			t.Errorf("developers canonical for %s: %s", l, meta.Canonical)
		}
	}
}

func TestRecipeTitleLanguages(t *testing.T) {
	rc := planner.Recipe{ID: "soup", Title: "Харчо", Slot: "lunch", TimeMin: 35, I18n: map[string]planner.RecipeText{
		"uk": {Title: "Харчо"}, "en": {Title: "Kharcho"},
	}}
	ref := planner.NewCatalogRef(&planner.Catalog{Recipes: []planner.Recipe{rc}})
	s := Server{svc: service.New(service.Repos{}, ref, "", "")}
	for _, l := range []i18n.Lang{"ru", "uk", "en"} {
		name := rc.LocalTitle(l)
		got := s.recipePageTitle(l, rc, name)
		if l == "uk" {
			if !strings.Contains(got, name) || !strings.Contains(got, "35") || !strings.Contains(got, "обід") {
				t.Errorf("missing meal or duration for shared title %q", got)
			}
		} else if got != name {
			t.Errorf("unexpected title %q", got)
		}
	}
	rc.Title = "Другой суп"
	ref.Store(&planner.Catalog{Recipes: []planner.Recipe{rc}})
	if got := s.recipePageTitle("uk", rc, "Харчо"); got != "Харчо" {
		t.Errorf("stale title after a catalogue reload: %s", got)
	}
}
