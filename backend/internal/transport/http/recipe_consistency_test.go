package http

import (
	"racion/internal/i18n"
	"racion/internal/planner"
	"strings"
	"testing"
)

func TestRecipeStepLinksRussian(t *testing.T) {
	lines := []ingredientLine{
		{N: 1, ID: "olives_black", Name: "Маслины"},
		{N: 2, ID: "bell_pepper", Name: "Перец болгарский"},
		{N: 3, ID: "butter", Name: "Масло сливочное"},
		{N: 4, ID: "sunflower_oil", Name: "Масло подсолнечное", Pantry: true},
		{N: 5, ID: "black_pepper", Name: "Перец чёрный", Pantry: true},
		{N: 6, ID: "cream", Name: "Сливки"},
		{N: 7, ID: "green_onion", Name: "Лук зелёный"},
		{N: 8, ID: "onion", Name: "Лук репчатый"},
	}
	for _, tc := range []struct {
		text string
		want []string
	}{
		{"Перемешать, перевернуть и переложить. Перед подачей поперчить.", nil},
		{"Масло, перец, лук.", nil},
		{"Смешать растительное масло с чёрным перцем.", nil},
		{"Маслины смешать с болгарским перцем.", []string{"1", "2"}},
		{"Добавить сливочное масло и сливки.", []string{"3", "6"}},
		{"Зелёный лук нарезать, репчатый лук обжарить.", []string{"7", "8"}},
		{"Положить маслины и ещё маслины.", []string{"1"}},
		{"<script>масло</script> & сливки", []string{"6"}},
	} {
		got := string(markStep(tc.text, lines, i18n.RU))
		if strings.Contains(got, "<script>") || strings.Count(got, "#ing-") != len(tc.want) {
			t.Errorf("%q: %s", tc.text, got)
		}
		for _, n := range tc.want {
			if !strings.Contains(got, "#ing-"+n+"\"") {
				t.Errorf("want %s in %s", n, got)
			}
		}
	}
	if got := markStep("Mix butter", []ingredientLine{{Name: "Butter", ID: "butter", N: 1}}, i18n.EN); !strings.Contains(string(got), "#ing-1") {
		t.Error(got)
	}
}

func TestRecipeWaitingTime(t *testing.T) {
	rc := planner.Recipe{ID: "test_wait", Steps: []string{"Смешать", "Охладить 3 часа"}, TimeMin: 10, Tags: []string{"quick"}}
	note := timingNote{2, timingRevision(rc), "Оставьте три часа на охлаждение."}
	if !showQuickLink(rc, nil) || showQuickLink(rc, &note) {
		t.Fatal("quick link ignores waiting")
	}
	if !note.applies(rc) {
		t.Fatal("expected current version")
	}
	rc.Steps[0] = "Взбить"
	if note.applies(rc) {
		t.Fatal("old waiting time survived edited instructions")
	}
	rc.TimeMin = 25
	if showQuickLink(rc, nil) {
		t.Fatal("25 minutes is outside the 20-minute filter")
	}
	for id, n := range timingNotes {
		if len(n.Revision) != 16 || n.Text == "" || n.Step < 1 {
			t.Errorf("incomplete timing note: %s", id)
		}
	}
}
