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
	{
		Parent: "kids-1-3", Slug: "porridge", Name: "Каши для детей на молоке и на воде",
		Description: "Овсянка с бананом, рисовая каша с грушей и ещё шесть детских каш. У каждого рецепта есть фото, время приготовления и состав порции.",
		Intro:       "Из одной тыквы можно сварить две разные каши. С кукурузной крупой получится молочная, с пшеном — на воде. Овсянка с бананом будет готова всего за десять минут.",
		Topics:      []string{"rice"},
		Sections: []selectionSection{
			{
				Heading: "На молоке",
				Note:    "К рису добавьте яблоко, к кукурузной крупе — тыкву. Для гречки хватит молока и кусочка сливочного масла.",
				IDs:     []string{"kid_oat_porridge", "kid_rice_porridge", "kid_buckwheat_porridge", "kid_corn_porridge_pumpkin"},
			},
			{
				Heading: "На воде",
				Note:    "Если дома есть груша, берите круглозёрный рис. Персик подойдёт к кукурузной каше, а яблоко и корица — к киноа.",
				IDs:     []string{"kid_df_rice_pear", "kid_df_corn_peach", "kid_df_quinoa_apple", "kid_df_millet_pumpkin"},
			},
		},
	},
	{
		Parent: "kids-1-3", Slug: "soups", Name: "Супы для детей на обед",
		Description: "Восемь детских супов от куриного с вермишелью до тыквенного с рисом. Сравните время готовки и цену порции, откройте пошаговый рецепт с фото.",
		Intro:       "Что положить в куриный суп вместо вермишели? Попробуйте гречку, рис или домашние клёцки. Если хочется сменить и саму основу, ниже есть супы с кабачком, тыквой и треской.",
		Topics:      []string{"chicken"},
		Sections: []selectionSection{
			{
				Heading: "Куриный суп с разными добавками",
				Note:    "Суп с вермишелью будет готов за 35 минут. Суп с клёцками займёт на десять минут больше. Для теста понадобятся яйцо, мука и молоко.",
				IDs:     []string{"kid_chicken_soup_noodle", "kid_buckwheat_soup_chicken", "kid_chicken_soup_kletski", "kid_df_chicken_rice_soup"},
			},
			{
				Heading: "Борщ, супы-пюре и рыбный суп",
				Note:    "Для супа-пюре выбирайте кабачок или тыкву с рисом. Если хочется оставить овощи кусочками, посмотрите борщ без зажарки и рыбный суп с картошкой.",
				IDs:     []string{"kid_veg_puree_soup", "kid_pumpkin_soup_rice", "kid_borscht_light", "kid_df_cod_potato_soup"},
			},
		},
	},
	{
		Parent: "kids-1-3", Slug: "cottage-cheese", Name: "Что приготовить ребёнку из творога",
		Description: "Детские сырники в духовке, ленивые вареники, суфле на пару и творог с фруктами. Восемь рецептов с фото для завтрака и полдника.",
		Intro:       "Когда до полдника пять минут, разомните банан с творогом. Если времени больше, из этих же продуктов можно сделать овсяноблин или приготовить суфле на пару.",
		Topics:      []string{"cottage-cheese"},
		Sections: []selectionSection{
			{
				Heading: "До 25 минут",
				Note:    "Творог с бананом или грушей можно подать сразу. Для тёплого завтрака выберите ленивые вареники или овсяноблин с начинкой.",
				IDs:     []string{"kid_cottage_banana", "kid_snack_cottage_pear", "kid_lazy_vareniki", "kid_oat_pancake_cottage"},
			},
			{
				Heading: "В духовке и на пару",
				Note:    "Сырники можно испечь с морковью или без неё. Если не хочется лепить каждый сырник отдельно, выберите творожную запеканку.",
				IDs:     []string{"kid_syrniki_oven", "kid_syrniki_carrot", "kid_curd_souffle_steam", "kid_cottage_casserole"},
			},
		},
	},
	{
		Parent: "budget-week", Slug: "breakfasts", Name: "Недорогие завтраки на каждый день",
		Description: "Гречка с молоком, овсянка с яблоком, яичница и оладьи на кефире. Сравните стоимость продуктов на одну и четыре порции и составьте список покупок.",
		Intro:       "Хлопья, яйца и кефир дают несколько вариантов завтрака на неделю. Сравните, во сколько обойдётся порция каши и сколько уйдёт на оладьи для всей семьи.",
		Topics:      []string{"eggs", "apples"},
		Sections: []selectionSection{
			{
				Heading: "Каши",
				Note:    "Манная каша варится быстрее остальных. Овсянку с яблоком можно приготовить на воде, а для рисовой каши и гречки понадобится молоко.",
				IDs:     []string{"semolina_porridge", "kasha_oat_apple", "buckwheat_milk", "rice_porridge"},
			},
			{
				Heading: "Яйца и оладьи",
				Note:    "За 10–12 минут можно сделать яичницу или бутерброд с зелёным луком. На оладьи уйдёт около 20 минут, с яблоком или без него.",
				IDs:     []string{"scrambled_tomato", "egg_sandwich", "pancakes_kefir", "kefir_pancakes_apple"},
			},
		},
	},
	{
		Parent: "budget-week", Slug: "baking", Name: "Недорогая выпечка к чаю",
		Description: "Овсяное печенье с изюмом, тыквенные маффины и два варианта шарлотки. В каждом рецепте есть фото, время готовки и стоимость ингредиентов на порцию.",
		Intro:       "Если в шкафу остались овсяные хлопья, можно испечь печенье с изюмом, бананом или шоколадной крошкой. Для большого пирога пригодятся несколько яблок.",
		Topics:      []string{"apples"},
		Sections: []selectionSection{
			{
				Heading: "Печенье и маффины",
				Note:    "Быстрее всего получится овсяное печенье с изюмом. Для маффинов с корицей понадобится тыква и форма с небольшими ячейками.",
				IDs:     []string{"ln_oat_cookies_lean", "banana_oat_cookies", "kd_oat_cookies_choco_chips", "pumpkin_muffins"},
			},
			{
				Heading: "Шарлотки и кексы",
				Note:    "Шарлотка с корицей займёт 45 минут, с карамельными яблоками — час. Для кекса можно взять тыкву с клюквой или мёд с пряностями.",
				IDs:     []string{"ln_apple_charlotte_lean", "mn_apple_pie_charlotte_caramel", "sc_honey_spice_cakes", "tg_pumpkin_bread_cranberry"},
			},
		},
	},
	{
		Parent: "dinner-ideas", Slug: "chicken-rice", Name: "Что приготовить из курицы и риса",
		Description: "Курица с рисом на ужин за 20 минут, два способа приготовить плов, карри и терияки. Восемь пошаговых рецептов с фото и ценами за порцию.",
		Intro:       "Если есть куриное бедро и пачка риса, можно успеть приготовить ужин за 20 минут или поставить плов в мультиварке. Из грудки получится карри или кацу с хрустящей корочкой.",
		Topics:      []string{"chicken", "rice"},
		Sections: []selectionSection{
			{
				Heading: "С соусом за 20–35 минут",
				Note:    "Для быстрого ужина возьмите брокколи и соевый соус. Если готовите терияки, выберите вариант с кунжутом и зелёным луком или боул с овощами.",
				IDs:     []string{"q_chicken_broccoli_soy", "chicken_teriyaki", "bowl_chicken_teriyaki", "chicken_rice_curry"},
			},
			{
				Heading: "Плов, голени и кацу",
				Note:    "Для плова есть рецепты на плите и в мультиварке. Голени запекаются в духовке, а для кацу куриную грудку обваливают в панировочных сухарях.",
				IDs:     []string{"plov", "mc_plov_chicken", "chicken_drumsticks_rice", "as_chicken_katsu"},
			},
		},
	},
	{
		Parent: "dinner-ideas", Slug: "potatoes-mushrooms", Name: "Что приготовить из картошки и грибов",
		Description: "Картошка с грибами в духовке и на плите, грибная подлива к котлетам, вареники и пирожки. Сравните восемь рецептов по времени и цене порции.",
		Intro:       "Из картошки и грибов можно сварить суп, потушить их с укропом или запечь со сливками. Если готовы замесить тесто, выберите вареники или пирожки.",
		Topics:      []string{"potato", "mushrooms"},
		Sections: []selectionSection{
			{
				Heading: "Картошка с грибами на гарнир",
				Note:    "Потушите картошку с укропом, запеките с чесноком или залейте сливками. Если любите картофельные котлеты, оставьте грибы для подливы.",
				IDs:     []string{"ln_potatoes_stewed_mushrooms", "xm_baked_potatoes_mushroom_cream", "ny_potatoes_mushrooms_cream_bake", "ln_potato_cutlets_mushroom_gravy"},
			},
			{
				Heading: "Суп, жаркое и домашнее тесто",
				Note:    "Для супа понадобится перловка, а для жаркого в горшочках — говядина. На вареники или пирожки уйдёт около полутора часов.",
				IDs:     []string{"mushroom_soup", "bd_roast_pots", "xm_vareniki_potato_mushroom", "ln_pies_potato_mushroom_baked"},
			},
		},
	},
	{
		Parent: "breakfast-ideas", Slug: "lavash-cheese", Name: "Лаваш с сыром на завтрак и перекус",
		Description: "Восемь начинок для тонкого лаваша с сыром. Ролл с яйцом, рулет с лососем, ленивые хачапури и рулетики с курицей в духовке. Фото, время и цена порции.",
		Intro:       "Что завернуть в лаваш, зависит от того, какой сыр остался в холодильнике. Творожный легко намазать на лист, а сулугуни хорошо плавится на сковороде.",
		Topics:      []string{"lavash", "cheese"},
		Sections: []selectionSection{
			{
				Heading: "С творожным сыром",
				Note:    "Самый быстрый вариант займёт пять минут. Для него нужны лаваш, творожный сыр, огурец и укроп. Если готовите закуску на несколько человек, попробуйте рулет с лососем.",
				IDs:     []string{"snack_lavash_cheese", "crab_lavash_roll", "bd_lavash_roll_salmon", "lavash_cheese_rolls"},
			},
			{
				Heading: "С сулугуни и твёрдым сыром",
				Note:    "К сулугуни можно добавить укроп и творог для ленивых хачапури. Твёрдый сыр пригодится для ролла с яйцом или горячих рулетиков с курицей.",
				IDs:     []string{"lavash_roll_breakfast", "q_lavash_cheese_pan", "khachapuri_lazy", "lavash_chicken_rolls_baked"},
			},
		},
	},
	{
		Parent: "breakfast-ideas", Slug: "eggs-tomatoes", Name: "Яйца с помидорами на завтрак",
		Description: "Яичница с помидорами, омлет с овощами, шакшука с нутом, тосты и роллы. Семь завтраков из яиц и томатов за 10–25 минут с фото и ценами.",
		Intro:       "На обычную яичницу с помидорами хватит десяти минут. За четверть часа можно сделать тост в аэрогриле, а за 25 минут — шакшуку с фетой и нутом.",
		Topics:      []string{"eggs", "tomatoes"},
		Sections: []selectionSection{
			{
				Heading: "Яичница, омлет и шакшука",
				Note:    "В яичнице помидоры остаются дольками, а в шакшуке превращаются в густой соус с паприкой и зирой. В омлет со шпинатом идут два белка и одно целое яйцо.",
				IDs:     []string{"scrambled_tomato", "omelette_protein_veg", "pr_shakshuka_feta"},
			},
			{
				Heading: "Тост, ролл, боул и фета",
				Note:    "Если завтрак нужно взять с собой, заверните яйцо, сыр и помидор в лаваш. Дома можно запечь яйцо с фетой или собрать боул с авокадо.",
				IDs:     []string{"lavash_roll_breakfast", "af_egg_cheese_toast", "vr_feta_eggs_airfryer", "bowl_egg_avocado_breakfast"},
			},
		},
	},
	{
		Parent: "desserts", Slug: "cottage-cheese-fruit", Name: "Что приготовить из творога с бананом или яблоком",
		Description: "Творожное суфле с бананом, яблоки с начинкой и запеканка. Восемь рецептов из творога с фруктами для микроволновки, духовки и без выпечки.",
		Intro:       "Для быстрого десерта смешайте творог с бананом и какао. Если дома есть яблоки, можно выбрать, что будет начинкой — творог в печёном яблоке или тёртое яблоко в запеканке.",
		Topics:      []string{"cottage-cheese", "apples", "bananas"},
		Sections: []selectionSection{
			{
				Heading: "С бананом",
				Note:    "Разомните спелый банан вилкой. Для шоколадного десерта понадобится какао, для суфле в микроволновке — яйцо и немного манки.",
				IDs:     []string{"snack_banana_cottage", "cocoa_cottage_dessert", "cottage_souffle", "cottage_pancakes_oat"},
			},
			{
				Heading: "С яблоком",
				Note:    "Творог с яблоком и корицей можно подать через пять минут. Запечь яблоки с начинкой можно за восемь минут в микроволновке или за полчаса в духовке.",
				IDs:     []string{"cottage_bowl", "mw_baked_apple", "baked_apples_cottage", "pr_cottage_casserole_no_sugar"},
			},
		},
	},
}
