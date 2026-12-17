import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, CalendarDays, Check, ChefHat, ChevronRight, FolderOpen, MapPin, RefreshCw, Search, X } from "lucide-react";
import { QuizOverview, QuizModeSwitch } from "../components/QuizOverview";
import { QuizHousehold, QuizGoals } from "../components/QuizHousehold";
import { QuizAllergies, QuizProducts } from "../components/QuizProducts";
import { QuizCooking, cookingTitle } from "../components/QuizCooking";
import { Sheet } from "../components/Sheet";
import { budgetLimit, budgetMultiplier, firstIncomplete, quizModeKey, quizText, startInPro, stepReady } from "../lib/quizMode";
import { Link } from "react-router-dom";
import { ServiceButton, ServiceMenu } from "../components/ServiceMenu";
import { OccasionIcon } from "./Occasion";
import { SiteFooter } from "../components/SiteFooter";
import { SocialChannels } from "../components/SocialChannels";
import { InstallNudge } from "../components/InstallSheet";
import { TopBar } from "../components/TopBar";
import { Select } from "../components/Select";
import { StoreMark, WITH_LOGO } from "../components/StoreMark";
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
import { storesForRegion } from "../lib/types";
import { useAuth } from "../lib/auth";
import { intlLocale, langCountry, useT, type Lang } from "../i18n";
import { feedingOptions, grownKids, kidId, ymNow } from "../lib/kids";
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
  // Пришли с выбранным возрастом (?kid= со страницы «Меню ребёнка в N лет» или из детской подборки): на шаге
  // «Кто ест?» ребёнок стоит под взрослыми, за краем экрана. Прокручиваем к нему и подсвечиваем карточку,
  // иначе кажется, что нажатие на возраст ничего не сделало.
  const [kidParam] = useState(() => kidEntry?.age ?? (sp.has("kid") ? Number(sp.get("kid")) : null));
  const [focusKid, setFocusKid] = useState<number | null>(null);
  const kidShown = useRef(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [regionQuery, setRegionQuery] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);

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
  const showQuickStart = home && !!lastPlan && !eventPreset && !p.collection && !budgetEntry;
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
    if (!step) return;
    track("quiz_step", { step, mode: pro ? "pro" : "steps", ...entry });
    goal(`quiz_step_${step}`);
    titleRef.current?.focus({ preventScroll: true });
    if (!pro) window.scrollTo({ top: 0 });
  }, [step, entry, pro]);

  // Одноразовые подсказки уже в черновике. При обновлении страницы они
  // не должны возвращать удалённого ребёнка и затирать новый бюджет.
  useEffect(() => {
    if (!sp.has("kid") && !sp.has("weeklyBudget") && !sp.has("collection")) return;
    const next = new URLSearchParams(sp);
    for (const key of ["kid", "weeklyBudget", "budgetCountry", "adults", "collection"]) next.delete(key);
    setSp(next, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (n: number) => {
    const next = new URLSearchParams(sp);
    next.set("s", String(n));
    setSp(next);
  };
  const changeMode = (nextPro: boolean) => {
    if (busy || nextPro === pro) return;
    try { localStorage.setItem(quizModeKey, nextPro ? "pro" : "steps"); } catch { /* только в этой вкладке */ }
    const next = new URLSearchParams(sp);
    next.delete("mode");
    if (sp.has("mode")) setSp(next, { replace: true });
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
      setSp(next, { replace: true });
    }
  }, [step, skipGoal, setSp, sp, pro]);
  const originalBudget = useRef<{ value: number; multiplier: number } | null>(null);
  const set = (patch: Partial<Params>) => {
    if (patch.budgetValue !== undefined && !patch.budgetMode) originalBudget.current = null;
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
  const canNext = stepReady(step, p, stores, meta, missingMeal);
  const required = firstIncomplete(p, stores, meta, missingMeal);
  const weeks = nextMondays(4, lang, t("quiz.week.this"), t("quiz.week.next"));
  const selectedWeek = weeks.find(w => w.iso === p.startDate) ?? weeks[0];
  const week = selectedWeek.label.replace(/\s*\([^)]*\)$/, "");
  const start = selectedWeek === weeks[0] ? undefined : selectedWeek.iso;
  const multiplier = budgetMultiplier(p);
  const weekly = p.budgetMode === "week";
  const converted = weekly ? p.budgetValue / multiplier : p.budgetValue * multiplier;
  const invalidBudget = p.budgetValue < 0 || p.budgetValue > budgetLimit;
  const budgetMax = Math.max(1, ...(meta?.budgetPresets ?? []).map(b => b.perDay)) * (weekly ? multiplier : 1);
  function changePeriod(mode: Params["budgetMode"]) {
    if (p.budgetMode === mode) return;
    const places = 10 ** (country?.decimals ?? 0);
    // Если сумму не меняли, обратное переключение не теряет рубли при округлении.
    const value = originalBudget.current?.multiplier === multiplier
      ? originalBudget.current.value : Math.round(converted * places) / places;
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
      const plan = await api.createPlan({ ...p, startDate: startDate ?? start });
      if (startDate) track("quick_rebuild_created", { account: !!user });
      rememberNames(plan);
      track("plan_created", { ...entry, mode: pro ? "pro" : "steps", id: plan.id, cost: plan.totals.cost, ...(kidEntry && { source: kidEntry.source, age: kidEntry.age }) });
      if (user) api.updateMe({ defaults: p }).catch(() => {});
      nav(`/plan/${plan.id}`, { state: { plan } });
    } catch (e) {
      setSubmitError((e as Error).message);
      setBusy(false);
    }
  };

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
  // Те же коэффициенты, что у Member.kcalOf. При ручном вводе цель уже итоговая.
  const presetKcal = (m: Member, base: number) => {
    const extra: Record<string, number> = { pregnant2: 250, pregnant3: 350, nursing: 500 };
    return Math.round(base * ({ small: 0.85, normal: 1, big: 1.2 }[m.appetite] ?? 1) + (extra[m.mom ?? ""] ?? 0));
  };
  const showIntro = !eventPreset && !p.collection;
  const updateKid = (i: number, patch: Partial<Child>) => set({ kids: p.kids.map((k, j) => (j === i ? { ...k, ...patch } : k)) });
  const addKid = () => set({ kids: [...p.kids, { id: kidId(), ageMonths: 60, ageAt: ymNow(), feeding: "shared", sharesMeals: false, formula: false, formulaBrand: "", formulaMl: 0 }] });

  const household = { p, meta, set, focusKid, setMembers, updateMember, toggleMemberSlot, setMemberGoal, updateKid, addKid, presetKcal, Switch };
  const titles = ["", t("quiz.q1"), t("quiz.q2"), t("quiz.q3"), t("quiz.q4"), t("cook.products"), cookingTitle(lang), t(skipGoal ? "quiz.q7.kids" : "quiz.q7")];
  const contextCards = (
    <>
            {showQuickStart && lastPlan && (
              <div className="quickstart" aria-label={t("quick.title")}>
                <Link className="quickstart__card" to={`/plan/${lastPlan.id}`} onClick={() => track("quick_open_plan", { account: !!user })}>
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
    </>
  );

  const Heading = pro || (step === 1 && showIntro) ? "h2" : "h1";
  const title = <Heading className="quiz__title" ref={titleRef} tabIndex={-1}>{titles[step]}</Heading>;
  const question = pro ? null : title;
  const content = (
    <>
        {step === 1 && (
          <section className={stepClass} key="s1">
            {question}
            {!pro && contextCards}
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
          <section className={stepClass} key="s7">
            {question}
            <p className="quiz__hint">{skipGoal ? t("quiz.q7.kids.hint") : copy.budgetHint}</p>
            {!skipGoal && (
            <>
            <div className="segmented" role="radiogroup" aria-label={t("quiz.budget.mode")}>
              <button type="button" role="radio" aria-checked={p.budgetMode === "perPersonDay"} onClick={() => changePeriod("perPersonDay")}>
                {t("quiz.budget.perDay")}
              </button>
              <button type="button" role="radio" aria-checked={p.budgetMode === "week"} onClick={() => changePeriod("week")}>
                {t("quiz.budget.week")}
              </button>
            </div>
            <div className="money">
              <input
                id="budget"
                className="form-control money__input num"
                type="number"
                inputMode={country?.decimals ? "decimal" : "numeric"}
                max={budgetLimit}
                aria-invalid={invalidBudget}
                min={0}
                step={country && country.decimals > 0 ? 0.5 : 1}
                placeholder={country ? String(weekly ? Math.round((country.default ?? 0) * multiplier) : (country.default ?? 0)) : ""}
                value={p.budgetValue || ""}
                onChange={(e) => set({ budgetValue: Number(e.target.value) || 0 })}
                aria-label={p.budgetMode === "week" ? t("quiz.budget.aria.week") : t("quiz.budget.aria.day")}
              />
              <span className="money__unit">
                {country?.symbol ?? "₽"} {p.budgetMode === "week" ? t("quiz.budget.unit.week") : t("quiz.budget.unit.day")}
              </span>
            </div>
            {invalidBudget && <p className="error-inline" role="alert">{copy.range} · {country?.decimals ? 0.01 : 1} – {money(budgetLimit, country, lang)}</p>}
            <div className="quiz-budget-scale">
              {p.budgetValue > 0 && <span aria-live="polite">
                {weekly ? t("totals.budget.day", { v: approx(converted, country, lang) }) : approx(converted, country, lang) + " " + t("totals.budget.week")}
              </span>}
              <input type="range" min={0} step={country?.decimals ? 0.5 : 1} max={Math.min(budgetLimit, Math.ceil(Math.max(budgetMax, p.budgetValue)))}
                value={p.budgetValue} onChange={(e) => set({ budgetValue: Number(e.target.value) })}
                aria-label={t("quiz.budget.mode")} aria-valuetext={money(p.budgetValue, country, lang)} />
            </div>
            <div className="chips quiz-budget-buttons" aria-label={t("quiz.budget.presets")}>
              {meta?.budgetPresets.map((b) => {
                // недельная подсказка округляется до «круглой» суммы в валюте
                const roundTo = country && country.decimals > 0 ? 5 : b.perDay >= 1000 ? 1000 : 100;
                const value = p.budgetMode === "week" ? Math.max(roundTo, Math.round((b.perDay * multiplier) / roundTo) * roundTo) : b.perDay;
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
              <Select id="start" aria-label={t("quiz.week")} value={start ?? ""} onChange={(v) => set({ startDate: v || undefined })} options={weeks.map((m, i) => ({ value: i === 0 ? "" : m.iso, label: m.label }))} />
            </div>
            {!pro && submitError && (
              <p className="error-inline" role="alert">
                <AlertCircle size={18} aria-hidden /> {submitError}
              </p>
            )}
          </section>
        )}
    </>
  );

  return (
    <div className={"shell quiz-shell" + (pro ? " quiz-shell--pro" : step > 1 ? " quiz-shell--flow" : "")}>
      <TopBar services={home && showIntro && <ServiceButton />} />
      <InstallNudge />
      <main className="quiz">
        <QuizModeSwitch pro={pro} change={changeMode} busy={busy} />
        {!pro && (
          <div className="quiz__progress" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step} aria-label={t("quiz.step", { n: step, total: STEPS })}>
            {Array.from({ length: STEPS }, (_, i) => <span key={i} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-current" : ""} />)}
          </div>
        )}
        {metaError && <p className="error-inline" role="alert"><AlertCircle size={18} aria-hidden /> {metaError}</p>}
        {home && (
          <div className="quiz-intro">
            {showIntro && !pro && (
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
          </div>
        )}
        {pro ? (
          <>
            <QuizOverview p={p} meta={meta} country={country} stores={stores} week={week} busy={busy} missingMeal={missingMeal} open={setEditing} />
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
        ) : content}
      </main>

      <div className={"actionbar actionbar--flow" + (!pro && step === 1 && canNext ? " actionbar--store" : "")}>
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
      {pro && <div className="quiz-return">{contextCards}</div>}
      {home && showIntro && (
        <>
          <ServiceMenu />
          {testBudgetLink && budgetVariant === "link" && (
            <a className="quiz-budget-link" href="/collection/budget-week" onClick={() => track("budget_home_click")}>
              <CalendarDays size={18} aria-hidden />{t("growth.budget.action")}<ChevronRight size={16} aria-hidden />
            </a>
          )}
        </>
      )}
      {home && !eventPreset && <SocialChannels placement="home" />}
      {/* Праздничный стол — отдельный сценарий, а не вопрос анкеты: стоит под «Дальше», чипы ведут
          на другую страницу и помечены стрелкой, чтобы не читаться как варианты ответа. */}
      {home && occasions.length > 0 && !eventPreset && (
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
      {home && !eventPreset && <HomeFeatures country={country} />}
      <SiteFooter showSocialChannels={!home || !!eventPreset} />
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
