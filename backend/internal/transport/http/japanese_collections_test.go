package http

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"go.uber.org/zap"

	"racion/internal/domain"
	"racion/internal/planner"
	"racion/internal/service"
)

type japaneseCollectionRepo struct {
	service.CollectionRepo
	col domain.Collection
}

func (repo japaneseCollectionRepo) BySlug(context.Context, string) (domain.Collection, error) {
	return repo.col, nil
}
func (repo japaneseCollectionRepo) Public(context.Context, bool) ([]domain.Collection, error) {
	return []domain.Collection{repo.col}, nil
}

func renderLocalizedCollection(t *testing.T, cat *planner.Catalog, col domain.Collection, lang string) string {
	t.Helper()
	col.Curated = true
	svc := service.New(service.Repos{Collections: japaneseCollectionRepo{col: col}}, planner.NewCatalogRef(cat), "", "")
	s := &Server{catalog: cat, svc: svc, log: zap.NewNop()}
	req := httptest.NewRequest("GET", "https://example.test/"+lang+"/collection/"+col.Slug, nil)
	req.SetPathValue("slug", col.Slug)
	w := httptest.NewRecorder()
	s.collectionPage(w, req)
	if w.Code != 200 {
		t.Fatalf("status %d", w.Code)
	}
	return w.Body.String()
}

func localizedCollectionFixture(t *testing.T, lang string) ([]domain.Collection, *planner.Catalog) {
	t.Helper()
	// Проверяем реальные идентификаторы и длительности: карточки и суммы
	// должны оставаться согласованными с исходными рецептами.
	load := func(path string, dest any) {
		t.Helper()
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(data, dest); err != nil {
			t.Fatalf("%s: %v", path, err)
		}
	}
	const dir = "../../seed/data/"
	var cols []domain.Collection
	load(dir+"collections.json", &cols)
	var translations struct{ Items map[string]planner.RecipeText }
	load(dir+"recipes_i18n_"+lang+".json", &translations)
	cat := planner.NewCatalog()
	files, err := filepath.Glob(dir + "recipes*.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, file := range files {
		name := filepath.Base(file)
		if strings.HasPrefix(name, "recipes_i18n") || name == "recipes_detail.json" || name == "recipes_notes.json" {
			continue
		}
		var rows struct {
			Items []struct {
				ID, Slot string
				Time     int
				Tags     []string
			}
		}
		load(file, &rows)
		for _, row := range rows.Items {
			rc := planner.Recipe{ID: row.ID, Slot: row.Slot, TimeMin: row.Time, Tags: row.Tags, I18n: map[string]planner.RecipeText{lang: translations.Items[row.ID]}}
			cat.RecipeByID[row.ID] = rc
			cat.Recipes = append(cat.Recipes, rc)
		}
	}
	return cols, cat
}

func TestJapaneseCollectionSeeds(t *testing.T) {
	cols, cat := localizedCollectionFixture(t, "ja")
	wanted := map[string]bool{"airfryer": true, "budget-week": true}
	for _, col := range cols {
		if !wanted[col.Slug] {
			continue
		}
		delete(wanted, col.Slug)
		col.ID = "collection-id"
		text := col.SEO["ja"]
		if !col.Public || col.Names["ja"] == "" || col.Descriptions["ja"] == "" || text.Title == "" || len(text.Menus) < 3 || len(text.FAQ) == 0 || len(text.How) == 0 {
			t.Fatalf("missing Japanese copy: %s", col.Slug)
		}
		body := renderLocalizedCollection(t, cat, col, "ja")
		cta := "/ja?s=1&amp;collection=collection-id"
		if col.Slug == "airfryer" {
			cta += "&amp;equipment=airfryer"
			for _, id := range []string{"af_pork_tenderloin", "af_carrot_honey", "af_pork_ribs", "af_chicken_tandoori"} {
				if strings.Count(body, `href="/ja/recipe/`+id+`"`) < 3 {
					t.Errorf("missing quick link or dinner: %s", id)
				}
			}
			for _, key := range []string{"meat", "poultry", "fish", "sides"} {
				if !strings.Contains(body, `href="#g-`+key+`"`) || !strings.Contains(body, `id="g-`+key+`"`) {
					t.Errorf("missing section %s", key)
				}
			}
		}
		if strings.Count(body, `href="`+cta+`" data-plan-entry="collection"`) != 2 {
			t.Errorf("missing CTA: %s", col.Slug)
		}
		for _, want := range []string{
			`rel="canonical" href="https://example.test/ja/collection/` + col.Slug + `"`, text.Title, col.Names["ja"], col.Descriptions["ja"],
			text.FAQ[0].Q, `"@type":"FAQPage"`, fmt.Sprintf(`"numberOfItems":%d`, len(col.Recipes)),
		} {
			if !strings.Contains(body, want) {
				t.Errorf("%s missing %s", col.Slug, want)
			}
		}
		for _, id := range col.Recipes {
			if !hasLang(cat.RecipeByID[id], "ja") || !strings.Contains(body, `href="/ja/recipe/`+id+`"`) {
				t.Errorf("%s missing: %s", col.Slug, id)
			}
		}
		for _, menu := range text.Menus {
			minutes := 0
			for _, id := range menu.Recipes {
				minutes += cat.RecipeByID[id].TimeMin
			}
			if !strings.Contains(body, menu.Title) || !strings.Contains(body, fmt.Sprintf("合計%d分", minutes)) {
				t.Errorf("incomplete menu: %s", menu.Title)
			}
		}
	}
	if len(wanted) != 0 {
		t.Errorf("missing collections: %v", wanted)
	}
}

func TestJapaneseCollectionWithoutArticle(t *testing.T) {
	cat := planner.NewCatalog()
	cat.RecipeByID["soup"] = planner.Recipe{ID: "soup", Slot: "lunch", I18n: map[string]planner.RecipeText{"ja": {Title: "野菜スープ"}}}
	col := domain.Collection{
		Slug: "soups", ID: "test", Recipes: []string{"soup"},
		Names: map[string]string{"ja": "スープ"}, Descriptions: map[string]string{"ja": "スープのレシピ"},
		SEO: map[string]domain.CollectionText{"en": {Intro: []string{"English article"}, FAQ: []domain.QA{{Q: "English question", A: "English answer"}}}},
	}
	body := renderLocalizedCollection(t, cat, col, "ja")
	if strings.Contains(body, "English article") || strings.Contains(body, "English question") || strings.Contains(body, "FAQPage") ||
		!strings.Contains(body, "野菜スープ") || !strings.Contains(body, `href="/ja?s=1&amp;collection=test"`) {
		t.Fatal("foreign article rendered or Japanese recipe lost")
	}
}
