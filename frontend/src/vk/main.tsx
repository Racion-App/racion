import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BookOpen, CalendarDays, ShoppingBasket, UserRound } from "lucide-react";
import { MemoryRouter } from "react-router-dom";
import { LangProvider } from "../i18n";
import { Quiz } from "../pages/Quiz";
import { DRAFT_KEY, readDraft } from "../lib/draft";
import { removeKey } from "../lib/storage";
import type { Dish, Plan } from "../lib/types";
import { checkedItems, loadWeek, MissingPlan, replaceDish } from "./data";
import { canSignIn, haptic, readLocal, selectStorage, saveLocal, setRootPanel, startVK } from "./platform";
import { Catalog, RecipeSheet, type Selection } from "./Recipes";
import { Shopping, Week } from "./Week";
import { Cabinet } from "./Cabinet";
import { createPrivate, failure, guestWeekID, importGuest, openPrivate, signIn, swapPrivate, type Profile } from "./profile";
import "./style.scss";

startVK();

const pages = [
  ["menu", "Меню", CalendarDays], ["recipes", "Рецепты", BookOpen], ["shopping", "Покупки", ShoppingBasket], ["account", "Кабинет", UserRound],
] as const;
type Page = typeof pages[number][0];

type LocalWeek = { plan: Plan; checks: string[] };
type Login = { viewer?: Profile; local?: LocalWeek; page: Page };

function Root() {
  const [state, setState] = useState<Login>();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    // Only an explicit sign-out suppresses the next signed launch on this device.
    if (!canSignIn || readLocal<boolean>("rememberLogin", true) === false) {
      setState({ page: "menu" });
      return;
    }
    void login("launch").catch(e => {
      setNotice(failure(e));
      setState({ page: "menu" });
    });
  }, []);

  async function login(source: "launch" | "button", current?: Plan) {
    const viewer = await signIn();
    const id = guestWeekID();
    let local: LocalWeek | undefined;
    if (id && !viewer.weeks.some(row => row.id === id)) {
      const guest = current ?? await loadWeek(id).catch(() => undefined);
      if (guest?.days?.length) local = { plan: guest, checks: readLocal("checks." + id, []) };
    }
    const draft = readDraft();
    saveLocal("rememberLogin", true);
    selectStorage(true);
    if (!viewer.weeks.length && Object.keys(draft).length && !Object.keys(readDraft()).length) saveLocal(DRAFT_KEY, draft);
    setNotice("");
    setState({ page: source === "button" || local ? "account" : "menu", viewer, local });
  }
  function logout() {
    selectStorage(false);
    saveLocal("rememberLogin", false);
    setNotice("");
    setState({ page: "account" });
  }
  function imported() {
    selectStorage(false);
    if (state?.local && guestWeekID() === state.local.plan.id) {
      saveLocal("week", "");
      removeKey("checks." + state.local.plan.id);
      removeKey(DRAFT_KEY);
    }
    selectStorage(true);
    setState(prev => prev && { ...prev, local: undefined });
  }
  if (!state) return <div className="vk-panel"><div className="skeleton" role="status">Открываем меню…</div></div>;
  return <App key={state.viewer ? "signed" : "guest"} state={state} notice={notice}
    login={current => login("button", current)} logout={logout} imported={imported}/>;
}

function App({ state, notice, login, logout, imported }: {
  state: Login; notice: string; login: (current?: Plan) => Promise<void>;
  logout: () => void; imported: () => void;
}) {
  const { viewer, local } = state;
  const [page, setPage] = useState<Page>(state.page);
  const [accountMessage, message] = useState(notice);
  const [plan, setPlan] = useState<Plan>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [editing, edit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, select] = useState<Selection>();

  async function restore() {
    setFailed(false);
    setLoading(true);
    const last = readLocal("week", "");
    const id = viewer ? (viewer.weeks.find(w => w.id === last) ?? viewer.weeks[0])?.id : guestWeekID();
    try {
      if (!id || !/^[\w-]+$/.test(id)) return;
      const week = await (viewer ? openPrivate(id) : loadWeek(id));
      if (week.id !== id || !week.days?.length) throw new MissingPlan();
      const checks = "racion.check." + id;
      const imported = readLocal<Record<string, boolean> | null>(checks, null);
      saveWeek(week, imported);
      if (imported && readLocal<string[] | null>("checks." + id, null)) removeKey(checks);
      if (!Object.keys(readDraft()).length) saveLocal(DRAFT_KEY, week.params);
    } catch (e) {
      if (e instanceof MissingPlan) saveLocal("week", "");
      else setFailed(true);
    }
    finally { setLoading(false); }
  }
  useEffect(() => {
    void restore();
    function back() { select(undefined); }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => { setRootPanel(!selected); }, [selected]);
  useEffect(() => { window.scrollTo(0, 0); }, [page, editing, plan?.id]);
  function open(dish: Selection) {
    history.pushState({ ...history.state, recipe: true }, "", location.pathname);
    select(dish);
  }
  function changePage(next: Page) {
    if (busy || loading) return;
    if (next === page) window.scrollTo(0, 0);
    setPage(next);
    haptic();
  }

  function saveWeek(week: Plan, imported?: Record<string, boolean> | null) {
    const key = "checks." + week.id;
    saveLocal(key, checkedItems(week, readLocal<string[]>(key, []), imported));
    saveLocal("week", week.id);
    setPlan(week);
    setError("");
    edit(false);
    setBusy(false);
  }

  async function accountAction(action: () => Promise<void>) {
    if (busy || loading) return;
    setBusy(true);
    message("");
    try { await action(); }
    catch (e) { message(failure(e)); }
    finally { setBusy(false); }
  }
  async function selectWeek(id: string) {
    const week = viewer ? await openPrivate(id) : plan;
    if (!week || week.id !== id || !week.days?.length) throw new MissingPlan("Неделя недоступна.");
    saveWeek(week);
    if (!Object.keys(readDraft()).length) saveLocal(DRAFT_KEY, week.params);
    setFailed(false);
    setPage("menu");
  }
  async function saveGuest() {
    if (!viewer || !local) return;
    await importGuest(local.plan, local.checks);
    await selectWeek(local.plan.id);
    imported();
  }
  async function swap(day: number, dish: Dish) {
    if (busy || !plan) return;
    setBusy(true);
    setError("");
    try {
      saveWeek(await (viewer ? swapPrivate : replaceDish)(plan, day, dish));
      haptic();
    } catch (e) {
      setError(viewer ? failure(e) : "Не получилось заменить блюдо. Попробуйте ещё раз или обновите меню.");
    } finally { setBusy(false); }
  }
  const setup = !loading && !failed && (!plan || editing);
  const inQuiz = setup && page === "menu";
  const navigation = <nav className="vk-nav" aria-label="Разделы">{pages.map(([id, name, Icon]) =>
      <button key={id} disabled={busy} aria-current={page === id ? "page" : undefined} onClick={() => changePage(id)}>
        <Icon size={22} />{name}
      </button>)}</nav>;
  const header = <header className="vk-header">
    <div className="brand"><img src="/favicon.svg" width="30" height="30" alt=""/>Рацион</div>
    {notice && !viewer && !editing && page === "menu" &&
      <button className="action" disabled={busy} onClick={() => changePage("account")}>Гостевой режим</button>}
    {editing && page === "menu" && <button className="action" disabled={busy} onClick={() => edit(false)}>К неделе</button>}
  </header>;

  return <>
    {setup && <MemoryRouter><Quiz compact={{
      createPlan: viewer ? createPrivate : undefined,
      header, navigation: inQuiz && navigation, hidden: !inQuiz, onBusy: setBusy, onPlan: week => { saveWeek(week); haptic(); },
      cover: week => <div className="hero">
        <img src="/images/recipes/bowl_chicken_caesar.webp" alt="" />
        <div><span><CalendarDays size={15}/>{week}</span><h1>Меню на неделю</h1>
          <p>Подберём блюда и посчитаем покупки</p></div>
      </div>,
    }}/></MemoryRouter>}
    <div className="vk-panel" hidden={inQuiz}>
      {header}
      <main>
        {!setup && <div hidden={page !== "menu"}>
          {loading ? <div className="skeleton" role="status">Загружаем меню…</div> :
            failed ? <div className="card empty"><h2>Не удалось открыть меню</h2>
              <p>Проверьте подключение к интернету.</p><button className="primary" onClick={restore}>Повторить</button></div> :
            plan && <Week key={plan.id} plan={plan} open={open} swap={swap} busy={busy} error={error}
              edit={() => { edit(true); setError(""); }} shop={() => changePage("shopping")}/>}
        </div>}
        {page === "account" && <Cabinet viewer={viewer} current={plan} guest={local?.plan}
          busy={busy || loading} message={accountMessage} logout={logout}
          login={() => accountAction(() => login(plan))}
          open={id => accountAction(() => selectWeek(id))}
          save={() => accountAction(saveGuest)}
          create={() => { edit(!!plan); setFailed(false); setPage("menu"); }}/>}
        {page === "recipes" && <Catalog country={readDraft().country || plan?.country.code || "RU"} open={open}/>}
        {page === "shopping" && (plan ? <Shopping key={plan.id} plan={plan} open={open} signedIn={!!viewer}/> :
          <div className="card empty"><ShoppingBasket size={44}/><h2>Список покупок</h2>
            <p>Соберите меню, и здесь появятся продукты на неделю с количеством и примерной ценой.</p>
            <button className="primary" onClick={() => changePage("menu")}>К меню</button>
          </div>)}
      </main>
      {selected && <RecipeSheet selected={selected} country={selected.country || plan?.country.code || "RU"} close={() => history.back()}/>}
    </div>
    {!inQuiz && navigation}
  </>;
}

createRoot(document.getElementById("root")!).render(<LangProvider><Root/></LangProvider>);
