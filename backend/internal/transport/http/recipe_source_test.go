package http

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
	"racion/internal/seed"
	"racion/internal/service"
)

type videoRecipeSocial struct{ service.SocialRepo }

func (videoRecipeSocial) Stats(context.Context, string, string) (domain.RecipeStats, error) {
	return domain.RecipeStats{}, nil
}

func TestRecipeVideoAttribution(t *testing.T) {
	video := seed.VideoSource{ID: "test_video", URL: "https://www.youtube.com/watch?v=AbC9x56-_78&t=48s", Channel: "Food & Friends"}
	old := recipeVideos
	t.Cleanup(func() { recipeVideos = old })
	recipeVideos = map[string]seed.VideoSource{video.ID: video}
	cat := planner.NewCatalog()
	rc := planner.Recipe{ID: video.ID, Slot: "breakfast", Title: "Оладьи"}
	cat.RecipeByID[rc.ID] = rc
	srv := Server{catalog: cat, svc: service.New(service.Repos{Social: videoRecipeSocial{}}, planner.NewCatalogRef(cat), "", "")}
	req := httptest.NewRequest("GET", "/api/recipes/"+rc.ID, nil)
	req.SetPathValue("id", rc.ID)
	out := httptest.NewRecorder()
	srv.recipe(out, req)
	var api struct{ Source, SourceChannel, Author string }
	if err := json.Unmarshal(out.Body.Bytes(), &api); err != nil || out.Code != 200 || api.Source != video.URL || api.SourceChannel != video.Channel || api.Author != "" {
		t.Fatalf("unexpected API credit: %v %s", err, out.Body)
	}
	render := func(r planner.Recipe) string {
		t.Helper()
		var channel string
		r.Source, channel = recipeSource(r)
		var buf bytes.Buffer
		if err := pageTpl.ExecuteTemplate(&buf, "recipe-source", map[string]any{
			"R": r, "Author": r.Author, "SourceChannel": channel, "L": i18n.RU,
		}); err != nil {
			t.Fatal(err)
		}
		return buf.String()
	}
	link := render(rc)
	if !strings.Contains(link, `href="https://www.youtube.com/watch?v=AbC9x56-_78&amp;t=48s"`) || !strings.Contains(link, "Food &amp; Friends") || strings.Contains(link, "@Food") {
		t.Fatalf("unexpected attribution on recipe page: %s", link)
	}
	rc.Own, rc.Author, rc.Source = true, "user", "https://example.org/recipe"
	own := render(rc)
	if !strings.Contains(own, "@user") || !strings.Contains(own, rc.Source) || strings.Contains(own, "youtube.com") {
		t.Fatalf("changed attribution on user recipe: %s", own)
	}
}
