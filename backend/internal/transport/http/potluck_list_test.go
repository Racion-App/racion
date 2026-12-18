package http

import (
	"context"
	"crypto/sha256"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/planner"
	"racion/internal/service"
)

type potluckListRepo struct {
	service.PotluckRepo
	actor string
}

func (repo *potluckListRepo) Mine(_ context.Context, actor string) ([]domain.PotluckSummary, error) {
	repo.actor = actor
	return []domain.PotluckSummary{{ID: "board", Mine: 2}}, nil
}

func TestPotluckMineCookieOnly(t *testing.T) {
	repo := &potluckListRepo{}
	s := &Server{svc: service.New(service.Repos{Potlucks: repo}, planner.NewCatalogRef(planner.NewCatalog()), "", "")}
	// Старые столы сохраняли SHA-256 от строки cookie, без декодирования hex.
	token := strings.Repeat("ab", 32)
	hash := fmt.Sprintf("%x", sha256.Sum256([]byte(token)))
	for _, cookie := range []string{"", "broken", strings.Repeat("z", 64), token} {
		repo.actor = ""
		r := httptest.NewRequest(http.MethodGet, "/api/potlucks/mine?actor="+hash, nil)
		if cookie != "" {
			r.AddCookie(&http.Cookie{Name: "racion_potluck", Value: cookie})
		}
		w := httptest.NewRecorder()
		s.myPotlucks(w, r)
		body := strings.TrimSpace(w.Body.String())
		if w.Code != http.StatusOK || w.Header().Get("Cache-Control") != "private, no-store" || w.Header().Get("Set-Cookie") != "" {
			t.Fatal("unexpected response", w.Code, w.Header())
		}
		if cookie != token {
			if body != "[]" || repo.actor != "" {
				t.Fatal("anonymous request should not query the repository", body)
			}
			continue
		}
		if repo.actor != hash || !strings.Contains(body, `"mine":2`) || strings.Contains(body, token) || strings.Contains(body, hash) {
			t.Fatal("unexpected participant or data", body)
		}
	}
}
