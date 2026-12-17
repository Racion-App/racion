package http

import "strings"

// Обложки и первые блюда в подборках. Остальные рецепты попадут сюда по составу и способу готовки.
var standardShelves = []recipeShelf{
	{
		Section: "calories", Slug: "breakfast-under-250", Title: "Завтрак до 250 ккал", Target: 200,
		Description: "Каши, небольшие тосты и другие завтраки, в которых меньше 250 ккал на порцию.",
		Tip:         "Если готовите кашу на несколько дней, разделите её по контейнерам до того, как добавите фрукты или орехи.",
		CoverID:     "kid_df_avocado_egg_toast",
	},
	{
		Section: "calories", Slug: "breakfast-300", Title: "Завтрак на 300 ккал", Target: 300,
		Description: "Омлет со шпинатом или творог с яблоком? Здесь есть и горячие завтраки, и блюда, для которых даже не придётся включать плиту.",
		Tip:         "Утром мало времени? Начните с овсянки в микроволновке. Творог с яблоком и корицей удобно собрать в контейнер и захватить с собой.",
		Featured:    strings.Fields("pp_omelette_spinach_feta pp_tuna_cottage_spread oat_milk_smoothie_bowl cottage_bowl mw_oatmeal toast_egg_avocado_free cottage_cheese_0_mango pita_hummus_veg scrambled_tomato mw_mug_omelette"),
	},
	{
		Section: "calories", Slug: "breakfast-400", Title: "Завтрак на 400 ккал", Target: 400,
		Description: "Овсянка в банке, сырники в аэрогриле, ролл из лаваша и омлет с творогом. Подберите завтрак по времени и продуктам, которые есть дома.",
		Tip:         "Если утром нет времени на кашу, замочите хлопья с вечера. Для горячего завтрака без сковороды попробуйте яичные маффины.",
		Featured:    strings.Fields("vr_overnight_oats_jar oatmeal_banana pr_omelette_cottage lavash_roll_breakfast af_egg_muffins pp_pancakes_banana af_syrniki granola_greek_yogurt rice_porridge pr_tuna_egg_toast"),
	},
	{
		Section: "calories", Slug: "breakfast-500", Title: "Завтрак на 500 ккал", Target: 500,
		Description: "Сырники, творожные запеканки и другие завтраки от 450 до 549 ккал на порцию.",
		Tip:         "В рецептах сырников проверьте, сколько штук приходится на порцию и входят ли в неё сметана или варенье.",
		CoverID:     "cottage_pancakes_oat",
	},
	{
		Section: "calories", Slug: "breakfast-600", Title: "Завтрак на 600 ккал", Target: 600,
		Description: "Оладьи на кефире, яичница с беконом и другие варианты от 550 до 649 ккал на порцию.",
		Tip:         "Для оладий отмерьте масло до жарки. Часть используйте для первой партии, остальное оставьте для следующих.",
		CoverID:     "pancakes_kefir",
	},
	{
		Section: "calories", Slug: "breakfast-from-650", Title: "Завтрак от 650 ккал", Target: 700,
		Description: "Блины, драники, блюда с авокадо и яйцом. В этих завтраках от 650 ккал на порцию.",
		Tip:         "В рецепте блинов посмотрите, на сколько порций рассчитано тесто. Калорийность одной порции и целой стопки отличается.",
		CoverID:     "bowl_egg_avocado_breakfast",
	},
	{
		Section: "calories", Slug: "lunch-under-250", Title: "Обед до 250 ккал", Target: 200,
		Description: "Супы, овощные блюда и небольшие порции горячего с калорийностью меньше 250 ккал.",
		Tip:         "Если берёте к супу бутерброд, выберите его отдельно. В карточке супа учтены только продукты из рецепта.",
		CoverID:     "kid_cauliflower_bake",
	},
	{
		Section: "calories", Slug: "lunch-300", Title: "Обед на 300 ккал", Target: 300,
		Description: "Супы и запечённый судак с овощами. Сравните калорийность тарелки чечевичного супа, холодного свекольника и гаспачо.",
		Tip:         "Холодный суп можно приготовить заранее. Если к супу добавите хлеб или сметану сверх рецепта, учтите их отдельно.",
		Featured:    strings.Fields("lentil_soup_can_quick pike_perch_baked_veg as_egg_drop_soup gazpacho beet_soup_cold vegetable_soup_light"),
	},
	{
		Section: "calories", Slug: "lunch-400", Title: "Обед на 400 ккал", Target: 400,
		Description: "Рыбный суп, салаты с курицей и другие обеды от 350 до 449 ккал на порцию.",
		Tip:         "Для обеда с собой сложите салат и заправку в разные ёмкости. Так зелень дольше останется хрустящей.",
		CoverID:     "fish_soup",
	},
	{
		Section: "calories", Slug: "lunch-500", Title: "Обед на 500 ккал", Target: 500,
		Description: "Супы и вторые блюда на обед. Выбирайте между голубцами с грибами, куриным супом с рисом, чахохбили и гречневой лапшой с тофу.",
		Tip:         "Если берёте обед с собой, посмотрите салат в банке и блюда с крупами. Супы удобнее разлить по порциям сразу после приготовления.",
		Featured:    strings.Fields("xm_cabbage_rolls_mushroom_rice pea_puree_soup vd_pumpkin_soup_shrimp chicken_rice_soup chakhokhbili chicken_noodle_soup ps_soba_tofu_edamame ln_stuffed_peppers_rice_mushroom ps_bulgur_chickpea_feta ps_jar_chicken_couscous"),
	},
	{
		Section: "calories", Slug: "lunch-600", Title: "Обед на 600 ккал", Target: 600,
		Description: "Боул с тунцом и фасолью, суп с лососем и другие обеды от 550 до 649 ккал на порцию.",
		Tip:         "Сравнивая блюда с крупами, проверьте в рецепте, какой вес указан для риса или булгура. При варке крупа впитывает воду.",
		CoverID:     "bowl_tuna_beans_budget",
	},
	{
		Section: "calories", Slug: "lunch-from-650", Title: "Обед от 650 ккал", Target: 700,
		Description: "Гречка по-купечески, тёплые салаты и другие обеды от 650 ккал на порцию.",
		Tip:         "Если готовите большую сковороду гречки с мясом, перемешайте её перед тем, как раскладывать по тарелкам. Так проще поделить мясо поровну.",
		CoverID:     "buckwheat_merchant",
	},
	{
		Section: "calories", Slug: "dinner-under-250", Title: "Ужин до 250 ккал", Target: 200,
		Description: "Овощные котлеты, блюда из индейки и другие варианты ужина с калорийностью меньше 250 ккал на порцию.",
		Tip:         "У небольших порций проверьте состав. В некоторых рецептах указан только гарнир или только основное блюдо.",
		CoverID:     "kid_turkey_zucchini_cutlets",
	},
	{
		Section: "calories", Slug: "dinner-300", Title: "Ужин на 300 ккал", Target: 300,
		Description: "Рыба с овощами, куриные котлеты на пару, рататуй и салат с кальмаром. Можно выбрать горячее или салат и сравнить порции по содержанию белка.",
		Tip:         "У рыбы овощи уже входят в порцию. У котлет посмотрите состав перед тем, как добавить гарнир. Он изменит и калорийность, и цену ужина.",
		Featured:    strings.Fields("ln_fish_baked_veg_lean_day peking_chicken_corn_salad ln_cabbage_stewed_mushrooms_lean vd_ratatouille_baked es_salad_chicken_egg_cucumber_light squid_egg_salad st_chicken_cutlets bd_salad_shrimp_avocado_festive"),
	},
	{
		Section: "calories", Slug: "dinner-400", Title: "Ужин на 400 ккал", Target: 400,
		Description: "Курица с рисом из цветной капусты, камбала с каперсами, форель в сливках и тёплый салат с лососем. Сравните время и состав порции.",
		Tip:         "Чтобы не готовить гарнир отдельно, попробуйте курицу с цветной капустой. Если остались овощи, посмотрите, какие из них подойдут для аджапсандала.",
		Featured:    strings.Fields("pp_cauliflower_rice_chicken flounder_pan_capers pork_tenderloin_mustard ps_thai_pork_salad ps_thai_crunch_chicken wd_warm_salmon_salad ajapsandali es_trout_baked_cream_dill"),
	},
	{
		Section: "calories", Slug: "dinner-500", Title: "Ужин на 500 ккал", Target: 500,
		Description: "Куриный рулет, чечевица с овощами и другие ужины от 450 до 549 ккал на порцию.",
		Tip:         "Дайте рулету немного постоять перед нарезкой. Тогда начинка останется внутри, а ломтики получатся ровнее.",
		CoverID:     "es_chicken_roll_spinach_cheese",
	},
	{
		Section: "calories", Slug: "dinner-600", Title: "Ужин на 600 ккал", Target: 600,
		Description: "Лаваш с сыром на сковороде, блюда с рыбой и другие ужины от 550 до 649 ккал на порцию.",
		Tip:         "Если взяли лаваш другой марки, сверьте массу листа с рецептом. Даже одинаковые по размеру листы могут отличаться по весу.",
		CoverID:     "q_lavash_cheese_pan",
	},
	{
		Section: "calories", Slug: "dinner-from-650", Title: "Ужин от 650 ккал", Target: 700,
		Description: "Паста с лососем, домашние котлеты с пюре и другие ужины от 650 ккал на порцию.",
		Tip:         "Когда подбираете гарнир, загляните в состав. Например, у котлет с картофельным пюре в расчёт уже входит картофель.",
		CoverID:     "vd_pasta_salmon_cream",
	},
	{
		Section: "calories", Slug: "snack-under-150", Title: "Перекус до 150 ккал", Target: 100,
		Description: "Овощные палочки, фруктовые пюре и другие небольшие перекусы с калорийностью меньше 150 ккал.",
		Tip:         "Если берёте овощные палочки с собой, положите соус в отдельную баночку. Учтите его отдельно, если в рецепте указаны только овощи.",
		CoverID:     "snack_veg_sticks",
	},
	{
		Section: "calories", Slug: "snack-200", Title: "Перекус на 200 ккал", Target: 200,
		Description: "Яблоко с орехами, тост с сыром или хлебцы с лососем. У каждого перекуса указаны продукты на одну порцию и время приготовления.",
		Tip:         "Орехи, мёд и арахисовую пасту лучше отмерить по рецепту. Даже небольшая добавка заметно меняет калорийность перекуса.",
		Featured:    strings.Fields("snack_avocado_crisp snack_eggs_two crispbread_salmon snack_banana_pb snack_ryazhenka snack_kefir_bread snack_apple_nuts snack_yogurt_honey_nuts snack_cheese_toast snack_dates_walnuts"),
	},
	{
		Section: "calories", Slug: "snack-300", Title: "Перекус на 300 ккал", Target: 300,
		Description: "Хлебцы с козьим сыром и виноградом, запечённые яблоки и другие перекусы от 250 до 349 ккал на порцию.",
		Tip:         "Для хлебцев с начинкой удобно сначала отвесить весь сыр на порцию и только потом разложить его по хлебцам.",
		CoverID:     "cheese_goat_grapes_crispbread",
	},
	{
		Section: "calories", Slug: "snack-400", Title: "Перекус на 400 ккал", Target: 400,
		Description: "Оладьи, закуски и салаты от 350 до 449 ккал на порцию.",
		Tip:         "Если жарите оладьи на несколько человек, используйте одну мерную ложку для теста. Так проще разделить готовые оладьи на порции.",
		CoverID:     "oladi_iz_zeleni",
	},
	{
		Section: "calories", Slug: "snack-500", Title: "Перекус на 500 ккал", Target: 500,
		Description: "Сливовый пирог, сырники и другие перекусы от 450 до 549 ккал на порцию.",
		Tip:         "Когда делите пирог на порции, сделайте на корочке небольшие отметки до нарезки. Кусочки получатся одинаковыми.",
		CoverID:     "ok_plum_cake",
	},
	{
		Section: "calories", Slug: "snack-from-550", Title: "Перекус от 550 ккал", Target: 600,
		Description: "Домашняя выпечка и другие перекусы от 550 ккал на порцию. На карточках можно сравнить время готовки и цену.",
		Tip:         "Для торта с кремом проверьте выход готового блюда и число порций. Масса куска зависит и от толщины коржей, и от количества крема.",
		CoverID:     "bd_chocolate_cake_kefir",
	},
	{
		Section: "method", Slug: "airfryer", Title: "Рецепты для аэрогриля", Equipment: "airfryer", CoverID: "af_chicken_wings",
		Description: "Картофель, крылышки, рыба и десерты с инструкциями для аэрогриля. Здесь собраны блюда, для которых в рецепте прямо указан аэрогриль.",
		Tip:         "Учитывайте размер корзины. Если продукты закрывают друг друга, разделите их на несколько партий и заложите дополнительное время.",
	},
	{
		Section: "method", Slug: "oven", Title: "Блюда в духовке", Equipment: "oven", CoverID: "ms_syrniki_oven",
		Description: "Выпечка, запеканки, мясо, рыба и овощи. Выберите приём пищи или найдите блюдо по названию и продуктам.",
		Tip:         "Если готовите на двух уровнях, проверьте обе порции. Верхний и нижний противни могут подрумяниться в разное время.",
	},
	{
		Section: "method", Slug: "pan", Title: "Блюда на сковороде", Equipment: "stove", CoverID: "chicken_pancakes_rubleny",
		Description: "Драники, оладьи, котлеты и другие блюда, в которых используется сковорода. В некоторых рецептах понадобится ещё и духовка.",
		Tip:         "Оставляйте место между оладьями и котлетами, чтобы их было удобно переворачивать. Для большой семьи заложите время на вторую партию.",
	},
	{
		Section: "method", Slug: "multicooker", Title: "Рецепты для мультиварки", Equipment: "multicooker", CoverID: "mc_plov_chicken",
		Description: "Молочная овсянка, пшённая каша с тыквой, плов с курицей и овощное рагу. Выберите блюдо для завтрака, обеда или ужина.",
		Tip:         "Названия программ отличаются у разных моделей. Посмотрите в шагах, нужно ли сначала обжарить продукты или можно сразу сложить их в чашу.",
	},
	{
		Section: "method", Slug: "microwave", Title: "Что приготовить в микроволновке", Equipment: "microwave", CoverID: "mw_mug_omelette",
		Description: "Омлет в кружке, каши, творожное суфле и печёные яблоки. Сравните рецепты, в которых используется микроволновая печь.",
		Tip:         "Уточните мощность печи в рецепте. Для каши возьмите подходящую для микроволновки миску с запасом по высоте.",
	},
	{
		Section: "method", Slug: "steam", Title: "Блюда на пару", Equipment: "steamer", CoverID: "st_chicken_cutlets",
		Description: "Куриные котлеты, рыба с овощами и другие рецепты с пароваркой. Время указано на всё блюдо, включая гарнир.",
		Tip:         "Если готовите ещё и гарнир, загляните в первые шаги рецепта. Иногда крупу пора поставить на плиту до того, как вы наполните корзину пароварки.",
	},
	{
		Section: "method", Slug: "grill", Title: "Блюда на гриле и мангале", Equipment: "grill", CoverID: "chicken_grill_veg",
		Description: "Что приготовить на решётке или шампурах. Выберите овощи на гриле, шашлык или салат с подрумяненной курицей.",
		Tip:         "При выборе блюда для поездки посмотрите, какие продукты нужно замариновать заранее и что ещё понадобится для гарнира.",
	},
	{
		Section: "method", Slug: "stove", Title: "Блюда на плите", Equipment: "stove", CoverID: "borscht",
		Description: "Супы, каши, гарниры и горячие блюда. Здесь есть все рецепты с плитой, в том числе те, где часть продуктов готовят в духовке.",
		Tip:         "Если у вас одна конфорка, загляните в порядок шагов. Для одних блюд нужны две кастрюли одновременно, для других гарнир можно сварить заранее.",
	},
	{
		Section: "method", Slug: "blender", Title: "Рецепты с блендером", Equipment: "blender", CoverID: "desert_iz_ryazhenki_s_bananom",
		Description: "Крем-супы, смузи, намазки и десерты. Найдите блюдо по продуктам и посмотрите, на каком этапе нужен блендер.",
		Tip:         "Перед измельчением горячего супа проверьте в инструкции к блендеру, допускает ли ваша модель работу с горячими жидкостями.",
	},
	{
		Section: "method", Slug: "mixer", Title: "Рецепты с миксером", Equipment: "mixer", CoverID: "hw_pumpkin_cheesecake",
		Description: "Бисквиты, кремы, пироги и другие блюда, для которых нужно взбить или вымесить продукты миксером.",
		Tip:         "Проверьте, какие насадки нужны в рецепте. Венчики подходят для взбивания, а с плотным дрожжевым тестом обычно работают крюками.",
	},
	{
		Section: "method", Slug: "meatgrinder", Title: "Рецепты с мясорубкой", Equipment: "meatgrinder", CoverID: "fish_cutlets",
		Description: "Блюда с домашним фаршем, начинки и выпечка. В шагах указано, какие продукты пропустить через мясорубку.",
		Tip:         "Для ровной текстуры начинки подготовьте все продукты до измельчения. Если в рецепте указано два прохода, заложите на это время.",
	},
	{
		Section: "method", Slug: "nocook", Title: "Без кухонной техники", Equipment: "nocook", CoverID: "bowl_chia_mango",
		Description: "Салаты, бутерброды, творожные завтраки и закуски из готовых продуктов. Плита, духовка и другие приборы в этих рецептах не указаны.",
		Tip:         "Проверьте список ингредиентов перед покупкой. Для некоторых блюд пригодятся уже сваренные яйца, готовая фасоль или запечённая свёкла.",
	},
}

var budgetShelf = recipeShelf{
	Section: "budget", Title: "Рецепты по бюджету",
	Description: "Сколько порций нужно и сколько готовы потратить? Сравните стоимость продуктов на всё блюдо.",
	Tip:         "Считаем стоимость продуктов по рецепту без обычных домашних запасов. Если покупаете целые упаковки, откройте «Сумму в магазине» на странице блюда.",
	Featured: strings.Fields(`ln_pancakes_banana_oat_vegan mw_oatmeal kasha_oat_apple buckwheat_egg_breakfast ln_millet_pumpkin_water pancakes_kefir mc_kasha_pumpkin_millet semolina_porridge kefir_pancakes_apple rice_porridge chocolate_oatmeal oatmeal_banana
xm_vareniki_cabbage lentil_soup pea_puree_soup pea_soup borscht_beans as_egg_drop_soup chicken_noodle_soup chicken_rice_soup mc_plov_chicken ln_rassolnik_pearl_barley_lean cabbage_stew_sausage bulgur_pilaf_chicken
ln_vareniki_potato_lean ln_cabbage_cutlets_semolina ln_lentil_cutlets potato_pancakes nuggets_oven bd_chicken_thighs_honey_soy_baked ok_roasted_chicken_legs_paprika q_zucchini_fritters ge_beans_cornbread_dinner kd_pasta_cheese_bake rt_potato_zrazy_egg ln_cabbage_stewed_mushrooms_lean
snack_banana_pb snack_kefir_bread snack_eggs_two snack_ryazhenka snack_apple_nuts snack_cheese_toast snack_dates_walnuts ln_oat_cookies_lean ln_apple_charlotte_lean korean_carrot mw_baked_apple af_pumpkin_honey`),
}

var ingredientTopics = []topic{
	{"pears", []string{"pear"}, ofs("из груш", "with pears", "mit Birnen"), ofs("Груши", "Pears", "Birnen")},
	{"bulgur", []string{"bulgur"}, ofs("из булгура", "with bulgur", "mit Bulgur"), ofs("Булгур", "Bulgur", "Bulgur")},
	{"corn", []string{"corn_can"}, ofs("из консервированной кукурузы", "with canned corn", "mit Dosenmais"), ofs("Консервированная кукуруза", "Canned corn", "Dosenmais")},
	{"mozzarella", []string{"mozzarella"}, ofs("из моцареллы", "with mozzarella", "mit Mozzarella"), ofs("Моцарелла", "Mozzarella", "Mozzarella")},
	{"cucumbers", []string{"cucumber"}, ofs("из свежих огурцов", "with cucumbers", "mit Gurken"), ofs("Свежие огурцы", "Cucumbers", "Gurken")},
	{"carrots", []string{"carrot"}, ofs("из моркови", "with carrots", "mit Karotten"), ofs("Морковь", "Carrots", "Karotten")},
	{"strawberries", []string{"strawberry"}, ofs("из клубники", "with strawberries", "mit Erdbeeren"), ofs("Клубника", "Strawberries", "Erdbeeren")},
	{"yogurt", []string{"yogurt_plain", "yogurt_greek"}, ofs("из натурального йогурта", "with plain yogurt", "mit Naturjoghurt"), ofs("Натуральный йогурт", "Plain yogurt", "Naturjoghurt")},
	{"oranges", []string{"orange"}, ofs("из апельсинов", "with oranges", "mit Orangen"), ofs("Апельсины", "Oranges", "Orangen")},
	{"sour-cream", []string{"sour_cream"}, ofs("из сметаны", "with sour cream", "mit saurer Sahne"), ofs("Сметана", "Sour cream", "Saure Sahne")},
}
