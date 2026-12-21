package http

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/planner"
	"racion/internal/service"
)

type adSettings map[string]string

func (s adSettings) Get(_ context.Context, key string) (string, error) { return s[key], nil }
func (s adSettings) Set(_ context.Context, key, value string) error {
	s[key] = value
	return nil
}

type adOffers struct {
	service.OfferRepo
	list []domain.Offer
}

func (r adOffers) List(context.Context) ([]domain.Offer, error) { return r.list, nil }

func TestKuperAdModes(t *testing.T) {
	settings := adSettings{}
	list := []domain.Offer{
		{ID: "kuper-b2c-copy", Country: "RU", Place: "cart", Active: true, Priority: 99},
		{ID: "other-plan", Country: "RU", Place: "plan", Active: true},
		{ID: "other-country", Country: "BY", Place: "cart", Active: true},
		{ID: "kuper-b2c", Country: "RU", Place: "cart", Active: true, Affiliate: true,
			Title: "Купер", Erid: "2VtzTest012345", URL: "https://promo.example/cpa?erid=2VtzTest012345&sub_id=a%2Fb"},
	}
	svc := service.New(service.Repos{Settings: settings, Offers: adOffers{list: list}}, planner.NewCatalogRef(planner.NewCatalog()), "", "")
	svc.Admin = service.NewAdmin(nil, nil, "")
	s := Server{svc: svc}
	admin := func(body string, enabled, kuperOnly bool, stored string) {
		t.Helper()
		method := "PUT"
		if body == "" {
			method = "GET"
		}
		r := httptest.NewRequest(method, "/api/admin/ads", strings.NewReader(body))
		r = r.WithContext(context.WithValue(r.Context(), userKey, &domain.User{Role: "admin"}))
		w := httptest.NewRecorder()
		s.adminAds(w, r)
		var got map[string]bool
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &got) != nil || len(got) != 2 || got["enabled"] != enabled || got["kuperOnly"] != kuperOnly {
			t.Fatalf("unexpected %s response: %s", method, w.Body.String())
		}
		if settings["ads.enabled"] != stored || svc.Ads.Enabled(t.Context()) != enabled {
			t.Fatalf("incorrect mode after %s: %v", method, settings)
		}
	}
	offer := func(country, place, wantID string) {
		t.Helper()
		w := httptest.NewRecorder()
		s.offers(w, httptest.NewRequest("GET", "/api/offers?country="+country+"&place="+place, nil))
		var got []domain.Offer
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &got) != nil || got == nil {
			t.Fatalf("bad offers response: %s", w.Body.String())
		}
		if wantID == "" {
			if len(got) != 0 {
				t.Fatalf("unexpected offer in %s/%s: %+v", country, place, got)
			}
		} else if len(got) != 1 || got[0].ID != wantID {
			t.Fatalf("wanted %s, got %+v", wantID, got)
		}
	}

	admin("", false, false, "")
	offer("RU", "cart", "")
	admin(`{"enabled":false,"kuperOnly":true}`, false, true, "kuper")
	svc.Ads = service.NewAds(settings) // новая реплика читает режим из БД
	admin("", false, true, "kuper")
	offer("RU", "cart", "kuper-b2c")
	offer("BY", "cart", "")
	offer("RU", "plan", "")
	w := httptest.NewRecorder()
	s.partners(w, httptest.NewRequest("GET", "/api/partners?country=RU", nil))
	var stores service.CountryView
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &stores) != nil || len(stores.Grocery)+len(stores.Goods) != 0 {
		t.Fatalf("unexpected stores in kuper-only mode: %s", w.Body.String())
	}
	admin(`{"enabled":true}`, true, false, "1")
	offer("RU", "cart", "kuper-b2c-copy")
	offer("RU", "plan", "other-plan")
	admin(`{"enabled":true,"kuperOnly":true}`, true, false, "1")
	admin(`{"enabled":false}`, false, false, "0")
	offer("RU", "cart", "")
}
