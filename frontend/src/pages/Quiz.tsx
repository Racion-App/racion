import { currencySymbol, hasChosenCountry, priceCountry, priceHintKey, syncPriceCountry, validCountry, type Preferences } from "../lib/preferences";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { sharedWeekText } from "../i18n/sharedWeek";
import { sharedRecipeIds } from "../lib/sharedWeek";
import { AlertCircle, ArrowLeft, ArrowRight, CalendarDays, Check, ChefHat, ChevronRight, FolderOpen, ChevronDown, RefreshCw } from "lucide-react";
import { QuizOverview, QuizModeSwitch } from "../components/QuizOverview";
import { QuizHousehold, QuizGoals } from "../components/QuizHousehold";
import { QuizAllergies, QuizProducts } from "../components/QuizProducts";
import { QuizCooking, cookingTitle } from "../components/QuizCooking";
import { Sheet } from "../components/Sheet";
import { budgetLimit, budgetMultiplier, firstIncomplete, quizModeKey, quizText, startInPro, stepReady } from "../lib/quizMode";
import { Link } from "react-router-dom";
import { ServiceMenu } from "../components/ServiceMenu";
import { OccasionIcon } from "./Occasion";
import { SiteFooter } from "../components/SiteFooter";
import { SocialChannels } from "../components/SocialChannels";
import { InstallNudge } from "../components/InstallSheet";
import { ShowcaseHeader } from "../components/Showcase";
import { Select } from "../components/Select";
import { StoreMark } from "../components/StoreMark";
import { dinnerText } from "../i18n/dinner";
import { cleanDinnerPrefs, cuisineEntry, dinnerGuests, familyDinnerPrefs, removeDinnerGuest } from "../lib/dinner";
import { ReceiptLoader } from "../components/ReceiptLoader";
import { HomePreview } from "../components/HomePreview";
import { api } from "../lib/api";
import { track, goal, googleEvent } from "../lib/analytics";
import { localKey, writeJSON } from "../lib/storage";
import { rememberNames } from "../lib/names";
import { readDraft } from "../lib/draft";
import { approx, money, weekRange } from "../lib/format";
import { lastWeekSummary, nextWeekStart } from "../lib/weeks";
import type { Child, Member, Meta, OccasionView, Params, Plan, PlanSummary, Recipe } from "../lib/types";
import { storesForRegion } from "../lib/types";
import { useAuth } from "../lib/auth";
import { memoryFor } from "../lib/tasteMemory";
import { intlLocale, localizedPath, useT, type Lang } from "../i18n";
import { feedingOptions, grownKid, grownKids, kidId, ymNow } from "../lib/kids";
import { editAdult, editChild, presetKcal } from "../lib/familyEnergy";
import { HomeFeatures } from "../components/HomeFeatures";

const KEY = "racion.quiz.v4";
const REGION_KEY = "racion.region.chosen"; // регион выбрали или убрали сами: по IP больше не подставляем
const PREFILL_KEY = "racion.quiz.prefilled"; // id аккаунта, чьи ответы уже подставлены в черновик
const STEPS = 7;

const DEFAULTS: Params = {
  country: "",
  store: "",
  region: "",
  adults: 2,
  members: [
    { name: "", goal: "", appetite: "normal", slots: [] },
    { name: "", goal: "", appetite: "normal", slots: [] },
  ],
  kids: [],
  goal: "",
  kcalTarget: 0,
  budgetMode: "perPersonDay",
  budgetValue: 0,
  allergens: [],
  exclude: [],
  excludeTags: [],
  equipment: ["stove", "oven", "microwave"],
  slots: ["breakfast", "lunch", "dinner"],
  wants: [],
  have: [],
};

const EMPTY_MEMBER: Member = { name: "", goal: "", appetite: "normal", slots: [] };

// Ручной ориентир относится только к видимому полю в анкете одного взрослого.
function personalTarget(members: Member[], target: number) {
  return members.length === 1 && !members[0].kcalTarget && members[0].goal && members[0].goal !== "none" ? target : 0;
}

function readBudgetEntry(sp: URLSearchParams) {
  const adults = Number(sp.get("adults"));
  const amount = Number(sp.get("weeklyBudget"));
  const country = sp.get("budgetCountry") ?? "";
  if (!Number.isInteger(adults) || adults < 1 || adults > 8 || !Number.isInteger(amount) || amount < 1 || amount > 100_000_000 || !validCountry(country)) return null;
  return { adults, amount, country };
}

function budgetMembers(members: Member[], count: number) {
  return Array.from({ length: count }, (_, i) => members[i] ?? { ...EMPTY_MEMBER });
}

// Ближайшие понедельники: с какой недели планируем.
function nextMondays(n: number, lang: Lang, thisWeek: string, nextWeek: string) {
  const out: { iso: string; label: string; sub?: string }[] = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const wd = d.getDay();
  const delta = wd === 1 ? 0 : (8 - wd) % 7;
  d.setDate(d.getDate() + delta);
  const format = new Intl.DateTimeFormat(intlLocale(lang), { day: "numeric", month: "long" });
  for (let i = 0; i < n; i++) {
    const a = new Date(d);
    a.setDate(d.getDate() + i * 7);
    const b = new Date(a);
    b.setDate(a.getDate() + 6);
    const iso = `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, "0")}-${String(a.getDate()).padStart(2, "0")}`;
    const sub = i === 0 ? (delta === 0 ? thisWeek : nextWeek) : undefined;
    out.push({ iso, label: format.formatRange?.(a, b) ?? weekRange(iso, lang), sub });
  }
  return out;
}

// Значения на одного взрослого в день. В других странах используем
// подсказки из справочника в валюте выбранной страны.
const rubleBudgets = [400, 700, 1000, 1400];

type CompactPlanner = {
  createPlan?: typeof api.createPlan;
  hidden: boolean;
  header: React.ReactNode;
  navigation: React.ReactNode;
  cover: (week: string) => React.ReactNode;
  onPlan: (plan: Plan) => void;
  onBusy: (busy: boolean) => void;
};

export function Quiz({ compact }: { compact?: CompactPlanner }) {
  const nav = useNavigate();
  const { user } = useAuth();
  const { t, tn, lang } = useT();
  const [sp, setSp] = useSearchParams();
  const { state } = useLocation();
  // Со страницы рецепта берём один публичный ID. Блюда из общей недели по-прежнему
  // передаются только в истории вкладки. Оба варианта действуют только на эту сборку.
  const sharedState = useMemo(() => {
    if (sp.get("source") === "recipe") {
      const [dish] = sharedRecipeIds([sp.get("dish")]);
      if (!dish) return undefined;
      const sameDish = state?.sharedDishes?.[0] === dish;
      return { sharedDishes: [dish], useShared: !sameDish || state?.useShared !== false };
    }
    if (sp.get("source") !== "shared_plan") return undefined;
    const sharedDishes = sharedRecipeIds(state?.sharedDishes);
    return sharedDishes.length ? { sharedDishes, useShared: state?.useShared !== false } : undefined;
  }, [sp, state]);
  const sharedDishes = sharedState?.sharedDishes ?? [];
  const useShared = sharedState?.useShared ?? false;
  const fromRecipe = sp.get("source") === "recipe" && sharedDishes.length === 1;
  const recipePreview = lang === "ja" || lang === "de" || lang === "it";
  const dish = recipePreview && fromRecipe ? sharedDishes[0] : "";
  const [picked, setPicked] = useState<Recipe>();
  useEffect(() => {
    if (!dish) return;
    let active = true;
    api.recipe(dish).then(r => { if (active && r.id === dish) setPicked(r); }).catch(() => {});
    return () => { active = false; };
  }, [dish, lang]);
  const setUseShared = (checked: boolean) => setSp(sp, {
    replace: true, preventScrollReset: true, state: { sharedDishes, useShared: checked },
  });
  // При смене шага URL меняется. Сохраняем только известные точки входа.
  const [entry] = useState(() => {
    const source = sp.get("source");
    if (source === "collection" || sp.get("collection")) return { source: "collection" };
    return source === "recipe" || source === "shared_plan" || source === "menu_card" ? { source } : {};
  });
  const [kidEntry] = useState(() => {
    const source = sp.get("source");
    const age = Number(sp.get("kid"));
    return sp.has("kid") && Number.isInteger(age) && age >= 0 && age < 216 && (source === "kid_menu" || source === "kid_collection")
      ? { source, age }
      : null;
  });
  const kidEntrySeen = useRef(false);
  useEffect(() => {
    if (!kidEntry || kidEntrySeen.current) return;
    kidEntrySeen.current = true;
    track("kid_quiz_entry", kidEntry);
  }, [kidEntry]);
  const [budgetEntry] = useState(() => readBudgetEntry(sp));
  const [fromCuisine] = useState(() => cuisineEntry(sp));
  const [budgetVariant] = useState(() => {
    if (compact || lang !== "ru") return null;
    try {
      const key = "racion.budget-entry.v1";
      const saved = localStorage.getItem(key);
      if (saved === "link" || saved === "control") return saved;
      const choice = Math.random() < 0.5 ? "link" : "control";
      localStorage.setItem(key, choice);
      return choice;
    } catch { return null; }
  });
  const copy = quizText(lang);
  const wizardStep = Math.min(STEPS, Math.max(1, Math.trunc(Number(sp.get("s"))) || 1));
  const [pro, setPro] = useState(() => startInPro(sp));
  const [editing, setEditing] = useState(() => pro && sp.has("kid") && wizardStep === 2 ? 2 : 0);
  const step = pro ? editing : wizardStep;
  const home = pro || step === 1;
  // Шаг, с которого открыли страницу, появляется без анимации: первый шаг уже был в HTML (home-pages.mjs),
  // и затухание из нуля выглядело бы миганием. Дальше переходы между шагами анимируются как обычно.
  const still = useRef<number | null>(step);
  useEffect(() => {
    if (step !== still.current) still.current = null;
  }, [step]);
  const stepClass = "quiz__step" + (step === still.current ? " quiz__step--still" : "");

  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const storePickerVariant = "showcase";
  const [storePickerExpanded, setStorePickerExpanded] = useState(false);
  const storePickerExposure = useRef(false);
  const [p, setP] = useState<Params>(() => {
    const stored = readDraft();
    const init = { ...DEFAULTS, ...stored, country: priceCountry(lang) };
    if (stored.country && stored.country !== init.country) {
      init.store = "";
      init.region = "";
      init.budgetValue = 0;
    }
    if (!stored.budgetMode && !stored.budgetValue) init.budgetMode = "week";
    if (!stored.members || stored.members.length === 0) {
      // ответы старого квиза или из аккаунта: N одинаковых взрослых с общей целью
      // взрослых может не быть, если есть дети: «меню только для ребёнка»
      init.members = Array.from({ length: Math.max(init.kids?.length ? 0 : 1, init.adults) }, () => ({ ...EMPTY_MEMBER, goal: init.goal }));
    }
    init.kids = grownKids(init.kids);
    const collection = sp.get("collection");
    if (collection) init.collection = collection;
    if (budgetEntry) {
      if (init.country !== budgetEntry.country) { init.store = ""; init.region = ""; }
      init.country = budgetEntry.country;
      init.budgetMode = "week";
      init.budgetValue = budgetEntry.amount;
      init.adults = budgetEntry.adults;
      init.members = budgetMembers(init.members, init.adults);
      init.collection = "";
    }
    // со страницы «Меню ребёнка в N лет»: /?s=2&kid=18 — добавляем ребёнка этого возраста с отдельным меню
    const kidAge = Number(sp.get("kid"));
    if (sp.has("kid") && Number.isInteger(kidAge) && kidAge >= 0 && kidAge < 216 && !init.kids.some((k) => k.ageMonths === kidAge)) {
      const opts = feedingOptions(kidAge);
      init.kids = [...init.kids, { ageMonths: kidAge, ageAt: ymNow(), feeding: opts.includes("separate") ? "separate" : opts[0], sharesMeals: false, formula: false, formulaBrand: "", formulaMl: 0 }];
    }
    if (!init.wants) init.wants = [];
    if (!init.have) init.have = [];
    if (fromCuisine.length && !Object.keys(stored).length) init.dinnerPrefs = fromCuisine;
    init.kcalTarget = personalTarget(init.members, init.kcalTarget);
    return cleanDinnerPrefs(init);
  });
  // Пришли с выбранным возрастом (?kid= со страницы «Меню ребёнка в N лет» или из детской подборки): на шаге
  // «Кто ест?» ребёнок стоит под взрослыми, за краем экрана. Прокручиваем к нему и подсвечиваем карточку,
  // иначе кажется, что нажатие на возраст ничего не сделало.
  const [kidParam] = useState(() => kidEntry?.age ?? (sp.has("kid") ? Number(sp.get("kid")) : null));
  const [focusKid, setFocusKid] = useState<number | null>(null);
  const kidShown = useRef(false);
  const [busy, setBusy] = useState(false);
  const standalone = !!compact;
  const notifyBusy = compact?.onBusy;
  useLayoutEffect(() => { notifyBusy?.(busy); }, [busy, notifyBusy]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const submitErrorRef = useRef<HTMLParagraphElement>(null);
  const siteRef = useRef<HTMLDivElement>(null);
  const quizActive = !home || editing > 0;

  // Мобильная клавиатура может уменьшать только visualViewport, оставляя 100dvh прежним.
  useLayoutEffect(() => {
    const site = siteRef.current;
    const viewport = window.visualViewport;
    if (!quizActive || !site || !viewport) return;
    const resize = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      if (viewport.scale === 1 && covered > 40) {
        site.style.setProperty("--quiz-keyboard", Math.round(covered) + "px");
      } else {
        site.style.removeProperty("--quiz-keyboard");
      }
      const active = document.activeElement;
      if (viewport.scale === 1 && active instanceof HTMLInputElement && active.closest(".quiz__scroll, .quiz-editor")) {
        active.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    };
    resize();
    viewport.addEventListener("resize", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      site.style.removeProperty("--quiz-keyboard");
    };
  }, [quizActive]);

  useEffect(() => {
    if (kidShown.current || kidParam === null || step !== 2) return;
    const i = p.kids.findIndex((k) => k.ageMonths === kidParam);
    const el = i >= 0 ? document.querySelector<HTMLElement>(".qh-family") : undefined;
    if (!el) return; // шаг ещё не отрисован — дождёмся справочников
    kidShown.current = true;
    setFocusKid(i);
    if (pro) return; // в редакторе профиль ребёнка уже открыт, оставляем счётчики видимыми
    // после эффекта смены шага: тот поднимает страницу наверх и отменил бы прокрутку к ребёнку
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // карточку ищем заново: за это время шаг мог перерисоваться, и старый узел уже не на странице
    window.setTimeout(() => document.querySelector(".kid--focus")?.scrollIntoView({
      block: window.matchMedia("(max-width: 860px)").matches ? "start" : "center",
      behavior: reduce ? "auto" : "smooth",
    }), 300);
  }, [step, p.kids, meta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Справочники зависят от языка и страны (пресеты бюджета в валюте).
  useEffect(() => {
    let current = true;
    setMetaError(null);
    api.meta(p.country).then(result => { if (current) setMeta(result); })
      .catch((e: Error) => { if (current) setMetaError(e.message); });
    return () => { current = false; };
  }, [lang, p.country]);

  // Состав семьи из кабинета подставляется при входе, если он задан; на неделю его можно поправить.
  const [fromFamily, setFromFamily] = useState(false);
  // события (сезонные первыми) и пресет недели по ?event=lent; неделя из коллекции по ?collection=id
  const [occasions, setOccasions] = useState<OccasionView[]>([]);
  useEffect(() => {
    if (!standalone) api.occasions(lang).then(setOccasions).catch(() => setOccasions([]));
  }, [lang, standalone]);
  const eventId = sp.get("event");
  const eventPreset = eventId ? occasions.find((o) => o.id === eventId && o.kind === "week") : undefined;
  // Пресет действует только на эту неделю: в черновик (localStorage) уходят ответы до пресета,
  // иначе «Пост» оставался бы в ограничениях и портил следующие недели и праздничные столы.
  const beforePreset = useRef<Pick<Params, "excludeTags" | "allergens" | "goal" | "members"> | null>(null);
  useEffect(() => {
    if (!eventPreset?.preset) return;
    setP((prev) => {
      beforePreset.current ??= { excludeTags: prev.excludeTags, allergens: prev.allergens, goal: prev.goal, members: prev.members };
      return { ...prev, excludeTags: eventPreset.preset!.excludeTags, allergens: eventPreset.preset!.allergens, goal: eventPreset.preset!.goal || prev.goal, members: prev.members.map((m) => ({ ...m, goal: eventPreset.preset!.goal || m.goal })) };
    });
    track("occasion_preset", { id: eventPreset.id });
  }, [eventPreset?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [collName, setCollName] = useState("");
  // Кто уже собирал неделю — быстрые действия вместо анкеты с нуля: открыть последнюю неделю, собрать
  // следующую по тем же ответам. У вошедшего недели из аккаунта, у гостя — те, что помнит браузер.
  const [lastPlan, setLastPlan] = useState<PlanSummary | null>(() => lastWeekSummary());
  useEffect(() => {
    if (!user) {
      setLastPlan(lastWeekSummary());
      return;
    }
    api.myPlans().then((list) => setLastPlan(list.find((x) => !x.occasion) ?? lastWeekSummary())).catch(() => setLastPlan(lastWeekSummary()));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const nextStart = nextWeekStart(lastPlan?.startDate);
  const quickButton = useRef<HTMLButtonElement>(null);
  const quickSeen = useRef(false);
  const showQuickStart = !compact && home && !sharedDishes.length && !!lastPlan && !eventPreset && !p.collection && !budgetEntry;
  const testBudgetLink = lang === "ru" && home && !budgetEntry && !p.collection && !sp.has("event") && !sp.has("collection");
  const budgetSeen = useRef(false);
  useEffect(() => {
    if (testBudgetLink && budgetVariant && !budgetSeen.current) {
      budgetSeen.current = true;
      track("budget_home_view", { variant: budgetVariant });
    }
  }, [testBudgetLink, budgetVariant]);
  const recordQuickView = useCallback(() => {
    if (quickSeen.current) return;
    quickSeen.current = true;
    track("quick_rebuild_view", { account: !!user, enabled: !quickButton.current?.disabled });
  }, [user]);

  useEffect(() => {
    const button = quickButton.current;
    if (!showQuickStart || !button || quickSeen.current || !window.IntersectionObserver) return;
    let inView = false;
    const check = () => {
      if (!inView || document.hidden || document.querySelector("dialog[open]")) return;
      const rect = button.getBoundingClientRect();
      const x = (Math.max(0, rect.left) + Math.min(window.innerWidth, rect.right)) / 2;
      const y = (Math.max(0, rect.top) + Math.min(window.innerHeight, rect.bottom)) / 2;
      if (button.contains(document.elementFromPoint(x, y))) recordQuickView();
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.5;
      check();
    }, { threshold: 0.5 });
    observer.observe(button);
    // Sheet снимает блокировку прокрутки body при закрытии, даже если кнопка не сдвинулась.
    const sheets = new MutationObserver(check);
    sheets.observe(document.body, { attributes: true, attributeFilter: ["style"] });
    document.addEventListener("visibilitychange", check);
    return () => {
      observer.disconnect();
      sheets.disconnect();
      document.removeEventListener("visibilitychange", check);
    };
  }, [showQuickStart, recordQuickView]);
  useEffect(() => {
    if (!p.collection) return;
    const find = (cs: { id: string; name: string }[]) => cs.find((c) => c.id === p.collection)?.name;
    (user ? api.collections().then(find).catch(() => undefined) : Promise.resolve(undefined)).then((n) => {
      if (n) setCollName(n);
      else api.publicCollections(lang).then((cs) => setCollName(find(cs) ?? "")).catch(() => setCollName(""));
    });
  }, [p.collection, user?.id]);
  useEffect(() => {
    if (!user) return;
    api.family().then((f) => {
      if (f.adults.length === 0 && f.kids.length === 0) return;
      setP((prev) => {
        const family = f.adults.length ? f.adults.map((m) => ({ ...m, slots: m.slots ?? [] })) : prev.members;
        const members = budgetEntry ? budgetMembers(family, prev.adults) : family;
        const kids = grownKids(f.kids);
        const requested = prev.kids.find((k) => k.ageMonths === kidParam);
        if (requested && !kids.some((k) => k.ageMonths === kidParam)) kids.push(requested);
        return cleanDinnerPrefs({
          ...prev, members, adults: members.length, goal: members[0]?.goal ?? prev.goal, kids,
          kcalTarget: personalTarget(members, prev.kcalTarget),
          dinnerPrefs: familyDinnerPrefs(prev, members, kids),
        });
      });
      setFromFamily(true);
    }).catch(() => undefined);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Проверяем выбор до первой записи автоопределённой страны в черновик и cookie.
  const [countryChosen, setCountryChosen] = useState(hasChosenCountry);
  const geoApplied = useRef(false);
  useEffect(() => {
    if (!meta || geoApplied.current) return;
    geoApplied.current = true;
    if (!countryChosen && !budgetEntry && validCountry(meta.geoCountry) && meta.geoCountry !== p.country) {
      setP((prev) => ({ ...prev, country: meta.geoCountry, store: "", region: "", budgetValue: 0 }));
      track("quiz_geo_country", { country: meta.geoCountry });
    }
  }, [meta, countryChosen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Регион или город по IP: подставляем, пока поле пустое и человек его не трогал
  useEffect(() => {
    if (!meta?.geoRegion || p.region || meta.geoCountry !== p.country) return;
    let chosen = false;
    try {
      chosen = localStorage.getItem(localKey(REGION_KEY)) === "1";
    } catch {
      // приватный режим
    }
    if (chosen || !meta.regions.some((r) => r.code === meta.geoRegion)) return;
    setP((prev) => ({ ...prev, region: meta.geoRegion! }));
    track("quiz_geo_region", { region: meta.geoRegion });
  }, [meta]); // eslint-disable-line react-hooks/exhaustive-deps
  const applyMarket = useCallback((country: string, region: string) => {
    setCountryChosen(true);
    setStorePickerExpanded(false);
    originalBudget.current = null;
    setSubmitError(null);
    setP(prev => prev.country !== country
      ? { ...prev, country, store: "", region, budgetValue: 0 }
      : { ...prev, region });
  }, []);
  useEffect(() => {
    function apply(e: Event) {
      const { country, region } = (e as CustomEvent<Preferences>).detail;
      applyMarket(country, region);
    }
    window.addEventListener("racion:preferences", apply);
    return () => window.removeEventListener("racion:preferences", apply);
  }, [applyMarket]);

  // VK has no site header or global preferences dialog. Keep the selection in
  // the current VK profile, including an explicit choice of nationwide prices.
  function chooseMarket(country: string, region: string) {
    writeJSON(REGION_KEY, 1);
    applyMarket(country, region);
  }

  // Страна для SSR-страниц рецептов (цены в валюте): та же cookie читает бэкенд.
  useEffect(() => {
    syncPriceCountry(p.country, countryChosen);
    window.dispatchEvent(new Event("racion:market"));
  }, [p.country, countryChosen]);

  useEffect(() => {
    const b = beforePreset.current;
    writeJSON(KEY, b && eventPreset ? { ...p, excludeTags: b.excludeTags, allergens: b.allergens, goal: b.goal, members: p.members.map((m, i) => ({ ...m, goal: b.members[i]?.goal ?? m.goal })) } : p);
  }, [p, eventPreset]);

  // Вошедшему сразу подставляем всё известное: прошлые ответы из аккаунта (магазин, бюджет, техника…),
  // поверх них — состав семьи из кабинета. Локальный черновик остаётся у гостя.
  // Подставляем один раз на аккаунт (флаг racion.quiz.prefilled): иначе правки в черновике — например,
  // другая страна — откатывались бы при каждом обновлении страницы.
  useEffect(() => {
    if (!user || !user.defaults || Object.keys(user.defaults).length === 0) return;
    let done = "";
    try {
      done = localStorage.getItem(PREFILL_KEY) ?? "";
    } catch {
      // без хранилища подставляем каждый раз
    }
    if (done === user.id) return;
    const d = user.defaults as Partial<Params>;
    setP((prev) => {
      const values = { ...prev, ...d, members: d.members?.length ? d.members : prev.members, wants: d.wants ?? [], have: d.have ?? prev.have ?? [], kids: d.kids ? grownKids(d.kids) : prev.kids };
      if (entry.source === "collection") values.collection = prev.collection;
      const requested = prev.kids.find((k) => k.ageMonths === kidParam);
      if (requested && !values.kids.some((k) => k.ageMonths === kidParam)) values.kids = [...values.kids, requested];
      if (countryChosen || !validCountry(values.country)) {
        if (values.country !== prev.country) values.budgetValue = prev.budgetValue;
        Object.assign(values, { country: prev.country, store: prev.store, region: prev.region });
      }
      if (budgetEntry) Object.assign(values, { country: prev.country, store: prev.store, region: prev.region, collection: "", adults: prev.adults, members: budgetMembers(values.members, prev.adults), budgetMode: prev.budgetMode, budgetValue: prev.budgetValue });
      values.kcalTarget = personalTarget(values.members, values.kcalTarget);
      return cleanDinnerPrefs({ ...values, dinnerPrefs: d.dinnerPrefs?.length ? d.dinnerPrefs : fromCuisine.length ? prev.dinnerPrefs : undefined, buyPantry: d.buyPantry });
    });
    try {
      localStorage.setItem(PREFILL_KEY, user.id);
    } catch {
      // приватный режим
    }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!step) return;
    track("quiz_step", { step, mode: pro ? "pro" : "steps", ...entry });
    goal(`quiz_step_${step}`);
    // При согласии в открытой анкете виден текущий шаг. Предыдущие не воспроизводим.
    const reportCurrent = () => googleEvent("quiz_step", { step, ...entry });
    window.addEventListener("racion:analytics-choice", reportCurrent);
    return () => window.removeEventListener("racion:analytics-choice", reportCurrent);
  }, [step, entry, pro]);

  useLayoutEffect(() => {
    if (!step) return;
    titleRef.current?.focus({ preventScroll: true });
    // На телефоне новый вопрос открывается в своём контейнере с нулевой прокруткой.
    if (!pro && (home || !window.matchMedia("(max-width: 860px)").matches)) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [step, home, pro]);

  useLayoutEffect(() => {
    if (submitError && window.matchMedia("(max-width: 860px)").matches) {
      submitErrorRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [submitError]);

  // Одноразовые подсказки уже в черновике. При обновлении страницы они
  // не должны возвращать удалённого ребёнка и затирать новый бюджет.
  useEffect(() => {
    if (!sp.has("kid") && !sp.has("weeklyBudget") && !sp.has("collection")) return;
    const next = new URLSearchParams(sp);
    if (next.get("collection")) next.set("source", "collection");
    for (const key of ["kid", "weeklyBudget", "budgetCountry", "adults", "collection"]) next.delete(key);
    setSp(next, { replace: true, state: sharedState });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (n: number) => {
    const next = new URLSearchParams(sp);
    next.set("s", String(n));
    setSp(next, { state: sharedState });
  };
  const changeMode = (nextPro: boolean) => {
    if (busy || nextPro === pro) return;
    try { localStorage.setItem(localKey(quizModeKey), nextPro ? "pro" : "steps"); } catch { /* только в этой вкладке */ }
    const next = new URLSearchParams(sp);
    next.delete("mode");
    if (sp.has("mode")) setSp(next, { replace: true, state: sharedState });
    setEditing(0);
    setPro(nextPro);
    window.scrollTo({ top: 0 });
    track("quiz_mode", { mode: nextPro ? "pro" : "steps" });
  };
  // Меню только для детей: шаг цели пустой (цели у взрослых), его пропускаем в обе стороны.
  const skipGoal = p.members.length === 0;
  // малыш до 3 лет, которому что-то готовят: ему лучше свежее каждый день, заготовки — для взрослых
  const youngCooked = p.kids.some((k) => k.ageMonths < 36 && k.feeding !== "milk");
  const nextStep = step + 1 === 3 && skipGoal ? 4 : step + 1;
  const prevStep = step - 1 === 3 && skipGoal ? 2 : step - 1;
  useEffect(() => {
    if (step !== 3 || !skipGoal) return;
    if (pro) setEditing(0);
    else {
      const next = new URLSearchParams(sp);
      next.set("s", "4");
      setSp(next, { replace: true, state: sharedState });
    }
  }, [step, skipGoal, setSp, sp, pro, sharedState]);
  const originalBudget = useRef<{ value: number; multiplier: number } | null>(null);
  const set = (patch: Partial<Params>) => {
    if (patch.budgetValue !== undefined && !patch.budgetMode) originalBudget.current = null;
    setSubmitError(null);
    setP((prev) => cleanDinnerPrefs({ ...prev, ...patch }));
  };

  const country = useMemo(() => meta?.countries.find((c) => c.code === p.country), [meta, p.country]);
  const stores = useMemo(() => storesForRegion(meta?.stores ?? [], p.country, p.region), [meta, p.country, p.region]);
  const hasMoreStores = step === 1 && stores.length > 6;
  const compactStores = hasMoreStores && !storePickerExpanded;
  const selectedOutsideFirstSix = stores.findIndex((s) => s.code === p.store) >= 6;
  useEffect(() => {
    if (!hasMoreStores || storePickerExposure.current || !window.matchMedia("(max-width: 600px)").matches) return;
    storePickerExposure.current = true;
    track("quiz_store_picker_view", { variant: storePickerVariant });
  }, [hasMoreStores, storePickerVariant]);
  useEffect(() => {
    if (meta && !stores.some(s => s.code === p.store)) {
      // В Японии используется один ориентир цен, выбирать сеть не требуется.
      const store = stores.length === 1 && stores[0].code === "jp_average" ? stores[0].code : "";
      if (p.store !== store) setP(prev => prev.country === p.country && prev.store === p.store ? { ...prev, store } : prev);
    }
  }, [meta, stores, p.country, p.store]);
  // Семья: список едоков; adults и goal хранятся для совместимости и выводятся из списка.
  const setMembers = (members: Member[], removed?: number) => set({
    members, adults: members.length, goal: members[0]?.goal ?? p.goal, kcalTarget: personalTarget(members, p.kcalTarget),
    ...(removed !== undefined && { dinnerPrefs: removeDinnerGuest(p, "adult", removed) }),
  });
  const updateMember = (i: number, patch: Partial<Member>) => {
    const members = p.members.map((m, j) => (j === i ? editAdult(m, patch) : m));
    if (patch.mom !== undefined && patch.mom !== p.members[i].mom && members.length === 1) {
      set({ members, goal: members[0].goal, kcalTarget: 0 });
    } else setMembers(members);
  };
  const setMemberGoal = (i: number, goal: string) => {
    if (p.members.length === 1 && p.members[i].goal !== goal) {
      set({ members: [editAdult(p.members[i], { goal })], goal, kcalTarget: 0 });
    } else updateMember(i, { goal });
  };
  const toggleMemberSlot = (i: number, slot: string) => {
    const m = p.members[i];
    const all = meta?.slots.map((s) => s.id) ?? [];
    const cur = m.slots.length === 0 ? all : m.slots;
    const next = cur.includes(slot) ? cur.filter((x) => x !== slot) : [...cur, slot];
    if (next.length === 0) return; // хотя бы один приём дома
    updateMember(i, { slots: next.length === all.length ? [] : next });
  };
  const missingMeal = p.members.some(m => m.slots.length && !m.slots.some(s => p.slots.includes(s)));
  const dinner = dinnerText(lang);
  const cuisineApplied = fromCuisine.length === p.dinnerPrefs?.length &&
    fromCuisine.every(c => p.dinnerPrefs?.some(d => d.for === "family" && d.style === c.style));
  const canNext = stepReady(step, p, stores, meta, missingMeal);
  const required = firstIncomplete(p, stores, meta, missingMeal);
  const weeks = nextMondays(4, lang, t("quiz.week.this"), t("quiz.week.next"));
  const selectedWeek = weeks.find(w => w.iso === p.startDate) ?? weeks[0];
  const week = selectedWeek.label;
  const start = selectedWeek === weeks[0] ? undefined : selectedWeek.iso;
  const weekStart = new Date(selectedWeek.iso + "T12:00:00");
  const weekKids = p.kids.map(k => k.eer ? grownKid(k, weekStart) : k);
  const expired = p.kids.some((k, i) => k.eer && !weekKids[i].eer);
  const multiplier = budgetMultiplier({ ...p, kids: weekKids });
  const weekly = p.budgetMode === "week";
  const converted = weekly ? p.budgetValue / multiplier : p.budgetValue * multiplier;
  const invalidBudget = p.budgetValue < 0 || p.budgetValue > budgetLimit;
  const rubles = p.country === "RU";
  const perDay = rubles ? rubleBudgets : (country?.presets ?? meta?.budgetPresets ?? []).map(b => b.perDay);
  const precision = 10 ** (country?.decimals ?? 0);
  const scaleBudget = (value: number) => weekly ? Math.round(value * multiplier * precision) / precision : value;
  const presets = step === 7 ? perDay.map(scaleBudget).map(value => ({ value, label: money(value, country, lang) })) : [];
  const budgetPlaceholder = country?.default ? String(scaleBudget(country.default)) : "";
  const budgetLabel = t(weekly ? "quiz.budget.aria.week" : "quiz.budget.aria.day");
  const budgetMax = Math.min(budgetLimit, Math.ceil(Math.max(1, ...presets.map(b => b.value), rubles ? scaleBudget(2000) : 0, p.budgetValue)));
  const sliderValue = Math.min(budgetMax, Math.max(0, p.budgetValue));
  const sliderStep = rubles || p.country === "JP" ? (weekly ? 100 : 10) : country?.decimals ? 0.5 : 1;
  const budgetText = String(p.budgetValue || budgetPlaceholder);
  const ru = lang === "ru";
  function changePeriod(mode: Params["budgetMode"]) {
    if (p.budgetMode === mode) return;
    // Если сумму не меняли, обратное переключение не теряет рубли при округлении.
    const value = originalBudget.current?.multiplier === multiplier
      ? originalBudget.current.value : Math.round(converted * precision) / precision;
    originalBudget.current = { value: p.budgetValue, multiplier };
    set({ budgetMode: mode, budgetValue: value });
  }

  // startDate — для «Собрать следующую неделю»: неделя сразу после последней, а не та же самая
  const submit = async (startDate?: string) => {
    if (busy) return;
    setBusy(true);
    setSubmitError(null);
    if (startDate) {
      recordQuickView();
      track("quick_rebuild", { account: !!user });
    }
    track("plan_submit", { ...entry, mode: pro ? "pro" : "steps", country: p.country, store: p.store, region: p.region, adults: p.adults, kids: p.kids.length, goal: p.goal, budgetMode: p.budgetMode, budgetValue: p.budgetValue });
    try {
      const plan = await (compact?.createPlan ?? api.createPlan)({ ...p, lang, startDate: startDate ?? start }, useShared && sharedDishes.length ? sharedDishes : undefined, memoryFor(p, user?.id));
      if (startDate) track("quick_rebuild_created", { account: !!user });
      rememberNames(plan);
      const recipeResult = fromRecipe ? {
        recipePreferred: useShared,
        recipeIncluded: plan.days.some(day => day.dishes.some(d => d.recipeId === sharedDishes[0])),
      } : {};
      track("plan_created", { ...entry, ...recipeResult, mode: pro ? "pro" : "steps", id: plan.id, cost: plan.totals.cost, ...(kidEntry && { source: kidEntry.source, age: kidEntry.age }) });
      if (user) api.updateMe({ defaults: p }).catch(() => {});
      if (compact) compact.onPlan(plan);
      else nav(localizedPath(lang, `/plan/${plan.id}`), { state: { plan } });
    } catch (e) {
      setSubmitError((e as Error).message);
      setBusy(false);
    }
  };

  const locations = useMemo(() => {
    if (!standalone || !meta) return [];
    const regions = meta.regions ?? [];
    const parents = new Map(regions.map(r => [r.code, r.name]));
    return regions.filter(r => r.kind !== "rf")
      .map(r => ({ value: r.code, label: r.name, sub: r.kind === "city" ? parents.get(r.parent) : undefined }))
      .sort((a, b) => a.label.localeCompare(b.label, "ru"));
  }, [standalone, meta]);
  const regionName = meta?.regions.find(r => r.code === p.region && r.kind !== "rf")?.name ?? t("quiz.region.all");
  const showIntro = !sharedDishes.length && !eventPreset && !p.collection && !(eventId && !occasions.length);
  const [sharedLabel, sharedHint] = fromRecipe
    ? [t("recipe.plan.prefer"), t("recipe.plan.hint")]
    : sharedWeekText(lang);
  const selectedRecipe = picked?.id === dish ? picked : undefined;
  const suggestAirfryer = recipePreview && (
    (fromRecipe && useShared && (selectedRecipe?.equipment?.includes("airfryer") ?? sp.get("equipment") === "airfryer")) ||
    (entry.source === "collection" && !!p.collection && sp.get("equipment") === "airfryer")
  );
  const sharedChoice = (sharedDishes.length > 0 || suggestAirfryer) && (
    <div className="quiz-shared">
      {selectedRecipe && <div className="quiz-recipe">
        {selectedRecipe.image && <img src={selectedRecipe.image} alt="" width="60" height="52" />}
        <span>{selectedRecipe.title}</span>
      </div>}
      {sharedDishes.length > 0 && <Switch label={sharedLabel} sub={sharedHint} checked={useShared} onChange={setUseShared} />}
      {suggestAirfryer && <div className={fromRecipe ? "quiz-appliance" : undefined}>
        <Switch label={t("recipe.plan.airfryer")}
          sub={fromRecipe && !p.equipment.includes("airfryer") ? t("recipe.plan.needsAppliance") : undefined}
          checked={p.equipment.includes("airfryer")}
          onChange={on => set({equipment: on ? [...new Set([...p.equipment, "airfryer"])] : p.equipment.filter(id => id !== "airfryer")})} />
      </div>}
    </div>
  );
  const landing = home && showIntro;
  const updateKid = (i: number, patch: Partial<Child>) => set({ kids: p.kids.map((k, j) => (j === i ? editChild(k, patch) : k)) });
  const addKid = () => set({ kids: [...p.kids, { id: kidId(), ageMonths: 60, ageAt: ymNow(), feeding: "shared", sharesMeals: false, formula: false, formulaBrand: "", formulaMl: 0 }] });

  const household = { p, meta, set, focusKid, setMembers, updateMember, toggleMemberSlot, setMemberGoal, updateKid, addKid, presetKcal, Switch };
  const budgetTitle = skipGoal ? t("quiz.q7.kids") : ru ? "Сколько потратим?" : t("quiz.q7");
  const titles = ["", t("quiz.q1"), t("quiz.q2"), t("quiz.q3"), t("quiz.q4"), t("cook.products"), cookingTitle(lang), budgetTitle];
  const Heading = pro || landing ? "h2" : "h1";
  const title = <Heading className="quiz__title" ref={titleRef} tabIndex={-1}>{titles[step]}</Heading>;
  const question = pro ? null : title;
  const content = (
    <>
        {step === 1 && (
          <section className={stepClass + " home-store"} key="s1">
            {question}
            <div className="home-location" data-select-bounds={standalone ? "" : undefined}>
              <div className="quiz__group">
                <label className="quiz__label" htmlFor="country">{t("quiz.country")}</label>
                {standalone ? <Select id="country" aria-label={t("quiz.country")} searchable
                  value={p.country} placeholder={p.country}
                  options={(meta?.countries ?? []).map(c => ({ value: c.code, label: (c.label || c.code) + " · " + c.symbol }))}
                  onChange={code => chooseMarket(code, code === p.country ? p.region : "")}/>
                : <button type="button" id="country" data-preferences="country" aria-haspopup="dialog" className="apple-select__trigger pref-field">
                  <span>{country ? country.label + " · " + country.symbol : p.country}</span><ChevronDown size={16} aria-hidden />
                </button>}
              </div>
              {(country?.hasRegions ?? (p.country === "RU")) && <div className="quiz__group">
                <label className="quiz__label" htmlFor="region-search">{t("quiz.region")}</label>
                {standalone ? <Select id="region-search" aria-label={t("quiz.region")} searchable
                  value={p.region === "643" ? "" : p.region} placeholder={regionName}
                  options={[{ value: "", label: t("quiz.region.all") }, ...locations]}
                  onChange={code => chooseMarket(p.country, code)}/>
                : <button type="button" id="region-search" data-preferences="region" aria-haspopup="dialog" className="apple-select__trigger pref-field">
                  <span>{regionName}</span><ChevronDown size={16} aria-hidden />
                </button>}
              </div>}
            </div>
            <div id="quiz-stores" className={"tiles" + (p.country === "JP" ? " tiles--estimate" : "")} role="radiogroup" aria-label={t("quiz.store")}>
              {meta
                ? stores.map((s, index) => (
                    <button key={s.code} type="button" role="radio" aria-checked={p.store === s.code}
                      className={"tile" + (p.store === s.code ? " is-on" : "") + (compactStores && index >= (selectedOutsideFirstSix ? 5 : 6) && p.store !== s.code ? " quiz__store-extra" : "")}
                      onClick={() => set({ store: s.code })}>
                      {p.store === s.code && <span className="home-store__check"><Check size={12} strokeWidth={3} aria-hidden /></span>}
                      <span className="tile__logo">
                        {s.code === "jp_average" ? <strong aria-hidden>{s.name}</strong> : <StoreMark code={s.code} name={s.name} />}
                      </span>
                      <span>
                        <span className="visually-hidden">{s.name}</span>
                        <span className="tile__sub">{s.note}</span>
                      </span>
                    </button>
                  ))
                : Array.from({ length: p.country === "JP" ? 1 : 6 }, (_, i) => <div key={i} className="skeleton" />)}
            </div>
            {(hasMoreStores || (!meta && p.country !== "JP")) && (
              <button type="button" className="btn quiz__store-toggle" disabled={!meta} aria-controls="quiz-stores"
                aria-expanded={storePickerExpanded} onClick={() => {
                  if (!storePickerExpanded) track("quiz_store_picker_expand");
                  setStorePickerExpanded(!storePickerExpanded);
                }}>
                {t(storePickerExpanded ? "quiz.stores.fewer" : "quiz.stores.all")} <ChevronDown size={16} aria-hidden />
              </button>
            )}
            {(!meta || country) && <p className="quiz__hint">{t(priceHintKey(p.country))}</p>}
          </section>
        )}

        {step === 2 && (
          <section className={stepClass} key="s2">
            {question}
            <p className="quiz__hint">{fromFamily ? t("quiz.family.from") : copy.familyHint}</p>
            <QuizHousehold {...household} />
          </section>
        )}

        {step === 3 && (
          <section className={stepClass} key="s3">
            {question}
            <p className="quiz__hint">{copy.goalHint}</p>
            <QuizGoals {...household} />
          </section>
        )}

        {step === 4 && (
          <section className={stepClass} key="s4">
            {question}
            <QuizAllergies p={p} set={set} meta={meta} />
          </section>
        )}

        {step === 5 && (
          <section className={stepClass} key="s5">
            {question}
            <QuizProducts p={p} set={set} meta={meta} />
          </section>
        )}

        {step === 6 && (
          <section className={stepClass} key="s6">
            {question}
            <QuizCooking p={p} set={set} meta={meta} skipGoal={skipGoal} missingMeal={missingMeal} youngCooked={youngCooked} pro={pro} />
          </section>
        )}

        {step === 7 && (
          <section className={stepClass + " quiz-budget"} key="s7">
            {question}
            <p className="quiz__hint">{skipGoal ? t("quiz.q7.kids.hint") :
              ru ? "Укажи сумму на продукты с учётом целых упаковок." : copy.budgetHint}</p>
            {!skipGoal && <>
              <div className="segmented" role="radiogroup" aria-label={t("quiz.budget.mode")}
                onKeyDown={e => {
                  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
                  e.preventDefault();
                  const toWeek = e.key === "Home" || (e.key !== "End" && !weekly);
                  changePeriod(toWeek ? "week" : "perPersonDay");
                  e.currentTarget.querySelector<HTMLButtonElement>(toWeek ? "#budget-week" : "#budget-day")?.focus();
                }}>
                <button id="budget-week" type="button" role="radio" aria-checked={weekly} tabIndex={weekly ? 0 : -1}
                  onClick={() => changePeriod("week")}>{t("quiz.budget.week")}</button>
                <button id="budget-day" type="button" role="radio" aria-checked={!weekly} tabIndex={weekly ? -1 : 0}
                  onClick={() => changePeriod("perPersonDay")}>{ru ? "На одного в день" : t("quiz.budget.perDay")}</button>
              </div>
              <label className="money" htmlFor="budget">
                <input
                  id="budget"
                  className="money__input ym-disable-keys"
                  type="number"
                  inputMode={country?.decimals ? "decimal" : "numeric"}
                  max={budgetLimit}
                  aria-invalid={invalidBudget}
                  aria-describedby={invalidBudget ? "budget-error" : "budget-converted"}
                  min={0}
                  step={1 / precision}
                  placeholder={budgetPlaceholder}
                  value={p.budgetValue || ""}
                  style={{ width: Math.max(1, budgetText.length) + 0.25 + "ch" }}
                  onChange={e => {
                    const value = Number(e.target.value) || 0;
                    set({ budgetValue: p.country === "JP" ? Math.round(value) : value });
                  }}
                  aria-label={budgetLabel}
                />
                <span className="money__unit" aria-hidden>
                  {country?.symbol ?? currencySymbol(p.country)} {ru ? (weekly ? "/ нед." : "/ день") : t(weekly ? "quiz.budget.unit.week" : "quiz.budget.unit.day")}
                </span>
              </label>
              <div className="quiz-budget-scale">
                {invalidBudget ?
                  <span id="budget-error" className="error-inline" role="alert">{copy.range} · {1 / precision} – {country ? money(budgetLimit, country, lang) : budgetLimit}</span> :
                  <span id="budget-converted" aria-live="polite">
                    {country && p.budgetValue > 0
                      ? weekly ? t("totals.budget.day", { v: approx(converted, country, lang) }) : approx(converted, country, lang) + " " + t("totals.budget.week")
                      : ru ? "Введи сумму или выбери вариант ниже" : t("quiz.budget.presets")}
                  </span>}
                <input type="range" min={0} step={sliderValue % sliderStep ? 1 / precision : sliderStep}
                  max={budgetMax} value={sliderValue} onChange={e => set({ budgetValue: Number(e.target.value) })}
                  style={{ "--budget-position": (sliderValue / budgetMax * 100) + "%" } as CSSProperties}
                  aria-label={budgetLabel} aria-valuetext={country ? money(sliderValue, country, lang) : undefined} />
              </div>
              <div className={"quiz-budget-buttons" + (presets.some(b => b.label.length > 8) ? " quiz-budget-buttons--long" : "")}
                role="group" aria-label={t("quiz.budget.presets")}>
                {presets.map(({ value, label }) => (
                  <button key={value} type="button" aria-pressed={p.budgetValue === value}
                    onClick={() => set({ budgetValue: value })}>
                    {label}
                  </button>
                ))}
              </div>
            </>}
            <div className="quiz-budget-card">
              <div className="quiz-budget-week">
                <label htmlFor="start"><CalendarDays size={19} aria-hidden />{t("coll.week.short")}</label>
                <Select id="start" aria-label={t("quiz.week")} value={start ?? ""} onChange={v => set({ startDate: v || undefined })}
                  options={weeks.map((m, i) => ({ value: i === 0 ? "" : m.iso, label: m.label, sub: m.sub }))} />
              </div>
              {!skipGoal && <Switch label={t("quiz.compact")} sub={ru ? "Повторять продукты в разных блюдах" : t("quiz.compact.sub")}
                checked={!!p.compact} onChange={v => set({ compact: v })} />}
            </div>
            {expired && <p className="quiz__note" role="status">{t("energy.expired")}</p>}
            {!pro && sharedChoice}
            {!skipGoal && ru && <p className="quiz-budget-note">Цены примерные. Если покупка выйдет дороже, покажем разницу.</p>}
            {!pro && submitError && (
              <p ref={submitErrorRef} className="error-inline" role="alert">
                <AlertCircle size={18} aria-hidden /> {submitError}
              </p>
            )}
          </section>
        )}
    </>
  );

  const errorNote = metaError && <p className="error-inline" role="alert"><AlertCircle size={18} aria-hidden /> {metaError}</p>;
  const form = <>
      <div className="quiz">
        <QuizModeSwitch pro={pro} change={changeMode} busy={busy} />
        {!pro && (
          <div className="quiz__progress" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step} aria-label={t("quiz.step", { n: step, total: STEPS })}>
            {Array.from({ length: STEPS }, (_, i) => <span key={i} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-current" : ""} />)}
          </div>
        )}
        {home && errorNote}
        {home && (
          <div className="quiz-intro">
            {sharedChoice}
            {showQuickStart && lastPlan && (
              <div className="quickstart" aria-label={t("quick.title")}>
                <Link className="quickstart__card" to={localizedPath(lang, `/plan/${lastPlan.id}`)} onClick={() => track("quick_open_plan", { account: !!user })}>
                  <span className="quickstart__icon"><CalendarDays size={20} aria-hidden /></span>
                  <span><b>{t("quick.open")}</b><small>{lastPlan.title || t("plan.title", { range: weekRange(lastPlan.startDate, lang) })} · {lastPlan.items} {tn("items", lastPlan.items)}{lastPlan.checked > 0 ? ` · ${t("quick.bought", { n: lastPlan.checked })}` : ""}</small></span>
                </Link>
                <button ref={quickButton} type="button" className="quickstart__card" disabled={busy || !meta || !p.store} onClick={() => {
                  if (!required) void submit(nextStart);
                  else if (pro) setEditing(required);
                  else go(required);
                }}>
                  <span className="quickstart__icon"><RefreshCw size={20} aria-hidden /></span>
                  <span><b>{t("quick.next")}</b><small>{required ? titles[required] : t("quick.next.sub", { range: weekRange(nextStart, lang), store: stores.find((s) => s.code === p.store)?.name ?? p.store })}</small></span>
                </button>
                {!pro && submitError && <p className="error-inline" role="alert"><AlertCircle size={18} aria-hidden /> {submitError}</p>}
              </div>
            )}
            {eventPreset && (
              <p className="quiz__preset">
                <OccasionIcon name={eventPreset.icon} size={15} /> {eventPreset.title}: {eventPreset.lead}
              </p>
            )}
            {p.collection && collName && (
              <p className="quiz__preset">
                <FolderOpen size={15} aria-hidden /> {t("quiz.collection", { name: collName })} — {t("quiz.collection.hint")}
                <button type="button" className="btn btn-link btn-sm" onClick={() => set({ collection: undefined })}>{t("cancel")}</button>
              </p>
            )}
            {budgetEntry && <p className="quiz__preset">{t("growth.budget.week")} · {p.budgetValue.toLocaleString(lang)} {country?.symbol}</p>}
            {fromCuisine.length > 0 && dinnerGuests(p).length > 0 && (
              <div className="dinner-entry" role="status">
                <span>{dinner.title} · <strong>{fromCuisine.map(c => dinner.styles[c.style]).join(", ")}</strong></span>
                {cuisineApplied ? <Check size={18} aria-hidden /> : (
                  <button type="button" className="btn btn-soft btn-sm" data-apply-cuisine
                    onClick={() => set({ dinnerPrefs: fromCuisine })}>{dinner.apply}</button>
                )}
              </div>
            )}
          </div>
        )}
        {pro ? (
          <>
            <QuizOverview secondaryHeading={landing} p={p} meta={meta} country={country} stores={stores} week={week} busy={busy} missingMeal={missingMeal} open={setEditing} />
            {expired && !editing && <p className="quiz__note" role="status">{t("energy.expired")}</p>}
            {submitError && <p className="error-inline" role="alert"><AlertCircle size={18} aria-hidden />{submitError}</p>}
            {editing > 0 && (
              <Sheet open onClose={() => setEditing(0)} title={titles[step]} closeLabel={t("close")}>
                <div className="quiz-editor">
                  {title}
                  {content}
                  <div className="quiz-editor__bar">
                    <button className="btn btn-primary" type="button" disabled={!canNext} onClick={() => setEditing(0)}>{copy.done}</button>
                  </div>
                </div>
              </Sheet>
            )}
          </>
        ) : home ? content : (
          <div className="quiz__scroll" key={step}>
            {errorNote}
            {content}
          </div>
        )}
      </div>
      <div className="actionbar actionbar--flow">
        <div className="actionbar__inner">
          {!pro && step > 1 && (
            <button type="button" className="btn btn-ghost" onClick={() => go(prevStep)} aria-label={t("back")}>
              <ArrowLeft size={20} aria-hidden />
            </button>
          )}
          {(pro || step === STEPS) && required && (pro || required !== step) ? (
            <button type="button" className="btn btn-primary" disabled={busy || !meta} onClick={() => pro ? setEditing(required) : go(required)}>
              <span>{titles[required]}</span><ArrowRight size={18} aria-hidden />
            </button>
          ) : !pro && step < STEPS ? (
            <button type="button" className="btn btn-primary" disabled={!canNext || !meta} onClick={() => {
              if (step === 1 && storePickerExposure.current && window.matchMedia("(max-width: 600px)").matches) {
                track("quiz_store_picker_next", { variant: storePickerVariant });
              }
              go(nextStep);
            }}>
              <span>{t("next")}</span>
              <ArrowRight size={18} aria-hidden />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={!canNext || !meta || busy} onClick={() => void submit()} aria-busy={busy}>
              {busy ? (
                <>
                  <ReceiptLoader label={t("quiz.busy")} /><span>{t("quiz.busy")}</span>
                </>
              ) : (
                <>
                  <ChefHat size={18} aria-hidden /><span>{t("quiz.submit")}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
  </>;

  if (compact) return (
    <div ref={siteRef} hidden={compact.hidden} className={home ? "showcase quiz-site" : "showcase quiz-site quiz-site--flow"}>
      <div className={"shell quiz-shell" + (home ? " quiz-shell--home" : " quiz-shell--flow") + (pro ? " quiz-shell--pro" : "")}>
        {compact.header}
        <main className={home ? "home-stage" : "quiz-focus"}>
          {home && compact.cover(weekRange(selectedWeek.iso, lang))}
          <div id="home-planner" className="home-planner">{form}</div>
        </main>
      </div>
      {compact.navigation}
    </div>
  );
  return (
    <div ref={siteRef} className={home ? "showcase quiz-site" : "showcase quiz-site quiz-site--flow"}>
      <div className={"shell quiz-shell" + (home ? " quiz-shell--home" : " quiz-shell--flow") + (pro ? " quiz-shell--pro" : "")}>
        <ShowcaseHeader planner />
        <InstallNudge />
        <main className={landing ? "home-stage" : "quiz-focus"}>
          {landing && <HomePreview sample={meta?.sample} country={country} loading={!meta && !metaError} />}
          <div id="home-planner" className="home-planner">{form}</div>
        </main>
        {home && <div className="home-extras">
          {showIntro && (
            <>
              <ServiceMenu />
              {testBudgetLink && budgetVariant === "link" && (
                <a className="quiz-budget-link" href="/collection/budget-week" onClick={() => track("budget_home_click")}>
                  <CalendarDays size={18} aria-hidden />{t("growth.budget.action")}<ChevronRight size={16} aria-hidden />
                </a>
              )}
            </>
          )}
          {occasions.length > 0 && !eventPreset && (
            <section className="quiz__alt" aria-label={t("occ.pick")}>
              <h2 className="quiz__alt-title">{t("occ.pick")}</h2>
              <div className="chips">
                {occasions.filter((o) => !o.countries?.length || o.countries.includes(p.country)).map((o) => (
                  <Link key={o.id} to={`/event/${o.id}`} className={"chip chip--sm chip--go" + (o.season ? " chip--season" : "")} onClick={() => track("occasion_open", { id: o.id })}>
                    <OccasionIcon name={o.icon} size={14} /> {o.title} <ChevronRight size={14} aria-hidden className="chip__go" />
                  </Link>
                ))}
              </div>
            </section>
          )}
          {!eventPreset && <HomeFeatures country={country} />}
          {!eventPreset && <SocialChannels placement="home" />}
        </div>}
        <SiteFooter showSocialChannels={!home || !!eventPreset} />
      </div>
    </div>
  );
}

function Switch({ label, sub, checked, onChange }: { label: string; sub?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className="switch" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span className="switch__text">
        {label}
        {sub && <span className="switch__sub">{sub}</span>}
      </span>
      <span className="switch__track" aria-hidden>
        <span className="switch__knob" />
      </span>
    </button>
  );
}
