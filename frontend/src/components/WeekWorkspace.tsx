import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, ArrowRight, CalendarDays, CalendarOff, ChartPie, Check, ChevronDown, ChevronRight, CircleCheckBig, LayoutGrid, PackageCheck, RefreshCw, Rows3, Search, Share2, ShoppingBasket, Sparkles, Store, ThumbsDown, Users } from "lucide-react";
import { intlLocale, localizedPath, useT } from "../i18n";
import { approx, minutes, money, people, priceSourceLabel, weekRange } from "../lib/format";
import { shoppingAmounts } from "../lib/shoppingQuantity";
import { readJSON, writeJSON } from "../lib/storage";
import { type Dish, type Plan } from "../lib/types";
import { RegionComparison } from "./RegionComparison";
import { Sheet } from "./Sheet";
import { ShoppingItem } from "./ShoppingItem";
import { WeekMenu } from "./WeekMenu";
import { WeekPeople } from "./WeekPeople";
import { Heart } from "lucide-react";
import { TastePanel } from "./TastePanel";
import { memoryText } from "../i18n/tasteMemory";
import { rememberDish } from "../lib/tasteMemory";
import { useAuth } from "../lib/auth";

type Props = {
  plan: Plan;
  store: boolean;
  shared: boolean;
  menuAction?: ReactNode;
  deliveryOffer?: ReactNode;
  onStore: (shop: boolean) => void;
  purchase: { hasBudget: boolean; used: number; leftover: number };
  onShare: () => void;
  onDetails: () => void;
  onCart: (place: "mobile_bar" | "status") => void;
  onRecipe: (id: string, portions: number, ingredientId?: string) => void;
  getPortions: (dish: Dish) => number;
  checked: Record<string, boolean>;
  onCheck: (id: string, name: string, qty: string, cost: number) => void;
  supplies: string[];
  onSupplies: (ids: string[]) => void;
  onSwap: (day: number, slot: string) => Promise<void>;
  onSide: (day: number, slot: string) => Promise<void>;
  onSkip: (day: number, skipped: boolean) => Promise<void>;
  onMove: (from: number, to: number, slot: string) => Promise<void>;
  onDislike?: (dish: Dish, day: number) => Promise<void>;
  onChat?: () => void;
  onNext?: () => void;
  nextError: string;
  additions: ReactNode;
  offlineStatus: ReactNode;
  calorieAlert?: ReactNode;
  extraCount: number;
  boughtExtras: number;
};

type Panel = "people" | "summary" | "supplies" | "departments" | "dish" | "move";
const normalise = (s: string) => s.toLowerCase().replaceAll("ё", "е").trim();

function firstDay(plan: Plan, date: string | null) {
  const now = new Date();
  const index = plan.days.findIndex(day => date ? day.date === date : new Date(day.date + "T00:00:00").toDateString() === now.toDateString());
  return Math.max(0, index);
}

export function WeekWorkspace(props: Props) {
  const { plan, store, onStore, checked, onCheck, onRecipe, onDetails, purchase, supplies, onSupplies } = props;
  const { lang, t, tn } = useT();
  const [sp] = useSearchParams();
  const [day, selectDay] = useState(() => firstDay(plan, sp.get("day")));
  const [week, setWeek] = useState(false);
  const [panel, show] = useState<Panel | null>(null);
  const [memory, showMemory] = useState<"history" | "mark" | null>(null);
  const { user } = useAuth();
  const words = memoryText(lang);
  const [choice, setChoice] = useState({ day: 0, index: 0 });
  const [busy, setBusy] = useState(false);
  const [query, search] = useState("");
  const [filter, setFilter] = useState<"all" | "left" | "cart">("all");
  // На телефоне первыми остаются поиск и продукты, даже при медленном ответе с рекламой.
  const [singleColumn, setSingleColumn] = useState(() => window.matchMedia("(max-width: 760px)").matches);
  useEffect(() => {
    const layout = window.matchMedia("(max-width: 760px)");
    const changed = () => setSingleColumn(layout.matches);
    layout.addEventListener("change", changed);
    return () => layout.removeEventListener("change", changed);
  }, []);
  const doneKey = "racion.cooked." + plan.id;
  const [cooked, setCooked] = useState<string[]>(() => readJSON(doneKey, []));
  const dishKey = (d: number, i: number) => {
    const dish = plan.days[d].dishes[i];
    return [plan.days[d].date, dish.slot, dish.recipeId, dish.side?.recipeId].join("/");
  };
  const done = (d: number, i: number) => cooked.includes(dishKey(d, i));
  const pickDay = (i: number) => { selectDay(i); setWeek(false); window.scrollTo(0, 0); };
  const close = () => show(null);
  const update = async (action: () => Promise<void>) => {
    if (busy) return;
    close();
    setBusy(true);
    try { await action(); } finally { setBusy(false); }
  };
  const { days, country, totals } = plan;
  const cartLabel = t(plan.store.code === "jp_average" ? "list.title" : "cart.button");
  const chosen = days[choice.day].dishes[choice.index];
  const range = new Intl.DateTimeFormat(intlLocale(lang), { day: "numeric", month: "long" })
    .formatRange?.(new Date(days[0].date + "T12:00:00"), new Date(days[6].date + "T12:00:00")) ?? weekRange(days[0].date, lang);
  const price = (amount: number) => money(amount, country, lang);
  const allItems = plan.shopping.flatMap(g => g.items);
  const pantry = allItems.filter(it => it.pantry || it.atHome);
  const take = (id: string) => supplies.includes(id);
  const extraCost = pantry.reduce((n, it) => n + (take(it.ingredientId) && !it.atHome ? it.cost : 0), 0);
  const groups = plan.shopping.map(g => ({ ...g, items: g.items.filter(it => !it.atHome && (!it.pantry || take(it.ingredientId))) }))
    .filter(g => g.items.length);
  const items = groups.flatMap(g => g.items);
  const n = items.length + props.extraCount;
  const count = items.filter(it => checked[it.ingredientId]).length + props.boughtExtras;
  const leftCost = items.reduce((sum, it) => sum + (checked[it.ingredientId] ? 0 : it.cost), 0);
  const total = totals.cost + extraCost;
  const q = normalise(query);
  const visible = groups.map(g => ({ ...g, items: g.items.filter(it =>
    normalise(it.name).includes(q) && (filter === "all" || !!checked[it.ingredientId] === (filter === "cart"))) }))
    .filter(g => g.items.length);
  const sum = (
    <span className="wk-cost">{approx(total, country, lang)}
      {purchase.hasBudget && <small className={total > plan.budget.targetWeek ? "wk-over" : ""}> / {price(plan.budget.targetWeek)}</small>}
    </span>
  );
  function dishRecipe(d: number, i: number, side = false) {
    const dish = days[d].dishes[i];
    onRecipe(side && dish.side ? dish.side.recipeId : dish.recipeId, props.getPortions(dish));
  }
  function toggleCooked() {
    const key = dishKey(choice.day, choice.index);
    const next = cooked.includes(key) ? cooked.filter(s => s !== key) : [...cooked, key];
    setCooked(next);
    writeJSON(doneKey, next);
    if (!props.shared) rememberDish(plan, chosen, choice.day, user?.id, "cooked", next.includes(key));
    close();
  }
  const inCart = t("plan.inCart");
  const filters = [["all", t("catalog.all")], ["left", t("week.remaining")], ["cart", inCart.charAt(0).toLocaleUpperCase(intlLocale(lang)) + inCart.slice(1)]] as const;
  // Ссылка из списка должна открыть продукт один раз, даже если его снова нашли через поиск.
  const [firstItem, setFirstItem] = useState(() => store ? sp.get("ingredient") : null);
  useEffect(() => { if (firstItem) setFirstItem(null); }, [firstItem]);
  const toAisle = (group: string) => {
    close(); search(""); setFilter("all");
    requestAnimationFrame(() => document.getElementById("wk-group-" + group)?.scrollIntoView());
  };
  const menu = (
    <>
      <div className="wk-lead">
        <div className="wk-date"><h1>{range}</h1>
          <button type="button" className="wk-family" onClick={() => show("people")}>
            <Users size={17} aria-hidden />{people(plan.params.adults, plan.params.kids?.length ?? 0, lang)}<ChevronDown size={14} aria-hidden />
          </button>
        </div>
        <div className="wk-views">
          <div className="wk-modes" role="group" aria-label={t("plan.view")}>
            <button type="button" aria-pressed={!week} onClick={() => setWeek(false)}><CalendarDays size={17} aria-hidden />{t("admin.daily")}</button>
            <button type="button" aria-pressed={week} onClick={() => setWeek(true)}><LayoutGrid size={17} aria-hidden />{t("week.all")}</button>
          </div>
          {props.menuAction}
        </div>
      </div>
      {(!!plan.warnings.length || !!plan.notes.length) && <button className="wk-alert" type="button" onClick={onDetails}>
        {plan.warnings[0] || plan.notes[0]} <ChevronRight size={17} aria-hidden />
      </button>}
      {props.calorieAlert}
      <WeekMenu plan={plan} day={day} week={week} onDay={pickDay} onPeople={() => show("people")} done={done}
        onSwap={!props.shared && !busy ? props.onSwap : undefined}
        onRecipe={dishRecipe} onActions={(day, index) => { setChoice({ day, index }); show("dish"); }} />
      <div className="wk-shopbar">
        <button className="wk-shopinfo" type="button" onClick={() => show("summary")}>
          <ShoppingBasket size={26} aria-hidden />
          <span><b>{t("list.title")}</b><small>{plan.store.name} · {n} {tn("items", n)}</small></span>
          {sum}
        </button>
        <button className="wk-primary" type="button" onClick={() => onStore(true)}>
          <ShoppingBasket size={19} aria-hidden />{t("account.purchases.short")}<ArrowRight size={18} aria-hidden />
        </button>
      </div>
      {!week && days[day].skipped && !!plan.kidsMenus?.length && <p className="quiz__hint">{t("day.skip.title")}</p>}
      <div className="wk-tools">
        {!props.shared && <button type="button" aria-haspopup="dialog" onClick={() => showMemory("history")}>
          <Heart size={16} aria-hidden />{words.title}
        </button>}
        {!week && !props.shared && <button type="button" disabled={busy} title={days[day].skipped ? t("day.unskip") : t("day.skip.title")} onClick={() => update(() => props.onSkip(day, !days[day].skipped))}>
          <CalendarOff size={16} aria-hidden />{t(days[day].skipped ? "day.unskip" : "day.skip")}
        </button>}
        {!!plan.prepDays?.length && <button type="button" onClick={onDetails}>{t("prep.title")}</button>}
        {!!plan.kidsMenus?.length && <button type="button" onClick={onDetails}>{t("recipe.crumb.kids")}</button>}
        {props.onChat && <button type="button" onClick={props.onChat}><Sparkles size={16} aria-hidden />{t("chat.title")}</button>}
        <button type="button" onClick={onDetails}>{t("week.details")}<ChevronRight size={16} aria-hidden /></button>
      </div>
    </>
  );

  const shopping = (
    <>
      <button type="button" className="wk-back" onClick={() => onStore(false)}><ArrowLeft size={17} aria-hidden />{t("plan.backToMenu")} · {range}</button>
      <div className="wk-shophead"><h1>{t("account.purchases")}</h1>
        {pantry.length > 0 && <button className="wk-outline" onClick={() => show("supplies")} type="button"><PackageCheck size={17} aria-hidden />{t("week.home")}</button>}
      </div>
      <div className="wk-shopgrid">
        <aside className="wk-status">
          <button type="button" className="wk-store" onClick={() => show("summary")}>
            <span><Store size={17} aria-hidden />{plan.store.name}</span>{sum}
          </button>
          <div className="wk-tally" aria-live="polite">
            <b>{t("cart.store.done", { added: count, wanted: n })}</b>
            <progress max={Math.max(n, 1)} value={count} />
            <small>{t("week.remaining")} · {approx(leftCost, country, lang)}</small>
          </div>
          <button type="button" className="wk-soft wk-desktop" onClick={() => show("departments")}><Rows3 size={18} />{t("week.departments")}</button>
          <button type="button" className="wk-primary wk-desktop" onClick={() => props.onCart("status")}>{cartLabel}</button>
          {!singleColumn && props.deliveryOffer}
        </aside>
        <div className="wk-items">
          <label className="wk-search"><Search size={18} aria-hidden /><input type="search" value={query} onChange={e => search(e.target.value)}
            aria-label={t("own.ingredients.search")} placeholder={t("own.ingredients.search")} /></label>
          <div className="wk-filters">{filters.map(([id, title]) =>
            <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{title}</button>)}</div>
          {visible.map((g, group) => <section key={g.category} id={"wk-group-" + g.category} className="wk-group">
            <h2>{g.label}</h2>
            {g.items.map((it, i) => <Fragment key={it.ingredientId}>
              <ShoppingItem plan={plan} item={it} checked={!!checked[it.ingredientId]} onCheck={onCheck} onRecipe={onRecipe}
                initialOpen={firstItem === it.ingredientId && store} />
              {singleColumn && !q && filter === "all" && group === 0 && i === Math.min(1, g.items.length - 1) && props.deliveryOffer}
            </Fragment>)}
          </section>)}
          {!visible.length && <div className="wk-group">
            <h2>{!q && filter === "left" && count === n ? t("cart.empty") : t("catalog.empty")}</h2>
            <button type="button" className="wk-soft" onClick={() => { search(""); setFilter("all"); }}>{t("catalog.reset")}</button>
          </div>}
          {!q && filter === "all" && <div className="wk-group">{props.additions}</div>}
          {props.onNext && <button type="button" className="wk-soft wk-next" onClick={props.onNext}>{t("quick.next")}</button>}
          {props.nextError && <p role="alert">{props.nextError}</p>}
        </div>
      </div>
      <div className="wk-jump">
        <button type="button" onClick={() => onStore(false)}><ArrowLeft size={19} aria-hidden />{t("week.menu")}</button>
        <button type="button" className="wk-primary" onClick={() => props.onCart("mobile_bar")}>
          <ShoppingBasket size={19} aria-hidden />{cartLabel}
        </button>
        <button type="button" onClick={() => show("departments")}><Rows3 size={19} aria-hidden />{t("week.departments")}</button>
      </div>
    </>
  );

  const targets = days.map((d, i) => ({
    day: i, label: d.label, dish: d.dishes.find(x => x.slot === chosen?.slot && !x.leftover && !x.batch),
  })).filter(d => d.day !== choice.day && !days[d.day].skipped && d.dish);
  const title = panel === "summary" ? t("week.summary")
    : panel === "departments" ? t("week.departments")
    : panel === "supplies" ? t("week.home")
    : panel === "move" ? t("dish.move.title") : chosen?.title ?? "";
  return (
    <div className="wk">
      <header className="wk-head">
        <div className="wk-width">
          <Link className="wk-brand" to={localizedPath(lang)}><img src="/favicon.svg" width={36} height={36} alt="" />{lang === "ru" ? "Рацион" : "Racion"}</Link>
          <nav aria-label={t("plan.aria")}>
            <button type="button" onClick={() => onStore(false)} aria-pressed={!store}><CalendarDays size={18} aria-hidden />{t("week.menu")}</button>
            <button type="button" onClick={() => onStore(true)} aria-pressed={store}><ShoppingBasket size={18} aria-hidden />{t("account.purchases.short")}</button>
          </nav>
          <div className="wk-head-tools">
            <button type="button" className="wk-soft" onClick={() => show("summary")}><ChartPie size={18} aria-hidden />{t("week.summary")}</button>
            <button type="button" className="wk-outline" onClick={props.onShare} aria-label={t("plan.share")}>
              <Share2 size={17} aria-hidden /><span>{t("plan.share")}</span>
            </button>
          </div>
        </div>
      </header>
      {props.offlineStatus}
      <main className={"wk-width" + (store ? " wk-shopping" : "")}>{store ? shopping : menu}</main>
      {panel === "people" && <WeekPeople plan={plan} day={day} onDay={selectDay} onClose={close} />}
      {memory && <TastePanel key={user?.id} plan={plan} onClose={() => showMemory(null)}
        selection={memory === "mark" && chosen ? { day: choice.day, dish: chosen } : undefined} />}
      {panel && panel !== "people" && (
        <Sheet open onClose={close} title={title} closeLabel={t("close")}>
          <div className="wk-sheet" key={panel}>
            <h2>{title}</h2>
            {panel === "summary" && <>
              <div className="wk-budget">
                <small>{plan.store.name} · {range}</small>{sum}
                {country.code === "JP" && <small>{priceSourceLabel(plan.priceSource)}</small>}
                {purchase.hasBudget && <progress max={plan.budget.targetWeek} value={total} />}
              </div>
              <div className="wk-stat">{t("totals.used")}<b>{price(purchase.used)}</b></div>
              {purchase.leftover > 0 && <div className="wk-stat">{t("totals.leftover")}<b>{price(purchase.leftover)}</b></div>}
              {totals.babyCost > 0 && <div className="wk-stat">{t("totals.baby")}<b>{price(totals.babyCost)}</b></div>}
              {extraCost > 0 && <div className="wk-stat">{t("week.home")}<b>{price(extraCost)}</b></div>}
              <RegionComparison plan={plan} />
              <div className="wk-stat"><span className="wk-label">{t("prep.stove")}</span><b>{minutes(totals.cookMin)}</b></div>
              <button type="button" className="wk-action" onClick={() => show("people")}><Users size={18} />{t("week.portions")}<ChevronRight size={16} /></button>
              {!!pantry.length && <button type="button" className="wk-action" onClick={() => show("supplies")}><PackageCheck size={18} />{t("week.home")}<ChevronRight size={16} /></button>}
              <button type="button" className="wk-action" onClick={onDetails}><ChartPie size={18} />{t("week.details")}<ChevronRight size={16} /></button>
              <div className="wk-footer"><button type="button" className="wk-primary" onClick={() => { close(); onStore(!store); }}>{store ? t("plan.backToMenu") : t("list.title")}<ArrowRight size={18} /></button></div>
            </>}
            {panel === "supplies" && <>
              {pantry.map(it => it.atHome ?
                <ShoppingItem key={it.ingredientId} plan={plan} item={it} checked={false} onCheck={onCheck} onRecipe={onRecipe} /> :
                <div key={it.ingredientId} className="wk-pantry">
                  <button type="button" className="wk-check" role="checkbox" aria-label={t("week.buy") + " · " + it.name} aria-checked={take(it.ingredientId)}
                    onClick={() => onSupplies(take(it.ingredientId) ? supplies.filter(id => id !== it.ingredientId) : [...supplies, it.ingredientId])}>
                    <span>{take(it.ingredientId) && <Check size={16} aria-hidden />}</span>
                  </button>
                  <span>{it.name}<small>{shoppingAmounts(it, plan, lang).text}</small></span><b>+ {price(it.cost)}</b>
                </div>)}
              <div className="wk-footer"><button type="button" className="wk-primary" onClick={close}>{t("ok")} · {price(total)}</button></div>
            </>}
            {panel === "departments" && <>
              {groups.map(g => <button key={g.category} className="wk-action" type="button" onClick={() => toAisle(g.category)}>
                {g.items[0].image && <img src={g.items[0].image} width={34} height={34} alt="" />}
                {g.label}<small>{g.items.filter(it => checked[it.ingredientId]).length} / {g.items.length}</small><ChevronRight size={15} />
              </button>)}
            </>}
            {panel === "dish" && chosen && <>
              <p>{chosen.leftover ? t("dish.leftover") : chosen.why}</p>
              {chosen.kidNote && <p>{chosen.kidNote}</p>}
              {chosen.kidPortion && <p>{chosen.kidPortion}</p>}
              <button type="button" className="wk-action" onClick={toggleCooked}>
                <CircleCheckBig size={18} />{t(done(choice.day, choice.index) ? "week.unmark" : "week.cooked")}
              </button>
              {!props.shared && !chosen.leftover && <>
                <button type="button" className="wk-action" onClick={() => { close(); showMemory("mark"); }}>
                  <Heart size={18} aria-hidden />{words.mark}<ChevronRight size={15} aria-hidden />
                </button>
                {!chosen.batch && targets.length > 0 && <button type="button" className="wk-action" onClick={() => show("move")}>
                  <ArrowLeftRight size={18} />{t("dish.move.title")}<ChevronRight size={15} />
                </button>}
                <button type="button" className="wk-action" onClick={() => update(() => props.onSwap(choice.day, chosen.slot))}><RefreshCw size={18} />{t("dish.swap.title")}</button>
                {chosen.side && <button type="button" className="wk-action" onClick={() => update(() => props.onSide(choice.day, chosen.slot))}><RefreshCw size={18} />{t("dish.side.swap")}</button>}
                {props.onDislike && <button type="button" className="wk-action" onClick={() => update(() => props.onDislike!(chosen, choice.day))}><ThumbsDown size={18} />{t("dish.dislike.title")}</button>}
              </>}
              <div className="wk-footer"><button className="wk-primary" type="button" onClick={() => { close(); dishRecipe(choice.day, choice.index); }}>{t("recipe.cook")}<ArrowRight size={17} /></button></div>
            </>}
            {panel === "move" && chosen && targets.map(target =>
              <button type="button" className="wk-action" key={target.day} onClick={() => update(() => props.onMove(choice.day, target.day, chosen.slot))}>
                <b>{target.label}</b>{target.dish?.title}<ArrowLeftRight size={16} />
              </button>)}
          </div>
        </Sheet>
      )}
    </div>
  );
}
