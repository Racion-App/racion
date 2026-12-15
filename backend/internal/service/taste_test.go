package service

import (
	"context"
	"errors"
	"slices"
	"testing"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
)

type TestPair struct{ domain.TastePair }

func (p *TestPair) Insert(context.Context, string, []string) (string, error) {
	panic("unexpected creation")
}
func (p *TestPair) Get(context.Context, string) (domain.TastePair, error) { return p.TastePair, nil }
func (p *TestPair) Vote(_ context.Context, _, actor string, likes []string, host bool) error {
	if host {
		p.HostLikes = likes
	} else {
		p.Guest = actor
		p.GuestLikes = likes
	}
	return nil
}

func TestTastePairPrivacy(t *testing.T) {
	ctx := t.Context()
	const id = "cbd50291-869e-4959-8721-b5856ab73579"
	db := &TestPair{domain.TastePair{ID: id, Host: "a", Deck: []string{"x", "y", "z"}}}
	s := TastePairs{repo: db, catalog: planner.NewCatalogRef(planner.NewCatalog())}
	if _, err := s.Vote(ctx, id, "b", []string{"unknown"}, i18n.RU); !errors.Is(err, domain.ErrBadInput) {
		t.Fatal(err)
	}
	if _, err := s.Vote(ctx, id, "a", []string{"x", "x"}, i18n.RU); !errors.Is(err, domain.ErrBadInput) {
		t.Fatal(err)
	}
	if _, err := s.Vote(ctx, id, "a", []string{"x", "y"}, i18n.RU); err != nil {
		t.Fatal(err)
	}
	first, err := s.Room(ctx, id, "preview", i18n.RU)
	if err != nil || first.Host || !first.OtherVoted || len(first.Matches) != 0 || db.Guest != "" {
		t.Fatal(first, err)
	}
	if _, _, err = s.Choices(ctx, id, "a"); !errors.Is(err, domain.ErrConflict) {
		t.Fatal(err)
	}
	guest, err := s.Vote(ctx, id, "b", []string{"y", "z"}, i18n.RU)
	if err != nil || !guest.Voted || !guest.OtherVoted || guest.Host || !slices.Equal(guest.Matches, []string{"y"}) {
		t.Fatal(guest, err)
	}
	if _, err = s.Vote(ctx, id, "b", []string{"y", "z"}, i18n.RU); err != nil {
		t.Fatal("retry", err)
	}
	if _, err = s.Vote(ctx, id, "b", []string{"x"}, i18n.RU); !errors.Is(err, domain.ErrConflict) {
		t.Fatal(err)
	}
	if _, err = s.Room(ctx, id, "third", i18n.RU); !errors.Is(err, domain.ErrNotFound) {
		t.Fatal(err)
	}
	yes, no, err := s.Choices(ctx, id, "a")
	if err != nil || !slices.Equal(yes, []string{"y"}) || !slices.Equal(no, []string{"x", "z"}) {
		t.Fatal(yes, no, err)
	}
	db.GuestLikes = []string{}
	empty, err := s.Room(ctx, id, "a", i18n.RU)
	if err != nil || !empty.OtherVoted || len(empty.Matches) > 0 {
		t.Fatal("empty vote", err)
	}
}
