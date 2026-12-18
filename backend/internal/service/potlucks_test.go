package service

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"racion/internal/domain"
	"racion/internal/planner"
)

type capturedPotluck struct {
	PotluckRepo
	inserted *domain.Potluck
}

func (r *capturedPotluck) Insert(_ context.Context, b *domain.Potluck) error {
	r.inserted = b
	return nil
}

func TestPotluckStartNamed(t *testing.T) {
	repo := &capturedPotluck{}
	svc := &Potlucks{repo: repo}
	menu := planner.PotluckMenu{Title: "Новый год", Guests: 8}
	for _, tt := range []struct{ title, want string }{
		{"", menu.Title}, {"   ", menu.Title}, {"  У    друзей  ", "У друзей"},
		{strings.Repeat("ё", 64), strings.Repeat("ё", 64)},
	} {
		repo.inserted = nil
		view, err := svc.StartNamed(t.Context(), menu, "host", tt.title)
		if err != nil || repo.inserted == nil || !view.Host || view.Title != tt.want || repo.inserted.Menu.Title != tt.want {
			t.Fatalf("unexpected title for %q: %+v, %v", tt.title, view, err)
		}
	}
	repo.inserted = nil
	for _, title := range []string{"а\u202eб", "а\x00б", strings.Repeat("ё", 65)} {
		if _, err := svc.StartNamed(t.Context(), menu, "host", title); err != domain.ErrBadInput || repo.inserted != nil {
			t.Fatal("invalid title accepted", err)
		}
	}
	preview, err := svc.Start(t.Context(), menu, "")
	if err != nil || repo.inserted != nil || preview.Title != menu.Title || preview.Host {
		t.Fatal("preview was changed or saved")
	}
}

func TestPotluckRolesAndVersion(t *testing.T) {
	svc := &Potlucks{}
	b := domain.Potluck{Host: "host-secret", Version: 1, Claims: map[int]domain.PotluckClaim{}, Menu: planner.PotluckMenu{Dishes: []planner.PotluckDish{{Title: "Вода", Custom: true}, {Title: "Лёд", Custom: true}}}}
	first, second := 0, 1
	take := PotluckChange{Version: 1, Action: "claim", Index: &second, Name: "  Маша  "}
	if err := svc.applyChange(&b, "guest-secret", take); err != nil {
		t.Fatal(err)
	}
	b.Version++
	if err := svc.applyChange(&b, "stranger", take); err != domain.ErrConflict {
		t.Fatal("stale claim", err)
	}
	take.Version = 2
	if err := svc.applyChange(&b, "stranger", take); err != domain.ErrConflict {
		t.Fatal("already taken", err)
	}
	take.Index = &first
	take.Name = "маша"
	if err := svc.applyChange(&b, "stranger", take); err == nil {
		t.Fatal("name collision")
	}
	guest := potluckView(b, "guest-secret")
	if !guest.Dishes[1].Mine || guest.Host || len(guest.Shopping) != 1 || guest.Shopping[0].Name != "Лёд" {
		t.Fatal(guest)
	}
	other := potluckView(b, "stranger")
	raw, _ := json.Marshal(other)
	if strings.Contains(string(raw), "secret") || len(other.Shopping) != 0 || other.Dishes[1].Name != "Маша" || other.Dishes[1].Mine {
		t.Fatal(string(raw))
	}
	for _, change := range []PotluckChange{
		{Action: "release", Version: 2, Index: &second},
		{Action: "remove", Version: 2, Index: &first},
		{Action: "add", Version: 2, Name: "Вилки"},
	} {
		if err := svc.applyChange(&b, "stranger", change); err != domain.ErrForbidden {
			t.Fatal(change, err)
		}
	}
	if err := svc.applyChange(&b, b.Host, PotluckChange{Action: "remove", Version: 2, Index: &first}); err != nil || b.Claims[0].Name != "Маша" {
		t.Fatal("claim must follow its dish", err)
	}
	if err := svc.applyChange(&b, b.Host, PotluckChange{Action: "release", Version: 2, Index: &first}); err != nil || len(b.Claims) > 0 {
		t.Fatal(err)
	}
}

func TestPotluckInvalidChange(t *testing.T) {
	svc := &Potlucks{}
	b := domain.Potluck{Host: "owner", Version: 1, Claims: map[int]domain.PotluckClaim{}, Menu: planner.PotluckMenu{Dishes: []planner.PotluckDish{{Title: "Вода", Custom: true}}}}
	i, negative, overflow := 0, -1, 1
	for _, c := range []PotluckChange{
		{Action: "claim", Name: "Аня"}, {Action: "claim", Index: &negative, Name: "Аня"},
		{Action: "claim", Index: &overflow, Name: "Аня"}, {Action: "claim", Index: &i, Name: " "},
		{Action: "claim", Index: &i, Name: strings.Repeat("ё", 33)},
		{Action: "remove", Index: &i}, {Action: "add", Name: "вода"}, {Action: "unknown", Index: &i},
	} {
		c.Version = 1
		if err := svc.applyChange(&b, "owner", c); err == nil {
			t.Fatal(c)
		}
	}
}
