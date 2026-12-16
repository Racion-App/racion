package http

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strconv"
	"strings"
	"time"

	"go.uber.org/zap"

	"racion/internal/i18n"
	"racion/internal/service"
)

// pagesLoop — сверка страниц с записанными версиями (service.PageVersions) при старте и раз в 10 минут:
// так дату и пинг в IndexNow получают и рецепты нового деплоя, и правки из админки, и готовые переводы.
func (s *Server) pagesLoop() {
	if s.svc.Pages == nil {
		return
	}
	for {
		ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		if n, err := s.svc.Pages.Sync(ctx, s.pageList()); err != nil {
			s.log.Warn("pages sync", zap.Error(err))
		} else if n > 0 {
			s.log.Info("pages changed", zap.Int("count", n))
		}
		cancel()
		time.Sleep(10 * time.Minute)
	}
}

// pageList — рецепты базы и страницы банок с хешем содержимого. Хеш рецепта — весь его JSON с переводами:
// поправили шаг, фото или перевод — страница сменилась. Хеш страницы банок — хеши её рецептов по порядку.
func (s *Server) pageList() []service.Page {
	cat := s.svc.Catalog.Base()
	hashes := make(map[string]string, len(cat.Recipes))
	pages := make([]service.Page, 0, len(cat.Recipes)+len(jarHubs))
	localized := func(path string, l i18n.Lang, content any) {
		raw, _ := json.Marshal(content)
		sum := sha1.Sum(raw)
		pages = append(pages, service.LocalPage(path, hex.EncodeToString(sum[:]), l))
	}
	localized("/collection/new-year-table", i18n.RU, quickPartyMenu)
	localized("/collections", "tr", turkishSections)
	var weaning []string
	for _, rc := range cat.Recipes {
		if rc.Hidden {
			continue
		}
		for l := range shoppingLabels {
			if rc.Own || !hasLang(rc, l) {
				continue
			}
			if version := shoppingVersion(cat, rc, l); version != nil {
				localized("/recipe/"+rc.ID, l, version)
			} else if hint := recipeHint(rc, l); hint != nil {
				localized("/recipe/"+rc.ID, l, hint)
			}
		}
		if strings.HasPrefix(rc.ID, "wean_") {
			weaning = append(weaning, rc.ID+"-"+strconv.Itoa(kidMinAge(rc)))
		}
		raw, _ := json.Marshal(rc)
		sum := sha1.Sum(raw)
		h := hex.EncodeToString(sum[:])
		hashes[rc.ID] = h
		var langs []i18n.Lang
		for _, l := range i18n.Langs {
			if hasLang(rc, l) {
				langs = append(langs, l)
			}
		}
		pages = append(pages, service.Page{Path: "/recipe/" + rc.ID, Hash: h, Langs: langs, Created: rc.Created})
	}
	if len(weaning) > 0 {
		slices.Sort(weaning)
		localized("/weaning", i18n.RU, weaning)
	}
	for _, hub := range jarHubs {
		sum := sha1.New()
		for _, sd := range jarSections[hub.Key] {
			for _, id := range sd.Recipes {
				sum.Write([]byte(id + hashes[id]))
			}
		}
		pages = append(pages, service.Page{Path: hub.Path, Hash: hex.EncodeToString(sum.Sum(nil)), Langs: topicLangs})
	}
	parents, topics := map[string]bool{}, map[string]bool{}
	for _, g := range recipeSelections {
		parents[g.Parent] = true
		for _, id := range g.Topics {
			topics[id] = true
		}
	}
	localized("/collections", i18n.RU, s.selectionIndex())
	for id := range parents {
		if id == "new-year-table" {
			continue
		} // У этой страницы есть собственное меню выше.
		if links := s.selectionLinks(id, ""); len(links) > 0 {
			localized("/collection/"+id, i18n.RU, links)
		}
	}
	for id := range topics {
		if links := s.selectionsForTopic(id); len(links) > 0 {
			localized("/recipes/from/"+id, i18n.RU, struct {
				Intro string
				Links []recipeMenuLink
			}{ingredientGuideIntro[id], links})
		}
	}
	for _, g := range recipeSelections {
		if !g.available(cat) {
			continue
		}
		raw, _ := json.Marshal(g)
		sum := sha1.New()
		sum.Write(raw)
		for _, section := range g.Sections {
			for _, id := range section.IDs {
				sum.Write([]byte(hashes[id]))
			}
		}
		pages = append(pages, service.Page{Path: g.Path(), Hash: hex.EncodeToString(sum.Sum(nil)), Langs: []i18n.Lang{i18n.RU}})
	}
	for _, guide := range cocktailGuides {
		raw, _ := json.Marshal(guide)
		sum := sha1.New()
		sum.Write(raw)
		for _, section := range guide.Sections {
			for _, id := range section.Recipes {
				sum.Write([]byte(hashes[id]))
			}
		}
		pages = append(pages, service.Page{Path: guide.Path(), Hash: hex.EncodeToString(sum.Sum(nil)), Langs: []i18n.Lang{i18n.RU}})
	}
	return pages
}
