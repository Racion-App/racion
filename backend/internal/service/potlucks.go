package service

import (
	"context"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"racion/internal/domain"
	"racion/internal/i18n"
	"racion/internal/planner"
)

type PotluckRepo interface {
	Insert(context.Context, *domain.Potluck) error
	Get(context.Context, string) (domain.Potluck, error)
	Save(context.Context, *domain.Potluck) error
	Mine(context.Context, string) ([]domain.PotluckSummary, error)
}
type Potlucks struct {
	repo    PotluckRepo
	catalog *planner.CatalogRef
}

type PotluckView struct {
	ID       string                    `json:"id"`
	Version  int64                     `json:"version"`
	Guests   int                       `json:"guests"`
	Title    string                    `json:"title"`
	Host     bool                      `json:"host"`
	Dishes   []PotluckDishView         `json:"dishes"`
	Shopping []planner.PotluckPurchase `json:"shopping"`
}

type PotluckDishView struct {
	Title    string `json:"title"`
	Image    string `json:"image,omitempty"`
	RecipeID string `json:"recipeId,omitempty"`
	Servings int    `json:"servings,omitempty"`
	Name     string `json:"name,omitempty"`
	Mine     bool   `json:"mine"`
}

type PotluckChange struct {
	Version int64                   `json:"version"`
	Action  string                  `json:"action"`
	Index   *int                    `json:"index"`
	Name    string                  `json:"name"`
	Recipes []planner.PotluckRecipe `json:"recipes"`
	Lang    i18n.Lang               `json:"-"`
}

func (p *Plans) PotluckMenu(ctx context.Context, id string, lang i18n.Lang) (planner.PotluckMenu, error) {
	plan, cat, err := p.load(ctx, id)
	if err != nil {
		return planner.PotluckMenu{}, err
	}
	menu, ok := cat.PotluckMenu(cat.Localize(plan.Plan, lang), lang)
	if !ok {
		return planner.PotluckMenu{}, domain.ErrBadInput
	}
	return menu, nil
}

func potluckView(b domain.Potluck, actor string) PotluckView {
	v := PotluckView{ID: b.ID, Version: b.Version, Guests: b.Menu.Guests, Title: b.Menu.Title, Host: actor != "" && b.Host == actor}
	var mine []int
	for i, d := range b.Menu.Dishes {
		cl := b.Claims[i]
		own := actor != "" && cl.Actor == actor
		if own {
			mine = append(mine, i)
		}
		v.Dishes = append(v.Dishes, PotluckDishView{Title: d.Title, Image: d.Image, RecipeID: d.RecipeID, Servings: d.Servings, Name: cl.Name, Mine: own})
	}
	v.Shopping = b.Menu.Shopping(mine)
	return v
}

func (p *Potlucks) Start(ctx context.Context, menu planner.PotluckMenu, actor string) (PotluckView, error) {
	return p.StartNamed(ctx, menu, actor, "")
}

func (p *Potlucks) StartNamed(ctx context.Context, menu planner.PotluckMenu, actor, title string) (PotluckView, error) {
	if strings.TrimSpace(title) != "" {
		menu.Title = cleanLabel(title, 64)
		if menu.Title == "" {
			return PotluckView{}, domain.ErrBadInput
		}
	}
	b := domain.Potluck{Menu: menu, Host: actor, Claims: map[int]domain.PotluckClaim{}}
	if actor != "" {
		if err := p.repo.Insert(ctx, &b); err != nil {
			return PotluckView{}, err
		}
	}
	return potluckView(b, actor), nil
}

func (p *Potlucks) Mine(ctx context.Context, actor string) ([]domain.PotluckSummary, error) {
	if actor == "" {
		return []domain.PotluckSummary{}, nil
	}
	return p.repo.Mine(ctx, actor)
}

var potluckID = regexp.MustCompile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

func (p *Potlucks) Board(ctx context.Context, id, actor string, change *PotluckChange) (PotluckView, error) {
	if !potluckID.MatchString(id) {
		return PotluckView{}, domain.ErrNotFound
	}
	b, err := p.repo.Get(ctx, id)
	if err != nil {
		return PotluckView{}, err
	}
	if change != nil {
		if err = p.applyChange(&b, actor, *change); err != nil {
			return PotluckView{}, err
		}
		if err = p.repo.Save(ctx, &b); err != nil {
			return PotluckView{}, err
		}
	}
	return potluckView(b, actor), nil
}

func cleanLabel(s string, limit int) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) > limit || strings.IndexFunc(s, func(r rune) bool { return unicode.IsControl(r) || unicode.In(r, unicode.Cf) }) >= 0 {
		return ""
	}
	return s
}

func (p *Potlucks) applyChange(b *domain.Potluck, actor string, c PotluckChange) error {
	if actor == "" {
		return domain.ErrForbidden
	}
	if b.Version != c.Version {
		return domain.ErrConflict
	}
	if c.Action == "addRecipes" {
		if actor != b.Host {
			return domain.ErrForbidden
		}
		if len(c.Recipes) == 0 || !p.catalog.Load().AddPotluckRecipes(&b.Menu, c.Recipes, c.Lang) {
			return domain.ErrBadInput
		}
		return nil
	}
	if c.Action == "add" {
		if actor != b.Host {
			return domain.ErrForbidden
		}
		title := cleanLabel(c.Name, 64)
		if title == "" || len(b.Menu.Dishes) >= 60 {
			return domain.ErrBadInput
		}
		for _, d := range b.Menu.Dishes {
			if strings.EqualFold(d.Title, title) {
				return domain.ErrConflict
			}
		}
		b.Menu.Dishes = append(b.Menu.Dishes, planner.PotluckDish{Title: title, Custom: true})
		return nil
	}
	if c.Index == nil || *c.Index < 0 || *c.Index >= len(b.Menu.Dishes) {
		return domain.ErrBadInput
	}
	i := *c.Index
	current, taken := b.Claims[i]
	switch c.Action {
	case "claim":
		if taken {
			return domain.ErrConflict
		}
		name := cleanLabel(c.Name, 32)
		if name == "" {
			return domain.ErrBadInput
		}
		for _, cl := range b.Claims {
			if cl.Actor != actor && strings.EqualFold(name, cl.Name) {
				return domain.Invalid("potluck.duplicate")
			}
		}
		for j, cl := range b.Claims {
			if cl.Actor == actor {
				cl.Name = name
				b.Claims[j] = cl
			}
		}
		b.Claims[i] = domain.PotluckClaim{Actor: actor, Name: name}
	case "release":
		if !taken {
			return domain.ErrConflict
		}
		if current.Actor != actor && actor != b.Host {
			return domain.ErrForbidden
		}
		delete(b.Claims, i)
	case "remove":
		if actor != b.Host {
			return domain.ErrForbidden
		}
		if taken || len(b.Menu.Dishes) == 1 {
			return domain.ErrConflict
		}
		b.Menu.Dishes = append(b.Menu.Dishes[:i], b.Menu.Dishes[i+1:]...)
		shifted := map[int]domain.PotluckClaim{}
		for j, cl := range b.Claims {
			if j > i {
				j--
			}
			shifted[j] = cl
		}
		b.Claims = shifted
	default:
		return domain.ErrBadInput
	}
	return nil
}
