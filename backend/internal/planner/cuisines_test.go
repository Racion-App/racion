package planner

import (
	"slices"
	"strings"
	"testing"
)

func TestRecipeCuisines(t *testing.T) {
	tests := []struct {
		r    Recipe
		want string
	}{
		{Recipe{ID: "as_congee_chicken", Slot: "breakfast"}, "asia china"},
		{Recipe{ID: "shchi", Slot: "lunch"}, "home russia"},
		{Recipe{ID: "pz_margherita_pan", Slot: "dinner"}, "europe fast_food italy"},
		{Recipe{ID: "edamame_salted", Slot: "snack"}, "asia japan"},
		{Recipe{ID: "ge_tabaka"}, "georgia"},
		{Recipe{ID: "sc_hotdog_ny"}, "fast_food usa"},
		{Recipe{ID: "tofu_stirfry"}, "asia"},
		{Recipe{ID: "q_tofu_soy_veg"}, "asia"},
		{Recipe{ID: "meat_french", Title: "Мясо по-французски"}, "home"},
		{Recipe{ID: "beef_stroganoff"}, "home russia"},
		{Recipe{ID: "lasagna_home"}, "europe italy"},
		{Recipe{ID: "chicken_pita_greek"}, "europe greece"},
		{Recipe{ID: "ok_flammkuchen"}, "europe germany"},
		{Recipe{ID: "frikasse_iz_kuricy_s_gribami"}, "europe france"},
		{Recipe{ID: "chicken_rice_curry"}, "asia india"},
		{Recipe{ID: "chicken_noodles_asian", Title: "Рамен с курицей"}, "asia japan"},
		{Recipe{ID: "chicken_noodles_asian", Title: "Ризотто"}, "asia"},
		{Recipe{Title: "Куриные сердечки в сметане с картофельным пюре", Slot: "lunch"}, "home"},
		{Recipe{Title: "Молочный суп с вермишелью", Slot: "breakfast"}, "home"},
		{Recipe{Title: "Шарлотка с яблоками", Slot: "snack"}, "home"},
		{Recipe{ID: "ge_bozbashi", Title: "Бозбаши из баранины с нутом"}, ""},
		{Recipe{ID: "greek_salad", Own: true, cuisines: []string{"greece"}}, ""},
		{Recipe{ID: "greek_salad", Hidden: true, cuisines: []string{"greece"}}, ""},
		{Recipe{ID: "greek_salad", cuisines: []string{}}, ""},
		{Recipe{cuisines: []string{"asia", "china"}}, "asia china"},
		{Recipe{Title: "Хачапури по-аджарски"}, "georgia"},
		{Recipe{Title: "Суп том-ям с рыбой"}, "asia thailand"},
		{Recipe{Title: "Курица ТИККА МАСАЛА"}, "asia india"},
		{Recipe{Title: "Тако на кукурузных лепёшках"}, "fast_food mexico"},
		{Recipe{Title: "Тортилья с овощами"}, ""},
		{Recipe{Title: "Там, где растёт рис", Ingredients: []RecipeIngredient{{"rice", 70}}}, ""},
		{Recipe{Title: "Индейка в соевом соусе", Ingredients: []RecipeIngredient{{"soy_sauce", 30}}}, ""},
		{Recipe{Title: "Греческий йогурт с грушей", Ingredients: []RecipeIngredient{{"yogurt_greek", 120}}}, ""},
		{Recipe{Title: "Свинина, корейка на гриле"}, ""},
		{Recipe{Title: "Морковь по-корейски"}, "home"},
		{Recipe{Title: "Поке с тунцом", Ingredients: []RecipeIngredient{{"rice_round", 70}, {"seaweed_nori", 5}, {"rice_vinegar", 5}}}, ""},
		{Recipe{Title: "Рагу из тофу", Ingredients: []RecipeIngredient{{"soy_sauce", 10}, {"ginger", 3}, {"tofu", 150}}}, "asia"},
		{Recipe{Title: "Лапша", Ingredients: []RecipeIngredient{{"soy_sauce", 10}, {"ginger", 0}, {"tofu", 150}}}, ""},
		{Recipe{Title: "Чапче", Tags: []string{"korea", "cuisine:korean", "asia"}}, "asia korea"},
		{Recipe{Tags: []string{"german", "cuisine_greece", "france", "unknown", "fast_food", "germany"}}, "europe fast_food france germany greece"},
	}
	for _, tc := range tests {
		if got := RecipeCuisines(tc.r); !slices.Equal(got, strings.Fields(tc.want)) {
			t.Errorf("%s %q: got %v, want %s", tc.r.ID, tc.r.Title, got, tc.want)
		}
	}
}

func TestCuisineIDsAndSeed(t *testing.T) {
	want := strings.Fields("home europe asia georgia fast_food japan china italy france korea thailand india mexico russia germany greece usa")
	if !slices.Equal(CuisineIDs(), want) {
		t.Fatalf("unexpected cuisine order %v", CuisineIDs())
	}
	for _, r := range testCatalog(t).Recipes {
		ids := RecipeCuisines(r)
		if !slices.Equal(ids, dinnerBits(ids).styles()) || dinnerBits(ids)&dinnerLabels(r.ID) != dinnerLabels(r.ID) {
			t.Errorf("%s: unstable labels or dinner labels lost: %v", r.ID, ids)
		}
	}
}
