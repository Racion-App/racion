package http

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDeclinedAnalyticsDropsOldBatches(t *testing.T) {
	for _, cookies := range []string{
		"racion_analytics=0", "racion_analytics_choice=0", "racion_analytics=1", "racion_analytics_review=2026-12",
		"racion_analytics=1; racion_analytics_choice=0", "racion_analytics=1; racion_analytics_choice=1",
		"racion_analytics=basic; racion_analytics_choice=basic", "racion_analytics_v2=1",
		"racion_analytics=1; racion_analytics_choice=1; racion_analytics_v2=0",
		"racion_analytics=0; racion_analytics_choice=0; racion_analytics_v2=0",
		"racion_analytics=1; racion_analytics=0; racion_analytics_choice=1; racion_analytics_v2=1",
	} {
		req := httptest.NewRequest(http.MethodPost, "/api/events", strings.NewReader(`{"sid":"browser","events":[{"name":"plan_created"}]}`))
		req.Header.Set("Cookie", cookies)
		w := httptest.NewRecorder()
		(&Server{}).events(w, req)
		if w.Code != http.StatusNoContent {
			t.Fatalf("status %d for %s", w.Code, cookies)
		}
	}
	for _, cookies := range []string{
		"", "other_racion_analytics=0", "racion_analytics=1; racion_analytics_choice=1; racion_analytics_v2=1",
		"racion_analytics=basic; racion_analytics_choice=basic; racion_analytics_v2=basic",
	} {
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
	for _, server := range []*Server{{}, {analytics: newAnalyticsRegions("1", "", "all")}, {analytics: newAnalyticsRegions("1", "all", "")}} {
		w := httptest.NewRecorder()
		server.analyticsPolicy(w, req)
		if w.Code != 200 || w.Header().Get("Cache-Control") != "private, no-store" || strings.TrimSpace(w.Body.String()) != `{"basicMetrika":false,"fullAnalytics":false}` {
			t.Fatalf("unknown location: %s", w.Body)
		}
	}
}

func TestWorldwideAnalytics(t *testing.T) {
	full := newAnalyticsRegions("1", "all", "JP")
	basic := newAnalyticsRegions("1", "", "ALL")
	for _, cc := range strings.Fields("RU JP KZ BY US CA AU BR KR IN TR MX NZ AR CN ZA") {
		if full.forCountry(cc) != allCounters || basic.forCountry(cc) != onlyMetrika {
			t.Errorf("missing country %s", cc)
		}
	}
	for _, cc := range strings.Split(" AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH AX GF GP MF MQ RE YT SJ GG IM JE GI ZZ EU UK XX JPX 999 AA U1 UN", " ") {
		if full.forCountry(cc) != waitForChoice || basic.forCountry(cc) != waitForChoice {
			t.Errorf("unexpected automatic analytics for %q", cc)
		}
	}
	if !full.names("ru").FullWorld || full.names("ru").BasicWorld {
		t.Fatal("policy does not reflect global mode")
	}
}

func TestCountriesAnalytics(t *testing.T) {
	a := newAnalyticsRegions("1", " ru, JP,DE,GB, zz, RU ", "CH, RU, KZ")
	for cc, want := range map[string]analyticsMode{"RU": allCounters, "JP": allCounters, "KZ": onlyMetrika, "DE": waitForChoice, "GB": waitForChoice, "CH": waitForChoice, "CA": waitForChoice} {
		if got := a.forCountry(cc); got != want {
			t.Errorf("%s: got %d, want %d", cc, got, want)
		}
	}
	if a.names("ru").Full != "Россия, Япония" || a.names("en").Basic != "Kazakhstan" {
		t.Fatalf("unexpected policy names: %+v %+v", a.names("ru"), a.names("en"))
	}
	for _, off := range []analyticsRegions{newAnalyticsRegions("", "all", "all"), newAnalyticsRegions("1", "*", "off"), newAnalyticsRegions("1", "all,", "")} {
		if off.forCountry("JP") != waitForChoice {
			t.Fatal("disabled or malformed config enabled analytics")
		}
	}
}
