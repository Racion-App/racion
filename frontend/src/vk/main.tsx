import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BookOpen, CalendarDays, ShoppingBasket } from "lucide-react";
import { MemoryRouter } from "react-router-dom";
import { LangProvider } from "../i18n";
import { Quiz } from "../pages/Quiz";
import { DRAFT_KEY, readDraft } from "../lib/draft";
import { removeKey } from "../lib/storage";
import type { Dish, Plan } from "../lib/types";
import { checkedItems, loadWeek, MissingPlan, replaceDish } from "./data";
import { haptic, readLocal, saveLocal, setRootPanel, startVK } from "./platform";
import { Catalog, RecipeSheet, type Selection } from "./Recipes";
import { Shopping, Week } from "./Week";
import "./style.scss";

startVK();

const pages = [
  ["menu", "Меню", CalendarDays], ["recipes", "Рецепты", BookOpen], ["shopping", "Покупки", ShoppingBasket],
] as const;
type Page = typeof pages[number][0];

function App() {
  const [page, setPage] = useState<Page>("menu");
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
    // The full-site preview stored its last week separately from the original mini app.
    const recent = readLocal<{ id: string }[]>("racion.weeks", []);
    const id = readLocal<string>("week", recent?.[0]?.id ?? "");
    try {
      if (!id || !/^[\w-]+$/.test(id)) return;
      const week = await loadWeek(id);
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
    if (busy) return;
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

  async function swap(day: number, dish: Dish) {
    if (busy || !plan) return;
    setBusy(true);
    setError("");
    try {
      saveWeek(await replaceDish(plan, day, dish));
      haptic();
    } catch {
      setError("Не получилось заменить блюдо. Попробуйте ещё раз или обновите меню.");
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
    {editing && page === "menu" && <button className="action" disabled={busy} onClick={() => edit(false)}>К неделе</button>}
  </header>;

  return <>
    {setup && <MemoryRouter><Quiz compact={{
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
            plan && <Week plan={plan} open={open} swap={swap} busy={busy} error={error}
              edit={() => { edit(true); setError(""); }} shop={() => changePage("shopping")}/>}
        </div>}
        {page === "recipes" && <Catalog country={readDraft().country || plan?.country.code || "RU"} open={open}/>}
        {page === "shopping" && (plan ? <Shopping plan={plan} open={open}/> :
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

createRoot(document.getElementById("root")!).render(<LangProvider><App/></LangProvider>);
