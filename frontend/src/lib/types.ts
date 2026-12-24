import { tStatic } from "../i18n";
export type Labeled = { id: string; label: string };

export type Store = { code: string; country: string; name: string; kind: string; priceIndex: number; note: string; sort: number; regions?: string[] };

export function storesForRegion(stores: Store[], country: string, region = "") {
  return stores.filter((s) => s.country === country && (!s.regions?.length || s.regions.includes(region)));
}

export type Country = {
  code: string;
  label?: string;
  currency: string;
  symbol: string;
  decimals: number;
  locale: string;
  hasRegions: boolean;
  presets?: { id: string; label: string; perDay: number }[];
  default?: number;
};

export type Region = { code: string; name: string; kind: "rf" | "district" | "region" | "city"; parent: string };

export type FormulaBrand = { id: string; name: string; packG: number; factor: number; note: string };

export type Meta = {
  lang: string;
  countries: Country[];
  stores: Store[];
  regions: Region[];
  prices: { source: string; period: string; weeklyDate: string } | null;
  localPrices: Record<string, { source: string; period: string }>;
  allergens: Labeled[];
  equipment: Labeled[];
  slots: Labeled[];
  goals: { id: string; label: string; kcal: number }[];
  feeding: Labeled[];
  budgetPresets: { id: string; label: string; perDay: number }[];
  formulaBrands: FormulaBrand[];
  weaningFoods?: WeaningFood[];
  excludePresets: { id: string; label: string; kind: "ingredient" | "tag" }[];
  ingredients: Labeled[];
  recipes: number;
  geoCountry: string; // страна по IP посетителя, если среди поддерживаемых; иначе ""
  geoRegion?: string; // регион или город Росстата по IP (только для стран с регионами)
  ai?: boolean; // помощник (нейросеть) для своих рецептов включён на сервере
  photos?: boolean; // загрузка фото включена (есть S3)
  bots?: Partial<Record<"telegram" | "max", string>>; // имена ботов: по ним кабинет показывает привязку мессенджера
  sample?: {
    country: string; dishes: number; items: number; cost: number; store: string;
    days?: { label: string; dishes: { id: string; title: string; slot: string; minutes: number; kcal: number; image?: string; href?: string }[] }[];
  }; // неделя на двоих при стартовых ответах
};

// DiaryEntry — запись дневника прикорма: продукт, как прошло и день (YYYY-MM-DD).
export type DiaryEntry = { food: string; how: "ok" | "reaction"; date: string };

export type Child = {
  name?: string;
  ageMonths: number;
  eer?: number; // Суточная оценка для общей порции с 3 лет, без исходных мерок
  feeding: "shared" | "separate" | "jars" | "milk" | string;
  sharesMeals: boolean;
  formula: boolean;
  formulaBrand: string;
  formulaMl: number;
  formulaFeeds?: string[]; // когда даёт смесь: morning | day | bedtime | night; пусто — во все кормления
  breast?: boolean; // ещё и грудное молоко (смешанное вскармливание): тогда отмеченные кормления — смесь, остальные — грудь
  meals?: Record<string, string>; // режим «комбинирую»: приём → home | jars | shared
  allergens?: string[]; // аллергии самого ребёнка (коды как у семьи)
  ageAt?: string; // месяц (YYYY-MM), когда указан возраст: дальше он растёт сам
  avoid?: string[]; // продукты, на которые была реакция: в прикорм и меню ребёнка не ставятся
  id?: string; // постоянный номер ребёнка: по нему отметка дневника из плана находит ребёнка в аккаунте
  diary?: DiaryEntry[]; // дневник прикорма: что и когда ввели, на что была реакция; свежие сверху
  sex?: string; // m | f — с 11 лет нормы мальчиков и девочек разные
  away?: string; // "" | kindergarten | school (обед) | schoolBreakfast | schoolBoth
  introduced?: string[]; // прикорм: продукты, которые малыш уже ест
};

// Неделя прикорма ребёнка 4–11 мес (backend/internal/planner/weaning.go).
export type WeaningItem = { food: string; recipe?: string; name: string; group: string; grams: number; unit: "g" | "ml" | "pcs" | string; new: boolean };
export type WeaningFeed = { time: string; milk: boolean; milkKind?: "formula" | "breast"; milkMl?: number; items: WeaningItem[] };
export type Weaning = {
  month: number;
  days: { index: number; label: string; feeds: WeaningFeed[] }[];
  new?: WeaningItem;
  newName?: string; // название продукта недели без «Пюре:»
  ramp?: number[];
  next: string[];
  introduced: string[];
  texture: "puree" | "mashed" | string;
  milkMl: number;
};
export type WeaningFood = { id: string; group: string; from: number; name: string; img?: string };

export const dinnerStyles = [
  "home", "russia", "georgia", "mexico", "usa", "fast_food",
  "europe", "italy", "france", "germany", "greece",
  "asia", "japan", "china", "korea", "thailand", "india",
] as const;

export type DinnerPref = {
  for: string; // family или индекс в полном списке, например adult:0 или child:0
  style: typeof dinnerStyles[number];
  frequency: "once" | "twice" | "often" | "only";
};

export type Params = {
  newYear?: { style: string; january: number[]; alcohol?: boolean; tableWine?: boolean; cocktail?: string; glasses?: number };
  lang?: string;
  country: string;
  store: string;
  region: string;
  adults: number;
  members: Member[];
  kids: Child[];
  goal: string;
  kcalTarget: number;
  budgetMode: "perPersonDay" | "week";
  budgetValue: number;
  compact?: boolean; // «меньше разных продуктов»
  dinnerPrefs?: DinnerPref[];
  buyPantry?: boolean; // докупить и базовые продукты, кроме отмеченных в have
  allergens: string[];
  exclude: string[];
  excludeTags: string[];
  equipment: string[];
  slots: string[];
  startDate?: string;
  prep?: "" | "one" | "two"; // заготовки: каждый день | раз в неделю | два раза
  wants: string[];
  collection?: string; // неделя из коллекции (id)
  have: string[]; // что уже есть дома: планировщик использует первым, список покупок вычитает упаковку
};

// Едок семьи: цель, аппетит и приёмы дома (пусто — все).
export type Member = { name: string; goal: string; appetite: "small" | "normal" | "big"; slots: string[]; mom?: string; kcalTarget?: number };
// беременность по триместрам или кормление грудью: прибавка к ккал мамы и блюда, которых при беременности избегают
export const MOM_STATES = ["", "pregnant1", "pregnant2", "pregnant3", "nursing"] as const;
export type MemberView = { name: string; goal: string; goalLabel: string; kcal: number; factor: number; slots: string[] };
export const APPETITES = ["small", "normal", "big"] as const;

export type TasteSignal = { recipeId: string; member: number; cooked: number; replaced: number; favorite: boolean };
export type SwapContext = { current: string; swaps: number; scheduleEdits: number; tasteMemory?: TasteSignal[]; supplies: string[] };
export type SwapOption = {
  dish: Dish; secondDish?: Dish; image: string; costDelta: number; kcalDelta: number;
  dayKcal: number; perMember?: number[];
  favorite: boolean; newProducts: number; paired: boolean;
};

export type Dish = {
  dinnerStyles?: string[];
  cuisines?: string[];
  picked?: boolean;
  drinkMl?: number;
  kidNote?: string; // как подать малышу, который ест с общего стола: «виноград — на четвертинки»
  kidPortion?: string; // сколько положить детям: «2 года — суп 150–180 г» (СанПиН 2.3/2.4.4282-26)
  servings?: number; // стол: на сколько человек готовят это блюдо
  portions?: number; // недельное меню: фактический объём блюда в этот день, в порциях рецепта
  portionScale?: number; // размер порции взрослого относительно исходного рецепта
  slot: string;
  recipeId: string;
  title: string;
  timeMin: number;
  leftover: boolean;
  batch: boolean;
  kcal: number;
  protein: number;
  fat: number;
  carb: number;
  cost: number;
  own?: boolean; // рецепт пользователя
  course?: string; // событие: курс вместо приёма пищи
  why: string;
  whyCode?: unknown;
  side?: { recipeId: string; title: string; timeMin: number; kcal: number; protein: number; fat: number; carb: number; cost: number }; // гарнир; итоги блюда — суммой с ним
  prep?: { session: number; mode: "fridge" | "freezer" | "fresh" }; // режим заготовок
};

export type PrepDay = { index: number; date: string; label: string; items: { recipeId: string; title: string; timeMin: number; mode: "fridge" | "freezer"; forDays: number[]; portions: number; side?: string; sideId?: string }[]; totalMin: number };

export type Day = {
  index: number;
  date: string;
  label: string;
  dishes: Dish[];
  kcal: number;
  protein: number;
  fat: number;
  carb: number;
  cost: number;
  cookMin: number;
  perMember?: number[];
  skipped?: boolean; // «не дома»: не считается в покупках и итогах
};

export type ShopUse = {
  title: string;
  amount: number; // в единицах ShopItem, на весь объём приготовления
  day?: number; // индекс в plan.days, начиная с нуля
  slot?: string;
  recipeId?: string;
  image?: string;
  portions?: number;
  batch?: boolean;
  side?: boolean;
  kid?: boolean;
};

export type ShopPack = { size: number; count: number };

export type ShopItem = {
  ingredientId: string;
  name: string;
  category: string;
  unit: string;
  needed: number;
  buy: number;
  packs: number;
  pack: number;
  parts?: ShopPack[];
  suggestedPacks?: ShopPack[];
  pieces?: number;
  pieceWeight?: number;
  byWeight?: boolean;
  loose: boolean;
  pantry: boolean;
  cost: number;
  rosstat: boolean;
  home?: number; // сколько уже есть дома (вычтено из buy)
  image?: string; // картинка продукта для подсказки
  atHome?: boolean; // дома хватает на всю неделю
  usedIn: string[];
  uses?: ShopUse[];
};

export type ShopGroup = { category: string; label: string; items: ShopItem[]; cost: number };

export type Plan = {
  id: string;
  basket?: { guests: number; dishes: number }; // стол, набранный вручную, вместо недели
  params: Params;
  prepDays?: PrepDay[];
  lang: string;
  country: Country;
  store: Store;
  portions: number;
  days: Day[];
  shopping: ShopGroup[];
  shoppingVersion?: number;
  kidsMenus: { child: number; ageLabel: string; factor: number; note: string; norm?: string; weaning?: Weaning; days: { index: number; label: string; dishes: { slot: string; recipeId: string; title: string; timeMin: number; kcal: number; cost: number; factor?: number; kind?: "jars" | "shared" | "none" | "bedtime" | "away.kindergarten" | "away.school"; ref?: string; note?: string }[] }[] }[];
  totals: {
    cost: number;
    pantryCost: number;
    babyCost: number;
    kidsMenuCost: number;
    usedCost: number;
    homeSaved: number;
    items: number;
    kcalPerDay: number;
    proteinPerDay: number;
    fatPerDay: number;
    carbPerDay: number;
    cookMin: number;
  };
  budget: { mode: string; value: number; perDay: number; targetWeek: number };
  goal: { level: string; label: string; kcalTarget: number };
  members?: MemberView[];
  kidFactors?: number[];
  slotPortions?: Record<string, number>;
  family?: string[];
  bots?: Partial<Record<"telegram" | "max", string>>; // ссылки на ботов: по ним неделя подключается и список приходит в чат
  occasion?: { id: string; title: string; guests: number };
  // store/storeDate/storeCoverage — цены из каталога самой сети (ВкусВилл) и доля корзины по ним
  priceSource: { name: string; period: string; weeklyDate: string; region: string; regionCode: string; coverage: number; store?: string; storeDate?: string; storeCoverage?: number };
  seed: number;
  swaps: number;
  scheduleEdits?: number;
  generatedAt: string;
  warnings: string[];
  notes: string[];
};

export type Recipe = {
  id: string;
  title: string;
  description: string;
  image: string;
  slot: string;
  slotLabel: string;
  timeMin: number;
  equipment: string[];
  tags: string[];
  batch: boolean;
  steps: string[];
  ingredients: { ingredientId: string; name: string; amount: number; unit: string; pantry: boolean; image?: string }[];
  kcal: number;
  protein: number;
  fat: number;
  carb: number;
  cost: number; // цена порции в валюте страны запроса
  own?: boolean;
  public?: boolean;
  author?: string;
  source?: string; // ссылка на исходную страницу или ролик
  sourceChannel?: string; // канал, по видео которого редакция адаптировала рецепт
  stats?: RecipeStats;
};

// Свой рецепт: продукты из общей базы с количеством на порцию.
export type OwnIngredient = { ingredientId: string; amount: number };
export type TranslationSummary = { done: number; total: number; errors: number; running?: string; model?: string };
export type TranslationStatus = { source: string; enabled: boolean; items: { lang: string; status: "queued" | "running" | "done" | "error"; model?: string; error?: string; updatedAt: string }[]; providers: string[] };

export type OwnRecipe = {
  id: string;
  public?: boolean;
  translations?: TranslationSummary;
  views?: number;
  likes?: number;
  comments?: number;
  favorites?: number;
  title: string;
  description: string;
  slot: string;
  slotLabel?: string;
  timeMin: number;
  equipment: string[];
  tags: string[];
  steps: string[];
  ingredients: OwnIngredient[];
  image?: string; // фото из нашего хранилища
  source?: string; // адрес страницы, с которой рецепт взят по ссылке
  status?: "private" | "checking" | "review" | "improve" | "approved" | "rejected";
  note?: string; // причина от нейросети или модератора
  suggestion?: { title: string; description: string; steps: string[] }; // подробная версия от нейросети (status = improve)
  kcal?: number;
  cost?: number;
};
export type OwnRecipeInput = Omit<OwnRecipe, "id" | "slotLabel" | "kcal" | "cost" | "public">;
// Черновик рецепта со страницы чужого сайта: продукты уже из базы, количество на порцию; line — строка с сайта.
export type ImportDraft = {
  title: string;
  description: string;
  slot: string;
  timeMin: number;
  equipment: string[];
  steps: string[];
  ingredients: { ingredientId: string; amount: number; line: string }[];
  unmatched: string[];
  portions: number;
  portionsGuessed?: boolean;
  lang?: string;
  source: string;
  host: string;
  found: "markup" | "ai";
  matched: "ai" | "rules";
};
export type IngredientRef = { id: string; label: string; unit: string; pantry: boolean; category: string };
export const OWN_TAGS = ["pp", "protein", "soup", "salad", "vegetarian", "sweet", "spicy", "hearty"];

export const recipeSlots = ["breakfast", "lunch", "dinner", "snack", "cocktail"] as const;
export const slotLabel = (_lang: string, slot: string) => tStatic(`slot.${slot}`);

export type User = { id: string; email: string; name: string; nick: string; avatar?: string; defaults: Partial<Params> | Record<string, never> };
export type RecipeStats = { likes: number; comments: number; liked: boolean; favorite: boolean };
export type Comment = { id: number; nick: string; name: string; body: string; html: string; image?: string; avatar?: string; createdAt: string; mine: boolean };
export type FamilyAccount = { userId: string; name: string; nick: string; owner: boolean; you: boolean };
export type Family = { id: string; name: string; adults: Member[]; kids: Child[]; accounts: FamilyAccount[]; owner: boolean; inviteToken?: string };
export type Favorite = { id: string; title: string; slot: string; own: boolean; image?: string };
export type PlanSummary = { id: string; title: string; startDate: string; store: string; cost: number; country?: Country; portions: number; createdAt: string; checked: number; items: number; shared?: boolean; occasion?: { id: string; title: string; guests: number }; date?: string };
export type NotifySettings = { shopDay: number; shopHour: number; today: boolean; todayHour: number; prep: boolean; prepHour: number; prepDay: boolean; week: boolean; digest: boolean; noAsk?: boolean; noWean?: boolean; tz: number }; // shopHour -1 — напоминание о магазине выключено
export type QuizFunnelDay = {
  day: string; until: string; steps: number[]; advanced: number; returned: number; submitted: number; created: number;
};
export type AdminOverview = {
  counters: { users: number; usersWeek: number; activeWeek: number; plans: number; plansWeek: number; plansOwned: number; ownRecipes: number; households: number; pushUsers: number; pushDevices: number; comments: number; feedback: number; purchasesWeek: number; errorsWeek: number; secondWeekBase: number; secondWeek: number };
  daily: { day: string; users: number; plans: number; visitors: number; quizStarts: number; errors: number }[];
  events: { name: string; count: number; sessions: number }[];
  top: { stores: { key: string; count: number }[] | null; recipes: { key: string; count: number }[] | null };
};
// Сводка дня из Яндекс Метрики (backend/internal/metrika): без токена на сервере enabled = false.
export type MetrikaTotals = { visits: number; users: number; newUsers: number; pageviews: number; bounce: number; depth: number; duration: number };
export type MetrikaRow = { key?: string; name: string; visits: number };
export type MetrikaDay = {
  date: string; prev: string; totals: MetrikaTotals; prevTotals: MetrikaTotals; counter: string;
  sources: MetrikaRow[]; engines: MetrikaRow[]; sites: MetrikaRow[]; devices: MetrikaRow[]; pages: MetrikaRow[]; phrases: MetrikaRow[]; cities: MetrikaRow[];
  goals: { key: string; name: string; visits: number; reaches: number }[];
};
export type AdminMetrika = { enabled: boolean; today?: string; day?: MetrikaDay };
export type PromotionMetrics = { visits: number; returning: number; bounces: number; plans: number; tables: number };
export type PromotionRow = PromotionMetrics & { source: string; campaign?: string; content?: string; title?: string };
export type AdminPromotion = { enabled: false } | { enabled: true; report: {
  from: string; to: string; hasPlans: boolean; hasTables: boolean; partial: boolean; rows: PromotionRow[];
} };
export type AdminUser = { id: string; email: string; name: string; nick: string; createdAt: string; plans: number; lastSeen?: string; role: string; rsyaDisabled: boolean };
export type PartnershipRequest = {
  id: string;
  company: string;
  name: string;
  messenger: "telegram" | "whatsapp" | "max";
  contact: string;
  proposal: string;
  createdAt: string;
  documents: { number: number; name: string }[];
};
export type RSYAGroup = "user" | "moderator" | "admin";
export type AdminRecipe = { id: string; title: string; description: string; slot: string; timeMin: number; batch: boolean; equipment: string[]; tags: string[]; steps: string[]; ingredients: OwnIngredient[]; image: string; hidden?: boolean };
export type CatalogRecipeInput = Omit<AdminRecipe, "id"> & { id: string };
export type ModerationItem = AdminRecipe & { author?: string; status?: string; note?: string; submittedAt?: string };
export type AdminError = { at: string; sid: string; message: string; url: string; stack: string; ua: string };
export type AdminLog = { time: string; level: string; logger?: string; msg: string; fields?: Record<string, unknown> };
export type Collection = { id: string; name: string; recipes: string[]; createdAt: string; public?: boolean; curated?: boolean; slug?: string; description?: string; cover?: string; coverAuto?: string; author?: string; names?: Record<string, string>; descriptions?: Record<string, string> };
export type OccasionView = { id: string; icon: string; title: string; lead: string; guests: number; kind: "menu" | "week"; season: boolean; preset?: { excludeTags: string[]; allergens: string[]; goal: string }; courses: string[]; countries?: string[] };
export type SubOption = { id: string; name: string; amount: number; unit: string; note: string; kcalDelta: number; costDelta: number; symbol?: string };
export type SubRow = { ingredientId: string; options: SubOption[] };
export type BudgetReport = { weeks: { start: string; planned: number; bought: number }[]; months: { month: string; bought: number }[]; deltaPct?: number | null; currency: string };
export type Purchase = { id: number; planId: string | null; itemId: string; name: string; qty: string; cost: number; boughtAt: string };
export type Extra = { id: number; name: string; qty: string; due: string | null; note: string };

// Партнёрский магазин: шаблон ссылки с {q}; affiliate — показываем «Реклама» и erid.
export type Partner = { code: string; country: string; kind: "goods" | "grocery"; name: string; url: string; affiliate: boolean; erid: string; active: boolean; priority: number };
export type PartnerView = { goods: Partner[]; grocery: Partner[]; queries: Record<string, string> };
export type Offer = {
  id: string; country: string; regions: string[]; place: "cart" | "recipe" | "plan"; match: string[];
  title: string; body: string; cta: string; url: string; image: string; promo: string;
  affiliate: boolean; erid: string; startsAt: string | null; endsAt: string | null; active: boolean; priority: number;
};
export type ApiKey = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt?: string; key?: string };

// Корзина сети ссылкой: что положили и что осталось искать по ссылкам на поиск.
export type StoreCart = { link: string; added: number; matched: number; wanted: number; left: string[] };
