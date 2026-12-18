package service

import (
	"context"
	"errors"
	"testing"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
)

type swapStore struct {
	PlanRepo
	record domain.PlanRecord
	saves  int
}

func (s *swapStore) Get(context.Context, string) (domain.PlanRecord, error) { return s.record, nil }
func (s *swapStore) Save(_ context.Context, plan planner.Plan) error {
	s.record.Plan = plan
	s.saves++
	return nil
}

type swapMembership struct {
	PlanMemberRepo
	HouseholdRepo
}

func (swapMembership) Is(context.Context, string, string) (bool, error) { return false, nil }
func (swapMembership) SameHousehold(context.Context, string, string) (bool, error) {
	return false, nil
}

func TestSwapOptionsAndApply(t *testing.T) {
	cat := sampleCatalog()
	other := cat.RecipeByID["omelet"]
	other.ID, other.Title = "toast", "Тост"
	cat.Recipes = append(cat.Recipes, other)
	cat.RecipeByID[other.ID] = other
	week := cat.Build(planner.Params{Adults: 1, Slots: []string{"breakfast"}, StartDate: "2026-12-21"})
	week.ID = "11111111-2222-3333-4444-555555555555"
	owner := "owner"
	db := &swapStore{record: domain.PlanRecord{Plan: week, OwnerID: &owner}}
	p := &Plans{
		plans: db, members: swapMembership{}, family: &Family{repo: swapMembership{}},
		recipes: &Recipes{repo: &memRecipes{}, catalog: planner.NewCatalogRef(cat)},
	}
	ctx := t.Context()
	current := week.Days[0].Dishes[0].RecipeID
	next := "toast"
	if current == next {
		next = "omelet"
	}
	req := SwapRequest{Slot: "breakfast", Current: current, Swaps: &week.Swaps,
		TasteMemory: []planner.TasteSignal{{RecipeID: next, Member: 1, Favorite: true}}}

	for _, viewer := range []*domain.User{nil, {ID: "outsider"}} {
		if _, err := p.SwapOptions(ctx, week.ID, req, "all", "", 0, i18n.RU, viewer); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("private preview: %v", err)
		}
		apply := req
		apply.RecipeID = next
		if _, err := p.ApplySwap(ctx, week.ID, apply, i18n.RU, viewer); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("private swap: %v", err)
		}
	}

	db.record.OwnerID = nil // гостевую неделю по ссылке можно редактировать
	options, err := p.SwapOptions(ctx, week.ID, req, "favorites", "", 0, i18n.RU, nil)
	if err != nil || len(options.Items) != 1 || options.Items[0].Dish.RecipeID != next || !options.Items[0].Favorite {
		t.Fatalf("favorite preview: %+v, %v", options, err)
	}
	if db.saves != 0 || db.record.Plan.Days[0].Dishes[0].RecipeID != current || len(db.record.Plan.Rejected) != 0 {
		t.Fatal("preview modified the stored week")
	}
	req.RecipeID = next
	req.ScheduleEdits = &week.ScheduleEdits
	skipped, err := cat.SetSkip(week, 4, true)
	if err != nil {
		t.Fatal(err)
	}
	moved, err := cat.Move(week, 2, 3, "breakfast")
	if err != nil {
		t.Fatal(err)
	}
	for _, changed := range []planner.Plan{skipped, moved} {
		db.record.Plan = changed
		if _, err := p.ApplySwap(ctx, week.ID, req, i18n.RU, nil); !errors.Is(err, domain.ErrConflict) || db.saves != 0 {
			t.Fatalf("schedule changed after preview: %v, saves=%d", err, db.saves)
		}
	}
	db.record.Plan = week
	updated, err := p.ApplySwap(ctx, week.ID, req, i18n.RU, nil)
	if err != nil || db.saves != 1 || db.record.Plan.Days[0].Dishes[0].RecipeID != next || updated.Swaps != week.Swaps+1 {
		t.Fatalf("confirmation: %v, saves=%d", err, db.saves)
	}
	if updated.Params.TasteMemory != nil || db.record.Plan.Params.TasteMemory != nil {
		t.Fatal("personal memory returned or persisted with the week")
	}
	for _, stale := range []SwapRequest{
		{Slot: req.Slot, Current: current},
		{Slot: req.Slot, Current: next, Swaps: req.Swaps},
	} {
		if _, err := p.SwapOptions(ctx, week.ID, stale, "all", "", 0, i18n.RU, nil); !errors.Is(err, domain.ErrConflict) {
			t.Fatalf("stale preview: %v", err)
		}
		stale.RecipeID = current
		if _, err := p.ApplySwap(ctx, week.ID, stale, i18n.RU, nil); !errors.Is(err, domain.ErrConflict) || db.saves != 1 {
			t.Fatalf("stale confirmation: %v, saves=%d", err, db.saves)
		}
	}
}
