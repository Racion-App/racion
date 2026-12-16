package http

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"go.uber.org/zap"

	"racion/internal/planner"
)

func TestWeaningRecipeLinks(t *testing.T) {
	for _, id := range []string{"wean_apple_puree", "wean_rice_porridge"} {
		links := recipeMenuLinks(id)
		if len(links) == 0 || links[0].Href != "/weaning#w-recipes" {
			t.Errorf("%s has no link to the weaning recipes", id)
		}
	}
	if len(recipeMenuLinks("wean_rice_porridge")) != 3 {
		t.Error("rice porridge should retain its breakfast and weekly menu links")
	}
}

func TestRecipeSelections(t *testing.T) {
	paths, names, descriptions := map[string]bool{}, map[string]bool{}, map[string]bool{}
	for _, g := range recipeSelections {
		t.Run(g.Path(), func(t *testing.T) {
			if paths[g.Path()] || names[g.Name] || descriptions[g.Description] || g.Description == "" || g.Intro == "" || g.Name == "" || len(g.Sections) < 2 || selectionParents[g.Parent] == "" {
				t.Fatal("missing or duplicate selection metadata")
			}
			paths[g.Path()], names[g.Name], descriptions[g.Description] = true, true, true
			s := &Server{catalog: planner.NewCatalog(), publicURL: "https://example.test", log: zap.NewNop()}
			var ids []string
			for _, topic := range g.Topics {
				if _, ok := topicBySlug(topic); !ok {
					t.Fatalf("unknown ingredient topic: %s", topic)
				}
			}
			for _, part := range g.Sections {
				if part.Note == "" || part.Heading == "" || len(part.IDs) < 3 {
					t.Fatal("incomplete section")
				}
				for _, id := range part.IDs {
					if _, ok := s.catalog.RecipeByID[id]; ok {
						t.Fatalf("duplicate recipe %s", id)
					}
					ids = append(ids, id)
					s.catalog.RecipeByID[id] = planner.Recipe{ID: id, Slot: "dinner", Title: id, Image: "/images/recipes/" + id + ".webp", TimeMin: 20}
				}
			}
			if g.Parent == "kids-1-3" {
				rc := s.catalog.RecipeByID[ids[0]]
				rc.Tags = []string{"kidmenu", "age18"}
				s.catalog.RecipeByID[ids[0]] = rc
			}
			for _, topic := range g.Topics {
				if len(s.selectionsForTopic(topic)) == 0 {
					t.Fatalf("missing link from %s", topic)
				}
			}
			if !g.available(s.catalog) || len(s.selectionLinks(g.Parent, "")) == 0 {
				t.Fatal("missing parent link")
			}
			for _, id := range ids {
				if len(s.selectionsForRecipe(id)) == 0 {
					t.Fatalf("missing link from %s", id)
				}
			}
			get := func(parent, slug string) *httptest.ResponseRecorder {
				r := httptest.NewRequest("GET", "https://example.test/collection/"+parent+"/"+slug+"?utm_source=test", nil)
				r.SetPathValue("parent", parent)
				r.SetPathValue("selection", slug)
				w := httptest.NewRecorder()
				s.selectionPage(w, r)
				return w
			}
			w := get(g.Parent, g.Slug)
			body := w.Body.String()
			if w.Code != 200 || strings.Count(body, "<h1") != 1 || !strings.Contains(body, `rel="canonical" href="https://example.test`+g.Path()+`"`) || strings.Contains(body, `content="noindex"`) {
				t.Fatalf("unexpected page: %d %s", w.Code, body[:min(len(body), 550)])
			}
			if g.Parent == "kids-1-3" && strings.Count(body, "от 18 мес.") != 1 {
				t.Error("age label must match the child recipe tag")
			}
			if strings.Contains(body, "Самая низкая цена за порцию") || strings.Contains(body, "≈ 0") || strings.Contains(body, "4 порции ≈") {
				t.Error("empty price book must not invent a price")
			}
			_, remaining, ok := strings.Cut(body, `<script type="application/ld+json">`)
			script, _, _ := strings.Cut(remaining, "</script>")
			var ld struct {
				Graph []struct {
					Type  string `json:"@type"`
					Count int    `json:"numberOfItems"`
					Items []struct {
						Position int
						URL      string
					} `json:"itemListElement"`
				} `json:"@graph"`
			}
			if !ok || json.Unmarshal([]byte(script), &ld) != nil || len(ld.Graph) != 2 || ld.Graph[1].Type != "BreadcrumbList" {
				t.Fatalf("invalid structured data: %.120s", script)
			}
			list := ld.Graph[0]
			if list.Type != "ItemList" || list.Count != len(ids) || len(list.Items) != len(ids) || strings.Count(body, `data-table-add="`) != len(ids) {
				t.Fatal("structured and visible recipe counts must agree")
			}
			for i, item := range list.Items {
				if item.Position != i+1 || item.URL != s.publicURL+"/recipe/"+ids[i] {
					t.Fatalf("list item %d: %+v", i, item)
				}
			}
			hidden := s.catalog.RecipeByID[ids[0]]
			hidden.Hidden = true
			s.catalog.RecipeByID[hidden.ID] = hidden
			if strings.Contains(get(g.Parent, g.Slug).Body.String(), "/recipe/"+hidden.ID+`"`) {
				t.Fatal("hidden recipe is linked")
			}
			for _, id := range g.Sections[0].IDs[1:] {
				delete(s.catalog.RecipeByID, id)
			}
			if g.available(s.catalog) || get(g.Parent, g.Slug).Code != 404 || get("unknown", g.Slug).Code != 404 {
				t.Fatal("empty or unknown pages must be 404")
			}
		})
	}
}
