import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, Baby, CalendarDays, Check, ChefHat, ChevronRight, FolderOpen, Home, MapPin, Plus, RefreshCw, Search, Trash2, Unlock, User, X } from "lucide-react";
import { Link } from "react-router-dom";
import { ServiceButton, ServiceMenu } from "../components/ServiceMenu";
import { OccasionIcon } from "./Occasion";
import { SiteFooter } from "../components/SiteFooter";
import { SocialChannels } from "../components/SocialChannels";
import { InstallNudge } from "../components/InstallSheet";
import { TopBar } from "../components/TopBar";
import { Select } from "../components/Select";
import { StoreMark, WITH_LOGO } from "../components/StoreMark";
import { EquipmentIcon } from "../components/EquipmentIcon";
import { EnergyCalculator } from "../components/EnergyCalculator";
import { DinnerPreferences } from "../components/DinnerPreferences";
import { dinnerText } from "../i18n/dinner";
import { cleanDinnerPrefs, cuisineEntry, dinnerGuests, familyDinnerPrefs, removeDinnerGuest } from "../lib/dinner";
import { ReceiptLoader } from "../components/ReceiptLoader";
import { Welcome } from "../components/Welcome";
import { api } from "../lib/api";
import { track, goal } from "../lib/analytics";
import { writeJSON } from "../lib/storage";
import { rememberNames } from "../lib/names";
import { readDraft } from "../lib/draft";
import { approx, money, weekRange } from "../lib/format";
import { lastWeekSummary, nextWeekStart } from "../lib/weeks";
import type { Child, Member, Meta, OccasionView, Params, PlanSummary } from "../lib/types";
import { APPETITES, MOM_STATES, storesForRegion } from "../lib/types";
import { useAuth } from "../lib/auth";
import { intlLocale, langCountry, useT, type Lang } from "../i18n";
import { ageOptions, feedingOptions, formulaMlByAge, grownKids, kidId, medicalFormula, ymNow } from "../lib/kids";
import { KidAway } from "../components/KidAway";
import { FormulaFeeds } from "../components/FormulaFeeds";
import { MealSources } from "../components/MealSources";
import { KidAllergens } from "../components/KidAllergens";
import { KidSex } from "../components/KidSex";
import { WeaningPicker } from "../components/Weaning";
import { HomeFeatures } from "../components/HomeFeatures";

const KEY = "racion.quiz.v4";
const COUNTRY_KEY = "racion.country.chosen"; // страна выбрана вручную, по IP не переопределяем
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
  return members.length === 1 && members[0].goal && members[0].goal !== "none" ? target : 0;
}

function readBudgetEntry(sp: URLSearchParams) {
  const adults = Number(sp.get("adults"));
  const amount = Number(sp.get("weeklyBudget"));
  const country = sp.get("budgetCountry") ?? "";
  if (!Number.isInteger(adults) || adults < 1 || adults > 8 || !Number.isInteger(amount) || amount < 1 || amount > 100_000_000 || !/^[A-Z]{2}$/.test(country)) return null;
  return { adults, amount, country };
}

function budgetMembers(members: Member[], count: number) {
  return Array.from({ length: count }, (_, i) => members[i] ?? { ...EMPTY_MEMBER });
}

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

// Ближайшие понедельники: с какой недели планируем.
function nextMondays(n: number, lang: Lang, thisWeek: string, nextWeek: string): { iso: string; label: string }[] {
  const out: { iso: string; label: string }[] = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const wd = d.getDay();
  const delta = wd === 1 ? 0 : (8 - wd) % 7;
  d.setDate(d.getDate() + delta);
  const f = (x: Date) => x.toLocaleDateString(intlLocale(lang), { day: "numeric", month: "short" }).replace(/\.$/, "").replace(".", "");
  for (let i = 0; i < n; i++) {
    const a = new Date(d);
    a.setDate(d.getDate() + i * 7);
    const b = new Date(a);
    b.setDate(a.getDate() + 6);
    const iso = `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, "0")}-${String(a.getDate()).padStart(2, "0")}`;
    const tail = i === 0 ? ` ${delta === 0 ? thisWeek : nextWeek}` : "";
    out.push({ iso, label: `${f(a)} – ${f(b)}${tail}` });
  }
  return out;
}

// Сумма в валюте страны для подсказок и поля бюджета.
export function Quiz() {
  const nav = useNavigate();
  const { user } = useAuth();
  const { t, tn, lang } = useT();
  const [sp, setSp] = useSearchParams();
  // При смене шага URL меняется. Сохраняем только известные точки входа.
  const [entry] = useState(() => {
    const source = sp.get("source");
    return source === "recipe" || source === "shared_plan" || source === "menu_card" ? { source } : {};
  });
  const [kidEntry] = useState(() => {
    const source = sp.get("source");
    const age = Number(sp.get("kid"));
    return sp.has("kid") && Number.isInteger(age) && age >= 0 && age <= 204 && (source === "kid_menu" || source === "kid_collection")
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
    if (lang !== "ru") return null;
    try {
      const key = "racion.budget-entry.v1";
      const saved = localStorage.getItem(key);
      if (saved === "link" || saved === "control") return saved;
      const choice = Math.random() < 0.5 ? "link" : "control";
      localStorage.setItem(key, choice);
      return choice;
    } catch { return null; }
  });
  const step = Math.min(STEPS, Math.max(1, Number(sp.get("s") ?? 1) || 1));
  // Шаг, с которого открыли страницу, появляется без анимации: первый шаг уже был в HTML (home-pages.mjs),
  // и затухание из нуля выглядело бы миганием. Дальше переходы между шагами анимируются как обычно.
  const still = useRef<number | null>(step);
  useEffect(() => {
    if (step !== still.current) still.current = null;
  }, [step]);
  const stepClass = "quiz__step" + (step === still.current ? " quiz__step--still" : "");

  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [storePickerVariant] = useState(() => {
    try {
      const key = "racion.store-picker.variant";
      const saved = localStorage.getItem(key);
      if (saved === "full" || saved === "short") return saved;
      const variant = Math.random() < 0.5 ? "full" : "short";
      localStorage.setItem(key, variant);
      return variant;
    } catch { return "full"; }
  });
  const [storePickerExpanded, setStorePickerExpanded] = useState(false);
  const storePickerExposure = useRef(false);
  const [p, setP] = useState<Params>(() => {
    const stored = readDraft();
    const init = { ...DEFAULTS, country: langCountry(lang), ...stored };
    if (!stored.members || stored.members.length === 0) {
      // ответы старого квиза или из аккаунта: N одинаковых взрослых с общей целью
      // взрослых может не быть, если есть дети: «меню только для ребёнка»
      init.members = Array.from({ length: Math.max(init.kids?.length ? 0 : 1, init.adults) }, () => ({ ...EMPTY_MEMBER, goal: init.goal }));
    }
    init.kids = grownKids(init.kids);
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
    if (sp.has("kid") && Number.isInteger(kidAge) && kidAge >= 0 && kidAge <= 204 && !init.kids.some((k) => k.ageMonths === kidAge)) {
      const opts = feedingOptions(kidAge);
      init.kids = [...init.kids, { ageMonths: kidAge, ageAt: ymNow(), feeding: opts.includes("separate") ? "separate" : opts[0], sharesMeals: false, formula: false, formulaBrand: "", formulaMl: 0 }];
    }
    if (!init.wants) init.wants = [];
    if (!init.have) init.have = [];
    if (fromCuisine.length && !Object.keys(stored).length) init.dinnerPrefs = fromCuisine;
    init.kcalTarget = personalTarget(init.members, init.kcalTarget);
    return cleanDinnerPrefs(init);
  });
  const limitsCount = p.allergens.length + p.excludeTags.length + p.exclude.length;
  // Пришли с выбранным возрастом (?kid= со страницы «Меню ребёнка в N лет» или из детской подборки): на шаге
  // «Кто ест?» ребёнок стоит под взрослыми, за краем экрана. Прокручиваем к нему и подсвечиваем карточку,
  // иначе кажется, что нажатие на возраст ничего не сделало.
  const kidParam = kidEntry?.age ?? (sp.has("kid") ? Number(sp.get("kid")) : null);
  const [focusKid, setFocusKid] = useState<number | null>(null);
  const kidShown = useRef(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [regionQuery, setRegionQuery] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (kidShown.current || kidParam === null || step !== 2) return;
    const i = p.kids.findIndex((k) => k.ageMonths === kidParam);
    const el = i >= 0 ? document.querySelectorAll<HTMLElement>(".kid")[i] : undefined;
    if (!el) return; // шаг ещё не отрисован — дождёмся справочников
    kidShown.current = true;
    setFocusKid(i);
    // после эффекта смены шага: тот поднимает страницу наверх и отменил бы прокрутку к ребёнку
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // карточку ищем заново: за это время шаг мог перерисоваться, и старый узел уже не на странице
    window.setTimeout(() => document.querySelector(".kid--focus")?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }), 300);
  }, [step, p.kids, meta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Справочники зависят от языка и страны (пресеты бюджета в валюте).
  useEffect(() => {
    api.meta(p.country).then(setMeta).catch((e: Error) => setMetaError(e.message));
  }, [lang, p.country]);

  // Состав семьи из кабинета подставляется при входе, если он задан; на неделю его можно поправить.
  const [fromFamily, setFromFamily] = useState(false);
  // события (сезонные первыми) и пресет недели по ?event=lent; неделя из коллекции по ?collection=id
  const [occasions, setOccasions] = useState<OccasionView[]>([]);
  useEffect(() => {
    api.occasions(lang).then(setOccasions).catch(() => setOccasions([]));
  }, [lang]);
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
  const showQuickStart = step === 1 && !!lastPlan && !eventPreset && !p.collection && !budgetEntry;
  const testBudgetLink = lang === "ru" && step === 1 && !budgetEntry && !p.collection && !sp.has("event") && !sp.has("collection");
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
    const cid = sp.get("collection");
    if (cid) setP((prev) => ({ ...prev, collection: cid }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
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

  // Страна по IP подставляется один раз, пока человек не выбрал страну сам (флаг в localStorage).
  const geoApplied = useRef(false);
  useEffect(() => {
    if (!meta || geoApplied.current) return;
    geoApplied.current = true;
    let chosen = false;
    try {
      chosen = localStorage.getItem(COUNTRY_KEY) === "1";
    } catch {
      // приватный режим
    }
    if (!chosen && !budgetEntry && meta.geoCountry && meta.geoCountry !== p.country) {
      setP((prev) => ({ ...prev, country: meta.geoCountry, store: "", region: "", budgetValue: 0 }));
      track("quiz_geo_country", { country: meta.geoCountry });
    }
  }, [meta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Регион или город по IP: подставляем, пока поле пустое и человек его не трогал
  useEffect(() => {
    if (!meta?.geoRegion || p.region || meta.geoCountry !== p.country) return;
    let chosen = false;
    try {
      chosen = localStorage.getItem(REGION_KEY) === "1";
    } catch {
      // приватный режим
    }
    if (chosen || !meta.regions.some((r) => r.code === meta.geoRegion)) return;
    setP((prev) => ({ ...prev, region: meta.geoRegion! }));
    track("quiz_geo_region", { region: meta.geoRegion });
  }, [meta]); // eslint-disable-line react-hooks/exhaustive-deps
  const regionChosen = () => {
    try {
      localStorage.setItem(REGION_KEY, "1");
    } catch {
      // приватный режим
    }
  };

  // Страна для SSR-страниц рецептов (цены в валюте): та же cookie читает бэкенд.
  useEffect(() => {
    document.cookie = `racion_country=${p.country};path=/;max-age=31536000;samesite=lax`;
  }, [p.country]);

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
      const requested = prev.kids.find((k) => k.ageMonths === kidParam);
      if (requested && !values.kids.some((k) => k.ageMonths === kidParam)) values.kids = [...values.kids, requested];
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
    track("quiz_step", { step, ...entry });
    goal(`quiz_step_${step}`);
    titleRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step, entry]);

  const go = useCallback((n: number) => setSp({ s: String(n) }), [setSp]);
  // Меню только для детей: шаг цели пустой (цели у взрослых), его пропускаем в обе стороны.
  const skipGoal = p.members.length === 0;
  // малыш до 3 лет, которому что-то готовят: ему лучше свежее каждый день, заготовки — для взрослых
  const youngCooked = p.kids.some((k) => k.ageMonths < 36 && k.feeding !== "milk");
  const nextStep = step + 1 === 3 && skipGoal ? 4 : step + 1;
  const prevStep = step - 1 === 3 && skipGoal ? 2 : step - 1;
  useEffect(() => {
    if (step === 3 && skipGoal) setSp({ s: "4" }, { replace: true });
  }, [step, skipGoal, setSp]);
  const set = (patch: Partial<Params>) => {
    setSubmitError(null);
    setP((prev) => cleanDinnerPrefs({ ...prev, ...patch }));
  };

  const country = useMemo(() => meta?.countries.find((c) => c.code === p.country), [meta, p.country]);
  const stores = useMemo(() => storesForRegion(meta?.stores ?? [], p.country, p.region), [meta, p.country, p.region]);
  const hasStorePickerTest = step === 1 && stores.length > 6;
  const compactStores = hasStorePickerTest && storePickerVariant === "short" && !storePickerExpanded;
  const selectedOutsideFirstSix = stores.findIndex((s) => s.code === p.store) >= 6;
  useEffect(() => {
    if (!hasStorePickerTest || storePickerExposure.current || !window.matchMedia("(max-width: 600px)").matches) return;
    storePickerExposure.current = true;
    track("quiz_store_picker_view", { variant: storePickerVariant });
  }, [hasStorePickerTest, storePickerVariant]);
  useEffect(() => {
    if (meta && p.store && !stores.some((s) => s.code === p.store)) {
      setP((prev) => prev.store === p.store ? { ...prev, store: "" } : prev);
    }
  }, [meta, stores, p.store]);
  // Семья: список едоков; adults и goal хранятся для совместимости и выводятся из списка.
  const setMembers = (members: Member[], removed?: number) => set({
    members, adults: members.length, goal: members[0]?.goal ?? p.goal, kcalTarget: personalTarget(members, p.kcalTarget),
    ...(removed !== undefined && { dinnerPrefs: removeDinnerGuest(p, "adult", removed) }),
  });
  const updateMember = (i: number, patch: Partial<Member>) => {
    const members = p.members.map((m, j) => (j === i ? { ...m, ...patch } : m));
    if (patch.mom !== undefined && patch.mom !== p.members[i].mom && members.length === 1) {
      set({ members, kcalTarget: 0 });
    } else setMembers(members);
  };
  const setMemberGoal = (i: number, goal: string) => {
    if (p.members.length === 1 && p.members[i].goal !== goal) {
      set({ members: [{ ...p.members[i], goal }], goal, kcalTarget: 0 });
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
  const [wantQuery, setWantQuery] = useState("");
  const wantSuggestions = useMemo(() => {
    const q = wantQuery.trim().toLowerCase();
    if (q.length < 2 || !meta) return [];
    return meta.ingredients.filter((i) => i.label.toLowerCase().includes(q) && !p.wants.includes(i.id) && !p.exclude.includes(i.id)).slice(0, 6);
  }, [wantQuery, meta, p.wants, p.exclude]);
  const [haveQuery, setHaveQuery] = useState("");
  const haveSuggestions = useMemo(() => {
    const q = haveQuery.trim().toLowerCase();
    if (q.length < 2 || !meta) return [];
    return meta.ingredients.filter((i) => i.label.toLowerCase().includes(q) && !p.have.includes(i.id) && !p.exclude.includes(i.id)).slice(0, 6);
  }, [haveQuery, meta, p.have, p.exclude]);

  const setCountry = (code: string) => {
    if (code === p.country) return;
    try {
      localStorage.setItem(COUNTRY_KEY, "1");
    } catch {
      // приватный режим
    }
    set({ country: code, store: "", region: "", budgetValue: 0 });
    track("quiz_country", { country: code });
  };

  const missingMeal = p.members.some(m => m.slots.length && !m.slots.some(s => p.slots.includes(s)));
  const dinner = dinnerText(lang);
  const cuisineApplied = fromCuisine.length === p.dinnerPrefs?.length &&
    fromCuisine.every(c => p.dinnerPrefs?.some(d => d.for === "family" && d.style === c.style));
  const canNext = useMemo(() => {
    switch (step) {
      case 1:
        return stores.some((s) => s.code === p.store);
      case 2:
        return p.members.length + p.kids.length > 0;
      case 3:
        return p.members.every((m) => m.goal !== "") && (!p.kcalTarget || (p.kcalTarget >= 1000 && p.kcalTarget <= 6000 && Number.isInteger(p.kcalTarget)));
      case 6:
        return p.equipment.length > 0 && p.slots.length > 0 && !missingMeal;
      case 7:
        return p.budgetValue > 0;
      default:
        return true;
    }
  }, [step, p, stores, missingMeal]);

  // startDate — для «Собрать следующую неделю»: неделя сразу после последней, а не та же самая
  const submit = async (startDate?: string) => {
    if (busy) return;
    setBusy(true);
    setSubmitError(null);
    if (startDate) {
      recordQuickView();
      track("quick_rebuild", { account: !!user });
    }
    track("plan_submit", { ...entry, country: p.country, store: p.store, region: p.region, adults: p.adults, kids: p.kids.length, goal: p.goal, budgetMode: p.budgetMode, budgetValue: p.budgetValue });
    try {
      const plan = await api.createPlan(startDate ? { ...p, startDate } : p);
      if (startDate) track("quick_rebuild_created", { account: !!user });
      rememberNames(plan);
      track("plan_created", { ...entry, id: plan.id, cost: plan.totals.cost, ...(kidEntry && { source: kidEntry.source, age: kidEntry.age }) });
      if (user) api.updateMe({ defaults: p }).catch(() => {});
      nav(`/plan/${plan.id}`, { state: { plan } });
    } catch (e) {
      setSubmitError((e as Error).message);
      setBusy(false);
    }
  };

  const suggestions = useMemo(() => {
    if (!meta || query.trim().length < 2) return [];
    const q = query.trim().toLowerCase();
    const preset = new Set(meta.excludePresets.map((x) => x.id));
    return meta.ingredients.filter((i) => i.label.toLowerCase().includes(q) && !p.exclude.includes(i.id) && !preset.has(i.id)).slice(0, 6);
  }, [meta, query, p.exclude]);

  const regionMatches = useMemo(() => {
    if (!meta) return [];
    const q = regionQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits = meta.regions.filter((r) => r.name.toLowerCase().includes(q));
    // сначала совпадения с начала названия, потом остальные; регионы раньше городов
    hits.sort((a, b) => {
      const sa = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const sb = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      if (sa !== sb) return sa - sb;
      if (a.kind !== b.kind) return a.kind === "region" ? -1 : 1;
      return a.name.localeCompare(b.name, "ru");
    });
    return hits.slice(0, 7);
  }, [meta, regionQuery]);

  const regionName = (code: string) => meta?.regions.find((r) => r.code === code)?.name ?? "";
  const ingName = (id: string) => meta?.ingredients.find((i) => i.id === id)?.label ?? id;
  const presetIds = new Set(meta?.excludePresets.map((x) => x.id) ?? []);
  const extraExcludes = p.exclude.filter((id) => !presetIds.has(id));
  // Те же коэффициенты, что у Member.kcalOf. При ручном вводе цель уже итоговая.
  const presetKcal = (m: Member, base: number) => {
    const extra: Record<string, number> = { pregnant2: 250, pregnant3: 350, nursing: 500 };
    return Math.round(base * ({ small: 0.85, normal: 1, big: 1.2 }[m.appetite] ?? 1) + (extra[m.mom ?? ""] ?? 0));
  };
  const goalKcal = p.members.length ? presetKcal(p.members[0], meta?.goals.find((g) => g.id === p.goal)?.kcal ?? 0) : 0;

  const showIntro = !eventPreset && !p.collection;
  const Question = showIntro ? "h2" : "h1";
  const updateKid = (i: number, patch: Partial<Child>) => set({ kids: p.kids.map((k, j) => (j === i ? { ...k, ...patch } : k)) });
  const addKid = () => set({ kids: [...p.kids, { id: kidId(), ageMonths: 60, ageAt: ymNow(), feeding: "shared", sharesMeals: false, formula: false, formulaBrand: "", formulaMl: 0 }] });

  return (
    <div className="shell">
      <TopBar services={step === 1 && showIntro && <ServiceButton />} />
      <InstallNudge />
      <main className="quiz">
        <div className="quiz__progress" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step} aria-label={t("quiz.step", { n: step, total: STEPS })}>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-current" : ""} />
          ))}
        </div>

        {metaError && (
          <p className="error-inline" role="alert">
            <AlertCircle size={18} aria-hidden /> {metaError}
          </p>
        )}

        {step === 1 && (
          <section className={stepClass} key="s1">
            {showIntro && (
              <div className="quiz__promise">
                <div className="quiz__headline">
                  <h1 className="quiz__lead">{t("quiz.promise")}</h1>
                  <Welcome />
                </div>
                <p className="quiz__trust">{t("quiz.trust")}</p>
                {meta?.sample && meta.sample.country === p.country ? (
                  <p className="quiz__sample">
                    <span className="quiz__example">{t("quiz.sample", { store: meta.sample.store })}</span>{" "}
                    <span className="quiz__fact"><span className="num">{meta.sample.dishes}</span> {tn("dishes", meta.sample.dishes)}</span> ·{" "}
                    <span className="quiz__fact num">{approx(meta.sample.cost, country, lang)}</span> ·{" "}
                    <span className="quiz__fact"><span className="num">{meta.sample.items}</span> {tn("items", meta.sample.items)}</span>
                  </p>
                ) : (
                  !meta && (
                    // пока справочник не пришёл — та же строка невидимкой: пример недели иначе раздвигал бы весь шаг
                    <p className="quiz__sample" aria-hidden="true" style={{ visibility: "hidden" }}>
                      <span className="quiz__example">{t("quiz.sample", { store: "Пятёрочка" })}</span> <span className="quiz__fact"><span className="num">21</span> {tn("dishes", 21)}</span> · <span className="quiz__fact num">≈ 6 888 ₽</span> · <span className="quiz__fact"><span className="num">65</span> {tn("items", 65)}</span>
                    </p>
                  )
                )}
                {budgetEntry && <p>{t("growth.budget.week")} · {p.budgetValue.toLocaleString(lang)} {country?.symbol}</p>}
              </div>
            )}
            {fromCuisine.length > 0 && dinnerGuests(p).length > 0 && (
              <div className="dinner-entry" role="status">
                <span>{dinner.title} · <strong>{fromCuisine.map(c => dinner.styles[c.style]).join(", ")}</strong></span>
                {cuisineApplied ? <Check size={18} aria-hidden /> : (
                  <button type="button" className="btn btn-soft btn-sm" data-apply-cuisine
                    onClick={() => set({ dinnerPrefs: fromCuisine })}>{dinner.apply}</button>
                )}
              </div>
            )}
            <Question className="quiz__title" ref={titleRef} tabIndex={-1}>
              {t("quiz.q1")}
            </Question>
            {showQuickStart && lastPlan && (
              <div className="quickstart" aria-label={t("quick.title")}>
                <Link className="quickstart__card" to={`/plan/${lastPlan.id}`} onClick={() => track("quick_open_plan", { account: !!user })}>
                  <span className="quickstart__icon"><CalendarDays size={20} aria-hidden /></span>
                  <span><b>{t("quick.open")}</b><small>{lastPlan.title || t("plan.title", { range: weekRange(lastPlan.startDate, lang) })} · {lastPlan.items} {tn("items", lastPlan.items)}{lastPlan.checked > 0 ? ` · ${t("quick.bought", { n: lastPlan.checked })}` : ""}</small></span>
                </Link>
                <button ref={quickButton} type="button" className="quickstart__card" disabled={busy || !p.store} onClick={() => void submit(nextStart)}>
                  <span className="quickstart__icon"><RefreshCw size={20} aria-hidden /></span>
                  <span><b>{t("quick.next")}</b><small>{p.store ? t("quick.next.sub", { range: weekRange(nextStart, lang), store: stores.find((s) => s.code === p.store)?.name ?? p.store }) : weekRange(nextStart, lang)}</small></span>
                </button>
                {submitError && <p className="error-inline" role="alert"><AlertCircle size={18} aria-hidden /> {submitError}</p>}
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
            <div className="quiz__group quiz__group--tight">
              <label className="quiz__label" htmlFor="country">
                {t("quiz.country")}
              </label>
              <Select id="country" value={p.country} onChange={setCountry} searchable options={(meta?.countries ?? []).map((c) => ({ value: c.code, label: `${c.label} · ${c.symbol}` }))} />
            </div>
            <div id="quiz-stores" className="tiles" role="radiogroup" aria-label={t("quiz.store")}>
              {meta
                ? stores.map((s, index) => (
                    <button key={s.code} type="button" role="radio" aria-checked={p.store === s.code}
                      className={"tile" + (p.store === s.code ? " is-on" : "") + (compactStores && index >= (selectedOutsideFirstSix ? 5 : 6) && p.store !== s.code ? " quiz__store-extra" : "")}
                      onClick={() => set({ store: s.code })}>
                      <span className={"tile__logo" + (WITH_LOGO.has(s.code) ? " tile__logo--plate" : "")}>
                        <StoreMark code={s.code} name={s.name} />
                      </span>
                      <span>
                        <span className="visually-hidden">{s.name}</span>
                        <span className="tile__sub">{s.note}</span>
                      </span>
                    </button>
                  ))
                : Array.from({ length: 9 }, (_, i) => <div key={i} className="skeleton" style={{ minHeight: 88 }} />)}
            </div>
            {hasStorePickerTest && storePickerVariant === "short" && (
              <button type="button" className="btn btn-soft quiz__store-toggle" aria-controls="quiz-stores"
                aria-expanded={storePickerExpanded} onClick={() => {
                  if (!storePickerExpanded) track("quiz_store_picker_expand");
                  setStorePickerExpanded(!storePickerExpanded);
                }}>
                {t(storePickerExpanded ? "quiz.stores.fewer" : "quiz.stores.all")}
              </button>
            )}
            {country?.hasRegions && (
            <div className="quiz__group">
              <label className="quiz__label" htmlFor="region-search">
                {t("quiz.region")}
              </label>
              {p.region ? (
                <div className="chips">
                  <button type="button" className="chip chip--remove" onClick={() => { regionChosen(); set({ region: "" }); }} aria-label={t("quiz.region.reset", { name: regionName(p.region) })}>
                    <MapPin size={14} aria-hidden /> {regionName(p.region) || t("quiz.region.all")}
                    <X size={14} aria-hidden />
                  </button>
                </div>
              ) : (
                <>
                  <div className="search">
                    <Search size={18} aria-hidden />
                    <input id="region-search" className="form-control" placeholder={t("quiz.region.placeholder")} value={regionQuery} onChange={(e) => setRegionQuery(e.target.value)} autoComplete="off" />
                  </div>
                  {regionMatches.length > 0 && (
                    <div className="suggest" role="listbox" aria-label={t("quiz.region.list")}>
                      {regionMatches.map((r) => (
                        <button
                          key={r.code}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onClick={() => {
                            regionChosen();
                            set({ region: r.code });
                            setRegionQuery("");
                          }}
                        >
                          {r.name}
                          {r.kind === "city" && <span className="suggest__sub"> · {regionName(r.parent)}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="quiz__hint">{t("quiz.region.hint")}</p>
                </>
              )}
            </div>
            )}
            <p className="quiz__hint">{p.country === "RU" ? t("quiz.q1.hint.RU") : t("quiz.q1.hint")}</p>
          </section>
        )}

        {step === 2 && (
          <section className={stepClass} key="s2">
            <h1 className="quiz__title" ref={titleRef} tabIndex={-1}>
              {t("quiz.q2")}
            </h1>
            <p className="quiz__hint">{fromFamily ? t("quiz.family.from") : t("quiz.q2.hint")}</p>
            <div className="quiz__group">
              {p.members.map((m, i) => (
                <div className="kid member" key={i}>
                  <div className="kid__head">
                    <label className="member__name">
                      <User size={18} aria-hidden />
                      <input className="form-control" value={m.name} maxLength={40} placeholder={t("quiz.member.name", { n: i + 1 })} onChange={(e) => updateMember(i, { name: e.target.value })} aria-label={t("quiz.member.name.aria", { n: i + 1 })} />
                    </label>
                    {(p.members.length > 1 || p.kids.length > 0) && (
                      <button type="button" className="kid__remove" onClick={() => setMembers(p.members.filter((_, j) => j !== i), i)} aria-label={t("quiz.member.remove")}>
                        <Trash2 size={16} aria-hidden />
                      </button>
                    )}
                  </div>
                  <div className="member__row">
                    <span className="member__label">{t("quiz.appetite")}</span>
                    <div className="segmented segmented--3 member__seg" role="radiogroup" aria-label={t("quiz.appetite")}>
                      {APPETITES.map((a) => (
                        <button key={a} type="button" role="radio" aria-checked={m.appetite === a} onClick={() => updateMember(i, { appetite: a })}>
                          {t(`appetite.${a}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="member__row">
                    <span className="member__label">{t("member.mom")}</span>
                    <Select aria-label={t("member.mom")} value={m.mom ?? ""} onChange={(v) => updateMember(i, { mom: v })} options={MOM_STATES.map((s) => ({ value: s, label: t(s ? `member.mom.${s}` : "member.mom.none") }))} />
                  </div>
                  <div className="member__row">
                    <span className="member__label">{t("quiz.member.slots")}</span>
                    <div className="chips" role="group" aria-label={t("quiz.member.slots")}>
                      {meta?.slots.map((s) => {
                        const on = m.slots.length === 0 || m.slots.includes(s.id);
                        return (
                          <button key={s.id} type="button" className="chip chip--sm" aria-pressed={on} onClick={() => toggleMemberSlot(i, s.id)}>
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
              {p.members.length === 0 && <p className="quiz__note">{t("quiz.kidsonly")}</p>}
              {p.members.length < 8 && (
                <button type="button" className="btn btn-soft" onClick={() => setMembers([...p.members, { ...EMPTY_MEMBER }])}>
                  <Plus size={18} aria-hidden /> {t("quiz.member.add")}
                </button>
              )}
              {p.kids.map((k, i) => (
                <div className={"kid" + (i === focusKid ? " kid--focus" : "")} key={i}>
                  <div className="kid__head">
                    <span className="kid__title">
                      <Baby size={18} aria-hidden /> {t("quiz.child")} {p.kids.length > 1 ? i + 1 : ""}
                    </span>
                    <button type="button" className="kid__remove" onClick={() => set({ kids: p.kids.filter((_, j) => j !== i), dinnerPrefs: removeDinnerGuest(p, "child", i) })} aria-label={t("quiz.child.remove")}>
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </div>
                  <label className="kid__row">
                    <span>{t("quiz.age")}</span>
                    <Select
                      aria-label={t("quiz.age")}
                      value={String(k.ageMonths)}
                      options={ageOptions(t, lang, k.ageMonths).map((a) => ({ value: String(a.months), label: a.label }))}
                      onChange={(v) => {
                        const m = Number(v);
                        const opts = feedingOptions(m);
                        updateKid(i, { ageMonths: m, ageAt: ymNow(), feeding: opts.includes(k.feeding) ? k.feeding : opts[0], sharesMeals: false, formula: m < 36 ? k.formula : false });
                      }}
                    />
                  </label>
                  {k.ageMonths >= 4 && (
                    <div className="kid__feeding" role="radiogroup" aria-label={t("quiz.feeding")}>
                      {feedingOptions(k.ageMonths).map((f) => (
                        <button key={f} type="button" role="radio" aria-checked={k.feeding === f} className="option option--compact" onClick={() => updateKid(i, { feeding: f })}>
                          <span>
                            <span className="option__title">{t(`feeding.${f}`)}</span>
                            <span className="option__sub">{t(`feeding.${f}.sub`)}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {k.feeding === "mix" && <MealSources month={k.ageMonths} value={k.meals ?? {}} onChange={(meals) => updateKid(i, { meals })} />}
                  {k.ageMonths >= 12 && k.feeding !== "milk" && k.feeding !== "weaning" && <KidAway month={k.ageMonths} value={k.away ?? ""} onChange={(away) => updateKid(i, { away })} />}
                  {k.ageMonths >= 132 && <KidSex value={k.sex ?? ""} onChange={(sex) => updateKid(i, { sex })} />}
                  {meta?.allergens && <KidAllergens options={meta.allergens} value={k.allergens ?? []} onChange={(allergens) => updateKid(i, { allergens, ...medicalFormula(k, allergens) })} />}
                  {(k.feeding === "weaning" || ((k.feeding === "jars" || k.feeding === "mix") && k.ageMonths < 12)) && meta?.weaningFoods && (
                    <WeaningPicker foods={meta.weaningFoods} month={k.ageMonths} value={k.introduced ?? []} onChange={(introduced) => updateKid(i, { introduced })} />
                  )}
                  {k.ageMonths < 36 && (
                    <Switch label={t("quiz.formula")} sub={k.ageMonths < 6 ? t("quiz.formula.sub.young") : t("quiz.formula.sub")} checked={k.formula} onChange={(v) => updateKid(i, { formula: v, formulaBrand: v && !k.formulaBrand ? "other" : k.formulaBrand })} />
                  )}
                  {k.formula && k.ageMonths < 36 && (
                    <>
                      <label className="kid__row">
                        <span>{t("quiz.formula.brand")}</span>
                        <Select aria-label={t("quiz.formula.brand")} value={k.formulaBrand} onChange={(v) => updateKid(i, { formulaBrand: v })} options={(meta?.formulaBrands ?? []).map((b) => ({ value: b.id, label: b.name, sub: b.note }))} />
                      </label>
                      <FormulaFeeds kid={k} onChange={(patch) => updateKid(i, patch)} />
                      <label className="kid__row">
                        <span>
                          {t("quiz.formula.ml")} <small>{t("quiz.formula.ml.sub", { n: formulaMlByAge(k.ageMonths, k.breast || k.ageMonths >= 12 ? k.formulaFeeds : undefined) })}</small>
                        </span>
                        <input className="form-control kid__num" type="number" inputMode="numeric" min={100} max={1500} step={50} placeholder={String(formulaMlByAge(k.ageMonths, k.breast || k.ageMonths >= 12 ? k.formulaFeeds : undefined))} value={k.formulaMl || ""} onChange={(e) => updateKid(i, { formulaMl: Number(e.target.value) || 0 })} />
                      </label>
                    </>
                  )}
                </div>
              ))}
              {p.kids.length < 8 && (
                <button type="button" className="btn btn-soft" onClick={addKid}>
                  <Plus size={18} aria-hidden /> {t("quiz.child.add")}
                </button>
              )}
            </div>
          </section>
        )}

        {step === 3 && (
          <section className={stepClass} key="s3">
            <h1 className="quiz__title" ref={titleRef} tabIndex={-1}>
              {t("quiz.q3")}
            </h1>
            <p className="quiz__hint">{t("quiz.q3.hint")}</p>
            {p.members.map((m, i) => (
              <div className="quiz__group member__goals" key={i}>
                {p.members.length > 1 && <div className="quiz__label">{m.name || t("quiz.member.name", { n: i + 1 })}</div>}
                <div className="options" role="radiogroup" aria-label={m.name || t("quiz.member.name", { n: i + 1 })}>
                  {meta?.goals.map((g) => (
                    <button key={g.id} type="button" role="radio" aria-checked={m.goal === g.id} className={"option" + (p.members.length > 1 ? " option--compact" : "")} onClick={() => setMemberGoal(i, g.id)}>
                      <span>
                        <span className="option__title">{g.label}</span>
                        {p.members.length === 1 && <span className="option__sub">{t(`goal.${g.id}.sub`)}</span>}
                      </span>
                      {g.kcal > 0 && <span className="option__val num">{m.goal === g.id && p.members.length === 1 && p.kcalTarget ? p.kcalTarget : presetKcal(m, g.kcal)} {t("kcal")}</span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {p.members.length === 1 && !p.members[0].mom && (
              <EnergyCalculator onApply={(kcalTarget) => {
                const member = p.members[0];
                const goal = member.goal && member.goal !== "none" ? member.goal : "healthy";
                set({ members: [{ ...member, goal }], goal, kcalTarget });
              }} />
            )}
            {p.members.length === 1 && p.goal && p.goal !== "none" && (
              <div className="quiz__group">
                <label className="quiz__label" htmlFor="kcal">
                  {t("quiz.kcal")} <small>{t("quiz.optional")}</small>
                </label>
                <input id="kcal" className="form-control ym-disable-keys" type="number" inputMode="numeric" min={1000} max={6000} step={1} placeholder={String(goalKcal)} value={p.kcalTarget || ""} onChange={(e) => set({ kcalTarget: Number(e.target.value) || 0 })} />
                {!!p.kcalTarget && !canNext && <p className="error-inline" role="alert">{t("energy.range")}</p>}
              </div>
            )}
          </section>
        )}

        {step === 4 && (
          <section className={stepClass} key="s4">
            <h1 className="quiz__title" ref={titleRef} tabIndex={-1}>
              {t("quiz.q4")}
            </h1>
            <p className="quiz__hint">{t("quiz.q4.hint")}</p>
            {limitsCount > 0 && (
              <button type="button" className="btn btn-soft btn-sm quiz__clear" onClick={() => set({ allergens: [], excludeTags: [], exclude: [] })}>
                <Unlock size={15} aria-hidden /> {t("quiz.limits.clear", { n: limitsCount })}
              </button>
            )}
            {/* Автоперевод заменяет текстовые узлы. Вставляем галочку перед
                постоянным span, чтобы React не искал в кнопке удалённый текст. */}
            <div className="chips" role="group" aria-label={t("quiz.allergens")}>
              <button type="button" className="chip" aria-pressed={p.allergens.length === 0} onClick={() => set({ allergens: [] })}>
                {p.allergens.length === 0 && <Check size={16} aria-hidden />}
                <span>{t("quiz.allergens.none")}</span>
              </button>
              {meta?.allergens.map((a) => (
                <button key={a.id} type="button" className="chip" aria-pressed={p.allergens.includes(a.id)} onClick={() => set({ allergens: toggle(p.allergens, a.id) })}>
                  {p.allergens.includes(a.id) && <Check size={16} aria-hidden />}
                  <span>{a.label}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 5 && (
          <section className={stepClass} key="s5">
            <h1 className="quiz__title" ref={titleRef} tabIndex={-1}>
              {t("quiz.q5")}
            </h1>
            <p className="quiz__hint">{t("quiz.q5.hint")}</p>
            {limitsCount > 0 && (
              <button type="button" className="btn btn-soft btn-sm quiz__clear" onClick={() => set({ allergens: [], excludeTags: [], exclude: [] })}>
                <Unlock size={15} aria-hidden /> {t("quiz.limits.clear", { n: limitsCount })}
              </button>
            )}
            <div className="chips" role="group" aria-label={t("quiz.exclude.presets")}>
              {meta?.excludePresets.map((x) => {
                const on = x.kind === "tag" ? p.excludeTags.includes(x.id) : p.exclude.includes(x.id);
                return (
                  <button key={x.id} type="button" className="chip" aria-pressed={on} onClick={() => (x.kind === "tag" ? set({ excludeTags: toggle(p.excludeTags, x.id) }) : set({ exclude: toggle(p.exclude, x.id) }))}>
                    {on && <X size={16} aria-hidden />}
                    <span>{x.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="quiz__group">
              <label className="quiz__label" htmlFor="exclude-search">
                {t("quiz.exclude.other")}
              </label>
              <div className="search">
                <Search size={18} aria-hidden />
                <input id="exclude-search" className="form-control" placeholder={t("quiz.exclude.placeholder")} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
              </div>
              {suggestions.length > 0 && (
                <div className="suggest" role="listbox" aria-label={t("quiz.exclude.matches")}>
                  {suggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => {
                        set({ exclude: [...p.exclude, s.id] });
                        setQuery("");
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
              {query.trim().length >= 2 && suggestions.length === 0 && <p className="quiz__hint">{t("quiz.exclude.nomatch")}</p>}
              {extraExcludes.length > 0 && (
                <div className="chips" aria-label={t("quiz.exclude.list")}>
                  {extraExcludes.map((id) => (
                    <button key={id} type="button" className="chip chip--remove" onClick={() => set({ exclude: p.exclude.filter((x) => x !== id) })} aria-label={t("quiz.exclude.remove", { name: ingName(id) })}>
                      {ingName(id)}
                      <X size={14} aria-hidden />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="quiz__group quiz__group--sep">
              <label className="quiz__label" htmlFor="want-search">
                {t("quiz.wants")} <small>{t("quiz.optional")}</small>
              </label>
              <p className="quiz__hint quiz__hint--tight">{t("quiz.wants.hint")}</p>
              <div className="search">
                <Search size={18} aria-hidden />
                <input id="want-search" className="form-control" placeholder={t("quiz.wants.placeholder")} value={wantQuery} onChange={(e) => setWantQuery(e.target.value)} autoComplete="off" />
              </div>
              {wantSuggestions.length > 0 && (
                <div className="suggest" role="listbox" aria-label={t("quiz.wants")}>
                  {wantSuggestions.map((s) => (
                    <button key={s.id} type="button" role="option" aria-selected={false} onClick={() => { set({ wants: [...p.wants, s.id] }); setWantQuery(""); }}>
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
              {p.wants.length > 0 && (
                <div className="chips">
                  {p.wants.map((id) => (
                    <button key={id} type="button" className="chip chip--remove chip--want" onClick={() => set({ wants: p.wants.filter((x) => x !== id) })} aria-label={t("quiz.wants.remove", { name: ingName(id) })}>
                      {ingName(id)} <X size={14} aria-hidden />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="quiz__group quiz__group--sep">
              <Switch label={dinner.pantry} sub={dinner.pantryHint} checked={!!p.buyPantry} onChange={(buyPantry) => set({ buyPantry })} />
              <label className="quiz__label" htmlFor="have-search">
                {t("quiz.have")} <small>{t("quiz.optional")}</small>
              </label>
              <p className="quiz__hint quiz__hint--tight">{t("quiz.have.hint")}</p>
              <div className="search">
                <Search size={18} aria-hidden />
                <input id="have-search" className="form-control" placeholder={t("quiz.have.placeholder")} value={haveQuery} onChange={(e) => setHaveQuery(e.target.value)} autoComplete="off" />
              </div>
              {haveSuggestions.length > 0 && (
                <div className="suggest" role="listbox" aria-label={t("quiz.have")}>
                  {haveSuggestions.map((s) => (
                    <button key={s.id} type="button" role="option" aria-selected={false} onClick={() => { set({ have: [...p.have, s.id] }); setHaveQuery(""); }}>
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
              {p.have.length > 0 && (
                <div className="chips">
                  {p.have.map((id) => (
                    <button key={id} type="button" className="chip chip--remove chip--have" onClick={() => set({ have: p.have.filter((x) => x !== id) })} aria-label={t("quiz.have.remove", { name: ingName(id) })}>
                      <Home size={13} aria-hidden /> {ingName(id)} <X size={14} aria-hidden />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {step === 6 && (
          <section className={stepClass} key="s6">
            <h1 className="quiz__title" ref={titleRef} tabIndex={-1}>
              {t("quiz.q6")}
            </h1>
            <p className="quiz__hint">{t("quiz.q6.hint")}</p>
            <div className="tiles tiles--eq" role="group" aria-label={t("quiz.equipment")}>
              {meta?.equipment.map((e) => {
                const on = p.equipment.includes(e.id);
                return (
                  <button key={e.id} type="button" className={"tile tile--eq" + (on ? " is-on" : "")} aria-pressed={on} onClick={() => set({ equipment: toggle(p.equipment, e.id) })}>
                    <span className="tile__icon">
                      <EquipmentIcon id={e.id} on={on} size={26} />
                    </span>
                    <span>{e.label}</span>
                  </button>
                );
              })}
            </div>
            {!skipGoal && (
            <div className="quiz__group">
              <p className="quiz__label">{t("quiz.slots")}</p>
              <div className="chips" role="group" aria-label={t("quiz.slots.aria")}>
                {meta?.slots.map((s) => (
                  <button key={s.id} type="button" className="chip" aria-pressed={p.slots.includes(s.id)} onClick={() => set({ slots: toggle(p.slots, s.id) })}>
                    {p.slots.includes(s.id) && <Check size={16} aria-hidden />}
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
              {p.slots.length > 0 && missingMeal && <p className="error-inline" role="alert">{t("quiz.slots.missing")}</p>}
              {p.slots.length === 0 && (
                <p className="error-inline">
                  <AlertCircle size={18} aria-hidden /> {t("quiz.slots.min")}
                </p>
              )}
            </div>
            )}
            <DinnerPreferences params={p} onChange={(dinnerPrefs) => set({ dinnerPrefs })} />
            {skipGoal ? (
              <div className="quiz__group quiz__fresh">
                <p className="quiz__label">{t("quiz.prep")}</p>
                <p className="quiz__note">{t("quiz.prep.kids")}</p>
              </div>
            ) : (
            <div className="quiz__group">
              <p className="quiz__label">{t("quiz.prep")}</p>
              <div className="options" role="radiogroup" aria-label={t("quiz.prep")}>
                {(["", "one", "two"] as const).map((k) => (
                  <button key={k || "none"} type="button" role="radio" aria-checked={(p.prep ?? "") === k} className="option option--compact" onClick={() => set({ prep: k })}>
                    <span>
                      <span className="option__title">{t("quiz.prep." + (k || "none"))}</span>
                      <span className="option__sub">{t("quiz.prep.hint." + (k || "none"))}</span>
                    </span>
                    <span className="option__val">{t("quiz.prep.days." + (k || "none"))}</span>
                  </button>
                ))}
              </div>
              {youngCooked && <p className="quiz__note">{t("quiz.prep.kidnote")}</p>}
            </div>
            )}
          </section>
        )}

        {step === 7 && (
          <section className={stepClass} key="s7">
            <h1 className="quiz__title" ref={titleRef} tabIndex={-1}>
              {t(skipGoal ? "quiz.q7.kids" : "quiz.q7")}
            </h1>
            <p className="quiz__hint">{t(skipGoal ? "quiz.q7.kids.hint" : "quiz.q7.hint")}</p>
            {!skipGoal && (
            <>
            <div className="segmented" role="radiogroup" aria-label={t("quiz.budget.mode")}>
              <button type="button" role="radio" aria-checked={p.budgetMode === "perPersonDay"} onClick={() => set({ budgetMode: "perPersonDay", budgetValue: 0 })}>
                {t("quiz.budget.perDay")}
              </button>
              <button type="button" role="radio" aria-checked={p.budgetMode === "week"} onClick={() => set({ budgetMode: "week", budgetValue: 0 })}>
                {t("quiz.budget.week")}
              </button>
            </div>
            <div className="money">
              <input
                id="budget"
                className="form-control money__input num"
                type="number"
                inputMode="numeric"
                min={0}
                step={country && country.decimals > 0 ? 0.5 : 1}
                placeholder={country ? String(p.budgetMode === "week" ? Math.round((country.default ?? 0) * p.adults * 7) : (country.default ?? 0)) : ""}
                value={p.budgetValue || ""}
                onChange={(e) => set({ budgetValue: Number(e.target.value) || 0 })}
                aria-label={p.budgetMode === "week" ? t("quiz.budget.aria.week") : t("quiz.budget.aria.day")}
              />
              <span className="money__unit">
                {country?.symbol ?? "₽"} {p.budgetMode === "week" ? t("quiz.budget.unit.week") : t("quiz.budget.unit.day")}
              </span>
            </div>
            <div className="chips" aria-label={t("quiz.budget.presets")}>
              {meta?.budgetPresets.map((b) => {
                const eaters = p.adults + p.kids.filter((k) => k.feeding === "shared" || k.feeding === "separate").length * 0.5;
                // недельная подсказка округляется до «круглой» суммы в валюте
                const roundTo = country && country.decimals > 0 ? 5 : b.perDay >= 1000 ? 1000 : 100;
                const value = p.budgetMode === "week" ? Math.round((b.perDay * eaters * 7) / roundTo) * roundTo : b.perDay;
                return (
                  <button key={b.id} type="button" className="chip" aria-pressed={p.budgetValue === value} onClick={() => set({ budgetValue: value })}>
                    {b.label} · <span className="num">{money(value, country, lang)}</span>
                  </button>
                );
              })}
            </div>
            <div className="quiz__group">
              <Switch label={t("quiz.compact")} sub={t("quiz.compact.sub")} checked={!!p.compact} onChange={(v) => set({ compact: v })} />
            </div>
            </>
            )}
            <div className="quiz__group">
              {!skipGoal && (
                <label className="quiz__label" htmlFor="start">
                  {t("quiz.week")}
                </label>
              )}
              <Select id="start" aria-label={t("quiz.week")} value={p.startDate ?? ""} onChange={(v) => set({ startDate: v || undefined })} options={nextMondays(4, lang, t("quiz.week.this"), t("quiz.week.next")).map((m, i) => ({ value: i === 0 ? "" : m.iso, label: m.label }))} />
            </div>
            {submitError && (
              <p className="error-inline" role="alert">
                <AlertCircle size={18} aria-hidden /> {submitError}
              </p>
            )}
          </section>
        )}
      </main>

      <div className={"actionbar actionbar--flow" + (step === 1 && canNext ? " actionbar--store" : "")}>
        <div className="actionbar__inner">
          {step > 1 && (
            <button type="button" className="btn btn-ghost" onClick={() => go(prevStep)} aria-label={t("back")}>
              <ArrowLeft size={20} aria-hidden />
            </button>
          )}
          {step < STEPS ? (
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
            <button type="button" className="btn btn-primary" disabled={!canNext || busy} onClick={() => void submit()} aria-busy={busy}>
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
      {step === 1 && showIntro && (
        <>
          <ServiceMenu />
          {testBudgetLink && budgetVariant === "link" && (
            <a className="quiz-budget-link" href="/collection/budget-week" onClick={() => track("budget_home_click")}>
              <CalendarDays size={18} aria-hidden />{t("growth.budget.action")}<ChevronRight size={16} aria-hidden />
            </a>
          )}
        </>
      )}
      {step === 1 && !eventPreset && <SocialChannels placement="home" />}
      {/* Праздничный стол — отдельный сценарий, а не вопрос анкеты: стоит под «Дальше», чипы ведут
          на другую страницу и помечены стрелкой, чтобы не читаться как варианты ответа. */}
      {step === 1 && occasions.length > 0 && !eventPreset && (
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
      {step === 1 && !eventPreset && <HomeFeatures country={country} />}
      <SiteFooter showSocialChannels={step !== 1 || !!eventPreset} />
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
