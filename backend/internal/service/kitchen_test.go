package service

import (
	"context"
	"racion/internal/domain"
	"racion/internal/planner"
	"testing"
)

type kitchenPlanFixture struct{ PlanRepo }

func (kitchenPlanFixture) ByUser(context.Context, string) ([]domain.PlanSummary, error) {
	return []domain.PlanSummary{{ID: "shared", Shared: true}, {ID: "foreign"}, {ID: "own"}}, nil
}
func (kitchenPlanFixture) Get(_ context.Context, id string) (domain.PlanRecord, error) {
	owner := "other"
	if id == "own" {
		owner = "me"
	}
	return domain.PlanRecord{Plan: planner.Plan{ID: id}, OwnerID: &owner}, nil
}
func TestKitchenWeekIsOwned(t *testing.T) {
	p := &Plans{plans: kitchenPlanFixture{}}
	if _, err := p.LatestKitchenWeek(context.Background(), ""); err == nil {
		t.Fatal("no user")
	}
	plan, err := p.LatestKitchenWeek(context.Background(), "me")
	if err != nil || plan.ID != "own" {
		t.Fatalf("wrong plan %q %v", plan.ID, err)
	}
}
