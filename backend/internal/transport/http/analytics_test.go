package http

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDeclinedAnalyticsDropsOldBatches(t *testing.T) {
	for _, cookies := range []string{"racion_analytics=0", "racion_analytics_choice=0", "racion_analytics=1; racion_analytics_choice=0", "racion_analytics=1; racion_analytics=0; racion_analytics_choice=1"} {
		req := httptest.NewRequest(http.MethodPost, "/api/events", strings.NewReader(`{"sid":"browser","events":[{"name":"plan_created"}]}`))
		req.Header.Set("Cookie", cookies)
		w := httptest.NewRecorder()
		(&Server{}).events(w, req)
		if w.Code != http.StatusNoContent {
			t.Fatalf("status %d for %s", w.Code, cookies)
		}
	}
	for _, cookies := range []string{"", "racion_analytics=1", "racion_analytics=1; racion_analytics_choice=1", "other_racion_analytics=0"} {
		req := httptest.NewRequest(http.MethodGet, "/", nil)
		req.Header.Set("Cookie", cookies)
		if analyticsDeclined(req) {
			t.Fatalf("unexpected refusal for %q", cookies)
		}
	}
}

func TestAnalyticsPolicyUnknownCountry(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/analytics-policy?country=RU", nil)
	req.Header.Set("Accept-Language", "ru")
	req.Header.Set("CF-IPCountry", "RU")
	req.Header.Set("Cookie", "racion_country=RU")
	for _, server := range []*Server{{}, {metrikaOptOutRU: true}, {fullOptOutRU: true}} {
		w := httptest.NewRecorder()
		server.analyticsPolicy(w, req)
		if w.Code != 200 || w.Header().Get("Cache-Control") != "private, no-store" || strings.TrimSpace(w.Body.String()) != `{"basicMetrika":false,"fullAnalytics":false}` {
			t.Fatalf("unknown location: %s", w.Body)
		}
	}
}
