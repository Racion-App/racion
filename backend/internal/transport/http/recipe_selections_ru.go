package http

// Подтемы русских подборок. Рецепты перечислены в порядке показа.
// Время, цены, фотографии и пищевая ценность берутся из каталога.
var recipeSelections = []recipeSelection{
	{
		Parent: "new-year-table", Slug: "starters", Name: "Закуски на Новый год",
		Description: "Канапе с виноградом, тарталетки с рыбой и рулет из лаваша. Выберите закуски к новогоднему столу по времени сборки и цене порции.",
		Intro:       "Если гости будут подходить в разное время, поделите закуски на две партии. Первым подайте сыр и виноград, а тосты соберите, когда все сядут за стол.",
		Sections: []selectionSection{
			{
				Heading: "На шпажках и на общей тарелке",
				Note:    "Для канапе нарежьте сыр кубиками с плоским основанием. На сырной тарелке оставьте немного места для миски с мёдом.",
				IDs:     []string{"ny_canape_cheese_grapes", "ny_cheese_plate_honey_nuts", "salmon_canapes", "bd_tomatoes_cheese_garlic"},
			},
			{
				Heading: "С начинкой и на тостах",
				Note:    "Крем-сыр удобно отсадить из пакета со срезанным уголком. Для тарталеток с икрой заложите время на выпечку корзиночек.",
				IDs:     []string{"bd_tartlets_salmon", "ny_lavash_roll_crab_caviar", "ny_sprats_toast", "ny_tartlets_caviar"},
			},
		},
	},
	{
		Parent: "new-year-table", Slug: "salads", Name: "Салаты на Новый год",
		Description: "Что подать вместо оливье и с чем его сочетать. Пошаговые рецепты новогодних салатов с сельдью, курицей, креветками и мандаринами.",
		Intro:       "Если уже выбрали оливье, к нему подойдёт свёкла с сельдью и яблоком без майонеза. Для стола с рыбными закусками попробуйте салат с курицей и дольками мандарина.",
		Sections: []selectionSection{
			{
				Heading: "Когда до прихода гостей полчаса",
				Note:    "Успеете собрать один салат, если свёкла уже сварена. Для варианта с яблоком нарежьте его последним, чтобы кусочки сохранили цвет.",
				IDs:     []string{"ny_salad_herring_beet_light", "ny_salad_crab_apple", "ny_salad_cod_liver_egg", "ny_salad_shrimp_caviar"},
			},
			{
				Heading: "Классика и праздничные варианты",
				Note:    "Для большой компании удобно отварить овощи вместе, а потом разделить их между салатами. На сельдь под шубой отведите ещё время в холодильнике.",
				IDs:     []string{"olivier", "ny_salad_mandarin_chicken", "herring_fur_coat", "ny_salad_olivier_tongue"},
			},
		},
	},
	{
		Parent: "new-year-table", Slug: "hot", Name: "Горячие блюда на Новый год",
		Description: "Горячее для новогоднего стола с гарниром или без него. Сравните запечённую птицу, свинину, форель и судака по времени и стоимости порции.",
		Intro:       "Сначала решите, сколько времени духовка будет свободна. Пока в ней запекается мясо, на плите можно сделать пюре. Если на горячее осталось меньше часа, посмотрите рецепты форели и утиной грудки.",
		Sections: []selectionSection{
			{
				Heading: "Большое блюдо на весь стол",
				Note:    "Птицу и мясо удобно вынести на стол целиком. Для свинины с начинкой подготовьте широкую лопатку, чтобы переложить её на блюдо.",
				IDs:     []string{"ny_chicken_whole_oranges", "ny_pork_accordion_cheese", "ny_turkey_thigh_cranberry", "ny_pork_prunes_oven"},
			},
			{
				Heading: "Порции для каждого гостя",
				Note:    "Для судака с овощами дополнительный гарнир можно пропустить. Лимон к форели нарежьте тонкими дольками и подайте отдельно.",
				IDs:     []string{"trout_baked_lemon", "ny_duck_breast_cherry", "bd_salmon_baked_cream_spinach", "ny_pike_perch_baked_veg"},
			},
		},
	},
	{
		Topics: []string{"chicken", "chicken-breast"},
		Parent: "airfryer", Slug: "chicken", Name: "Курица в аэрогриле",
		Description: "Сколько времени займут куриные бёдра, крылышки или грудка в аэрогриле. В каждом рецепте есть шаги, температура и количество продуктов.",
		Intro:       "Для ужина с гарниром посмотрите крылья с картофелем. Если хотите хрустящую корочку, сравните наггетсы и кусочки филе в кукурузных хлопьях.",
		Sections: []selectionSection{
			{
				Heading: "Крылышки, бёдра и голени",
				Note:    "Проверьте, сколько кусочков поместится в корзине в один слой. Если готовите в два захода, прибавьте время на вторую партию.",
				IDs:     []string{"af_chicken_wings", "chicken_wings_airfryer", "af_chicken_thighs", "af_chicken_drumsticks_honey"},
			},
			{
				Heading: "Панировка, начинка и маринад",
				Note:    "Для наггетсов нарежьте курицу одинаковыми кусочками. Целую грудку удобнее оставить для рецепта с начинкой.",
				IDs:     []string{"af_chicken_nuggets_home", "af_chicken_breast_stuffed", "af_chicken_tandoori", "vr_cornflake_chicken"},
			},
		},
	},
	{
		Topics: []string{"salmon", "fish"},
		Parent: "airfryer", Slug: "fish", Name: "Рыба в аэрогриле",
		Description: "Рецепты лосося, форели, скумбрии и белой рыбы для аэрогриля. Выберите филе, целую рыбу или котлеты и посмотрите время приготовления.",
		Intro:       "Если к ужину нужен гарнир, в рецепте лосося с брокколи он уже учтён. Для рыбных котлет понадобится ещё и блендер.",
		Sections: []selectionSection{
			{
				Heading: "Лосось и форель",
				Note:    "Сравните три варианта лосося. В одном вкус даёт лимон с укропом, в другом филе покрывают медово-горчичной глазурью.",
				IDs:     []string{"af_salmon", "af_salmon_honey_mustard", "salmon_airfryer", "af_trout_herbs"},
			},
			{
				Heading: "Скумбрия, филе в панировке и котлеты",
				Note:    "Для целой скумбрии сначала проверьте, поместится ли рыба в корзину. Если места мало, удобнее готовить филе порциями.",
				IDs:     []string{"af_mackerel_lemon", "af_fish_fillet_crispy", "af_fish_cakes"},
			},
		},
	},
	{
		Topics: []string{"eggs", "oats"},
		Parent: "airfryer", Slug: "breakfast", Name: "Завтраки в аэрогриле",
		Description: "Что приготовить утром в аэрогриле из яиц, овсянки или творога. Сравните время для тостов, сырников, маффинов и запеканки.",
		Intro:       "Когда времени в обрез, начните с тоста. Для завтрака на несколько человек проверьте, сколько формочек для яиц войдёт в корзину за один раз.",
		Sections: []selectionSection{
			{
				Heading: "Тосты и яйца",
				Note:    "Для яичных маффинов подойдут небольшие жаропрочные формы. А в тосте с сыром бортиком для яйца служит сам хлеб.",
				IDs:     []string{"af_egg_cheese_toast", "vr_feta_eggs_airfryer", "af_egg_muffins", "af_cinnamon_toast"},
			},
			{
				Heading: "Творог и овсяные хлопья",
				Note:    "Сырники готовят поштучно, а запеканку можно разделить за столом. Гранолу удобно сделать заранее и добавлять к йогурту по утрам.",
				IDs:     []string{"af_syrniki", "af_baked_oatmeal_berries", "af_cottage_casserole", "af_granola"},
			},
		},
	},
	{
		Topics: []string{"potato", "zucchini", "broccoli"},
		Parent: "airfryer", Slug: "vegetables", Name: "Овощи и картошка в аэрогриле",
		Description: "Как приготовить в аэрогриле картофель дольками, кабачки в панировке, брокколи или сладкий перец. Рецепты гарниров с фото и ценами.",
		Intro:       "К рыбе подойдёт спаржа, а к курице можно запечь картофель с розмарином. Если у овощей разное время приготовления, начните с тех, которым нужно дольше.",
		Sections: []selectionSection{
			{
				Heading: "Картофель и корнеплоды",
				Note:    "Мелкий картофель удобно разделить пополам. Для батата фри нарежьте бруски примерно одной толщины.",
				IDs:     []string{"af_potato_wedges", "af_baby_potato_rosemary", "af_sweet_potato_fries", "af_carrot_honey"},
			},
			{
				Heading: "Овощи к основному блюду",
				Note:    "Сыр на брокколи и панировка на кабачках дают разную корочку. Если хочется смешать несколько овощей, откройте рецепт овощной смеси.",
				IDs:     []string{"af_zucchini_sticks", "af_broccoli_cheese", "af_asparagus_parmesan", "af_veg_mix"},
			},
		},
	},
	{
		Topics: []string{"cottage-cheese", "eggs"},
		Parent: "protein", Slug: "breakfast", Name: "Белковые завтраки",
		Description: "Завтраки с яйцами, творогом, тунцом и лососем. Сравните, сколько белка в порции, во сколько обойдутся продукты и что успеете приготовить до работы.",
		Intro:       "В рецептах разный размер порции. Сравните омлет и творожные панкейки по количеству белка под фотографией. Вес ингредиентов есть в самом рецепте.",
		Sections: []selectionSection{
			{
				Heading: "На сковороде и на тосте",
				Note:    "Для завтрака с собой удобно свернуть яичный ролл. Если едите дома, попробуйте скрэмбл с лососем или омлет с творогом.",
				IDs:     []string{"pr_omelette_cottage", "pr_scrambled_salmon", "pr_tuna_egg_toast", "pr_egg_white_wrap"},
			},
			{
				Heading: "С творогом или йогуртом",
				Note:    "Для быстрого завтрака смешайте йогурт с добавками уже в миске. Когда есть время на духовку, запеканку можно сразу сделать на несколько порций.",
				IDs:     []string{"pr_greek_yogurt_protein_bowl", "pr_cottage_pancakes_oat", "pr_cottage_casserole_no_sugar", "pp_cottage_berries_bran"},
			},
		},
	},
	{
		Topics: []string{"turkey", "shrimp"},
		Parent: "protein", Slug: "dinner", Name: "Белковые ужины",
		Description: "Что приготовить на ужин из курицы, индейки, рыбы или креветок. В карточках указаны белок, калории и примерная стоимость одной порции.",
		Intro:       "В рецептах индейки с гречкой и хека с булгуром гарнир уже входит в расчёт порции. Если крупа осталась с обеда, можно приготовить к ней треску или куриное филе.",
		Sections: []selectionSection{
			{
				Heading: "Курица и индейка",
				Note:    "Для быстрого ужина сравните полоски индейки и куриные отбивные. Тефтели из индейки готовятся дольше, зато в рецепте есть и соус, и гарнир.",
				IDs:     []string{"q_turkey_strips_pepper", "q_chicken_cutlets_cheese", "chicken_breast_creamy_spinach", "turkey_meatballs"},
			},
			{
				Heading: "Рыба и морепродукты",
				Note:    "Салат с креветками можно подать сразу в порционных мисках. Если хочется горячего, выберите треску в фольге, хека или котлеты из лосося.",
				IDs:     []string{"pp_shrimp_avocado_salad", "pp_cod_veg_foil", "pp_hake_steamed_bulgur", "pp_salmon_cakes"},
			},
		},
	},
	{
		Topics: []string{"cottage-cheese", "tuna"},
		Parent: "protein", Slug: "snacks", Name: "Белковые перекусы",
		Description: "Сладкие и несладкие перекусы из творога, яиц, курицы и тунца. Сравните содержание белка и калорий в одной порции по рецепту.",
		Intro:       "Для перекуса за рабочим столом удобны яичные маффины или рулет из лаваша. Если рядом есть блендер, посмотрите творожный коктейль.",
		Sections: []selectionSection{
			{
				Heading: "С творогом",
				Note:    "Творог можно соединить с ягодами и орехами или добавить к нему зелень и огурец. Для порционной закуски подойдёт начинка с тунцом.",
				IDs:     []string{"pr_snack_cottage_berries_nuts", "pr_snack_cottage_cucumber_dill", "pr_snack_protein_shake_cottage", "pr_snack_tuna_cottage_cups"},
			},
			{
				Heading: "С яйцами, курицей или креветками",
				Note:    "К яйцам попробуйте хумус вместо привычного соуса. Рулет с курицей удобно нарезать поперёк на небольшие кусочки.",
				IDs:     []string{"pr_snack_egg_muffins_ham", "pr_snack_chicken_roll_lavash", "pr_snack_boiled_eggs_hummus", "pr_snack_shrimp_avocado_cups"},
			},
		},
	},
	{
		Topics: []string{"lentils", "pumpkin", "beans"},
		Parent: "budget-week", Slug: "soups", Name: "Недорогие супы на каждый день",
		Description: "Сколько стоит порция борща, горохового или куриного супа. Сравните цены и выберите рецепт для большой кастрюли или быстрого обеда.",
		Intro:       "Сначала загляните в шкаф с крупами. Из красной чечевицы получится густой суп с томатной пастой. Горсть риса можно добавить в суп на курином бульоне.",
		Sections: []selectionSection{
			{
				Heading: "С фасолью, горохом и овощами",
				Note:    "Если хотите густой суп, попробуйте гороховый или тыквенный. Для борща с фасолью оставьте немного зелени на подачу.",
				IDs:     []string{"lentil_soup", "pea_puree_soup", "borscht_beans", "pumpkin_cream_soup"},
			},
			{
				Heading: "Супы с курицей и пельменями",
				Note:    "Для быстрого обеда можно взять из морозилки пельмени. А если есть время сварить бульон, попробуйте рассольник с перловкой и солёными огурцами.",
				IDs:     []string{"chicken_rice_soup", "chicken_noodle_soup", "dumplings_soup", "rassolnik"},
			},
		},
	},
	{
		Topics: []string{"cabbage", "rice"},
		Parent: "budget-week", Slug: "dinners", Name: "Недорогие ужины для семьи",
		Description: "Блюда из капусты, круп, картофеля и курицы. Сравните цену порции и посчитайте продукты на всю семью в списке покупок.",
		Intro:       "Когда дома есть картошка, можно натереть её на драники или запечь вместе с курицей. Чтобы собрать список на семью, добавьте блюда в стол и укажите число порций.",
		Sections: []selectionSection{
			{
				Heading: "На сковороде и в сотейнике",
				Note:    "Капуста пригодится и для котлет с курицей, и для тушения с сосисками. Уже сваренный рис можно использовать в рецепте с яйцом и овощами.",
				IDs:     []string{"potato_pancakes", "chicken_cabbage_cutlets", "cabbage_stew_sausage", "q_egg_fried_rice"},
			},
			{
				Heading: "Ужин с гарниром в одном блюде",
				Note:    "Для ленивых голубцов не придётся разбирать кочан на листья. Если готовите в большой форме в духовке, попробуйте курицу с картофелем.",
				IDs:     []string{"lazy_golubtsy", "macaroni_navy", "bulgur_pilaf_chicken", "chicken_baked_potato"},
			},
		},
	},
	{
		Topics: []string{"chicken", "potato"},
		Parent: "dinner-ideas", Slug: "chicken-potatoes", Name: "Что приготовить из курицы и картошки",
		Description: "Курица с картошкой в духовке, мультиварке, аэрогриле и на плите. Сравните рецепты для целой тушки, бёдер, крыльев и куриного фарша.",
		Intro:       "Целую курицу можно запечь с картошкой для большой компании. Если есть только несколько бёдер, удобнее разложить их по форме среди долек или потушить с овощами.",
		Sections: []selectionSection{
			{
				Heading: "В духовке",
				Note:    "Для румяной корочки на картофеле распределите дольки по противню. Для мягкой картошки под сыром выберите вариант с тонкими ломтиками.",
				IDs:     []string{"baked_chicken_potato", "potato_gratin_chicken", "chicken_whole_roast", "chicken_baked_potato"},
			},
			{
				Heading: "Без духовки",
				Note:    "В мультиварке готовьте курицу с картофелем вместе. Для котлет с пюре поставьте картошку вариться, пока формируете котлеты.",
				IDs:     []string{"chicken_multicooker_potato", "chicken_stew_veg", "chicken_wings_airfryer", "chicken_cutlets_mash"},
			},
		},
	},
	{
		Topics: []string{"mince"},
		Parent: "dinner-ideas", Slug: "mince", Name: "Что приготовить из фарша на ужин",
		Description: "Ужины из мясного и куриного фарша с рисом, макаронами и овощами. Выберите рецепт для плиты, духовки или аэрогриля.",
		Intro:       "Из одной упаковки фарша можно сделать начинку для овощей или соус для пасты. Если времени на лепку нет, посмотрите гречку с говяжьим фаршем.",
		Sections: []selectionSection{
			{
				Heading: "Когда некогда формировать котлеты",
				Note:    "Для макарон обжарьте фарш, разбивая крупные комочки лопаткой. Если в холодильнике есть листы для лазаньи, можно запечь фарш вместе с соусом.",
				IDs:     []string{"q_buckwheat_ground_beef", "macaroni_navy", "pasta_bolognese", "lasagna_home"},
			},
			{
				Heading: "С овощами и гарниром",
				Note:    "Небольшие перцы удобно фаршировать целиком. Кабачки можно разрезать вдоль и разложить начинку по половинкам.",
				IDs:     []string{"stuffed_peppers", "stuffed_zucchini", "chicken_cabbage_cutlets", "af_meatballs_tomato"},
			},
		},
	},
	{
		Topics: []string{"pasta", "tofu", "zucchini"},
		Parent: "quick20", Slug: "meatless", Name: "Ужин без мяса за 20 минут",
		Description: "Быстрые ужины без мяса и рыбы. Паста с томатами, тофу с лапшой, овощные оладьи и другие рецепты до 20 минут.",
		Intro:       "Для пасты сначала поставьте воду, а пока она закипает, нарежьте овощи. Если макарон нет, попробуйте тофу с рисовой лапшой или лаваш с сыром.",
		Sections: []selectionSection{
			{
				Heading: "Паста, лапша и рис",
				Note:    "Если рис уже сварен, обжарьте его с яйцом и овощами. В рецепте тофу рисовую лапшу можно приготовить, пока жарятся овощи.",
				IDs:     []string{"q_pasta_aglio_olio", "q_pasta_tomato_basil", "q_tofu_soy_veg", "q_egg_fried_rice"},
			},
			{
				Heading: "Из овощей, яиц и сыра",
				Note:    "Сочные кабачки после натирания отожмите, чтобы оладьи держали форму. Если не хотите возиться с тестом, заверните сыр с зеленью в лаваш.",
				IDs:     []string{"q_zucchini_fritters", "q_lavash_cheese_pan", "q_omelette_cheese_veg", "halloumi_grilled_salad"},
			},
		},
	},
	{
		Topics: []string{"chicken", "chicken-breast"},
		Parent: "quick20", Slug: "chicken", Name: "Ужин из курицы за 20 минут",
		Description: "Курица с грибами, лапшой и овощами, отбивные и роллы. Выберите быстрый ужин на сковороде и сравните, сколько стоит одна порция.",
		Intro:       "Курица с брокколи и рисом готовится в одной сковороде. Если крупу хочется заменить пастой, попробуйте грудку с шампиньонами. Макароны варятся прямо в сливочном соусе.",
		Sections: []selectionSection{
			{
				Heading: "С овощами и гарниром",
				Note:    "Для быстрой обжарки нарежьте филе тонкими полосками. Овощи для лапши лучше подготовить до того, как поставите сковороду на огонь.",
				IDs:     []string{"q_chicken_noodles_wok", "q_chicken_broccoli_soy", "q_chicken_mushroom_cream", "q_chicken_cutlets_cheese"},
			},
			{
				Heading: "В лепёшке или листьях салата",
				Note:    "В тортилье начинку удобно завернуть с двух концов. Если подаёте курицу в листьях салата, разложите начинку по ним перед едой.",
				IDs:     []string{"q_tortilla_wrap_chicken", "pp_chicken_lettuce_wraps", "quesadilla"},
			},
		},
	},
}
