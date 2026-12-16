package service

import (
	"context"
	"racion/internal/domain"
	"racion/internal/i18n"
	"testing"
	"time"
)

type pageTestRepo map[string]domain.PageVersion

func (r pageTestRepo) All(context.Context) (map[string]domain.PageVersion, error) { return r, nil }
func (r pageTestRepo) Save(_ context.Context, m map[string]domain.PageVersion) error {
	for k, v := range m {
		r[k] = v
	}
	return nil
}

func TestLocalPageVersion(t *testing.T) {
	const path = "/recipe/pancakes"
	yesterday := time.Now().UTC().Add(-24 * time.Hour)
	repo := pageTestRepo{path: domain.PageVersion{Hash: "base", Changed: yesterday}}
	p := NewPageVersions(repo, nil, nil)
	pages := []Page{{Path: path, Hash: "base", Langs: []i18n.Lang{i18n.RU, "en"}}, LocalPage(path, "hint", i18n.RU)}
	for _, want := range []int{1, 0} {
		got, err := p.Sync(context.Background(), pages)
		if err != nil || got != want {
			t.Fatalf("changed: %d want %d, %v", got, want, err)
		}
	}
	if !p.LocalChanged(path, i18n.RU).After(yesterday) || !p.LocalChanged(path, "en").Equal(yesterday) {
		t.Fatal("local date leaked to other languages")
	}
	if repo[path].Hash != "base" || repo["/ru"+path].Hash != "hint" {
		t.Fatal("hashes collided")
	}
	if langPath(pages[1].Langs[0], pages[1].Path) != path {
		t.Fatal("Russian address must have no language prefix")
	}
}
