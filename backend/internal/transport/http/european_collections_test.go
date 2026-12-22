package http

import (
	"fmt"
	"html"
	"net/http/httptest"
	"regexp"
	"slices"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/service"
)

func TestEuropeanCollectionSeeds(t *testing.T) {
	foreign := regexp.MustCompile(`[А-Яа-яЁё]+|食材や料理から選ぶ|レシピの目次|献立の作り方|English only`)
	for _, lang := range []string{"de", "it"} {
		cols, cat := localizedCollectionFixture(t, lang)
		l := i18n.Lang(lang)
		cat.RecipeByID["foreign-only"] = planner.Recipe{ID: "foreign-only", Slot: "snack", I18n: map[string]planner.RecipeText{"en": {Title: "English only"}}}
		targets := map[string]bool{"new-year-table": true, "soups": lang == "de", "airfryer": lang == "it"}
		for _, c := range cols {
			if !targets[c.Slug] {
				continue
			}
			delete(targets, c.Slug)
			t.Run(lang+"/"+c.Slug, func(t *testing.T) {
				c.ID = "collection-id"
				c.Recipes = append(c.Recipes, "foreign-only")
				text := c.SEO[lang]
				if !c.Public || c.Names[lang] == "" || c.Descriptions[lang] == "" || text.Title == "" || len(text.Menus) < 3 || len(text.FAQ) == 0 || len(text.How) == 0 {
					t.Fatal("missing collection copy")
				}
				body := renderLocalizedCollection(t, cat, c, lang)
				_, content, ok := strings.Cut(body, `<nav class="crumbs"`)
				if !ok {
					t.Fatal("missing collection navigation")
				}
				content, _, _ = strings.Cut(content, `</main>`)
				if bad := foreign.FindStringIndex(content); bad != nil {
					t.Errorf("foreign text: %s", content[max(0, bad[0]-45):min(len(content), bad[1]+45)])
				}
				if strings.Contains(body, "foreign-only") || (lang == "it" && strings.Contains(body, `href="/it/collection/cocktails"`)) {
					t.Error("untranslated recipe or link")
				}
				cta := "/" + lang + "?s=1&amp;collection=collection-id"
				if c.Slug == "airfryer" {
					cta += "&amp;equipment=airfryer"
				}
				if strings.Count(body, `href="`+cta+`" data-plan-entry="collection"`) != 2 {
					t.Error("missing CTA")
				}
				count := 0
				for _, id := range c.Recipes {
					if hasLang(cat.RecipeByID[id], l) {
						count++
						if !strings.Contains(body, `href="/`+lang+`/recipe/`+id+`"`) {
							t.Errorf("missing %s", id)
						}
					}
				}
				for _, want := range []string{`rel="canonical" href="https://example.test/` + lang + "/collection/" + c.Slug + `"`, text.Title, c.Names[lang], c.Descriptions[lang], text.FAQ[0].Q, `"@type":"FAQPage"`, fmt.Sprintf(`"numberOfItems":%d,`, count), `href="#menus"`, `id="menus"`, `href="#how"`, `id="how"`} {
					if !strings.Contains(body, html.EscapeString(want)) && !strings.Contains(body, want) {
						t.Errorf("missing %s", want)
					}
				}
				for _, dish := range collectionGuides[l].Dishes[c.Slug] {
					if strings.Count(body, `href="/`+lang+`/recipe/`+dish.id+`"`) < 3 || !strings.Contains(body, dish.label) {
						t.Errorf("no quick link or pairing %s", dish.id)
					}
				}
				for _, menu := range text.Menus {
					minutes := 0
					for _, id := range menu.Recipes {
						minutes += cat.RecipeByID[id].TimeMin
					}
					if !strings.Contains(body, menu.Title) || !strings.Contains(body, i18n.Minutes(l, minutes)) {
						t.Errorf("incomplete menu %s", menu.Title)
					}
				}
				for _, ref := range regexp.MustCompile(`href="#(g-[a-z]+)"`).FindAllStringSubmatch(body, -1) {
					if !strings.Contains(body, `id="`+ref[1]+`"`) {
						t.Errorf("missing anchor %s", ref[1])
					}
				}
				for _, key := range map[string][]string{
					"new-year-table": {"starters", "mains", "drinks"},
					"soups":          {"quick", "medium", "long"},
					"airfryer":       {"meat", "fish", "sides"},
				}[c.Slug] {
					if !strings.Contains(body, `href="#g-`+key+`"`) {
						t.Errorf("missing navigation for %s", key)
					}
				}
			})
		}
		for slug, needed := range targets {
			if needed {
				t.Errorf("missing collection %s/%s", lang, slug)
			}
		}
	}
}

func TestCollectionCountsByLanguage(t *testing.T) {
	cat := planner.NewCatalog()
	for _, lang := range []string{"it", "de", "en"} {
		cat.RecipeByID[lang] = planner.Recipe{ID: lang, I18n: map[string]planner.RecipeText{lang: {Title: "Pasta"}}}
	}
	cat.RecipeByID["hidden"] = planner.Recipe{ID: "hidden", Hidden: true, I18n: map[string]planner.RecipeText{"de": {Title: "Hidden"}}}
	c := domain.Collection{Slug: "pasta", Names: map[string]string{"it": "Pasta", "de": "Nudeln"}, Recipes: []string{"it", "de", "hidden", "en"}}
	svc := service.New(service.Repos{Collections: japaneseCollectionRepo{col: c}}, planner.NewCatalogRef(cat), "", "")
	s := &Server{catalog: cat, svc: svc}
	req := httptest.NewRequest("GET", "https://example.test/it/collections", nil)
	for _, lang := range []i18n.Lang{"de", "it", "de"} {
		cols := s.pageCollections(req, lang)
		if len(cols) != 1 || !slices.Equal(cols[0].Recipes, []string{string(lang)}) {
			t.Fatalf("incorrect %s recipe list: %+v", lang, cols)
		}
	}
	if cols := s.pageCollections(req, "en"); len(cols) != 1 || !slices.Equal(cols[0].Recipes, []string{"it", "de", "hidden", "en"}) {
		t.Fatal("localized filter contaminated other languages")
	}
}

func TestEuropeanCollectionWithoutArticle(t *testing.T) {
	for _, lang := range []string{"de", "it"} {
		cat := planner.NewCatalog()
		cat.RecipeByID["pasta"] = planner.Recipe{ID: "pasta", Slot: "lunch", I18n: map[string]planner.RecipeText{lang: {Title: "Pasta"}}}
		c := domain.Collection{Slug: "pasta", ID: "test", Recipes: []string{"pasta"}, Names: map[string]string{lang: "Pasta"}, SEO: map[string]domain.CollectionText{"en": {Intro: []string{"English article"}, FAQ: []domain.QA{{Q: "English question", A: "English answer"}}}}}
		body := renderLocalizedCollection(t, cat, c, lang)
		if strings.Contains(body, "English article") || strings.Contains(body, "FAQPage") || !strings.Contains(body, `href="/`+lang+`?s=1&amp;collection=test"`) {
			t.Errorf("bad fallback for %s", lang)
		}
	}
}
