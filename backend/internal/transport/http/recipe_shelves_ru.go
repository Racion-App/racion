package http

import "strings"

// В каталоге хранится состав и пищевая ценность. Здесь выбираем блюда и порядок.
var recipeShelves = []recipeShelf{
	{
		Section: "calories", Slug: "breakfast-300", Title: "Завтрак на 300 ккал", Target: 300,
		Description: "Омлет со шпинатом или творог с яблоком? Здесь есть и горячие завтраки, и блюда, для которых даже не придётся включать плиту.",
		Tip:         "Утром мало времени? Начните с овсянки в микроволновке. Творог с яблоком и корицей удобно собрать в контейнер и захватить с собой.",
		IDs:         strings.Fields("pp_omelette_spinach_feta pp_tuna_cottage_spread oat_milk_smoothie_bowl cottage_bowl mw_oatmeal toast_egg_avocado_free cottage_cheese_0_mango pita_hummus_veg scrambled_tomato mw_mug_omelette"),
	},
	{
		Section: "calories", Slug: "lunch-300", Title: "Обед на 300 ккал", Target: 300,
		Description: "Супы и запечённый судак с овощами. Сравните калорийность тарелки чечевичного супа, холодного свекольника и гаспачо.",
		Tip:         "Холодный суп можно приготовить заранее. Если к супу добавите хлеб или сметану сверх рецепта, учтите их отдельно.",
		IDs:         strings.Fields("lentil_soup_can_quick pike_perch_baked_veg as_egg_drop_soup gazpacho beet_soup_cold vegetable_soup_light"),
	},
	{
		Section: "calories", Slug: "dinner-300", Title: "Ужин на 300 ккал", Target: 300,
		Description: "Рыба с овощами, куриные котлеты на пару, рататуй и салат с кальмаром. Можно выбрать горячее или салат и сравнить порции по содержанию белка.",
		Tip:         "У рыбы овощи уже входят в порцию. У котлет посмотрите состав перед тем, как добавить гарнир. Он изменит и калорийность, и цену ужина.",
		IDs:         strings.Fields("ln_fish_baked_veg_lean_day peking_chicken_corn_salad ln_cabbage_stewed_mushrooms_lean vd_ratatouille_baked es_salad_chicken_egg_cucumber_light squid_egg_salad st_chicken_cutlets bd_salad_shrimp_avocado_festive"),
	},
	{
		Section: "calories", Slug: "snack-200", Title: "Перекус на 200 ккал", Target: 200,
		Description: "Яблоко с орехами, тост с сыром или хлебцы с лососем. У каждого перекуса указаны продукты на одну порцию и время приготовления.",
		Tip:         "Орехи, мёд и арахисовую пасту лучше отмерить по рецепту. Даже небольшая добавка заметно меняет калорийность перекуса.",
		IDs:         strings.Fields("snack_avocado_crisp snack_eggs_two crispbread_salmon snack_banana_pb snack_ryazhenka snack_kefir_bread snack_apple_nuts snack_yogurt_honey_nuts snack_cheese_toast snack_dates_walnuts"),
	},
	{
		Section: "calories", Slug: "breakfast-400", Title: "Завтрак на 400 ккал", Target: 400,
		Description: "Овсянка в банке, сырники в аэрогриле, ролл из лаваша и омлет с творогом. Подберите завтрак по времени и продуктам, которые есть дома.",
		Tip:         "Если утром нет времени на кашу, замочите хлопья с вечера. Для горячего завтрака без сковороды попробуйте яичные маффины.",
		IDs:         strings.Fields("vr_overnight_oats_jar oatmeal_banana pr_omelette_cottage lavash_roll_breakfast af_egg_muffins pp_pancakes_banana af_syrniki granola_greek_yogurt rice_porridge pr_tuna_egg_toast"),
	},
	{
		Section: "calories", Slug: "lunch-500", Title: "Обед на 500 ккал", Target: 500,
		Description: "Супы и вторые блюда на обед. Выбирайте между голубцами с грибами, куриным супом с рисом, чахохбили и гречневой лапшой с тофу.",
		Tip:         "Если берёте обед с собой, посмотрите салат в банке и блюда с крупами. Супы удобнее разлить по порциям сразу после приготовления.",
		IDs:         strings.Fields("xm_cabbage_rolls_mushroom_rice pea_puree_soup vd_pumpkin_soup_shrimp chicken_rice_soup chakhokhbili chicken_noodle_soup ps_soba_tofu_edamame ln_stuffed_peppers_rice_mushroom ps_bulgur_chickpea_feta ps_jar_chicken_couscous"),
	},
	{
		Section: "calories", Slug: "dinner-400", Title: "Ужин на 400 ккал", Target: 400,
		Description: "Курица с рисом из цветной капусты, камбала с каперсами, форель в сливках и тёплый салат с лососем. Сравните время и состав порции.",
		Tip:         "Чтобы не готовить гарнир отдельно, попробуйте курицу с цветной капустой. Если остались овощи, посмотрите, какие из них подойдут для аджапсандала.",
		IDs:         strings.Fields("pp_cauliflower_rice_chicken flounder_pan_capers pork_tenderloin_mustard ps_thai_pork_salad ps_thai_crunch_chicken wd_warm_salmon_salad ajapsandali es_trout_baked_cream_dill"),
	},
	{
		Section: "method", Slug: "oven", Title: "Блюда в духовке", Equipment: "oven",
		Description: "Сырники, куриные наггетсы, скумбрия и картофель с розмарином. Сравните, сколько времени займёт каждое блюдо, включая подготовку продуктов.",
		Tip:         "Для ровной корочки разложите картофель в один слой. Если кусочки лежат друг на друге, между ними останется пар.",
		IDs:         strings.Fields("ms_syrniki_oven nuggets_oven kd_corn_dogs_oven potato_baked_rosemary mackerel_baked trout_baked_lemon pork_kebab_oven tg_mac_cheese_baked lavash_chicken_rolls_baked ln_pies_potato_mushroom_baked"),
	},
	{
		Section: "method", Slug: "pan", Title: "Блюда на сковороде", Equipment: "stove",
		Description: "Драники, оладьи, рубленые куриные котлеты и камбала. В этих рецептах не понадобится духовка.",
		Tip:         "Оставляйте место между оладьями и котлетами, чтобы их было удобно переворачивать. Для большой семьи заложите время на вторую партию.",
		IDs:         strings.Fields("chicken_pancakes_rubleny kefir_pancakes_apple potato_pancakes fish_cutlets cheese_pancakes_zucchini flounder_pan_capers mn_pork_chops_potato_pan ln_lentil_cutlets ge_chicken_tomato_cilantro_pan ln_pancakes_banana_oat_vegan"),
	},
	{
		Section: "method", Slug: "multicooker", Title: "Рецепты для мультиварки", Equipment: "multicooker",
		Description: "Молочная овсянка, пшённая каша с тыквой, плов с курицей и овощное рагу. Выберите блюдо для завтрака, обеда или ужина.",
		Tip:         "У разных моделей названия программ отличаются. До начала готовки посмотрите в шагах, нужно ли сначала обжарить продукты или можно сразу сложить их в чашу.",
		IDs:         strings.Fields("mc_plov_chicken mc_buckwheat_chicken mc_cabbage_sausages mc_kasha_pumpkin_millet mc_oatmeal_milk mc_veg_stew pork_stew_prunes_free chicken_multicooker_potato bulgur_pilaf_chicken"),
	},
	{
		Section: "method", Slug: "microwave", Title: "Что приготовить в микроволновке", Equipment: "microwave",
		Description: "Омлет в кружке, овсянка, творожное суфле и печёное яблоко с начинкой. Сравните быстрые завтраки и десерты.",
		Tip:         "Для каши возьмите миску с запасом по высоте. Для яблока подойдёт небольшая глубокая тарелка, в которой останется сок.",
		IDs:         strings.Fields("mw_mug_omelette mw_oatmeal cottage_souffle mw_baked_apple bowl_yogurt_baked_apple"),
	},
	{
		Section: "method", Slug: "steam", Title: "Блюда на пару", Equipment: "steamer",
		Description: "Куриные котлеты, рыба с овощами, брокколи с яйцом и хек с булгуром. В каждом рецепте указано время на всё блюдо.",
		Tip:         "Если готовите ещё и гарнир, загляните в первые шаги рецепта. Иногда крупу пора поставить на плиту до того, как вы наполните корзину пароварки.",
		IDs:         strings.Fields("st_chicken_cutlets st_fish_veg pp_hake_steamed_bulgur kotlety_gretchka_multicooker fish_rice_steamed st_broccoli_egg"),
	},
}

var budgetShelf = recipeShelf{
	Section: "budget", Title: "Недорогие блюда на каждый день",
	Description: "Сколько порций нужно и сколько готовы потратить? Сравните стоимость продуктов на всё блюдо.",
	Tip:         "Считаем стоимость продуктов по рецепту без обычных домашних запасов. Если покупаете целые упаковки, откройте «Сумму в магазине» на странице блюда.",
	IDs: strings.Fields(`ln_pancakes_banana_oat_vegan mw_oatmeal kasha_oat_apple buckwheat_egg_breakfast ln_millet_pumpkin_water pancakes_kefir mc_kasha_pumpkin_millet semolina_porridge kefir_pancakes_apple rice_porridge chocolate_oatmeal oatmeal_banana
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
