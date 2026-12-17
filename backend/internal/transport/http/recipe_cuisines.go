package http

import "strings"

// Обложка и порядок первых карточек — рекомендации редакции.
// Полный состав подборки всегда определяет тот же каталог, что и меню.
func cuisineShelf(id, title, intro, tip, featured string) recipeShelf {
	return recipeShelf{
		Section: "cuisine", Slug: strings.ReplaceAll(id, "_", "-"), Cuisine: id,
		Title: title, Description: intro, Tip: tip, Featured: strings.Fields(featured),
	}
}

var cuisineShelves = []recipeShelf{
	cuisineShelf("japan", "Японская кухня",
		"Рамен с курицей на обед, гёдза на ужин и онигири с тунцом с собой. Здесь же можно выбрать блюда с терияки и мисо.",
		"Для рамена сначала подготовьте начинку и разогрейте бульон. Лапшу сварите перед подачей, чтобы она сохранила упругость.",
		"as_ramen_chicken_egg as_gyoza_pan as_onigiri_tuna as_miso_salmon as_chicken_katsu as_okonomiyaki"),
	cuisineShelf("china", "Китайская кухня",
		"Курица с арахисом, мапо тофу, кисло-сладкая свинина и яичный суп с кукурузой. Выберите блюдо к рису или отдельный обед.",
		"Для быстрой обжарки заранее нарежьте овощи, смешайте соус и поставьте всё рядом с плитой. На небольшой сковороде обжаривайте продукты частями.",
		"as_chicken_kung_pao as_egg_drop_soup as_sweet_sour_pork as_mapo_tofu as_beef_broccoli_stirfry"),
	cuisineShelf("korea", "Корейская кухня",
		"Суп с кимчи, жареный рис, лапша с овощами и курица в остро-сладком соусе. В подборку вошли и домашние боулы в корейском стиле.",
		"Для боула разложите овощи, рис и мясо по отдельности. Острую заправку подайте в пиале, чтобы каждый мог выбрать, сколько добавить.",
		"as_bibimbap as_kimchi_jjigae as_japchae as_korean_chicken_spicy kimchi_fried_rice bowl_beef_bulgogi"),
	cuisineShelf("thailand", "Тайская кухня",
		"Пад тай с курицей, том ям с креветками и зелёное карри. Для лёгкого ужина посмотрите салат с огурцом, мятой и арахисом.",
		"У разных паст карри разная острота. Начните с части порции, перемешайте соус и попробуйте его перед следующей ложкой.",
		"as_pad_thai_chicken as_tom_yum_shrimp as_thai_green_curry_chicken ps_thai_pork_salad as_thai_basil_chicken"),
	cuisineShelf("india", "Индийская кухня",
		"Карри с нутом, чечевицей или курицей и домашние варианты тандури. Сравните, какие специи и гарниры нужны для каждого блюда.",
		"Если готовите карри на несколько порций, отложите немного жидкости для разогрева. Соус с нутом или чечевицей густеет, когда остывает.",
		"af_chicken_tandoori chicken_curry_chickpea as_coconut_lentil_curry ln_chickpea_curry_spinach chicken_rice_curry"),
	cuisineShelf("asia", "Азиатская кухня",
		"Супы с лапшой, рис с овощами, карри и блюда с тофу. Здесь собраны рецепты разных стран Азии, от японских гёдза до тайского том яма.",
		"Хотите использовать открытую пачку лапши или остаток тофу? Введите название продукта в поиске по подборке и сравните время приготовления.",
		"as_vietnamese_pho_beef as_salmon_teriyaki_rice as_sweet_sour_pork as_bibimbap as_thai_green_curry_chicken as_gyoza_pan"),
	cuisineShelf("italy", "Итальянская кухня",
		"Выберите пасту с соусом, пиццу на сковороде или лазанью в духовке. Среди домашних вариантов есть блюда из лаваша и сезонные рецепты с тыквой.",
		"Перед тем как откинуть пасту на дуршлаг, оставьте чашку воды от варки. Добавляйте её в соус по ложке, пока он не начнёт равномерно покрывать пасту.",
		"pasta_bolognese pz_margherita_pan lasagna_classic hw_pumpkin_risotto pasta_pesto_chicken ln_pasta_tomato_olives_capers"),
	cuisineShelf("france", "Французская кухня",
		"Киш и нисуаз на обед, рататуй и гратен к ужину. Для завтрака есть круассаны с начинкой, для десерта — крем-брюле и тарт.",
		"Для гратена нарежьте картофель ломтиками одинаковой толщины. Перед подачей дайте форме немного постоять, чтобы слои держались при нарезке.",
		"vd_ratatouille_baked wd_quiche_spinach_feta ps_nicoise bd_potato_gratin_cream vd_creme_brulee wd_strawberry_tart"),
	cuisineShelf("greece", "Греческая кухня",
		"Греческий салат и его домашние варианты, пита с курицей и боул с соусом цацики. Выберите лёгкую закуску или полноценное блюдо.",
		"Если берёте салат с собой, положите заправку отдельно и добавьте её перед едой. Так помидоры и огурцы дадут меньше сока в контейнере.",
		"greek_salad bowl_pork_gyros chicken_pita_greek bowl_chicken_greek ps_greek_cottage_salad"),
	cuisineShelf("germany", "Немецкая кухня",
		"Картофельный салат, суп с чечевицей, фламмкухен и яблочные блинчики. В подборке есть домашние версии баварских блюд.",
		"Для картофельного салата с заправкой из бульона нарежьте картофель, пока он ещё тёплый. Дайте ломтикам впитать часть заправки, затем добавьте остаток по вкусу.",
		"german_potato_salad ok_flammkuchen ok_lentil_soup_sausages ok_apple_pancakes_german ok_leberkase_home"),
	cuisineShelf("europe", "Европейская кухня",
		"Сравните пасту, овощные запеканки, супы и салаты из разных стран Европы. Рецепты можно отсортировать по времени и цене порции.",
		"Если планируете сразу два ужина, поищите один продукт в разных блюдах. Например, из сыра можно приготовить и начинку для киша, и корочку для гратена.",
		"lasagna_classic ps_nicoise bowl_pork_gyros ok_flammkuchen wd_quiche_spinach_feta"),
	cuisineShelf("georgia", "Грузинская кухня",
		"Хачапури, хинкали, лобио и блюда с ореховой заправкой. Здесь можно подобрать и горячее на всю семью, и несколько закусок к общему столу.",
		"Если хочется собрать ужин из нескольких блюд, начните с одной начинки. Например, фасоль подойдёт и для лобио, и для пхали. Добавьте оба рецепта в стол, чтобы сложить продукты.",
		"ge_khachapuri_megruli ge_badrijani_nigvzit ge_tabaka ge_lobio_tkemali ge_khinkali_mushroom ge_chicken_tomato_cilantro_pan"),
	cuisineShelf("russia", "Русская кухня",
		"Рассольник, щи, пельмени, бефстроганов и салаты к праздничному столу. Для знакомых блюд можно сравнить несколько вариантов приготовления.",
		"Готовите рассольник с картофелем? Сначала дайте картофелю размягчиться в бульоне, затем добавьте огурцы и понемногу подлейте рассол.",
		"beef_stroganoff rassolnik pelmeni_zapechennye"),
	cuisineShelf("mexico", "Мексиканская кухня",
		"Тако, кесадилья, буррито и боулы с фасолью. В подборке есть блюда в мексиканском стиле и варианты техасско-мексиканской кухни.",
		"Одну начинку с фасолью можно подать с рисом или завернуть в лепёшку. Если сворачиваете буррито, дайте лишней жидкости из начинки стечь.",
		"tacos_chicken burrito_beef quesadilla bowl_chicken_burrito hw_chili_con_carne bowl_mexican_beans"),
	cuisineShelf("usa", "Американская кухня",
		"Домашние бургеры, хот-доги, сытные завтраки и праздничные блюда. Здесь можно найти рецепты для общей трапезы или перекуса на ходу.",
		"Для бургера подрумяньте срезы булочки на сухой сковороде. Собирайте его перед подачей, чтобы соус и соки не успели размочить хлеб.",
		"burger_home hot_dog_chevapchik kd_mini_burgers"),
	cuisineShelf("home", "Домашняя кухня",
		"Сырники и оладьи к завтраку, горячие супы, котлеты, каши и запеканки. Выберите привычные блюда на будни и сравните цену порции.",
		"Начните с продукта, который уже есть дома. Найдите его в этой подборке, выберите приём пищи и нажмите «Быстрее», чтобы увидеть самые короткие рецепты.",
		"syrniki pancakes_kefir rassolnik beef_stroganoff buckwheat_egg_breakfast"),
	cuisineShelf("fast_food", "Домашний фастфуд",
		"Пицца, бургеры, шаурма, наггетсы и горячие бутерброды. Можно подобрать блюдо для компании или перекус, который удобно взять с собой.",
		"Чтобы начинка в лаваше не потекла, обсушите свежие овощи и распределите соус тонким слоем. Для дороги положите дополнительный соус отдельно.",
		"pz_margherita_pan burger_home hot_dog_chevapchik nuggets_oven quesadilla"),
}

type cuisineGroup struct {
	Title string
	Tiles []shelfTile
}

func cuisineGroups(tiles []shelfTile) []cuisineGroup {
	groups := []cuisineGroup{{Title: "Азия"}, {Title: "Европа"}, {Title: "Россия, Грузия и Америка"}, {Title: "Стили готовки"}}
	for _, tile := range tiles {
		i := 2
		switch tile.Cuisine {
		case "asia", "japan", "china", "korea", "thailand", "india":
			i = 0
		case "europe", "italy", "france", "greece", "germany":
			i = 1
		case "home", "fast_food":
			i = 3
		}
		groups[i].Tiles = append(groups[i].Tiles, tile)
	}
	return groups
}
