package planner

// Дополняем проверенные метки ужинов странами и другими приёмами пищи.
// Сверка каталога от 17.12.2026 включает домашние адаптации. У группы
// home страна выделена лишь для части блюд. Не выводим кухню из префикса
// ID, например ge_bozbashi не отмечен как грузинское блюдо.
func reviewedCuisines(id string) dinnerMask {
	switch id {
	case "as_beef_broccoli_stirfry", "as_chicken_kung_pao", "as_congee_chicken",
		"as_egg_drop_soup", "as_mapo_tofu", "as_sweet_sour_pork", "kalmary_po_kitayski",
		"kurica_po_kitayski", "lapsha_s_ovoschami_po_kitayski", "perepelinye_yayca_po_kitayski",
		"zakusochnye_pirozhki_v_kitayskom_stile":
		return cuisineChina
	case "frikasse_iz_kuricy_s_gribami", "bd_potato_gratin_cream", "beef_tartare", "croissant_ham_cheese", "filet_mignon_gratin",
		"graten_rybnyy", "hw_pumpkin_gratin", "ps_nicoise", "ratatouille_rice",
		"ratatuy_po_domashnemu", "sc_onion_soup_bistro", "tg_potato_gratin_gruyere",
		"vd_creme_brulee", "vd_ratatouille_baked", "wd_croissant_salmon_cream",
		"wd_french_toast_berries", "wd_quiche_spinach_feta", "wd_strawberry_tart":
		return cuisineFrance
	case "german_potato_salad", "ok_flammkuchen", "ok_apple_pancakes_german", "ok_black_forest_cups",
		"ok_bratwurst_pan_onion", "ok_cheese_spaetzle", "ok_chicken_schnitzel_lemon",
		"ok_gingerbread_hearts", "ok_kartoffelsalat_vinegar", "ok_leberkase_home",
		"ok_lentil_soup_sausages", "ok_liver_dumplings_soup", "ok_meatballs_caper_sauce",
		"ok_obatzda", "ok_pork_knuckle_beer", "ok_pork_roast_gravy", "ok_potato_dumplings",
		"ok_potato_pancakes_applesauce", "ok_pretzel_bites_cheese_dip", "ok_pretzels_home",
		"ok_quark_cake", "ok_sauerbraten_quick", "ok_sauerkraut_bacon", "ok_schnitzel_pork",
		"sausages_sauerkraut", "xm_stollen":
		return cuisineGermany
	// В chicken_pita_greek курицу, огурец и помидор подают в лаваше
	// с чесночно-лимонным йогуртом. Адаптация, у других роллов состав иной.
	case "chicken_pita_greek", "bowl_chicken_greek", "bowl_pork_gyros", "grecheskiy_orehovyy_pirog", "greek_salad",
		"ps_greek_cottage_salad":
		return cuisineGreece
	case "af_chicken_tandoori", "as_chicken_curry_coconut", "as_coconut_lentil_curry",
		"chicken_curry_chickpea", "chicken_rice_curry", "kasha_masala", "ln_chickpea_curry_spinach", "mung_dal",
		"pp_veg_curry_chickpea":
		return cuisineIndia
	case "bd_bruschetta_tomato", "bd_caprese_platter", "bd_panna_cotta_berries", "bd_tiramisu",
		"brusketty_tapasiki", "carbonara_pancetta", "hw_pumpkin_pasta_bacon", "hw_pumpkin_risotto",
		"kapreze_po_domashnemu", "lasagna_classic", "lasagna_home", "limonnye_spagetti",
		"ln_pasta_tomato_olives_capers", "ms_bliny_lasagna_meat",
		"nokki_iz_shpinata_s_tomatnym_sousom_i_sy", "panna_kotta_pochti_pina_kolada",
		"pasta_bolognese", "pasta_pesto_chicken", "pasta_pesto_free", "pasta_s_bekonom",
		"pasta_tuna_tomato", "postnoe_rizotto_s_poreem_i_shpinatom", "pz_calzone_ham_cheese",
		"pz_diavola_spicy", "pz_focaccia_rosemary_base", "pz_four_cheese", "pz_margherita_pan",
		"pz_mushroom_cream", "pz_potato_rosemary", "pz_prosciutto_rucola", "pz_quattro_stagioni",
		"pz_tuna_red_onion", "pz_veggie_grill", "pz_white_ricotta_spinach", "q_pasta_aglio_olio",
		"q_pasta_tomato_basil", "q_shrimp_garlic_pasta_cream", "risotto_scallops",
		"rizotto_s_pomidorami_rukkoloy_i_pesto", "siciliyskiy_apelsinovyy_salat_s_lukom",
		"spagetti_al_la_karbonara", "truffle_mushroom_pasta", "vd_bruschetta_shrimp_avocado",
		"vd_caprese_skewers", "vd_pasta_salmon_cream", "vd_risotto_mushrooms", "wd_shrimp_risotto",
		"zucchini_lasagna":
		return cuisineItaly
	case "hw_pumpkin_pizza", "pizza_home":
		return cuisineItaly | dinnerFastFood
	case "as_beef_teriyaki_udon", "as_chicken_katsu", "as_chicken_teriyaki_skewers",
		"as_gyoza_pan", "as_miso_salmon", "as_okonomiyaki", "as_onigiri_tuna", "as_ramen_chicken_egg",
		"as_salmon_teriyaki_rice", "bowl_chicken_teriyaki", "bowl_pork_teriyaki",
		"bowl_shrimp_teriyaki", "chicken_teriyaki", "edamame_salted",
		"grechnevaya_lapsha_s_omletom_i_zelenym_l", "ps_soba_tofu_edamame", "ramen_light",
		"salat_sushi", "sc_ramen_tonkotsu_quick", "udon_beef_teriyaki", "vr_ramen_pack_upgrade":
		return cuisineJapan
	case "as_bibimbap", "as_japchae", "as_kimchi_jjigae", "as_korean_chicken_spicy",
		"bowl_beef_bulgogi", "bowl_chicken_kimchi", "bowl_kimchi_tofu", "kimchi_fried_rice":
		return cuisineKorea
	case "bowl_beef_burrito", "bowl_chicken_burrito", "bowl_mexican_beans", "burrito_beef",
		"kesadilya_vegetarianskaya", "quesadilla", "tacos_chicken":
		return cuisineMexico
	case "hw_ghost_quesadilla", "hw_pumpkin_bean_quesadilla", "kd_quesadilla_kids",
		"mn_nachos_beef", "nachos_cheese":
		return cuisineMexico | dinnerFastFood
	case "beef_stroganoff", "befstroganov_iz_govyadiny_nezhneyshiy", "ln_vinegret_lean", "olivier",
		"olivier_pp", "pelmeni_pod_brynzovo_chesnochnym_odeyalo",
		"pelmeni_pod_syrom_palochka_vyruchalochka", "pelmeni_v_gorshochkah_s_tomatnoy_pastoy",
		"pelmeni_v_souse_tomatnye", "pelmeni_zapechennye", "q_buckwheat_ground_beef", "vinegret":
		return cuisineRussia
	case "as_pad_thai_chicken", "as_shrimp_coconut_curry", "as_thai_basil_chicken",
		"as_thai_green_curry_chicken", "as_tom_yum_shrimp", "ps_thai_pork_salad":
		return cuisineThailand
	case "af_beef_burger_patties", "af_chicken_nuggets_home", "burger_home", "club_sandwich",
		"hw_chili_con_carne", "hw_pumpkin_mac_cheese", "kd_pasta_cheese_bake",
		"kurinye_krylya_baffalo", "morkovnye_pankeyki", "pankeyki_s_dvoynoy_nachinkoy", "pp_nuggets",
		"pp_pancakes_banana", "pr_cottage_pancakes_oat", "ps_chopped_italian_ham", "pz_bbq_chicken",
		"pz_pepperoni_thin", "pz_stromboli_roll", "sc_crab_burger_sticks", "sc_hotdog_ny",
		"sc_ny_cheesecake", "sc_pancake_stack_maple", "sc_philly_cheesesteak",
		"sc_spaghetti_meatballs", "tg_mac_cheese_baked", "tg_pumpkin_pancakes_breakfast",
		"vd_heart_pancakes", "vr_smash_burger_tacos", "wd_eggs_benedict", "wd_pasta_primavera",
		"wings_buffalo":
		return cuisineUSA
	case "hot_dog_chevapchik", "kd_corn_dogs_oven", "kd_mini_burgers", "mn_meat_pizza",
		"nuggets_oven", "sc_bagel_salmon_cream", "tg_turkey_leftover_sandwich":
		return cuisineUSA | dinnerFastFood
	case "as_spring_rolls_fresh", "as_vietnamese_pho_beef", "beef_rice_bowl",
		"chicken_noodles_asian", "ln_noodles_veg_mushrooms_soy",
		"ln_plov_chickpea_mushroom", "mc_plov_chicken", "pilaf_bulgur_turkey", "pilaf_lamb", "plov",
		"q_egg_fried_rice", "q_tofu_soy_veg", "soba_beef":
		return dinnerAsia
	case "angliyskaya_zapekanka_s_yablokom_i_izyum", "borscht", "borscht_beans",
		"draniki_keksy_k_sytnomu_zavtraku", "draniki_tykvennye",
		"finskiy_pirog_s_chernikoy_ili_golubikoy", "gazpacho", "hw_pumpkin_potato_pancakes",
		"mn_borscht_pampushki", "mn_draniki_bacon", "ok_apple_strudel", "ok_beer_goulash",
		"ok_kaiserschmarrn", "salmon_soup_cream", "tvorozhnye_knedli_v_vishnevom_souse",
		"xm_borscht_mushrooms_lean":
		return dinnerEurope
	case "af_sweet_potato_fries", "fries_oven", "hw_mummy_mini_pizzas", "kd_mini_pizzas_buns",
		"kd_pizza_rolls", "mn_roast_beef_sandwich", "mn_shawarma_big", "ok_beer_batter_onion_rings",
		"pp_cottage_pizza", "pz_bites_muffin_tin", "pz_breakfast_egg", "pz_dessert_choco_fruit",
		"sc_seaweed_fries", "sendvich_s_ryboy", "tuna_sandwich":
		return dinnerFastFood
	case "adzharskie_hachapuri", "chakhokhbili", "chashushuli", "ge_badrijani_nigvzit",
		"ge_chakapuli", "ge_chanakhi", "ge_chikhirtma", "ge_churchkhela_home", "ge_chvishtari",
		"ge_gebzhalia", "ge_gomi", "ge_gozinaki", "ge_kada", "ge_khachapuri_megruli",
		"ge_khachapuri_penovani", "ge_kharcho_pork", "ge_kubdari", "ge_lobio_tkemali", "ge_mchadi",
		"ge_mtsvadi_pork", "ge_nadugi_mint", "ge_ostri", "ge_pelamushi", "ge_pkhali_beans",
		"ge_pkhali_beet", "ge_shechamandi", "ge_tolma", "harcho_po_domashnemu", "khachapuri_imeruli",
		"khachapuri_lazy", "kharcho", "lobiani", "lobio", "pkhali_spinach", "satsebeli", "satsivi":
		return dinnerGeorgia
	case "af_cottage_casserole", "af_syrniki", "ananasovye_syrniki", "beef_goulash",
		"beet_soup_cold", "bowl_buckwheat_porridge_berries", "buckwheat_chicken",
		"corn_porridge_free", "cottage_casserole", "es_cottage_casserole_raisins_easter",
		"francuzskie_syrniki_s_bananom", "grechnevaya_kasha_osenniy_dar",
		"kartofelno_tykvennye_zrazy_s_gribami", "kefir_pancakes_apple", "korean_carrot",
		"lazy_golubtsy", "ln_cabbage_rolls_lazy_lean", "ln_korean_carrot_home",
		"ln_millet_pumpkin_water", "mannaya_kasha_s_bananom", "mannaya_kasha_v_gorshochke",
		"mc_kasha_pumpkin_millet", "meat_french", "millet_pumpkin", "mn_goulash_mash",
		"ms_bliny_cottage_pancakes_lazy", "ms_oladi_apple_kefir_thick", "ms_syrniki_oven",
		"pancakes_kefir", "potato_zrazy", "pr_cottage_casserole_no_sugar", "rice_porridge",
		"rt_semolina_jam", "semolina_porridge", "shokoladnye_oladushki", "solyanka_light",
		"sup_s_frikadelkami_a_lya_rodnya", "syrniki", "syrniki_iz_tvorozhnogo_syra_s_bananom",
		"syrniki_pyshki_s_mankoy_i_apelsinovym_so", "syrnye_syrniki", "tvorozhnaya_zapekanka_h_2",
		"tvorozhnaya_zapekanka_s_abrikosami", "tvorozhnaya_zapekanka_s_izyumom",
		"tvorozhnaya_zapekanka_s_yablokom_i_yagod", "tvorozhnaya_zapekanka_so_slivochnym_syro",
		"xm_cabbage_rolls_mushroom_rice", "xm_mushroom_julienne_cocotte", "xm_vareniki_cabbage",
		"xm_vareniki_potato_mushroom", "zapekanka_kak_u_babushki":
		return dinnerHome
	case "bliny_classic", "buckwheat_merchant", "dumplings_lunch", "fish_soup", "liver_stroganoff",
		"ln_rassolnik_pearl_barley_lean", "ln_shchi_mushroom_sauerkraut", "macaroni_navy",
		"mn_pelmeni_home", "mn_solyanka", "ms_bliny_yeast", "ms_fish_soup_salmon_head_free",
		"ny_salad_olivier_tongue", "okroshka", "olive_s_semgoy_i_krasnoy_ikroy",
		"pp_kefir_okroshka_chicken", "rassolnik", "rt_okroshka_kefir", "salat_obnovlennyy_olive",
		"shchi", "solyanka", "uha_vkusnaya", "vinegret_iz_morskoy_kapusty_i_kalmarov",
		"vinegret_po_osobomu", "vinegret_s_fasolyu":
		return dinnerHome | cuisineRussia
	case "mn_belyashi", "mn_chebureki":
		return dinnerHome | dinnerFastFood
	}
	return 0
}
