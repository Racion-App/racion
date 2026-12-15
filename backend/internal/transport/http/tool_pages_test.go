package http

import (
	"net/http/httptest"
	"strings"
	"testing"

	"racion/internal/i18n"
)

func TestPublicTools(t *testing.T) {
	for _, lang := range i18n.Langs {
		paths := map[string]bool{"/potluck/new": true, "/taste": true}
		if lang == i18n.EN || lang == i18n.RU {
			for _, path := range []string{"/fitness", "/fitness?workout=1", "/fitness?workout=courses", "/fitness?workout=moves", "/fitness?game=1"} {
				paths[path] = true
			}
		}
		for _, f := range publicTools(lang) {
			if !paths[f.Path] || f.Title == "" || f.Text == "" || strings.Contains(f.Text, "seo.") || strings.Contains(f.Title, "seo.") {
				t.Errorf("%s unexpected tool: %+v", lang, f)
			}
			delete(paths, f.Path)
		}
		if len(paths) != 0 {
			t.Errorf("%s missing paths %v", lang, paths)
		}
	}
}

func TestPublicPotluckRobots(t *testing.T) {
	w := httptest.NewRecorder()
	(&Server{}).robots(w, httptest.NewRequest("GET", "https://example.org/robots.txt", nil))
	general, yandex, ok := strings.Cut(w.Body.String(), "User-agent: Yandex")
	if !ok {
		t.Fatal("Yandex rules missing")
	}
	for _, rules := range []string{general, yandex} {
		for _, rule := range []string{"Disallow: /potluck/", "Disallow: /*/potluck/", "Disallow: /taste/", "Disallow: /*/taste/", "Allow: /potluck/new$", "Allow: /kk/potluck/new$"} {
			if !strings.Contains(rules, rule+"\n") {
				t.Errorf("missing rule %s", rule)
			}
		}
	}
	if !strings.Contains(general, "Allow: /en/potluck/new$") || strings.Contains(yandex, "Allow: /en/potluck/new$") {
		t.Fatal("incorrect language exclusions")
	}
}
