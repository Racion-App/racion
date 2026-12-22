import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowLeftRight, Baby, CalendarOff, CalendarPlus, Check, ChevronDown, Clock, CopyPlus, Flame, Info, MessageCircle, MoreHorizontal, Plus, Printer, RefreshCw, Refrigerator, Repeat2, RotateCcw, Send, Snowflake, ScrollText, Share2, ShoppingBasket, ShoppingCart, Sparkles, Store as StoreIcon, Target, ThumbsDown, ThumbsUp, Trash2, Unlock, UserRound, Users, WifiOff } from "lucide-react";
import { SiteFooter } from "../components/SiteFooter";
import { InstallNudge } from "../components/InstallSheet";
import { OfferCard, useOffer } from "../components/OfferCard";
import { KuperCard, kuperDraft } from "../components/KuperCard";
import { partnersHidden } from "../lib/partners";
import { TopBar } from "../components/TopBar";
import { MenuPoster } from "../components/MenuPoster";
import { sharedDishIds } from "../lib/sharedWeek";
import { WeekWorkspace } from "../components/WeekWorkspace";
import { SwapSheet } from "../components/SwapSheet";
import { swapText } from "../i18n/swap";
import { memoryFor, rememberDish } from "../lib/tasteMemory";
import type { SwapContext } from "../lib/types";
import { RecipeSheet } from "../components/RecipeSheet";
import { CartSheet } from "../components/CartSheet";
import { localGroceryDelivery } from "../lib/cart";
import { flushChecks, pendingCount, queueCheck } from "../lib/offline";
import { api, type ApiError } from "../lib/api";
import { haptic, inMiniApp, miniInitData, miniPlatform, openInMessenger } from "../lib/miniapp";
import { track } from "../lib/analytics";
import { clearDraftLimits, DRAFT_KEY } from "../lib/draft";
import { planEnergy } from "../lib/planEnergy";
import { planEnergyText } from "../i18n/planEnergy";
import { PlanChat } from "../components/PlanChat";
import { IngredientPic } from "../components/IngredientPic";
import { approx, dateShort, minutes, money, people, priceSourceLabel, qty, weekRange } from "../lib/format";
import { readJSON, writeJSON } from "../lib/storage";
import { rememberNames, withNames } from "../lib/names";
import { nextWeekStart } from "../lib/weeks";
import { slotLabel, type Country, type Dish, type Extra, type Params, type Plan as PlanT, type Weaning } from "../lib/types";
import { useAuth } from "../lib/auth";
import { intlLocale, localizedPath, useT } from "../i18n";
import { dinnerStyle, dinnerText } from "../i18n/dinner";
import { dinnerResults } from "../lib/dinner";
import { WeaningCard, WeaningDayRows } from "../components/Weaning";
import { RemindCard } from "../components/RemindCard";
import { draftKid, markWeaning } from "../lib/kids";
import { forgetWeek, rememberWeek } from "../lib/weeks";
import { pushLinkDevice } from "../lib/push";

// Как в planner.portionsForDish и списке покупок. В день приготовления
// заготовки готовим на два дня, в день доедания показываем только его порции.
function cookingPortions(plan: PlanT, dish: Dish) {
  const count = [dish.servings, dish.portions, plan.slotPortions?.[dish.slot], plan.portions]
    .find(v => v !== undefined && v > 0) ?? 1;
  return dish.batch && !dish.leftover ? count * 2 : count;
}

function coversDay(slots: string[]) {
  return ["breakfast", "lunch", "dinner"].every(slot => slots.includes(slot));
}

function fullMenu(day: PlanT["days"][number]) {
  return coversDay(day.dishes.map(dish => dish.slot));
}

export function Plan() {
  const { id = "" } = useParams();
  return <PlanView key={id} id={id} />;
}

function purchaseSummary(plan: PlanT, kidsOnly: boolean) {
  const { totals, budget } = plan;
  const week = !kidsOnly && !plan.occasion && !plan.basket;
  // У стола сумма назначена по факту, у детского меню нет вопроса о бюджете.
  const hasBudget = week && budget.value > 0 && budget.targetWeek > 0;
  const scale = 10 ** (plan.country?.decimals ?? 0);
  const units = (amount: number) => Math.round(amount * scale);
  const over = hasBudget ? (units(totals.cost) - units(budget.targetWeek)) / scale : 0;
  const groceries = units(totals.cost) - units(totals.babyCost);
  let used = units(totals.usedCost);
  if (week && totals.homeSaved > 0) {
    // В usedCost входит и еда из домашних запасов. Из чека расходуем лишь купленную часть.
    let fromPurchases = 0;
    for (const group of plan.shopping) {
      if (group.category === "baby") continue;
      for (const item of group.items) {
        if (item.pantry || item.atHome || item.buy <= 0) continue;
        const needed = Math.max(0, item.needed - (item.home ?? 0));
        fromPurchases += item.cost * Math.min(1, needed / item.buy);
      }
    }
    used = units(fromPurchases);
  }
  return { hasBudget, over, used: used / scale, leftover: (groceries - used) / scale };
}

function PlanView({ id }: { id: string }) {
  const loc = useLocation();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const shared = sp.get("source") === "shared_plan" && !sp.has("join");
  const initial = (loc.state as { plan?: PlanT } | null)?.plan;
  const { t, tn, lang } = useT();

  const [rawPlan, setPlan] = useState<PlanT | null>(initial && initial.id === id ? initial : null);
  // дневник прикорма в этой сессии: «ввели» / «была реакция» по номеру ребёнка (до ранних return — это хук)
  const [diary, setDiary] = useState<Record<number, "ok" | "reaction">>({});
  // из напоминания о прикорме: /plan/…#weaning — карточка прикорма рисуется после загрузки, прокручиваем сами
  useEffect(() => {
    if (rawPlan && window.location.hash === "#weaning") window.setTimeout(() => document.getElementById("weaning")?.scrollIntoView({ block: "start" }), 300);
  }, [rawPlan?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // по ссылке сервер отдаёт план без имён едоков; автору гостевого плана подставляем их из браузера
  const plan = useMemo(() => (rawPlan ? withNames(rawPlan) : null), [rawPlan]);
  const [error, setError] = useState<string | null>(null);
  const [storeMode, setStoreMode] = useState(sp.get("mode") === "shop");
  const [details, setDetails] = useState(() => ["#weaning", "#prep"].includes(loc.hash) || sp.get("prep") === "1");
  const [supplies, setSupplies] = useState<string[]>(() => readJSON("racion.supplies." + id, []));
  useEffect(() => { writeJSON("racion.supplies." + id, supplies); }, [id, supplies]);
  const [view, setView] = useState<"all" | "adult" | "kids">("all");
  const { user } = useAuth();
  const [checked, setChecked] = useState<Record<string, boolean>>(() => readJSON(`racion.check.${id}`, {}));
  const [extras, setExtras] = useState<Extra[]>([]);
  const [extraForm, setExtraForm] = useState<{ open: boolean; name: string; qty: string; due: string }>({ open: false, name: "", qty: "", due: "" });
  const [selectedRecipe, selectRecipe] = useState<{ id: string; portions: number; ingredientId?: string } | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ day: number; dish: Dish; context: SwapContext } | null>(null);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  // блок заготовок: свёрнут/развёрнут, итоги по всем дням заготовок
  const [prepOpen, setPrepOpen] = useState(true);
  const prepCount = plan?.prepDays?.reduce((n, pd) => n + pd.items.length, 0) ?? 0;
  const prepTotal = plan?.prepDays?.reduce((n, pd) => n + pd.totalMin, 0) ?? 0;
  // одно точечное предложение над списком покупок (страна и регион плана)
  const planOffer = useOffer("plan", plan?.country.code, plan?.priceSource.regionCode || undefined);
  // меню «ещё» в нижней панели на телефоне
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moreOpen) return;
    const off = (e: MouseEvent | TouchEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMoreOpen(false); };
    document.addEventListener("mousedown", off); document.addEventListener("touchstart", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("touchstart", off); document.removeEventListener("keydown", esc); };
  }, [moreOpen]);
  const [toast, setToast] = useState<string | null>(null);
  // офлайн: полоска сверху и число недосланных отметок
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [pending, setPending] = useState(pendingCount());
  useEffect(() => {
    const up = () => { setOnline(true); void flushChecks().then(() => setPending(pendingCount())); };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  const printing = useRef(true);
  // Отрыв: тянем линию вверх, список едет за пальцем; отпустили дальше порога — режим магазина.
  const [pull, setPull] = useState<{ dragging: boolean; dy: number; startY: number; id: number | null }>({ dragging: false, dy: 0, startY: 0, id: null });
  const PULL_THRESHOLD = 48;

  // План приходит на языке cookie; при смене языка перечитываем — сервер отдаёт те же числа с новыми подписями.
  // Язык передаём в адресе, а перечитываем только при смене id или языка: раньше эффект зависел от plan,
  // и если сервер отвечал не тем языком (нет cookie), запросы шли по кругу до 429.
  const planRef = useRef(plan);
  planRef.current = plan;
  // После правки недели браузер не должен восстанавливать исходное меню из анкеты.
  useEffect(() => {
    const state = window.history.state;
    if (initial && rawPlan && rawPlan !== initial && state?.usr?.plan?.id === id) {
      window.history.replaceState({ ...state, usr: { ...state.usr, plan: undefined } }, "");
    }
  }, [id, initial, rawPlan]);
  useEffect(() => {
    const cur = planRef.current;
    if (cur && cur.id === id && cur.lang === lang) return;
    let alive = true;
    api
      .getPlan(id, lang)
      .then((p) => alive && setPlan(p))
      .catch((e: Error) => {
        if ((e as ApiError).status === 404) forgetWeek(id); // недели больше нет: главная не будет предлагать её открыть
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [id, lang]);

  useEffect(() => {
    if (plan) track("plan_view", { id: plan.id, swaps: plan.swaps, ...(shared && { source: "shared_plan" }) });
  }, [plan?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Браузер помнит неделю: главная и установленное приложение откроют её и без аккаунта. Устройство,
  // подписанное на напоминания без аккаунта, получает их и по этой неделе.
  useEffect(() => {
    // Пересланная неделя не заменяет личную и не подключает напоминания.
    if (!plan || shared || plan.occasion || plan.basket) return;
    rememberWeek(plan);
    if (!user) void pushLinkDevice(plan.id).catch(() => undefined);
  }, [plan?.id, plan?.totals.items, user?.id, shared]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    writeJSON(`racion.check.${id}`, checked);
  }, [checked, id]);

  // Отметки и свои товары хранятся на сервере по ссылке на план; локальная копия — на случай офлайна.
  useEffect(() => {
    api.checks(id).then((ids) => setChecked((prev) => ({ ...prev, ...Object.fromEntries(ids.map((x) => [x, true])) }))).catch(() => {});
    api.extras(id).then(setExtras).catch(() => {});
  }, [id]);

  const toggleCheck = (itemId: string, name: string, qty: string, cost: number) => {
    const next = !checked[itemId];
    setChecked({ ...checked, [itemId]: next });
    haptic();
    api.setCheck(id, { itemId, checked: next, name, qty, cost }).catch(() => {
      // без сети — в очередь, дошлём при появлении связи
      queueCheck({ planId: id, itemId, checked: next, name, qty, cost });
      setPending(pendingCount());
    });
    if (next) track("item_checked", { extra: itemId.startsWith("extra:") });
  };

  // Внутри мини-приложения (Telegram, MAX) список уходит прямо в чат с ботом, из приложения уходить не надо.
  // Человек ещё не начинал чат с ботом — сервер отвечает 409, тогда открываем ссылку на бота: он подключит неделю сам.
  const sendToChat = async (href: string) => {
    try {
      await api.webAppList(miniPlatform(), miniInitData(), id);
      setToast(t("tg.sent"));
    } catch (e) {
      if ((e as ApiError).status === 409) openInMessenger(href);
      else setToast((e as Error).message);
    }
  };

  const addExtra = async () => {
    const name = extraForm.name.trim();
    if (!name) return;
    try {
      const e = await api.addExtra(id, { name, qty: extraForm.qty.trim(), due: extraForm.due || null });
      setExtras([...extras, e]);
      setExtraForm({ open: false, name: "", qty: "", due: "" });
      track("extra_added");
    } catch (err) {
      setToast((err as Error).message);
    }
  };

  const dislike = async (dish: Dish, day: number) => {
    if (!user) {
      nav(`/login?plan=${id}`);
      return;
    }
    try {
      await api.dislike(dish.recipeId);
      setToast(t("dish.disliked", { title: dish.title }));
      track("dish_disliked", { id: dish.recipeId });
      await swap(day, dish.slot);
    } catch (err) {
      setToast((err as Error).message);
    }
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // после первой отрисовки «печать» больше не повторяем при свапах
  useEffect(() => {
    const t = window.setTimeout(() => (printing.current = false), 1200);
    return () => window.clearTimeout(t);
  }, []);

  const setMode = useCallback((store: boolean) => {
    const apply = () => {
      setStoreMode(store);
      if (!store && sp.get("mode") === "shop") {
        const query = new URLSearchParams(sp);
        query.delete("mode");
        query.delete("ingredient");
        nav({ search: query.toString(), hash: loc.hash }, { replace: true, state: loc.state });
      }
      window.scrollTo({ top: 0 });
    };
    // переход может быть пропущен браузером (уход со страницы, второй переход) — промисы тогда отклоняются, глушим
    const d = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void>; ready: Promise<void>; updateCallbackDone: Promise<void> } };
    if (d.startViewTransition) {
      const tr = d.startViewTransition(apply);
      tr.finished.catch(() => {});
      tr.ready.catch(() => {});
      tr.updateCallbackDone.catch(() => {});
    } else apply();
    track(store ? "store_mode_on" : "store_mode_off");
  }, [sp, nav, loc.hash, loc.state]);

  const onPullStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPull({ dragging: true, dy: 0, startY: e.clientY, id: e.pointerId });
  };
  const onPullMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pull.dragging || e.pointerId !== pull.id) return;
    const dy = Math.max(Math.min(0, e.clientY - pull.startY), -140); // только вверх, не дальше 140px
    setPull((p) => ({ ...p, dy }));
  };
  const onPullEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pull.dragging || e.pointerId !== pull.id) return;
    const torn = -pull.dy >= PULL_THRESHOLD;
    setPull({ dragging: false, dy: 0, startY: 0, id: null });
    if (torn) {
      track("tear_pull");
      setMode(true);
    }
  };

  // Рецепты недели заранее в кэш service worker: лист рецепта и режим готовки открываются в магазине и на кухне без сети
  useEffect(() => {
    if (!plan || !("serviceWorker" in navigator) || !navigator.serviceWorker.controller) return;
    const ids = new Set<string>();
    plan.days.forEach((d) => d.dishes.forEach((x) => { ids.add(x.recipeId); if (x.side) ids.add(x.side.recipeId); }));
    const run = () => { ids.forEach((id) => { fetch(`/api/recipes/${encodeURIComponent(id)}`, { priority: "low" } as RequestInit).catch(() => undefined); }); };
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const h = idle ? idle(run) : window.setTimeout(run, 3000);
    return () => { if (!idle) window.clearTimeout(h as number); };
  }, [plan?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Переходы из уведомлений: ?mode=shop открывает список, ?day=YYYY-MM-DD прокручивает к дню, #prep или ?prep=1 —
  // к заготовкам (бот шлёт ?prep=1: в адрес мини-приложения после # Telegram дописывает свои параметры)
  const [focusDay, setFocusDay] = useState<string | null>(null);
  useEffect(() => {
    if (!plan) return;
    if (sp.get("mode") === "shop") setStoreMode(true);
    const day = sp.get("day");
    const prep = location.hash === "#prep" || sp.get("prep") === "1";
    const target = day ? document.getElementById("day-" + day) : prep ? document.querySelector(".prep") : null;
    if (target) {
      setFocusDay(day);
      requestAnimationFrame(() => target.scrollIntoView({ block: "start", behavior: "smooth" }));
      const off = setTimeout(() => setFocusDay(null), 4000);
      return () => clearTimeout(off);
    }
  }, [plan?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // «Переставить»: выбранная ячейка ждёт, куда её поменять; целевые ячейки того же приёма показывают «Сюда»
  const [moving, setMoving] = useState<{ day: number; slot: string } | null>(null);
  const move = async (to: number, from = moving) => {
    if (!plan || !from) return;
    setMoving(null);
    try {
      const updated = await api.moveDish(plan.id, from.day, to, from.slot);
      setPlan(updated);
      setFresh(`${to}:${from.slot}`);
      window.setTimeout(() => setFresh(null), 700);
      track("dish_move", { from: from.day, to, slot: from.slot });
    } catch (e) {
      setToast((e as Error).message);
    }
  };
  const skipDay = async (day: number, skip: boolean) => {
    if (!plan) return;
    try {
      setPlan(await api.skipDay(plan.id, day, skip));
      track("day_skip", { day, skip });
    } catch (e) {
      setToast((e as Error).message);
    }
  };
  const repeat = async () => {
    if (!plan) return;
    try {
      const copy = await api.repeatPlan(plan.id);
      track("plan_repeat");
      nav(localizedPath(lang, `/plan/${copy.id}`));
      setToast(t("plan.repeat.done"));
    } catch (e) {
      setToast((e as Error).message);
    }
  };

  const chooseSwap = async (day: number, slot: string) => {
    if (!plan || swapping || shared) return;
    if (plan.occasion || plan.basket) return swap(day, slot);
    const dish = plan.days[day]?.dishes.find(d => d.slot === slot);
    if (!dish || dish.leftover) return;
    setSwapError(null);
    setPicker({ day, dish, context: {
      current: dish.recipeId, swaps: plan.swaps, scheduleEdits: plan.scheduleEdits ?? 0,
      supplies, tasteMemory: memoryFor(plan.params, user?.id, plan.members),
    } });
    track("dish_swap_open", { day, slot });
  };
  const swap = async (day: number, slot: string, recipeId?: string) => {
    if (!plan || swapping) return;
    const key = `${day}:${slot}`;
    setSwapping(key);
    try {
      const updated = await api.swap(plan.id, day, slot, recipeId, picker?.context);
      if (picker) {
        rememberDish(plan, picker.dish, day, user?.id, "replaced", true);
        setPicker(null);
      }
      setPlan(updated);
      setFresh(key);
      window.setTimeout(() => setFresh(null), 700);
      track("dish_swap", { day, slot, method: recipeId ? "choice" : "quick" });
    } catch (e) {
      if (picker) setSwapError((e as ApiError).status === 409 ? swapText(lang).conflict : (e as Error).message);
      else setToast((e as Error).message);
    } finally {
      setSwapping(null);
    }
  };

  const swapSide = async (day: number, slot: string) => {
    if (!plan || swapping) return;
    const key = `${day}:${slot}`;
    setSwapping(key);
    try {
      const updated = await api.swapSide(plan.id, day, slot);
      setPlan(updated);
      setFresh(key);
      window.setTimeout(() => setFresh(null), 700);
      track("side_swap", { day, slot });
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setSwapping(null);
    }
  };

  // Семья: ссылка с ?join=1 — вошедший получает неделю в кабинет и право менять блюда.
  const [joinDone, setJoinDone] = useState(false);
  useEffect(() => {
    if (!plan || !sp.get("join") || joinDone) return;
    if (!user) {
      setToast(t("plan.family.login"));
      return;
    }
    setJoinDone(true);
    api.joinPlan(plan.id).then(() => {
      setToast(t("plan.family.joined"));
      track("plan_join");
      api.getPlan(plan.id).then(setPlan).catch(() => undefined);
    }).catch((e: Error) => setToast(e.message));
  }, [plan?.id, user?.id, sp]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ограничения анкеты (стоп-продукты, теги, аллергены) режут выбор — одной кнопкой снять их и собрать заново
  const hasLimits = !!plan && ((plan.params.excludeTags?.length ?? 0) + (plan.params.allergens?.length ?? 0) + (plan.params.exclude?.length ?? 0) > 0);
  const [rebuilding, setRebuilding] = useState(false);
  const [nextWeekBusy, setNextWeekBusy] = useState(false);
  const [nextWeekError, setNextWeekError] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  // помощник по неделе показывается, если на сервере есть нейросети (meta.ai); тянем один раз для вошедшего
  const [aiOn, setAiOn] = useState(false);
  useEffect(() => {
    if (!user) return;
    api.meta().then((m) => setAiOn(!!m.ai)).catch(() => setAiOn(false));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const rebuildWithoutLimits = async () => {
    if (!plan) return;
    setRebuilding(true);
    try {
      clearDraftLimits();
      const params = { ...plan.params, excludeTags: [], allergens: [], exclude: [] } as Params;
      // у стола Occasion без id: пересобирать его как событие нельзя, только заново из тех же блюд
      const next = plan.basket
        ? await api.createTable(plan.days[0].dishes.map((d) => ({ recipeId: d.recipeId, servings: d.servings || plan.basket!.guests })), plan.basket.guests, params)
        : plan.occasion
          ? await api.createOccasion(plan.occasion.id, plan.occasion.guests, params)
          : await api.createPlan(params, undefined, memoryFor(params, user?.id, plan.members));
      track("plan_limits_clear", { occasion: plan.occasion?.id ?? "" });
      nav(localizedPath(lang, `/plan/${next.id}`));
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setRebuilding(false);
    }
  };

  const createNextWeek = async () => {
    if (!plan || !plan.days.length || nextWeekBusy) return;
    setNextWeekBusy(true);
    setNextWeekError("");
    track("next_week_from_list_start", { storeMode });
    try {
      const startDate = nextWeekStart(plan.days[0].date);
      const members = (plan.params.members ?? []).map((member, index) => ({ ...member, name: plan.members?.[index]?.name ?? member.name }));
      const next = await api.createPlan({ ...plan.params, members, startDate }, undefined, memoryFor(plan.params, user?.id, plan.members));
      rememberNames(next);
      track("plan_created", { id: next.id, cost: next.totals.cost, source: "shopping_list" });
      track("next_week_from_list_created", { account: !!user });
      nav(localizedPath(lang, `/plan/${next.id}`), { state: { plan: next } });
    } catch (e) {
      setNextWeekError((e as Error).message);
    } finally {
      setNextWeekBusy(false);
    }
  };

  const invite = async () => {
    const url = window.location.origin + localizedPath(lang, `/plan/${plan?.id}?join=1`);
    track("plan_invite");
    try {
      if (navigator.share) {
        await navigator.share({ title: t("plan.share.title"), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast(t("plan.family.copied"));
    } catch {
      setToast(t("plan.share.manual"));
    }
  };

  const share = async () => {
    // Обычная ссылка не передаёт семейное приглашение, старые метки и фрагмент.
    const url = window.location.origin + window.location.pathname
      + "?source=shared_plan&utm_source=menu_share&utm_medium=referral&utm_campaign=weekly_menu";
    track("plan_share");
    try {
      if (navigator.share) {
        await navigator.share({ title: t("plan.share.title"), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast(t("plan.share.copied"));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      // В адресной строке может быть join=1. Для ручного копирования даём обычную ссылку.
      window.prompt(t("plan.share.title"), url);
    }
  };

  const bought = useMemo(() => {
    if (!plan) return { n: 0, total: 0 };
    let n = 0;
    let total = 0;
    for (const g of plan.shopping)
      for (const it of g.items) {
        total++;
        if (checked[it.ingredientId]) n++;
      }
    for (const e of extras) {
      total++;
      if (checked[`extra:${e.id}`]) n++;
    }
    return { n, total };
  }, [plan, checked, extras]);

  // «Собрать корзину»: ещё не купленное, без домашнего и «есть дома»
  const [cartOpen, setCartOpen] = useState(false);
  const cartItems = useMemo(() => {
    if (!plan) return [];
    const out: { id: string; name: string; qty: string }[] = [];
    for (const g of plan.shopping)
      for (const it of g.items) {
        if (checked[it.ingredientId] || it.atHome || (it.pantry && !supplies.includes(it.ingredientId))) continue;
        out.push({ id: it.ingredientId, name: it.name, qty: it.loose || it.unit === "pcs" || it.packs <= 1 ? qty(it.buy, it.unit, lang) : `${it.packs} × ${qty(it.pack, it.unit, lang)}` });
      }
    for (const e of extras) if (!checked[`extra:${e.id}`]) out.push({ id: `extra:${e.id}`, name: e.name, qty: e.qty });
    return out;
  }, [plan, checked, extras, lang, supplies]);
  const region = plan?.params.region || plan?.priceSource.regionCode;
  const cartOffer = useOffer("cart", (storeMode || cartOpen) && cartItems.length ? plan?.country.code : undefined, region || undefined);

  // Едоки показываются, когда семья неоднородная: разные цели, доли или приёмы дома, или есть имена.
  const family = useMemo(() => {
    const m = plan?.members ?? [];
    if (!plan || m.length < 2 || plan.occasion || plan.basket) return null;
    const slots = plan.params.slots ?? [];
    const partial = m.some(x => x.slots?.length && slots.some(slot => !x.slots.includes(slot)));
    if (!partial && !m.some(x => x.name || x.factor !== 1 || x.goal !== m[0].goal)) return null;
    const days = plan.days.filter(day => !day.skipped && day.perMember?.length === m.length);
    return m.map((member, i) => {
      const home = member.slots?.length ? member.slots : slots;
      const average = days.length ? Math.round(days.reduce((sum, day) => sum + day.perMember![i], 0) / days.length) : null;
      return { ...member, slots: home, partial: !coversDay(home), average };
    });
  }, [plan]);

  if (error) {
    return (
      <div className="shell">
        <TopBar />
        <div className="state">
          <div className="state__box">
            <AlertCircle size={36} aria-hidden />
            <h2>{t("plan.error")}</h2>
            <p>{error}</p>
            <Link to={localizedPath(lang)} className="btn btn-primary">
              {t("plan.new")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="shell">
        <TopBar />
        <div className="receipt" aria-busy="true" aria-label={t("plan.loading")}>
          <div className="receipt__head">
            <div className="skeleton" style={{ height: 28, width: "60%" }} />
            <div className="skeleton" style={{ height: 16, width: "80%" }} />
          </div>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="day">
              <div className="skeleton" style={{ height: 16, width: 90, marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 44, marginBottom: 6 }} />
              <div className="skeleton" style={{ height: 44 }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const dishCount = plan.days.reduce((n, d) => n + d.dishes.filter((x) => !x.leftover).length, 0);
  const canPlanNextWeek = !shared && !plan.occasion && !plan.basket && bought.n > 0 && plan.days.length > 0;
  const delivery = localGroceryDelivery(plan.country.code, region ?? "");
  const offer = cartOffer?.id === kuperDraft.id && (delivery || lang !== "ru" || plan.country.code !== "RU" || partnersHidden()) ? null : cartOffer;
  const kuper = storeMode && offer?.id === kuperDraft.id ? <KuperCard offer={offer} placement="list" /> : null;

  // меню только для детей: взрослых нет, семейных блюд нет — взрослые цифры (цель, ккал, минуты у плиты) не показываем

  const kidsOnly = plan.params.adults === 0 && dishCount === 0;
  const weeklyMeals = !plan.occasion && !plan.basket && !kidsOnly;
  const dinners = weeklyMeals ? dinnerResults(plan) : [];
  const cuisineCopy = dinnerText(lang);
  const partialSlots = !coversDay(plan.params.slots ?? []);
  const partialMenu = weeklyMeals && (partialSlots || plan.days.some(day => !day.skipped && !fullMenu(day)));
  const somePartial = family?.some(m => m.partial);
  const partialFamily = partialMenu || somePartial;
  const soloSlots = weeklyMeals && plan.members?.length === 1 ? plan.members[0].slots : null;
  const soloPartial = !!soloSlots?.length && !coversDay(soloSlots);
  const calorieNote = (day: PlanT["days"][number], kcal: number, target: number, partial = false) => {
    if (!weeklyMeals || day.skipped || view === "kids") return null;
    const homeOnly = partial || partialSlots || !fullMenu(day);
    if (homeOnly && !family && (soloPartial || partialSlots)) return null;
    if (!homeOnly && !(target > 0 && kcal < 0.85 * target)) return null;
    const text = homeOnly ? t("plan.member.homeOnly") : t("plan.member.below", { n: Math.floor(100 * kcal / target) });
    return <span className={family ? undefined : "day__members"}>{homeOnly ? text : <b><Info size={12} aria-hidden /> {text}</b>}</span>;
  };
  // дневник прикорма: отметка о продукте недели уходит в черновик квиза — следующая неделя её учтёт
  const diaryFor = (child: number, w: Weaning) => {
    const food = w.new?.food;
    const k = draftKid(plan.params.kids?.[child], child);
    if (!food || !k) return undefined;
    const known = k.introduced?.includes(food) ? "ok" : k.avoid?.includes(food) ? "reaction" : "";
    return {
      state: diary[child] ?? known,
      onMark: (how: "ok" | "reaction") => {
        const id = markWeaning(child, food, how);
        if (user && id) void api.familyDiary(id, food, how).catch(() => {}); // нет такого ребёнка в семье — останется в черновике
        setDiary((d) => ({ ...d, [child]: how }));
        track("weaning_diary", { how, food });
      },
    };
  };
  // подпись ребёнка в плане: имя из семьи, если есть, и возраст — «Маша, 8 мес»
  const kidLabel = (km: { child: number; ageLabel: string }) => {
    const name = plan.params.kids?.[km.child]?.name?.trim();
    return name ? `${name}, ${km.ageLabel}` : km.ageLabel;
  };
  const cy: Country | undefined = plan.country;
  const rub = (v: number) => money(v, cy, lang);
  const approxRub = (v: number) => approx(v, cy, lang);
  const purchase = purchaseSummary(plan, kidsOnly);
  const energy = view === "kids" ? [] : planEnergy(plan, !!family);
  const energyCopy = planEnergyText(lang);
  const far = energy.some(x => x.far);
  const draft = far && !shared && !storeMode ? readJSON<Partial<Params> | null>(DRAFT_KEY, null) : null;
  const canEdit = draft && draft.country === plan.params.country && draft.store === plan.params.store &&
    draft.adults === plan.params.adults && draft.members?.length === plan.params.adults &&
    (draft.kcalTarget || 0) === (plan.params.kcalTarget || 0) &&
    draft.members.every((m, i) => (m.kcalTarget || 0) === (plan.params.members?.[i]?.kcalTarget || 0));
  const official = plan.priceSource.coverage > 0 && plan.priceSource.period !== "";
  const shoppingExtras = (
    <div className="list__group list__group--extras">
      <div className="list__cat">
        <span>{t("list.extras")}</span>
        <span>{extras.length > 0 ? `${extras.length} ${tn("items", extras.length)}` : ""}</span>
      </div>
      {extras.map((e) => {
        const key = `extra:${e.id}`;
        const done = !!checked[key];
        return (
          <div key={e.id} className={"item item--extra" + (done ? " is-done" : "")}>
            <button type="button" role="checkbox" aria-checked={done} className="item__check" aria-label={`${e.name}: ${done ? t("item.bought") : t("item.notBought")}`} onClick={() => toggleCheck(key, e.name, e.qty, 0)}>
              <Check size={14} strokeWidth={3} aria-hidden />
            </button>
            <div>
              <div className="item__name">{e.name}</div>
              <div className="item__qty">
                {e.qty && <span className="num">{e.qty}</span>}
                {e.due && <span> {t("extra.by", { date: dateShort(e.due, lang) })}</span>}
              </div>
            </div>
            <button
              type="button"
              className="item__del"
              aria-label={t("extra.remove", { name: e.name })}
              onClick={async () => {
                await api.deleteExtra(id, e.id).catch(() => {});
                setExtras(extras.filter((x) => x.id !== e.id));
              }}
            >
              <Trash2 size={15} aria-hidden />
            </button>
          </div>
        );
      })}
      {extraForm.open ? (
        <form
          className="extra-form"
          onSubmit={(ev) => {
            ev.preventDefault();
            void addExtra();
          }}
        >
          <input className="form-control" placeholder={t("extra.name")} value={extraForm.name} onChange={(e) => setExtraForm({ ...extraForm, name: e.target.value })} maxLength={120} autoFocus />
          <div className="extra-form__row">
            <input className="form-control" placeholder={t("extra.qty")} value={extraForm.qty} onChange={(e) => setExtraForm({ ...extraForm, qty: e.target.value })} maxLength={40} />
            <input className="form-control" type="date" value={extraForm.due} onChange={(e) => setExtraForm({ ...extraForm, due: e.target.value })} aria-label={t("extra.due")} />
          </div>
          <div className="extra-form__row">
            <button type="submit" className="btn btn-primary" disabled={!extraForm.name.trim()}>
              {t("add")}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setExtraForm({ open: false, name: "", qty: "", due: "" })}>
              {t("cancel")}
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="btn btn-soft btn-sm extra-add" onClick={() => setExtraForm({ ...extraForm, open: true })}>
          <Plus size={16} aria-hidden /> {t("extra.add")}
        </button>
      )}
    </div>
  );
  const dialogs = (
    <>
      {picker && <SwapSheet plan={plan} day={picker.day} slot={picker.dish.slot} current={picker.dish}
        context={picker.context} busy={!!swapping} error={swapError}
        onClose={() => { if (!swapping) setPicker(null); }}
        onApply={recipeId => swap(picker.day, picker.dish.slot, recipeId)} />}
      <RecipeSheet recipeId={selectedRecipe?.id ?? null} portions={selectedRecipe?.portions ?? 1} country={plan.country.code} ingredientId={selectedRecipe?.ingredientId} onClose={() => selectRecipe(null)} />
      {user && <PlanChat planId={plan.id} open={chatOpen} onClose={() => setChatOpen(false)} onPlan={(p) => { setPlan(p); setToast(t("chat.applied")); }} />}
      <CartSheet open={cartOpen} onClose={() => setCartOpen(false)} planId={plan.id} storeCart={!!plan.priceSource.store} storeCode={plan.store.code} storeName={plan.store.name} country={plan.country.code} offer={offer} delivery={delivery} items={cartItems} onToast={setToast} />
    </>
  );
  const offlineStatus = (!online || pending > 0) && (
    <div className={"offline" + (online ? " offline--sync" : "")} role="status">
      <WifiOff size={15} aria-hidden /> {online ? t("offline.pending", { n: pending }) : t("offline.now")}
    </div>
  );
  const standardWeek = weeklyMeals && plan.days.length === 7;
  // Получатель заполняет свою анкету. Идентификаторы блюд передаём только внутри вкладки.
  const startOwnWeek = shared && !storeMode && (
    <Link className="btn btn-primary receipt__start" to={localizedPath(lang) + "?s=1&source=shared_plan"}
      state={{ sharedDishes: sharedDishIds(plan) }}
      onClick={() => track("plan_restart", { source: "shared_plan" })}>
      <CalendarPlus size={18} aria-hidden /> {t("page.foot.plan")}
    </Link>
  );
  const story = !storeMode && !shared && standardWeek &&
    (lang === "ru" || lang === "en") && sharedDishIds(plan).length > 0 && (
      <MenuPoster plan={plan} lang={lang} />
    );
  if (standardWeek && !details) {
    return (
      <>
        <WeekWorkspace plan={plan} store={storeMode} onStore={setMode} shared={shared} deliveryOffer={kuper}
          menuAction={startOwnWeek || story}
          purchase={purchase} boughtExtras={extras.filter(e => checked["extra:" + e.id]).length}
          extraCount={extras.length} additions={shoppingExtras} offlineStatus={offlineStatus}
          calorieAlert={far && <button type="button" className="wk-alert wk-over" onClick={() => { setView("all"); setDetails(true); window.scrollTo(0, 0); }}>
            <AlertCircle size={16} aria-hidden />
            {energy.filter(x => x.far).map(x => (family ? (x.name || t("quiz.member.name", { n: x.index + 1 })) + " · " : "")
              + (x.delta < 0 ? energyCopy.below : energyCopy.above).replace("{n}", Math.abs(x.delta) + " " + t("kcal"))).join(" · ")}
          </button>}
          checked={checked} onCheck={toggleCheck} supplies={supplies} onSupplies={setSupplies}
          onDetails={() => { setDetails(true); setStoreMode(false); window.scrollTo(0, 0); }}
          onShare={share} onCart={place => { setCartOpen(true); track("cart_open_sheet", { place }); }}
          onRecipe={(id, portions, ingredientId) => {
            selectRecipe({ id, portions, ingredientId });
            track("recipe_open", { id, source: ingredientId ? "shopping_list" : "week" });
          }}
          getPortions={dish => cookingPortions(plan, dish)}
          onMove={(from, to, slot) => move(to, { day: from, slot })} onSwap={chooseSwap}
          onSide={swapSide} onSkip={skipDay} onDislike={user ? dislike : undefined}
          onChat={user && aiOn ? () => setChatOpen(true) : undefined}
          onNext={canPlanNextWeek && online && !nextWeekBusy ? createNextWeek : undefined}
          nextError={nextWeekError} />
        {dialogs}
        {toast && <div className="toast" role="status">{toast}</div>}
      </>
    );
  }

  return (
    <div className={"shell shell--wide" + (storeMode ? " is-store" : "") + (view === "adult" ? " view-adult" : view === "kids" ? " view-kids" : "")}>
      <TopBar
        right={
          storeMode ? (
            <span className="topbar__note">
              <span className="num">
                {bought.n}/{bought.total}
              </span>{" "}
              {t("plan.inCart")}
            </span>
          ) : (
            <span className="topbar__actions">
              {!user && !shared && (
                <Link to={`/login?plan=${id}`} className="btn btn-ghost btn-sm" onClick={() => track("plan_save_cta")}>
                  <UserRound size={16} aria-hidden /> {t("plan.save")}
                </Link>
              )}
              {!shared && (
                <Link to={localizedPath(lang) + "?s=1"} className="btn btn-ghost btn-sm" onClick={() => track("plan_restart")}>
                  <RefreshCw size={16} aria-hidden /> {t("plan.restart")}
                </Link>
              )}
            </span>
          )
        }
      />
      {standardWeek && (
        <button type="button" className="btn btn-soft week-return" onClick={() => { setDetails(false); setStoreMode(false); window.scrollTo(0, 0); }}>
          <ArrowLeft size={17} aria-hidden /> {t("plan.backToMenu")}
        </button>
      )}
      {!storeMode && <InstallNudge />}
      {offlineStatus}

      <article
        className={"receipt" + (printing.current ? " is-printing" : "") + (pull.dragging ? " is-pulling" : "")}
        style={pull.dragging ? ({ "--pull": `${pull.dy}px` } as CSSProperties) : undefined}
        aria-label={t("plan.aria")}
      >
        <header className="receipt__head">
          <h1 className="receipt__title">{plan.occasion ? `${plan.occasion.title} ${t("occ.for", { n: plan.occasion.guests, guests: tn("guests", plan.occasion.guests) })}` : t("plan.title", { range: weekRange(plan.days[0].date, lang) })}</h1>
          <div className="receipt__meta">
            <span>
              <StoreIcon size={14} aria-hidden /> {plan.store.name}
            </span>
            <span>
              <Users size={14} aria-hidden /> {plan.occasion ? `${plan.occasion.guests} ${tn("guests", plan.occasion.guests)}` : kidsOnly ? t("plan.kidsonly") : people(plan.params.adults, plan.params.kids?.length ?? 0, lang)}
            </span>
            {plan.goal.level !== "none" && weeklyMeals && plan.params.adults > 0 && view !== "kids" && (
              <span>
                <Target size={14} aria-hidden /> {plan.goal.label}
              </span>
            )}
            {!kidsOnly && (
              <span>
                <ScrollText size={14} aria-hidden /> {dishCount} {tn("dishes", dishCount)}
              </span>
            )}
          </div>
          {startOwnWeek}
          {plan.occasion && (
            <Link className="btn btn-soft potluck-start" to={`/potluck/new?plan=${encodeURIComponent(plan.id)}`}>
              <Users size={18} aria-hidden /> {t("potluck.title")}
            </Link>
          )}
          {family && (
            <ul className="eaters" aria-label={t("plan.members")}>
              {family.map((m, i) => (
                <li className="eaters__one" key={i}>
                  <b>{m.name || t("quiz.member.name", { n: i + 1 })}</b>
                  <span className="eaters__meta">
                    {m.goal !== "none" && <span>{m.goalLabel}</span>}
                    {m.average !== null && !energy.some(x => x.index === i) && (
                      <span>
                        <span className="num">{m.average}</span> {t("plan.member.kcal.unit")}
                        {(m.partial || partialMenu) && <> · {t("plan.member.homeOnly")}</>}
                      </span>
                    )}
                    {m.factor !== 1 && (
                      <span>
                        {t("plan.member.factor.label")} <span className="num">×{m.factor.toLocaleString(intlLocale(lang))}</span>
                      </span>
                    )}
                    {m.slots.length < (plan.params.slots?.length ?? 0) && <span>{t("plan.member.slots", { slots: m.slots.map((x) => slotLabel(lang, x).toLowerCase()).join(", ") })}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="receipt__sums">
            <span>
              <b className={purchase.over > 0 ? "num is-over" : "num text-green"}>{approxRub(plan.totals.cost)}</b> {t("plan.sum.products")}
            </span>
            {!kidsOnly && (
              <>
                {!energy.length && <span>
                  <b className="num">{plan.totals.kcalPerDay}</b> {t(plan.occasion ? "plan.sum.kcal.guest" : "plan.sum.kcal")}
                  {partialFamily && <> · {t("plan.member.homeOnly")}</>}
                  {soloPartial && <> ({soloSlots.map(s => slotLabel(lang, s).toLowerCase()).join(", ")})</>}
                </span>}
                <span>
                  <b className="num">{minutes(plan.totals.cookMin)}</b> {t("plan.sum.cook")}
                </span>
              </>
            )}
          </div>
          {purchase.over > 0 && (
            <p className="receipt__over" role="status">
              <AlertCircle size={16} aria-hidden />
              {t("plan.budget.over", { v: rub(purchase.over), target: rub(plan.budget.targetWeek) })}
            </p>
          )}
          {energy.length > 0 && (
            <div className={"receipt__energy" + (far ? " is-far" : "")} role="status">
              {energy.map(x => (
                <div key={x.index} className="receipt__energy-row">
                  {family && <strong className="ym-hide-content">{x.name || t("quiz.member.name", { n: x.index + 1 })}</strong>}
                  <span><b className="num">{x.average}</b> {t("plan.member.kcal.unit")} {t("totals.goal", { n: x.target })}</span>
                  {x.delta !== 0 && (
                    <span className={"receipt__energy-gap" + (x.far ? " is-far" : "")}>
                      {x.far && <AlertCircle size={16} aria-hidden />}
                      {(x.delta < 0 ? energyCopy.below : energyCopy.above).replace("{n}", Math.abs(x.delta) + " " + t("kcal"))}
                    </span>
                  )}
                </div>
              ))}
              {far && <p>{energyCopy.explanation}</p>}
              {canEdit && <Link className="receipt__energy-edit" to={`${lang === "ru" ? "" : "/" + lang}/?s=2`}>{energyCopy.edit}</Link>}
            </div>
          )}
          {purchase.hasBudget && plan.totals.pantryCost > 0 && (
            <div className="receipt__pantry">{t("totals.pantry")} <b className="num">+ {approxRub(plan.totals.pantryCost)}</b></div>
          )}
          {dinners.length > 0 && (
            <div className="receipt__dinners">
              <span>{cuisineCopy.dinners}</span>
              {dinners.map(({ id, guest, styles, frequency, count, total }) => {
                const person = !guest ? cuisineCopy.family : guest.kind === "adult"
                  ? plan.members?.[guest.index]?.name || guest.name || t("quiz.member.name", { n: guest.index + 1 })
                  : guest.name || t("quiz.child") + " " + (guest.index + 1);
                return (
                  <span key={id} className="ym-hide-content">
                    {(guest || dinners.length > 1) && <>{person} · </>}
                    {styles.map(style => cuisineCopy.styles[style]).join(", ")} · {cuisineCopy.frequencies[frequency]} → <b className="num">{count} / {total}</b>
                  </span>
                );
              })}
            </div>
          )}
          {plan.family && plan.family.length > 0 && (
            <p className="eaters__family" aria-label={t("plan.family")}>
              <Users size={13} aria-hidden /> {t("plan.family")}: {plan.family.join(", ")}
            </p>
          )}
          {story}
          <div className="receipt__source">
            {plan.country.code === "JP" ? (
              <span>{priceSourceLabel(plan.priceSource)}</span>
            ) : official ? (
              <>
                <span>
                  {t("plan.src.official", { source: plan.priceSource.name, region: plan.priceSource.region, period: plan.priceSource.period })}
                  {plan.priceSource.weeklyDate && <> {t("plan.src.trend", { date: plan.priceSource.weeklyDate })}</>}
                </span>
                {plan.store.priceIndex > 0 && <span>{t("plan.src.index", { store: plan.store.name, pct: Math.round(plan.priceSource.coverage * 100) })}</span>}
              </>
            ) : (
              <span>{plan.store.priceIndex > 0 ? t("plan.src.estimate", { store: plan.store.name }) : plan.priceSource.name}</span>
            )}
          </div>
        </header>

        {(plan.warnings.length > 0 || plan.notes.length > 0) && (
          <div className="receipt__warn error-inline" role="status">
            <Info size={18} aria-hidden />
            <span>
              {[...plan.warnings, ...plan.notes].join(" ")}
              {!shared && hasLimits && (
                <button type="button" className="btn btn-soft btn-sm receipt__warn-btn" disabled={rebuilding} onClick={rebuildWithoutLimits}>
                  <Unlock size={15} aria-hidden /> {t("plan.limits.clear")}
                </button>
              )}
            </span>
          </div>
        )}

        <div className="receipt__menu">
        {view !== "adult" && plan.kidsMenus?.map((km) => (km.weaning ? <WeaningCard key={"wc" + km.child} w={km.weaning} ageLabel={kidLabel(km)} labels={km.weaning.days.map((d) => d.label)} diary={diaryFor(km.child, km.weaning)} /> : null))}
        {plan.kidsMenus && plan.kidsMenus.length > 0 && !kidsOnly && (
          <div className="viewswitch" role="radiogroup" aria-label={t("plan.view")}>
            {(["all", "adult", "kids"] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)}>
                {t(`plan.view.${v}`)}
              </button>
            ))}
          </div>
        )}
        {plan.prepDays && plan.prepDays.length > 0 && !storeMode && (
          <section className="day prep" aria-label={t("prep.title")}>
            <div className="day__head">
              <h2 className="day__name">
                {t("prep.title")} <small>{t("prep.mode.short." + (plan.params.prep || "none"))}</small>
              </h2>
              <span className="day__sum">
                <span><span className="num">{prepCount}</span> {tn("dishes", prepCount)}</span>
                {prepTotal > 0 && <span><span className="num">{minutes(prepTotal)}</span> {t("prep.stove")}</span>}
                <button type="button" className={"day__skip" + (prepOpen ? " is-on" : "")} onClick={() => setPrepOpen((v) => !v)} aria-expanded={prepOpen} aria-label={prepOpen ? t("collapse") : t("expand")} title={prepOpen ? t("collapse") : t("expand")}>
                  <ChevronDown size={16} aria-hidden style={{ transform: prepOpen ? "rotate(180deg)" : undefined }} />
                </button>
              </span>
            </div>
            {prepOpen && plan.prepDays.map((pd) => {
              const items = [...pd.items].sort((x, y) => y.timeMin - x.timeMin);
              return (
                <div className="prep__session" key={pd.index}>
                  <div className="prep__when">
                    <b>{pd.label}</b> <small className="num">{dateShort(pd.date, lang)}</small>
                    {items.length > 0 && pd.index === plan.prepDays![0].index && <span className="prep__order">{t("prep.order")}</span>}
                  </div>
                  {items.length === 0 ? (
                    <p className="prep__empty">{t("prep.empty")}</p>
                  ) : (
                    <ol className="prep__rows">
                      {items.map((it) => (
                        <li key={`${it.recipeId}:${it.sideId ?? ""}`} className="prep__row">
                          <span className="prep__min num">{it.timeMin} {t("min")}</span>
                          <span className="prep__name">
                            <button type="button" className="prep__title" onClick={() => selectRecipe({ id: it.recipeId, portions: it.portions })}>{it.title}</button>
                            {it.side && (
                              <>
                                <small> + </small>
                                {it.sideId ? <button type="button" className="prep__title prep__title--side" onClick={() => selectRecipe({ id: it.sideId!, portions: it.portions })}>{it.side}</button> : it.side}
                              </>
                            )}
                          </span>
                          <span className="prep__days" aria-label={t("prep.for", { days: it.forDays.map((d) => plan.days[d]?.label).join(", ") })}>
                            {it.forDays.map((d) => <i key={d}>{plan.days[d]?.label}</i>)}
                            {it.portions > 0 && it.portions !== 1 && <em className="num">×{it.portions.toLocaleString(intlLocale(lang))}</em>}
                          </span>
                          <span className={"prep__store" + (it.mode === "freezer" ? " is-freezer" : "")} title={t("prep.mode." + it.mode)} aria-label={t("prep.mode." + it.mode)}>
                            {it.mode === "freezer" ? <Snowflake size={14} aria-hidden /> : <Refrigerator size={14} aria-hidden />}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}
          </section>
        )}
        {plan.days.map((day) => (
          <section className={"day" + (day.skipped ? " day--away" : "") + (focusDay === day.date ? " day--focus" : "")} id={"day-" + day.date} key={day.index} aria-label={`${day.label}, ${dateShort(day.date, lang)}`}>
            <div className="day__head">
              <h2 className="day__name">
                {day.label} <small>{dateShort(day.date, lang)}</small>
              </h2>
              <div className="day__sum">
                {kidsOnly ? null : day.skipped ? (
                  <span className="day__away">{t("day.skipped")}</span>
                ) : (
                  <>
                    <span className="num">{day.kcal} {t("kcal")}</span>
                    <span className="num">{approxRub(day.cost)}</span>
                  </>
                )}
                {!storeMode && !plan.occasion && !kidsOnly && (
                  <button type="button" className={"day__skip" + (day.skipped ? " is-on" : "")} onClick={() => skipDay(day.index, !day.skipped)} aria-pressed={!!day.skipped} aria-label={day.skipped ? t("day.unskip") : `${day.label}: ${t("day.skip")}`} title={day.skipped ? t("day.unskip") : t("day.skip.title")}>
                    {day.skipped ? <CalendarPlus size={15} aria-hidden /> : <CalendarOff size={15} aria-hidden />}
                  </button>
                )}
              </div>
            </div>
            {family && !day.skipped && day.perMember?.length === family.length ? (
              <div className="day__members">
                {family.map((m, i) => (
                  <span key={i}>
                    <b>{m.name || t("quiz.member.name", { n: i + 1 })}</b> <span className="num">{Math.round(day.perMember?.[i] ?? 0)}</span> {t("kcal")}
                    {" "}{calorieNote(day, day.perMember![i], m.kcal, m.partial)}
                  </span>
                ))}
              </div>
            ) : calorieNote(day, day.kcal, plan.goal.kcalTarget, somePartial)}
            {!day.skipped && day.dishes.map((dish, di) => (
              <DishRow
                key={dish.course ? `${dish.slot}#${di}` : dish.slot}
                dish={dish}
                portions={weeklyMeals && dish.portions ? cookingPortions(plan, dish) : undefined}
                slotKey={dish.course ? `${dish.slot}#${di}` : dish.slot}
                moving={plan.occasion ? null : moving ? (moving.day === day.index && moving.slot === dish.slot ? "source" : moving.slot === dish.slot && !dish.leftover && !dish.batch ? "target" : "idle") : null}
                onMove={() => (moving && moving.slot === dish.slot && moving.day !== day.index ? move(day.index) : setMoving(moving && moving.day === day.index && moving.slot === dish.slot ? null : { day: day.index, slot: dish.slot }))}
                cy={cy}
                fresh={fresh === `${day.index}:${dish.course ? `${dish.slot}#${di}` : dish.slot}`}
                busy={swapping === `${day.index}:${dish.course ? `${dish.slot}#${di}` : dish.slot}`}
                anyBusy={swapping !== null}
                onOpen={() => {
                  selectRecipe({ id: dish.recipeId, portions: cookingPortions(plan, dish) });
                  track("recipe_open", { id: dish.recipeId });
                }}
                onSwap={() => chooseSwap(day.index, dish.course ? `${dish.slot}#${di}` : dish.slot)}
                onOpenSide={dish.side ? () => {
                  selectRecipe({ id: dish.side!.recipeId, portions: cookingPortions(plan, dish) });
                  track("recipe_open", { id: dish.side!.recipeId, side: true });
                } : undefined}
                onSwapSide={dish.side && !plan.occasion ? () => swapSide(day.index, dish.slot) : undefined}
                onDislike={() => dislike(dish, day.index)}
                ask={!!user && !dish.own && eaten(day.date, dish.slot)}
                onFeedback={(liked) => {
                  api.feedback(dish.recipeId, liked).then(() => setToast(t(liked ? "feedback.thanks.like" : "feedback.thanks.meh"))).catch((e: Error) => setToast(e.message));
                  track("feedback", { id: dish.recipeId, liked });
                }}
              />
            ))}
            {view !== "adult" && plan.kidsMenus?.map((km) => (km.weaning ? <WeaningDayRows key={"w" + km.child} w={km.weaning} day={day.index} ageLabel={kidLabel(km)} onOpen={(id) => { selectRecipe({ id, portions: 1 }); track("recipe_open", { id, weaning: true }); }} /> : null))}
            {plan.kidsMenus?.map((km) => {
              const kd = km.days[day.index];
              if (!kd || kd.dishes.length === 0) return null;
              return (
                <div className="kidrows" key={km.child}>
                  <div className="kidrows__head">
                    <Baby size={13} aria-hidden /> {plan.params.kids?.[km.child]?.name?.trim() ? kidLabel(km) : t("plan.kid", { age: km.ageLabel })}
                    {day.index === 0 && km.note && <span className="kidrows__note">{km.note}</span>}
                  </div>
                  {day.index === 0 && km.norm && <p className="kidrows__norm">{km.norm}</p>}
                  {kd.dishes.map((x) =>
                    x.kind ? (
                      <div className="dish dish--kid dish--plain" key={x.slot}>
                        <div className="dish__slot">{slotLabel(lang, x.slot)}</div>
                        <div className="dish__main">
                          <div className="dish__title">{x.title}</div>
                          <div className="dish__why">
                            <span className="dish__slot-inline">{slotLabel(lang, x.slot)}</span>
                            {t(x.kind === "jars" ? "kid.jars.sub" : x.kind === "none" ? "kid.none.sub" : x.kind === "bedtime" ? "kid.bedtime.sub" : x.kind.startsWith("away.") ? "kid.away.sub" : "kid.shared.sub")}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="dish dish--kid" key={x.slot}>
                        <div className="dish__slot">{slotLabel(lang, x.slot)}</div>
                        <button
                          type="button"
                          className="dish__main"
                          onClick={() => {
                            selectRecipe({ id: x.recipeId, portions: x.factor || km.factor || 1 });
                            track("recipe_open", { id: x.recipeId, kid: true });
                          }}
                          aria-label={t("dish.open", { title: x.title })}
                        >
                          <div className="dish__title">{x.title}</div>
                          <div className="dish__why">
                            <span className="dish__slot-inline">{slotLabel(lang, x.slot)}</span>
                            <Clock size={13} aria-hidden /> {x.timeMin} {t("min")}
                          </div>
                          {x.note && (
                            <div className="dish__kid">
                              <Baby size={12} aria-hidden /> {x.note}
                            </div>
                          )}
                        </button>
                        <div className="dish__nums">
                          <b className="num">{approxRub(x.cost)}</b>
                          <span className="num">
                            <Flame size={11} aria-hidden style={{ verticalAlign: -1 }} /> {x.kcal}
                          </span>
                        </div>
                        <span className="dish__actions" aria-hidden />
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </section>
        ))}

        </div>

        <div
          className={"tear" + (pull.dragging ? " is-dragging" : "")}
          role="separator"
          aria-label={t("tear.aria")}
          onPointerDown={onPullStart}
          onPointerMove={onPullMove}
          onPointerUp={onPullEnd}
          onPointerCancel={onPullEnd}
        >
          <i aria-hidden />
          <button type="button" className="tear__btn" onClick={() => { if (standardWeek) setDetails(false); setMode(true); }}>
            <ShoppingBasket size={14} aria-hidden /> {t("tear.btn")}
          </button>
        </div>

        <aside className="receipt__list">
        <section className="list" aria-label={t("list.title")}>
          <h2 className="list__head" data-ap-blacklist="">
            {t("list.title")}{" "}
            <small>
              {plan.totals.items} {tn("items", plan.totals.items)}
            </small>
          </h2>
          {canPlanNextWeek && (
            <div className="list__next">
              <button type="button" className="btn btn-soft" onClick={() => void createNextWeek()}
                disabled={!online || nextWeekBusy} aria-busy={nextWeekBusy}>
                <CalendarPlus size={16} aria-hidden /> {t(nextWeekBusy ? "quiz.busy" : "quick.next")}
              </button>
              {nextWeekError && <p className="error-inline" role="alert">{nextWeekError}</p>}
            </div>
          )}
          {(delivery || plan.bots?.telegram || plan.bots?.max) && (
            <div className="list__bots">
              {delivery && (
                <a className="btn btn-soft btn-sm" href={delivery.url} target="_blank" rel="sponsored noopener" onClick={() => track("cart_open", { store: delivery.code, place: "shopping_list" })}>
                  <ShoppingCart size={14} aria-hidden /> {t("partner.where")} · {delivery.name}
                </a>
              )}
              {(["telegram", "max"] as const).map((p) => {
                const href = plan.bots?.[p];
                if (!href) return null;
                return (
                  <a key={p} className="btn btn-soft btn-sm" href={href} target="_blank" rel="noopener" onClick={(e) => { track("bot_open", { platform: p }); if (p === miniPlatform()) { e.preventDefault(); void sendToChat(href); } }}>
                    {p === "telegram" ? <Send size={14} aria-hidden /> : <MessageCircle size={14} aria-hidden />} {t("plan.bot." + p)}
                  </a>
                );
              })}
            </div>
          )}
          {planOffer ? <OfferCard offer={planOffer} compact /> : kuper}
          {plan.shopping.map((g) => (
            <div className="list__group" key={g.category}>
              <div className="list__cat">
                <span>{g.label}</span>
                {g.cost > 0 && <span className="num">{approxRub(g.cost)}</span>}
              </div>
              {g.items.map((it) => {
                const done = !!checked[it.ingredientId];
                const amount = it.loose || it.unit === "pcs" || it.packs <= 1 ? qty(it.buy, it.unit, lang) : `${it.packs} × ${qty(it.pack, it.unit, lang)}`;
                return (
                  <div key={it.ingredientId} className={"item" + (done ? " is-done" : "") + (it.pantry || it.atHome ? " item--pantry" : "")}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      className="item__check"
                      aria-label={`${it.name}: ${done ? t("item.bought") : t("item.notBought")}`}
                      onClick={() => toggleCheck(it.ingredientId, it.name, amount, it.cost)}
                    >
                      <Check size={14} strokeWidth={3} aria-hidden />
                    </button>
                    <div>
                      <div className="item__name">
                        {it.name}
                        <IngredientPic src={it.image} />
                        {it.rosstat && <span className="item__src" title={t("item.official")} aria-label={t("item.official")} />}
                      </div>
                      <div className="item__qty">
                        <span className="num">{it.atHome ? qty(it.needed, it.unit, lang) : amount}</span>
                        {it.atHome ? ` ${t("item.athome")}` : it.home ? ` ${t("item.home", { n: qty(it.home, it.unit, lang) })}` : it.pantry ? ` ${t("item.pantry")}` : !it.loose && it.unit !== "pcs" && it.buy >= it.needed * 1.5 ? ` ${t("item.need", { n: qty(it.needed, it.unit, lang) })}` : ""}
                      </div>
                      <div className="item__used">{it.usedIn.slice(0, 2).join(", ")}</div>
                    </div>
                    <div className="item__cost num">{it.pantry || it.atHome ? "" : approxRub(it.cost)}</div>
                  </div>
                );
              })}
            </div>
          ))}

          {shoppingExtras}

        </section>

        {!storeMode && canPlanNextWeek && !inMiniApp() && (
          <div className="list__reminder">
            <RemindCard key={plan.id} planId={plan.id} telegram={plan.bots?.telegram} max={plan.bots?.max} onToast={setToast} />
          </div>
        )}
        <footer className="totals">
          <div className="totals__row totals__row--main">
            <span>{t("totals.total")}</span>
            <span className={purchase.over > 0 ? "num is-over" : "num"}>{approxRub(plan.totals.cost)}</span>
          </div>
          {/* из чего складывается «Итого»: съедите, останется в упаковках, детское питание */}
          <div className="totals__split">
            <div className="totals__row">
              <span>{t(plan.occasion ? "totals.used.table" : "totals.used")}</span>
              <span className="num">{approxRub(purchase.used)}</span>
            </div>
            {purchase.leftover > 0 && (
              <div className="totals__row">
                <span>{t(plan.occasion ? "totals.leftover.table" : "totals.leftover")}</span>
                <span className="num">{approxRub(purchase.leftover)}</span>
              </div>
            )}
            {plan.totals.babyCost > 0 && (
              <div className="totals__row">
                <span>{t("totals.baby")}</span>
                <span className="num">{approxRub(plan.totals.babyCost)}</span>
              </div>
            )}
          </div>
          {plan.totals.pantryCost > 0 && (
            <div className="totals__row">
              <span>{t("totals.pantry")}</span>
              <span className="num">+ {approxRub(plan.totals.pantryCost)}</span>
            </div>
          )}
          {plan.totals.homeSaved > 0 && (
            <div className="totals__row totals__row--saved">
              <span>{t("totals.home")}</span>
              <span className="num">− {approxRub(plan.totals.homeSaved)}</span>
            </div>
          )}
          {plan.totals.kidsMenuCost > 0 && (
            <div className="totals__row">
              <span>{t("totals.kids")}</span>
              <span className="num">{approxRub(plan.totals.kidsMenuCost)}</span>
            </div>
          )}
          {purchase.hasBudget && (
            <div className="totals__row totals__row--goal">
              <span>
                {t("totals.budget", { v: plan.budget.mode === "week" ? t("totals.budget.week") : t("totals.budget.day", { v: rub(plan.budget.perDay) }) })}
              </span>
              <span className={"num " + (purchase.over > 0 ? "is-over" : "is-ok")}>
                {rub(plan.budget.targetWeek)} → {approxRub(plan.totals.cost)}
              </span>
            </div>
          )}
          <div className="totals__row totals__row--stack" hidden={kidsOnly}>
            <span>
              {t(plan.occasion ? "totals.perGuest" : "totals.perDay")}
              {partialFamily ? <> · {t("plan.member.homeOnly")}</> : !family && energy.length > 0 && <> {t("totals.goal", { n: energy[0].target })}</>}
            </span>
            <span className="num">{t("totals.macros", { kcal: plan.totals.kcalPerDay, p: plan.totals.proteinPerDay, f: plan.totals.fatPerDay, c: plan.totals.carbPerDay })}</span>
          </div>
          <p className="totals__note">
            {plan.country.code === "JP" ? priceSourceLabel(plan.priceSource)
              : plan.store.priceIndex <= 0 ? null : plan.priceSource.store
              ? t("totals.note.store", {
                  store: plan.priceSource.store,
                  date: plan.priceSource.storeDate ?? "",
                  pct: Math.round((plan.priceSource.storeCoverage ?? 0) * 100),
                  idx: plan.store.priceIndex.toFixed(2),
                })
              : official
              ? t("totals.note.official", {
                  source: plan.priceSource.name,
                  region: plan.priceSource.region,
                  period: plan.priceSource.period,
                  trend: plan.priceSource.weeklyDate ? t("totals.note.trend", { date: plan.priceSource.weeklyDate }) : "",
                  store: plan.store.name,
                  idx: plan.store.priceIndex.toFixed(2),
                })
              : t("totals.note.estimate", { store: plan.store.name, idx: plan.store.priceIndex.toFixed(2) })}{" "}
            {t(plan.priceSource.store ? "totals.note.tail.store" : "totals.note.tail")}
          </p>
        </footer>
        </aside>
      </article>

      {moving && (
        <div className="movebar" role="status">
          <ArrowLeftRight size={16} aria-hidden /> {t("dish.move.hint")}
          <button type="button" className="btn btn-link btn-sm" onClick={() => setMoving(null)}>{t("dish.move.cancel")}</button>
        </div>
      )}
      {dialogs}

      <div className="actionbar">
        <div className="actionbar__inner">
          {storeMode ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setMode(false)} aria-label={t("plan.backToMenu")}>
                <ArrowLeft size={20} aria-hidden />
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setChecked({})} disabled={bought.n === 0} aria-label={t("plan.resetChecks")} title={t("plan.resetChecks")}>
                <RotateCcw size={20} aria-hidden />
              </button>
              <button type="button" className="btn btn-ghost" onClick={share} aria-label={t("plan.share")} title={t("plan.share")}>
                <Share2 size={20} aria-hidden />
              </button>
              <button type="button" className="btn btn-primary" onClick={() => { setCartOpen(true); track("cart_open_sheet", { place: "legacy" }); }}>
                <ShoppingCart size={18} aria-hidden /> {t(plan.store.code === "jp_average" ? "list.title" : "cart.button")}
              </button>
            </>
          ) : (
            <>
              {/* Инструменты: на широком экране иконки в ряд, на телефоне прячутся в меню «ещё», чтобы кнопка «В магазин» осталась с текстом */}
              {(() => {
                const tools: { key: string; icon: ReactNode; label: string; title?: string; cls?: string; on: () => void }[] = [
                  { key: "print", icon: <Printer size={20} aria-hidden />, label: t("plan.print"), on: () => { track("plan_print"); window.print(); } },
                ];
                if (user && !shared) {
                  tools.push({ key: "invite", icon: <Users size={20} aria-hidden />, label: t("plan.family.invite"), on: invite });
                  tools.push({ key: "repeat", icon: <CopyPlus size={20} aria-hidden />, label: t("plan.repeat"), title: t("plan.repeat.title"), on: repeat });
                }
                tools.push({ key: "share", icon: <Share2 size={20} aria-hidden />, label: t("plan.share"), on: share });
                if (user && aiOn) tools.push({ key: "ai", icon: <Sparkles size={20} aria-hidden />, label: t("chat.title"), cls: "actionbar__ai", on: () => { setChatOpen(true); track("plan_chat_open"); } });
                return (
                  <>
                    <div className="actionbar__tools">
                      {tools.map((x) => (
                        <button key={x.key} type="button" className={"btn btn-ghost" + (x.cls ? " " + x.cls : "")} onClick={x.on} aria-label={x.label} title={x.title ?? x.label}>
                          {x.icon}
                        </button>
                      ))}
                    </div>
                    <div className="actionbar__more" ref={moreRef}>
                      <button type="button" className="btn btn-ghost" onClick={() => setMoreOpen((v) => !v)} aria-label={t("more")} title={t("more")} aria-expanded={moreOpen} aria-haspopup="menu">
                        <MoreHorizontal size={20} aria-hidden />
                      </button>
                      {moreOpen && (
                        <div className="actionmenu" role="menu">
                          {tools.map((x) => (
                            <button key={x.key} type="button" role="menuitem" className={"actionmenu__item" + (x.cls ? " " + x.cls : "")} onClick={() => { setMoreOpen(false); x.on(); }}>
                              {x.icon} {x.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
              <button type="button" className="btn btn-primary" onClick={() => { if (standardWeek) setDetails(false); setMode(true); }}>
                <ShoppingBasket size={18} aria-hidden /> {t("plan.toStore")}
              </button>
            </>
          )}
        </div>
      </div>

      {!storeMode && <SiteFooter />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {!storeMode && <button type="button" className="visually-hidden" onClick={() => nav(localizedPath(lang))}>{t("home")}</button>}
    </div>
  );
}

// Прошедший день (или сегодняшний ужин после 19:00): вместо «заменить» спрашиваем «как было?»
function eaten(date: string, slot: string): boolean {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (date < today) return true;
  if (date > today) return false;
  const h = now.getHours();
  return slot === "breakfast" ? h >= 11 : slot === "lunch" ? h >= 16 : h >= 19;
}

function DishRow({ dish, portions, cy, fresh, busy, anyBusy, onOpen, onSwap, onOpenSide, onSwapSide, onDislike, ask, onFeedback, moving, onMove, slotKey: _slotKey }: { dish: Dish; portions?: number; cy: Country | undefined; fresh: boolean; busy: boolean; anyBusy: boolean; onOpen: () => void; onSwap: () => void; onOpenSide?: () => void; onSwapSide?: () => void; onDislike: () => void; ask?: boolean; onFeedback?: (liked: boolean) => void; moving?: "source" | "target" | "idle" | null; onMove?: () => void; slotKey?: string }) {
  const { t, tn, lang } = useT();
  const yieldText = portions && portions !== 1 ? t("recipe.for", {
    n: portions.toLocaleString(intlLocale(lang)), portions: tn("portions", Number.isInteger(portions) ? portions : 2),
  }) : "";
  const [answered, setAnswered] = useState<boolean | null>(null);
  return (
    <div className={"dish" + (dish.leftover ? " dish--leftover" : "") + (fresh ? " is-fresh" : "") + (moving === "source" ? " is-moving" : moving === "target" ? " is-target" : "")}>
      <div className="dish__slot">{dish.course ? dish.why : slotLabel(lang, dish.slot)}</div>
      <button type="button" className="dish__main" onClick={onOpen} aria-label={[t("dish.open", { title: dish.title }), yieldText].filter(Boolean).join(" · ")}>
        <div className="dish__title">
          {dish.title}
          {dish.picked && <span className="taste-picked">♥ {t("taste.selected")}</span>}
          {dish.own && <span className="dish__own">{t("own.badge")}</span>}
        </div>
        <div className="dish__why">
          <span className="dish__slot-inline">{dish.course ? dish.why : slotLabel(lang, dish.slot)}</span>
          {[...new Set([...(dish.dinnerStyles ?? []), ...(dish.cuisines ?? [])])].map(style =>
            dinnerStyle(lang, style) && <span className="dish__cuisine" key={style}>{dinnerStyle(lang, style)}</span>)}
          {dish.leftover ? (
            <>
              <Repeat2 size={13} aria-hidden /> {t("dish.leftover")}
            </>
          ) : (
            <>
              <Clock size={13} aria-hidden /> {dish.timeMin} {t("min")}
              {dish.prep && <span className={"dish__prep dish__prep--" + dish.prep.mode}>{dish.prep.mode === "freezer" ? <Snowflake size={12} aria-hidden /> : dish.prep.mode === "fridge" ? <Refrigerator size={12} aria-hidden /> : <Flame size={12} aria-hidden />} {t("dish.prep." + dish.prep.mode)}</span>}
              {dish.why && !dish.course && <span className="dish__reason" aria-label={t("dish.why")}>— {dish.why}</span>}
            </>
          )}
        </div>
        {yieldText && <div className="dish__portion">{yieldText}</div>}
        {!!dish.portionScale && dish.portionScale > 1 && portions !== dish.portionScale && <div className="dish__portion">{t("plan.member.factor", { f: dish.portionScale.toLocaleString(intlLocale(lang)) })}</div>}
        {dish.kidPortion && <div className="dish__portion">{dish.kidPortion}</div>}
        {!!dish.course && !!dish.servings && <div className="dish__portion">{dish.drinkMl
          ? t("feast.drink.yield", {0:dish.servings, 1:(dish.drinkMl / 1000).toLocaleString(lang) + " " + t("unit.l"), 2:Math.ceil(dish.drinkMl / 1000)})
          : t("feast.portions.n", {0:dish.servings})}</div>}
        {dish.kidNote && (
          <div className="dish__kid">
            <Baby size={12} aria-hidden /> {dish.kidNote}
          </div>
        )}
      </button>
      <div className="dish__nums">
        <b className="num">{approx(dish.cost, cy, lang)}</b>
        <span className="num">
          <Flame size={11} aria-hidden style={{ verticalAlign: -1 }} /> {dish.kcal}
        </span>
      </div>
      {dish.leftover ? (
        <span className="dish__actions" aria-hidden />
      ) : moving === "target" && onMove ? (
        <span className="dish__actions">
          <button type="button" className="dish__swap dish__here" onClick={onMove} aria-label={`${t("dish.move.here")}: ${dish.title}`} title={t("dish.move.here")}>
            <ArrowLeftRight size={16} aria-hidden />
          </button>
        </span>
      ) : ask && onFeedback ? (
        <span className="dish__actions dish__ask" role="group" aria-label={t("feedback.ask")}>
          <button type="button" className={"dish__swap dish__swap--yes" + (answered === true ? " is-on" : "")} onClick={() => { setAnswered(true); onFeedback(true); }} aria-pressed={answered === true} aria-label={`${dish.title}: ${t("feedback.like")}`} title={t("feedback.like")}>
            <ThumbsUp size={15} aria-hidden />
          </button>
          <button type="button" className={"dish__swap dish__swap--no" + (answered === false ? " is-on" : "")} onClick={() => { setAnswered(false); onFeedback(false); }} aria-pressed={answered === false} aria-label={`${dish.title}: ${t("feedback.meh")}`} title={t("feedback.meh")}>
            <ThumbsDown size={15} aria-hidden />
          </button>
        </span>
      ) : (
        <span className="dish__actions">
          <button type="button" className={"dish__swap" + (busy ? " is-busy" : "")} onClick={onSwap} disabled={anyBusy} aria-label={t("dish.swap", { title: dish.title })} title={t("dish.swap.title")}>
            <RefreshCw size={16} aria-hidden />
          </button>
          {!dish.batch && onMove && (
            <button type="button" className={"dish__swap dish__swap--move" + (moving === "source" ? " is-on" : "")} onClick={onMove} disabled={anyBusy} aria-pressed={moving === "source"} aria-label={moving === "source" ? t("dish.move.cancel") : t("dish.move", { title: dish.title })} title={moving === "source" ? t("dish.move.cancel") : t("dish.move.title")}>
              <ArrowLeftRight size={15} aria-hidden />
            </button>
          )}
          {!dish.own && (
            <button type="button" className="dish__swap dish__swap--no" onClick={onDislike} disabled={anyBusy} aria-label={t("dish.dislike", { title: dish.title })} title={t("dish.dislike.title")}>
              <ThumbsDown size={15} aria-hidden />
            </button>
          )}
        </span>
      )}
      {dish.side && (
        <div className="dish__side">
          <button type="button" className="dish__side-open" onClick={onOpenSide} aria-label={t("dish.open", { title: dish.side.title })}>
            <span className="dish__side-tag">{t("dish.side")}</span> {dish.side.title}
            <span className="num dish__side-num">{dish.side.kcal} {t("kcal")}</span>
          </button>
          {onSwapSide && (
            <button type="button" className="dish__side-swap" onClick={onSwapSide} disabled={anyBusy} aria-label={t("dish.side.swap")} title={t("dish.side.swap")}>
              <RefreshCw size={13} aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
