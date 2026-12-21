package service

import (
	"context"
	"strings"
	"testing"

	"racion/internal/domain"
)

type kuperTestRepo struct{ rows []domain.Offer }

func (r *kuperTestRepo) List(context.Context) ([]domain.Offer, error) {
	return r.rows, nil
}

func (r *kuperTestRepo) Upsert(_ context.Context, x domain.Offer) error {
	r.rows = []domain.Offer{x}
	return nil
}

func (*kuperTestRepo) Delete(context.Context, string) error { panic("unexpected Delete") }

func kuperFixture() domain.Offer {
	return domain.Offer{
		ID: "kuper-b2c", Title: "Купер", Country: "RU", Place: "cart", Affiliate: true, Active: true,
		URL:  "https://redirect.example/click/campaign?aff_id=42&erid=2VtzTest012345&sub_id=a%2Fb",
		Erid: "2VtzTest012345",
	}
}

func TestKuperDraftAndActivation(t *testing.T) {
	ctx := t.Context()
	repo := &kuperTestRepo{}
	s := NewOffers(repo)
	q := OfferQuery{Country: "RU", Place: "cart"}
	x := kuperFixture()
	draft := x
	draft.Active, draft.URL, draft.Erid = false, "", ""
	if _, err := s.Save(ctx, draft); err != nil {
		t.Fatal(err)
	}
	if len(repo.rows) != 1 || repo.rows[0].Active || len(s.Pick(ctx, q, 1)) != 0 {
		t.Fatal("draft must be stored and hidden")
	}
	if _, err := s.Save(ctx, x); err != nil {
		t.Fatal(err)
	}
	if got := s.Pick(ctx, q, 1); len(got) != 1 || got[0].URL != x.URL || got[0].Erid != x.Erid {
		t.Fatalf("expected unchanged campaign URL and erid, got %+v", got)
	}
	for _, other := range []OfferQuery{{Country: "BY", Place: "cart"}, {Country: "RU", Place: "recipe"}} {
		if got := s.Pick(ctx, other, 1); len(got) != 0 {
			t.Errorf("offer shown for %+v", other)
		}
	}
	x.Active = false
	if _, err := s.Save(ctx, x); err != nil {
		t.Fatal(err)
	}
	if len(s.Pick(ctx, q, 1)) != 0 {
		t.Fatal("disabled offer still visible")
	}
}

func TestKuperEridLength(t *testing.T) {
	for _, tc := range []struct {
		length int
		valid  bool
	}{{7, false}, {8, true}, {46, true}, {64, true}, {65, false}} {
		x := kuperFixture()
		erid := "Test42" + strings.Repeat("x", tc.length-6)
		x.URL = strings.Replace(x.URL, x.Erid, erid, 1)
		x.Erid = erid
		s := NewOffers(&kuperTestRepo{})
		_, err := s.Save(t.Context(), x)
		if !tc.valid {
			if err == nil {
				t.Errorf("accepted ERID of length %d", tc.length)
			}
			continue
		}
		if err != nil {
			t.Errorf("ERID of length %d: %v", tc.length, err)
			continue
		}
		got := s.Pick(t.Context(), OfferQuery{Country: "RU", Place: "cart", KuperOnly: true}, 1)
		if len(got) != 1 || got[0].Erid != erid || got[0].URL != x.URL {
			t.Errorf("ERID of length %d or its link changed", tc.length)
		}
	}
}

func TestKuperRejectsInvalidCampaigns(t *testing.T) {
	for name, change := range map[string]func(*domain.Offer){
		"country":              func(x *domain.Offer) { x.Country = "BY" },
		"placement":            func(x *domain.Offer) { x.Place = "plan" },
		"non affiliate":        func(x *domain.Offer) { x.Affiliate = false },
		"empty":                func(x *domain.Offer) { x.URL, x.Erid = "", "" },
		"missing erid":         func(x *domain.Offer) { x.Erid = "" },
		"mismatch":             func(x *domain.Offer) { x.Erid = "2VtzDifferent123" },
		"no erid in URL":       func(x *domain.Offer) { x.URL = "https://redirect.example/click/campaign?aff_id=42" },
		"duplicate":            func(x *domain.Offer) { x.URL += "&erid=" + x.Erid },
		"encoded duplicate":    func(x *domain.Offer) { x.URL += "&%65rid=" + x.Erid },
		"duplicate other case": func(x *domain.Offer) { x.URL += "&ERID=bad" },
		"malformed query":      func(x *domain.Offer) { x.URL += "&unexpected=1;erid=2" },
		"invalid token": func(x *domain.Offer) {
			x.URL = strings.Replace(x.URL, x.Erid, "not+a+token", 1)
			x.Erid = "not a token"
		},
		"http":                func(x *domain.Offer) { x.URL = strings.Replace(x.URL, "https:", "http:", 1) },
		"credentials":         func(x *domain.Offer) { x.URL = strings.Replace(x.URL, "://", "://user:pass@", 1) },
		"placeholder":         func(x *domain.Offer) { x.URL += "&q={q}" },
		"encoded placeholder": func(x *domain.Offer) { x.URL += "&q=%7Bq%7D" },
		"dashboard":           func(x *domain.Offer) { x.URL = "https://cpa.kuper.ru/request-ord?erid=" + x.Erid },
		"search":              func(x *domain.Offer) { x.URL = "https://kuper.ru/search?q=milk&erid=" + x.Erid },
		"home":                func(x *domain.Offer) { x.URL = "https://WWW.KUPER.RU./?erid=" + x.Erid },
		"blank host":          func(x *domain.Offer) { x.URL = "https://:443/?erid=" + x.Erid },
	} {
		t.Run(name, func(t *testing.T) {
			x := kuperFixture()
			change(&x)
			repo := &kuperTestRepo{}
			s := NewOffers(repo)
			if _, err := s.Save(t.Context(), x); err == nil || len(repo.rows) != 0 {
				t.Error("invalid offer accepted")
			}
			// Проверяем и записи, попавшие в БД в обход Save, до применения лимита.
			fallback := domain.Offer{ID: "fallback", Country: x.Country, Place: x.Place, Active: true}
			repo.rows = []domain.Offer{x, fallback}
			q := OfferQuery{Country: x.Country, Place: x.Place}
			if got := s.Pick(t.Context(), q, 1); len(got) != 1 || got[0].ID != fallback.ID {
				t.Errorf("expected fallback, got %+v", got)
			}
			q.KuperOnly = true
			if got := s.Pick(t.Context(), q, 1); len(got) != 0 {
				t.Errorf("unexpected fallback in kuper-only mode: %+v", got)
			}
		})
	}
}

func TestKuperDraftRequiresPair(t *testing.T) {
	for _, field := range []string{"url", "erid"} {
		x := kuperFixture()
		x.Active = false
		if field == "url" {
			x.URL = ""
		} else {
			x.Erid = ""
		}
		if _, err := NewOffers(&kuperTestRepo{}).Save(t.Context(), x); err == nil {
			t.Errorf("draft with missing %s should fail", field)
		}
	}
}

func TestKuperPreservesOtherOffers(t *testing.T) {
	x := kuperFixture()
	x.Priority = 100
	local := domain.Offer{
		ID: "local", Title: "Магазин", Country: "RU", Place: "cart", Regions: []string{"city"},
		Active: true, Affiliate: true, URL: "https://shop.example/", Erid: "2VtzLocal12345",
	}
	repo := &kuperTestRepo{}
	s := NewOffers(repo)
	if _, err := s.Save(t.Context(), local); err != nil {
		t.Fatal(err)
	}
	repo.rows = append(repo.rows, x)
	q := OfferQuery{Country: "RU", Place: "cart", Region: "city"}
	if got := s.Pick(t.Context(), q, 1); len(got) != 1 || got[0].ID != local.ID {
		t.Fatalf("expected local offer first, got %+v", got)
	}
	q.KuperOnly = true
	if got := s.Pick(t.Context(), q, 1); len(got) != 1 || got[0].ID != x.ID {
		t.Fatalf("expected only Kuper, got %+v", got)
	}
	local.Active, local.Erid = false, ""
	if _, err := s.Save(t.Context(), local); err == nil {
		t.Error("other RU affiliate drafts must still require erid")
	}
	local.URL, local.Erid = "", "2VtzLocal12345"
	if _, err := s.Save(t.Context(), local); err == nil {
		t.Error("other drafts must still require a URL")
	}
}
