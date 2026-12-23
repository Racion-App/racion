import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BookOpen, CalendarDays, ShoppingBasket } from "lucide-react";
import type { Dish, Meta, Params, Plan } from "../lib/types";
import { createWeek, loadWeek, metadata, MissingPlan, replaceDish } from "./data";
import { haptic, readLocal, saveLocal, setRootPanel, startVK } from "./platform";
import { Catalog, RecipeSheet, type Selection } from "./Recipes";
import { Setup } from "./Setup";
import { Shopping, Week } from "./Week";
import "./style.css";

startVK();

const pages = [
  ["menu", "Меню", CalendarDays], ["recipes", "Рецепты", BookOpen], ["shopping", "Покупки", ShoppingBasket],
] as const;
type Page = typeof pages[number][0];

function App() {
  const [page, setPage] = useState<Page>("menu");
  const [meta, setMeta] = useState<Meta>();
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
    const id = readLocal(".week", "");
    try {
      const [info, week] = await Promise.all([metadata(), id && /^[\w-]+$/.test(id) ?
        loadWeek(id).catch(e => {
          if (!(e instanceof MissingPlan)) throw e;
          saveLocal(".week", "");
          return undefined;
        }) : undefined]);
      setPlan(week);
      setMeta(info);
    } catch { setFailed(true); }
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

  async function update(request: () => Promise<Plan>, message: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const week = await request();
      setPlan(week);
      saveLocal(".week", week.id);
      edit(false);
      haptic();
    } catch {
      setError(message);
    } finally { setBusy(false); }
  }
  const submit = (values: Params) => update(() => createWeek(values),
    "Не удалось собрать неделю. Проверьте подключение и попробуйте ещё раз.");
  const swap = (day: number, dish: Dish) => plan && update(() => replaceDish(plan, day, dish),
    "Не получилось заменить блюдо. Попробуйте ещё раз или обновите меню.");

  return <>
    <header><div className="brand"><img src="/favicon.svg" width="30" height="30" alt=""/>Рацион</div></header>
    <main>
      <div hidden={page !== "menu"}>
        {loading ? <div className="skeleton" role="status">Загружаем меню…</div> :
          failed || !meta ? <div className="card empty"><h2>Не удалось открыть меню</h2>
            <p>Проверьте подключение к интернету.</p><button className="primary" onClick={restore}>Повторить</button></div> :
          plan && !editing ? <Week plan={plan} open={open} swap={swap} busy={busy} error={error}
            edit={() => { edit(true); setError(""); }} shop={() => changePage("shopping")}/> :
          <Setup meta={meta} previous={plan?.params} submit={submit} busy={busy} error={error}
            cancel={plan ? () => { edit(false); setError(""); } : undefined}/>}
      </div>
      {page === "recipes" && <Catalog open={open}/>}
      {page === "shopping" && (plan ? <Shopping plan={plan} open={open}/> :
        <div className="card empty"><ShoppingBasket size={44}/><h2>Список покупок</h2>
          <p>Соберите меню, и здесь появятся продукты на неделю с количеством и примерной ценой.</p>
          <button className="primary" onClick={() => changePage("menu")}>К меню</button>
        </div>)}
    </main>
    <nav aria-label="Разделы">{pages.map(([id, name, Icon]) =>
      <button key={id} disabled={busy} aria-current={page === id ? "page" : undefined} onClick={() => changePage(id)}>
        <Icon size={22} />{name}
      </button>)}</nav>
    {selected && <RecipeSheet selected={selected} close={() => history.back()}/>}
  </>;
}

createRoot(document.getElementById("root")!).render(<App/>);
