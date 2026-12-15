package service

import (
	"context"
	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
	"slices"
)

type TasteRepo interface {
	Insert(context.Context, string, []string) (string, error)
	Get(context.Context, string) (domain.TastePair, error)
	Vote(ctx context.Context, id, actor string, likes []string, host bool) error
}

type TastePairs struct {
	repo    TasteRepo
	catalog *planner.CatalogRef
}

type TasteRoom struct {
	ID         string              `json:"id"`
	Host       bool                `json:"host"`
	Voted      bool                `json:"voted"`
	OtherVoted bool                `json:"otherVoted"`
	Cards      []planner.TasteCard `json:"cards"`
	Matches    []string            `json:"matches,omitempty"`
}

func validCards(ids []string) bool {
	if len(ids) > planner.MaxTasteCards {
		return false
	}
	for i, id := range ids {
		if id == "" || len(id) > 160 || slices.Contains(ids[:i], id) {
			return false
		}
	}
	return true
}

func (p *Plans) TasteDeck(ctx context.Context, params planner.Params, previous []string, lang i18n.Lang, user *domain.User) ([]planner.TasteCard, error) {
	if !validCards(previous) {
		return nil, domain.ErrBadInput
	}
	params, _ = p.weekParams(ctx, params, lang, user)
	return p.catalog.Load().TasteDeck(params, previous), nil
}

func (t *TastePairs) Start(ctx context.Context, deck []string, actor string) (string, error) {
	if actor == "" || len(deck) == 0 || !validCards(deck) || len(t.catalog.Load().TasteCards(deck, i18n.RU)) != len(deck) {
		return "", domain.ErrBadInput
	}
	return t.repo.Insert(ctx, actor, deck)
}

func (t *TastePairs) read(ctx context.Context, id, actor string) (domain.TastePair, error) {
	if !IsPlanID(id) || actor == "" {
		return domain.TastePair{}, domain.ErrNotFound
	}
	pair, err := t.repo.Get(ctx, id)
	if err != nil {
		return pair, err
	}
	if actor != pair.Host && pair.Guest != "" && actor != pair.Guest {
		return domain.TastePair{}, domain.ErrNotFound
	}
	return pair, nil
}

func sharedChoices(pair domain.TastePair) (yes, no []string) {
	for _, id := range pair.Deck {
		if slices.Contains(pair.HostLikes, id) && slices.Contains(pair.GuestLikes, id) {
			yes = append(yes, id)
		} else {
			no = append(no, id)
		}
	}
	return
}

func (t *TastePairs) Room(ctx context.Context, id, actor string, l i18n.Lang) (TasteRoom, error) {
	pair, err := t.read(ctx, id, actor)
	if err != nil {
		return TasteRoom{}, err
	}
	room := TasteRoom{ID: id, Host: actor == pair.Host, Voted: pair.HostLikes != nil, OtherVoted: pair.GuestLikes != nil}
	if !room.Host {
		room.Voted, room.OtherVoted = room.OtherVoted, room.Voted
	}
	room.Cards = t.catalog.Load().TasteCards(pair.Deck, l)
	if room.Voted && room.OtherVoted {
		room.Matches, _ = sharedChoices(pair)
	}
	return room, nil
}

func (t *TastePairs) Vote(ctx context.Context, id, actor string, likes []string, l i18n.Lang) (TasteRoom, error) {
	if likes == nil || !validCards(likes) {
		return TasteRoom{}, domain.ErrBadInput
	}
	pair, err := t.read(ctx, id, actor)
	if err != nil {
		return TasteRoom{}, err
	}
	for _, v := range likes {
		if !slices.Contains(pair.Deck, v) {
			return TasteRoom{}, domain.ErrBadInput
		}
	}
	prev := pair.GuestLikes
	if actor == pair.Host {
		prev = pair.HostLikes
	}
	if prev == nil {
		if err := t.repo.Vote(ctx, id, actor, likes, actor == pair.Host); err != nil {
			return TasteRoom{}, err
		}
	} else if !slices.Equal(prev, likes) {
		return TasteRoom{}, domain.ErrConflict
	}
	return t.Room(ctx, id, actor, l)
}

func (t *TastePairs) Choices(ctx context.Context, id, actor string) ([]string, []string, error) {
	pair, err := t.read(ctx, id, actor)
	if err != nil {
		return nil, nil, err
	}
	if pair.HostLikes == nil || pair.GuestLikes == nil {
		return nil, nil, domain.ErrConflict
	}
	yes, no := sharedChoices(pair)
	return yes, no, nil
}

func (p *Plans) CreateTaste(ctx context.Context, params planner.Params, likes, passes []string, l i18n.Lang, user *domain.User) (planner.Plan, error) {
	deck := append(slices.Clone(likes), passes...)
	if len(likes) == 0 || !validCards(deck) {
		return planner.Plan{}, domain.ErrBadInput
	}
	params, ownerID := p.weekParams(ctx, params, l, user)
	if len(p.catalog.Load().TasteCards(deck, l)) != len(deck) {
		return planner.Plan{}, domain.Invalid("taste.noFit")
	}
	plan, ok := p.recipes.CatalogFor(ctx, ownerID).BuildTaste(params, likes, passes)
	if !ok {
		return planner.Plan{}, domain.Invalid("taste.noFit")
	}
	return p.saveWeek(ctx, plan, ownerID)
}
