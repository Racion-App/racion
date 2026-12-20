package http

import "slices"

// Продукт из «Что приготовить», приём из энциклопедии и блюдо, где он пригодится.
// В рецептах шефа состав записан свободным текстом. Иллюстрации продуктов
// не заменяют его и не подходят для автоматического подбора по ингредиенту.
var cookingPairs = []struct{ topic, guide, dish string }{
	{"chicken", "sesame", "kryl-ya-na-ananasovykh-kol-tsakh-v-aerogrile"},
	{"chicken", "potato", "kurinye-nozhki-iz-kartofel-nogo-pyure-v-kukuruznoy-panirovke"},
	{"chicken", "baking-powder", "kurinoe-bedro-v-klyare-s-dvumya-sousami-chili"},
	{"chicken-breast", "sauce-pesto", "kurinye-ruletiki-na-shampurakh-s-pesto-i-bekonom"},
	{"chicken-breast", "garlic", "kurinye-poloski-v-bekone-s-chesnochno-soevym-marinadom"},
	{"mince", "peppers-sweet", "burger-neryakha-dzho-s-rassypchatym-farshem-i-sladkim-pertsem"},
	{"mince", "chili", "nachos-s-farshem-kukuruzoy-i-dvumya-sousami"},
	{"mince", "soup-cheese", "syrnyy-sup-s-farshem-solenymi-ogurtsami-i-bekonom"},
	{"potato", "oven-potato", "kartofel-fri-v-dukhovke-s-olivkovym-maslom"},
	{"potato", "potato-type", "kartofel-na-shampurakh-s-grudinkoy-i-chesnochnym-maslom"},
	{"potato", "soup-potato", "toskanskiy-kartofel-nyy-sup-s-farshem-i-slivkami"},
	{"zucchini", "veg-grill", "shashlychki-iz-syra-baklazhana-i-kabachka-s-cherri"},
	{"zucchini", "zucchini-type", "kurinoe-ragu-s-kabachkami-v-souse-iz-smetany-i-plavlenogo-syra"},
	{"cottage-cheese", "waffle-curd", "vanil-nye-vafli-s-tvorogom-i-slivochnym-maslom"},
	{"cottage-cheese", "lazy-dumplings", "lenivye-vareniki-iz-tvoroga-so-sladkoy-smetanoy"},
	{"pumpkin", "pumpkin-type", "tykvennye-dol-ki-s-medom-koritsey-i-orekhami"},
	{"apples", "apple-type", "gus-s-zelenymi-yablokami-na-kartoshke-s-okhotnich-imi-kolbaskami"},
	{"eggplant", "eggplant", "baklazhannye-ruletiki-s-pomidorom-i-syrno-chesnochnym-sousom"},
	{"eggplant", "eggplant-type", "brusketty-s-pechenymi-baklazhanami-pertsem-i-brynzoy"},
	{"eggplant", "eggplant", "salat-iz-khrustyashchikh-baklazhanov-s-pomidorom-i-kunzhutom"},
	{"bananas", "fritters-banana", "olad-i-na-kefire-s-bananovym-pyure-i-kusochkami-shokolada"},
	{"bananas", "banana-type", "mini-pankeyki-s-bananovymi-kruzhochkami"},
	{"avocado", "rice-sushi", "rolly-s-avokado-pod-zapechennoy-syrnoy-shapochkoy"},
	{"avocado", "avocado-type", "brusketta-s-yaichno-avokadovoy-namazkoy-i-pechenym-pertsem"},
	{"cabbage", "dough-free", "pirog-s-tushenoy-kapustoy-i-farshem-na-smetane-i-mayoneze"},
	{"cabbage", "cabbage-young", "khrustyashchie-spring-rolly-s-myasom-kapustoy-i-imbirem"},
	{"cabbage", "cabbage", "kapustnaya-solyanka-s-kurinymi-okorochkami-i-tomatnoy-pastoy"},
	{"cauliflower", "cauli-choice", "pasta-s-tsvetnoy-kapustoy-bekonom-i-kedrovymi-oreshkami"},
	{"broccoli", "broccoli", "olad-i-iz-brokkoli-s-tertym-syrom-i-chesnokom"},
	{"broccoli", "steamer", "treska-na-paru-s-brokkoli-i-bryussel-skoy-kapustoy-pod-sladkim-chili"},
	{"mushrooms", "mushroom-type", "chiabatta-s-shampin-onami-bekonom-i-yaytsami-pashot"},
	{"mushrooms", "salad-layer", "salat-gribnaya-polyanka-s-okorochkami-i-ukropom"},
	{"mushrooms", "mushroom-caps", "shampin-ony-s-suluguni-pod-shapkoy-iz-farsha"},
	{"pork", "sesame", "tonkie-lomtiki-svininy-v-gorchichno-kunzhutnom-marinade"},
	{"beef", "cut-onion", "burger-s-kotletoy-iz-mramornoy-govyadiny-i-krasnym-lukom"},
	{"beef", "reduce", "gulyash-iz-govyadiny-s-lukovo-tomatnoy-podlivoy"},
	{"turkey", "airfryer-veg", "shariki-iz-indeyki-s-motsarelloy-i-ovoshchami-v-aerogrile"},
	{"turkey", "mustard-grain", "shashlyk-iz-bedra-indeyki-s-gorchitsey-i-khmeli-suneli"},
	{"fish", "vinegar-rice", "khrustyashchie-rolly-s-dvumya-nachinkami-iz-moreproduktov"},
	{"fish", "cod", "treska-ili-piksha-s-olivkami-i-kapersami-v-mul-tivarke"},
	{"salmon", "rice-sushi", "rolly-risom-naruzhu-s-krasnoy-ryboy-i-tvorozhnym-syrom"},
	{"shrimp", "hard-cheese", "ostraya-lapsha-s-krevetkami-i-kukuruzno-syrnym-sousom"},
	{"shrimp", "portion-pasta", "spagetti-s-krevetkami-v-slivochnom-pesto"},
	{"squid", "cream-choice", "zhyul-en-iz-kal-mara-i-krevetok-s-tim-yanom"},
	{"tuna", "chili", "podrumyanennye-rolly-iz-tortil-i-s-tuntsom-i-shrirachey"},
	{"tuna", "sandwich-tuna", "sendvich-s-tuntsom-varenymi-yaytsami-i-salatnymi-list-yami"},
	{"eggs", "sandwich-hot", "zapechennye-tosty-s-yaytsom-v-okoshke-i-vetchinoy"},
	{"rice", "grain-rice", "samarkandskiy-plov-s-baraninoy-i-risom-basmati"},
	{"rice", "rice-balls", "risovye-shariki-s-tuntsom-avokado-i-kunzhutom"},
	{"rice", "fried-rice", "zharenyy-ris-s-krevetkami-v-polovinkakh-ananasa"},
	{"pasta", "pasta-type", "krupnye-rakushki-s-farshem-v-tomatno-slivochnoy-zalivke"},
	{"pasta", "pasta-cheese", "zapechennye-makarony-v-molochnom-souse-s-chedderom-i-motsarelloy"},
	{"pasta", "lasagna", "lazan-ya-s-govyazh-im-ragu-na-krasnom-vine-i-beshamelem"},
	{"lavash", "sauce-mushroom", "treugol-niki-iz-lavasha-s-gribami-v-slivkakh"},
	{"lavash", "lavash-pie", "pirog-iz-polosok-lavasha-s-vetchinoy-na-skovorode"},
	{"cheese", "yeast", "bol-shaya-lodochka-khachapuri-s-suluguni-v-bortikakh"},
	{"cheese", "dough-cheese", "khachapuri-iz-kefirnogo-testa-na-skovorode"},
	{"cheese", "yeast", "korn-dogi-s-sosiskami-i-syrom-na-drozhzhevom-teste"},
	{"kefir", "dough-soda", "zalivnoy-pirog-na-kefire-s-kuritsey-i-shampin-onami"},
	{"oats", "oat-type", "ovsyanye-vafli-s-dvumya-syrami-i-sushenym-chesnokom"},
	{"beans", "salad-beans", "fasolevyy-salat-s-kukuruzoy-syrom-i-sukharikami"},
	{"beans", "salad-tuna", "salat-s-tuntsom-beloy-fasol-yu-i-yogurtom-so-sladkim-chili"},
	{"tofu", "green-onion", "miso-sup-s-shiitake-tofu-i-vakame"},
	{"liver", "carrot-sweet", "tort-iz-pechenochnykh-blinchikov-s-morkov-yu-i-chesnochnym-sousom"},
	{"sausages", "dough-lumps", "mini-korn-dogi-v-kukuruznom-klyare"},
	{"sausages", "puff-pastry", "sosiski-v-syre-i-sloenom-teste-na-shampurakh"},
	{"tomatoes", "salad-cherry", "avokado-s-mini-motsarelloy-i-cherri-v-limonno-soevoy-zapravke"},
	{"peppers", "peppers-sweet", "funchoza-so-svezhimi-ovoshchami-i-goryachey-kunzhutnoy-zapravkoy"},
	{"peppers", "pepper-stuff", "polovinki-pertsa-s-indeykoy-i-chimichurri-na-mangale"},
	{"beets", "salad-herring", "sel-d-pod-shuboy-s-kremom-iz-svekly-i-tvorozhnogo-syra"},
	{"beets", "soup-borscht", "borshch-iz-tushenki-s-varenoy-svekloy-i-chesnokom"},
	{"beets", "salad-vinaigrette", "vinegret-iz-pechenykh-korneplodov-s-fasol-yu-i-marinovannymi-gribami"},
	{"spinach", "spinach", "skladnaya-tortil-ya-s-omletom-shpinatom-i-vetchinoy"},
	{"berries", "cake-muffins", "chernichnye-maffiny-s-vanil-yu-i-maslyanoy-kroshkoy"},
	{"chocolate", "chocolate-type", "pechen-e-na-rastoplennom-shokolade-s-vanil-nym-sakharom"},
	{"chocolate", "cookie-chocolate", "pechen-e-s-shokoladnymi-kaplyami-v-mikrovolnovke"},
	{"puff-pastry", "dough-puff", "sloyki-s-vishnevym-dzhemom-i-rumyanoy-korochkoy"},
	{"puff-pastry", "puff-pastry", "sloenye-korzinki-s-bri-i-yagodnym-dzhemom"},
	{"pears", "pear-ripe", "pirog-garmoshka-iz-filo-s-grushey-bri-i-golubym-syrom"},
	{"corn", "salad-corn", "salat-s-vetchinoy-syrom-i-kukuruzoy-pod-polovinkami-yaits"},
	{"mozzarella", "breadcrumbs", "kurinye-shariki-s-tseloy-motsarelloy-vnutri"},
	{"cucumbers", "canape", "ogurechnye-kruzhochki-s-krevetkami-i-kremom-iz-brynzy-i-avokado"},
	{"carrots", "carrot-sweet", "salat-iz-krasnoy-fasoli-s-morkov-yu-i-sukharikami"},
	{"strawberries", "cream-choice", "klubnichnoe-morozhenoe-so-sgushchenkoy-bez-morozhenitsy"},
	{"yogurt", "yogurt-type", "tako-s-mango-krevetkami-i-yogurtom-so-shrirachey"},
	{"oranges", "orange-peel", "yablochno-morkovnyy-sok-s-apel-sinami-i-mandarinami"},
	{"sour-cream", "sour-cream-type", "krupnye-kusochki-kuritsy-s-morkov-yu-v-smetane"},
	{"sour-cream", "cake-test", "smetannye-keksy-s-golubikoy-i-sakharnoy-pudroy"},
	{"", "tea-iced", "chernyy-chay-s-tapiokoy-karamel-yu-i-molochnoy-penoy"},
	{"", "sauce-sesame", "khrustyashchie-karmashki-iz-risovoy-bumagi-s-krabovymi-palochkami"},
}

// Полезное продолжение из другой рубрики. После выбора сковороды
// для блинов можно открыть разбор тонкого теста.
var kitchenNext = map[string][]string{
	"airfryer-veg":      {"sauce-lemon"},
	"apple":             {"fritters-apple"},
	"avocado-type":      {"toast-avocado"},
	"baking-paper":      {"cake-meringue", "cake-upside"},
	"basil":             {"cut-chiffonade", "bruschetta"},
	"beans":             {"soup-minestrone", "paprika-smoked"},
	"beet-oven":         {"cold-beet"},
	"berries":           {"berry-currant"},
	"blender-nuts":      {"dessert-balls"},
	"blender-smoothie":  {"drink-milkshake"},
	"blender-soup":      {"peas-mash", "soup-cream"},
	"breadcrumbs":       {"ground-chicken"},
	"breakfast-wrap":    {"quesadilla"},
	"buckwheat":         {"measure-grain", "barley-groats"},
	"butter":            {"butter-brown"},
	"butter-temp":       {"mixer-butter"},
	"cake-berries":      {"dessert-crumble"},
	"cake-cut":          {"baking-ring", "cream-cheese"},
	"cake-muffins":      {"oven-silicone"},
	"cake-sponge":       {"halve-recipe"},
	"cake-syrup":        {"sugar-type"},
	"cake-test":         {"oven-level"},
	"canape":            {"cucumber-peeled"},
	"carrot":            {"veg-glaze", "carrot-mash"},
	"carrot-korean":     {"coriander"},
	"cauli-choice":      {"cauli-rice"},
	"cod":               {"sauce-tartar"},
	"compote-frozen":    {"fruit-ice"},
	"cookie-coconut":    {"dessert-roll"},
	"cookie-ginger":     {"cinnamon"},
	"cookie-shape":      {"dough-short"},
	"cornmeal":          {"corn-breakfast"},
	"cottage-cheese":    {"oven-syrniki", "syrniki-pan"},
	"couscous-veg":      {"couscous"},
	"cream-choice":      {"potato-gratin"},
	"cream-curd":        {"ricotta-sub"},
	"curd-bake":         {"raisins"},
	"cut-chiffonade":    {"sauce-pasta"},
	"dark-chocolate":    {"glaze-chocolate", "dessert-truffle"},
	"dessert-apple":     {"sauce-caramel"},
	"dessert-cream":     {"berries-shape"},
	"dough-lumps":       {"waffle-iron", "pancake-tear"},
	"dough-pizza":       {"portion-pizza"},
	"dough-rest":        {"pancake-lace"},
	"dough-tart":        {"food-processor"},
	"drink-chia":        {"chia-pudding"},
	"drink-lemon":       {"lemon-juice"},
	"drink-orange":      {"citrus-sugar"},
	"drink-spice":       {"cardamom", "spice-anise"},
	"fritters-pumpkin":  {"bran-pancakes"},
	"garlic":            {"roast-garlic"},
	"gelatin":           {"layered-jelly", "panna-cotta"},
	"ginger":            {"drink-ginger"},
	"grain-rice":        {"rice-milk", "rice-porridge"},
	"grapes":            {"cheese-plate"},
	"kefir":             {"fritters-fluffy"},
	"measure-liquid":    {"milk-choice"},
	"measure-pan":       {"cake-cheese"},
	"milk":              {"drink-cocoa"},
	"mint":              {"drink-cucumber", "drink-mocktail"},
	"mixer-dough":       {"dough-bread", "dough-rye"},
	"nut-paste":         {"sauce-peanut", "toast-nuts"},
	"oat-granola":       {"dessert-parfait"},
	"oat-type":          {"oat-pancake", "muesli"},
	"oats":              {"oats-water"},
	"okroshka":          {"salad-radish"},
	"orange":            {"tea-fruit"},
	"oven-potato":       {"potato-type"},
	"pan-pancakes":      {"pancake-thin", "pancake-edge"},
	"pancake-chocolate": {"cocoa-type"},
	"pancake-roll":      {"cottage-type"},
	"paprika":           {"chicken-thigh"},
	"parsley":           {"herbs-mix"},
	"pasta-cheese":      {"cheddar"},
	"pearl-barley":      {"pearl-risotto", "soup-pickle"},
	"peas-mash":         {"soup-peas"},
	"plum":              {"plum-stone"},
	"potato-jacket":     {"oven-glass"},
	"refined-oil":       {"fried-potato"},
	"rice":              {"turmeric-rice"},
	"rice-cooker":       {"rice-garnish"},
	"rice-pilaf":        {"cumin"},
	"roll-pin":          {"cookie-ginger"},
	"salad-beans":       {"beans-pate"},
	"salad-cherry":      {"burrata"},
	"salad-tuna":        {"pasta-salad"},
	"salad-vinaigrette": {"beet-cut"},
	"salt-type":         {"soup-salt"},
	"sauce-garlic":      {"wedges-skins"},
	"sauce-white":       {"roux"},
	"sesame-oil":        {"soba", "rice-noodles"},
	"sieve":             {"drink-sea", "drink-berry"},
	"soup-croutons":     {"salad-caesar", "bread-white"},
	"soup-onion":        {"pepper-black"},
	"soup-spice":        {"celery"},
	"soup-veg":          {"lentils"},
	"soy-sauce":         {"sauce-teriyaki"},
	"spice-clove":       {"tea-spiced"},
	"starch":            {"cake-jam"},
	"syrniki-no-flour":  {"semolina"},
	"toaster":           {"sandwich-club"},
	"veg-grill":         {"thyme"},
	"waffle-iron":       {"waffle-soft"},
	"water-bath":        {"dessert-chocolate"},
	"zucchini":          {"zucchini-boat"},
}

var kitchenBySlug = func() map[string]kitchenEntry {
	guides := make(map[string]kitchenEntry)
	for _, e := range kitchenArticles {
		guides[e.Slug] = e
	}
	return guides
}()

// Адрес страницы определяет направление перехода. Порядок ссылок не зависит
// от сортировки каталога. Название берём с целевой страницы.
var cookingLinks = func() map[string][]recipeMenuLink {
	links := make(map[string][]recipeMenuLink)
	for _, pair := range cookingPairs {
		i, ok := chefs.bySlug[pair.dish]
		e, found := kitchenBySlug[pair.guide]
		if !ok || !found {
			continue
		}
		d := chefs.recipes[i]
		dish := recipeMenuLink{d.Title, d.Path}
		links[e.path()] = append(links[e.path()], dish)
		links[d.Path] = append(links[d.Path], recipeMenuLink{e.Title, e.path()})
		if pair.topic != "" {
			path := "/recipes/from/" + pair.topic
			links[path] = append(links[path], dish)
		}
	}
	return links
}()

// Разные приёмы с тем же продуктом. В подборке достаточно трёх подсказок.
func topicGuides(t topic) []recipeMenuLink {
	var links []recipeMenuLink
	var kinds []string
	for _, e := range kitchenArticles {
		if !slices.Contains(t.IDs, e.Ingredient) || slices.Contains(kinds, e.Kind) {
			continue
		}
		kinds = append(kinds, e.Kind)
		links = append(links, recipeMenuLink{e.Title, e.path()})
		if len(links) == 3 {
			break
		}
	}
	return links
}
