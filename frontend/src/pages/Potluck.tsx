import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, ChevronDown, Copy, Link2, Plus, Share2, ShoppingBasket, Trash2, Users, Utensils, X } from "lucide-react";
import { PotluckStart } from "../components/PotluckStart";
import { PotluckRecipes } from "../components/PotluckRecipes";
import { potluckLimit, recipePayload } from "../lib/potluck";
import { potluckText } from "../i18n/potluck";
import { SiteFooter } from "../components/SiteFooter";
import { Showcase } from "../components/Showcase";
import { useConfirm } from "../components/Confirm";
import { useLang, useT } from "../i18n";
import { api, ApiError, type PotluckBoard, type PotluckChange, type PotluckItem } from "../lib/api";
import { readJSON, writeJSON } from "../lib/storage";
import { track } from "../lib/analytics";
import { qty } from "../lib/format";

type Filter = "all" | "free" | "mine";
type Selection = { index: number; title: string; version: number };

export function Potluck() {
  const { id = "" } = useParams();
  const [query] = useSearchParams();
  const { ready, lang } = useLang();
  return <Showcase className="potluck">
    {ready && (id === "new" ? <PotluckStart key={lang + query.toString()} query={query} /> :
      <Board key={id + lang} id={id} />)}
    <SiteFooter />
  </Showcase>;
}

function Board({ id }: { id: string }) {
  const { t, lang } = useT();
  const confirm = useConfirm();
  const copyText = potluckText(lang);
  const prefix = lang === "ru" ? "" : "/" + lang;
  const back = prefix + "/potluck/new";
  const [board, setBoard] = useState<PotluckBoard>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [name, setName] = useState("");
  const [extra, setExtra] = useState("");
  const [picker, setPicker] = useState(false);
  const [added, setAdded] = useState<string>();
  const addedRow = useRef<HTMLLIElement>(null);
  const [manual, setManual] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const opened = useRef(false);
  const [missing, setMissing] = useState(false);

  function accept(next: PotluckBoard) {
    setBoard((current) => !current || next.version >= current.version ? next : current);
    setOffline(false);
  }

  useEffect(() => {
    if (missing) return;
    let alive = true, pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const next = await api.potluck(id);
        if (!alive) return;
        accept(next);
        if (!opened.current) {
          opened.current = true;
          track("potluck_open", { host: next.host });
        }
      } catch (e) {
        if (!alive) return;
        if (e instanceof ApiError && [400, 404].includes(e.status)) setMissing(true);
        else setOffline(true);
      } finally { pending = false; }
    }
    const visible = () => { if (!document.hidden) void refresh(); };
    void refresh();
    const timer = window.setInterval(visible, 7000);
    document.addEventListener("visibilitychange", visible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [id, retry, t, missing]);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 2700);
    return () => clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!added || picker) return;
    addedRow.current?.scrollIntoView({ block: "center" });
    const timer = window.setTimeout(() => setAdded(undefined), 3500);
    return () => window.clearTimeout(timer);
  }, [added, picker]);

  useEffect(() => {
    if (selection) dialog.current?.showModal();
    else dialog.current?.close();
  }, [selection]);

  if (missing) return <main className="pt-page"><a href={back}>{copyText.tables}</a>
    <p role="alert" className="pt-alert">{t("potluck.missing")}</p>
  </main>;
  const problems = <>{offline && <div role="status" className="pt-alert">
    {t("potluck.offline")} <button className="btn btn-soft btn-sm" onClick={() => setRetry((x) => x + 1)}>{t("offline.retry")}</button>
  </div>}
  {error && !selection && <div role="alert" className="pt-alert">{error}
    <button aria-label={t("close")} className="btn btn-ghost btn-sm" onClick={() => setError("")}><X size={17} /></button>
  </div>}</>;
  if (!board) return <main className="pt-page"><a href={back}>{copyText.tables}</a>
    {error || offline ? problems : <div className="boot" role="status" aria-busy="true"><span className="boot__spin" /></div>}
  </main>;

  const { dishes, shopping, host, version } = board;
  const mine = dishes.filter((dish) => dish.mine);
  const free = dishes.filter((dish) => !dish.name).length;
  const taken = dishes.length - free;
  const photos = dishes.filter(d => d.image).slice(0, 3);
  const shareUrl = window.location.origin + prefix + "/potluck/" + encodeURIComponent(id);

  async function change(action: PotluckChange, expected = version) {
    setBusy(true);
    setError("");
    try {
      const result = await api.changePotluck(id, expected, action);
      accept(result);
      track("potluck_" + action.action);
      if (action.action === "add") { setExtra(""); setFilter("all"); }
      if (action.action === "addRecipes") {
        setFilter("all");
        setAdded(action.recipes[0].recipeId);
      }
      if (action.action === "release" && !result.dishes.some((d) => d.mine)) setFilter("all");
      if (action.action === "claim" && filter === "free" && result.dishes.every(d => d.name)) setFilter("all");
      setSelection(null);
    } catch (e) {
      if (action.action === "addRecipes") {
        if (e instanceof ApiError && e.status === 409) {
          setRetry(x => x + 1);
          return t("potluck.conflict");
        }
        return e instanceof ApiError && e.status === 403 ? t("potluck.device") : copyText.addRecipesError;
      }
      if (e instanceof ApiError && e.status === 409) {
        setSelection(null);
        setError(t(action.action === "add" ? "potluck.addError" : "potluck.conflict"));
        setRetry((x) => x + 1);
      } else if (e instanceof ApiError && e.status === 403) setError(t("potluck.device"));
      else if (e instanceof ApiError && e.status === 422) setError(e.message);
      else if (e instanceof ApiError && e.status === 400) setError(t(action.action === "add" ? "potluck.addError" : "potluck.nameError"));
      else setError(t("potluck.offline"));
    } finally { setBusy(false); }
  }

  function claim(index: number) {
    setError("");
    setName(mine[0]?.name || name);
    setSelection({ index, title: dishes[index].title, version });
  }

  async function undo(index: number, remove = false) {
    const d = dishes[index];
    const ok = await confirm({ title: t(remove ? "potluck.removeAsk" : "potluck.releaseAsk"),
      text: [d.title, d.name].filter(Boolean).join(" · "), ok: t(remove ? "delete" : "potluck.release"), danger: true });
    if (ok) await change({ action: remove ? "remove" : "release", index }, version);
  }

  async function copy(value: string, list = false) {
    setManual("");
    try {
      await navigator.clipboard.writeText(value);
      setNotice(t(list ? "cart.copied" : "social.copied"));
      track(list ? "potluck_list_copy" : "potluck_link_copy");
    } catch {
      setManual(value);
      requestAnimationFrame(() => document.getElementById("pt-copy")?.scrollIntoView({ block: "center" }));
    }
  }

  async function share() {
    if (window.racionVK?.share) {
      try { await window.racionVK.share(shareUrl); return; }
      catch { /* VK Share unavailable, try the device share sheet */ }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: t("potluck.title"), text: t("potluck.invite"), url: shareUrl });
        track("potluck_share");
        return;
      } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    await copy(shareUrl);
  }

  return <main className="pt-page">
    <a className="pt-back" href={back}><ArrowLeft size={16} />{copyText.tables}</a>
    <header className="pt-hero">
      <div className="pt-intro">
        <div className="pt-kicker"><Users size={16} /><span>{board.title}</span><span>· {t("potluck.guestCount")} {board.guests}</span></div>
        <h1>{t("potluck.title")}</h1>
        <p>{t("potluck.invite")}</p>
        <div className="pt-actions">
            <button type="button" onClick={share} className="btn btn-primary"><Share2 size={17} />{t("potluck.share")}</button>
            <button type="button" onClick={() => copy(shareUrl)} className="btn btn-soft"><Link2 size={17} />{t("potluck.link")}</button>
        </div>
      </div>
      <div className="pt-plates" aria-hidden="true">
        {photos.map((d,i) => <img key={i} alt="" src={d.image} />)}
      </div>
    </header>
    {problems}
    {notice && <div className="pt-note" role="status"><Check size={18} /> {notice}</div>}
    {manual && <label className="pt-manual">{t("potluck.copyHint")}
      <textarea id="pt-copy" readOnly autoFocus onFocus={(e) => e.target.select()} value={manual} />
    </label>}
    <div className="pt-meter">
      <div><strong>{t("potluck.progress")}</strong> {taken} / {dishes.length}</div>
      <progress value={taken} max={dishes.length} aria-label={t("potluck.progress")} />
      <a href="#my-list"><ShoppingBasket size={17} />{t("potluck.shopping")} ({shopping.length})<ChevronDown size={16}/></a>
    </div>
    <div className="pt-grid">
      <section className="pt-dishes">
        {host && <button type="button" className="pt-catalog-open" disabled={busy || dishes.length >= potluckLimit}
          onClick={() => setPicker(true)}>
          <Plus size={19} aria-hidden />{dishes.length >= potluckLimit ? copyText.full : copyText.fromCatalog}
        </button>}
        <div className="pt-tabs">{(["all","free","mine"] as const).map((key,i) =>
            <button key={key} type="button" aria-pressed={key === filter} onClick={() => setFilter(key)}>
              {t("potluck." + key)} <span>{[dishes.length, free, mine.length][i]}</span>
            </button>)}</div>
        {filter === "free" && free === 0 && <p className="pt-empty">{t("potluck.done")}</p>}
        {filter === "mine" && !mine.length && <p className="pt-empty">{t("potluck.empty")}</p>}
        <ul className="pt-rows">
          {dishes.map((dish, index) => {
            if ((filter === "mine" && !dish.mine) || (filter === "free" && dish.name)) return null;
            const recent = !!added && dish.recipeId === added;
            return <li key={index + ":" + dish.title} ref={recent ? addedRow : undefined} className={recent ? "pt-added" : dish.mine ? "is-mine" : ""}>
              {dish.image ? <img src={dish.image} loading="lazy" alt="" /> : <div className="pt-placeholder"><Utensils size={22} /></div>}
              <div className="pt-dish">
                {dish.recipeId ? <a href={prefix + "/recipe/" + encodeURIComponent(dish.recipeId)} target="_blank" rel="noopener noreferrer">{dish.title}</a> : <strong>{dish.title}</strong>}
                {dish.servings && <small>{t("table.portions")} · {dish.servings}{recent && <b role="status"> · {copyText.added}</b>}</small>}
                {dish.name && <span className="pt-person">{dish.mine && <Check size={15} />}
                  {dish.mine ? t("potluck.yours") + " · " + dish.name : t("potluck.taken", {name: dish.name})}
                </span>}
              </div>
              <div className="pt-controls">
                {!dish.name ? <button className="btn btn-soft btn-sm" disabled={busy} onClick={() => claim(index)}>{t("potluck.take")}</button> :
                  (dish.mine || host) && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => undo(index)}>{t("potluck.release")}</button>}
                {host && !dish.name && dishes.length > 1 && <button className="btn btn-ghost btn-sm pt-remove" disabled={busy} aria-label={t("delete") + " · " + dish.title} onClick={() => undo(index,true)}><Trash2 size={15} /></button>}
              </div>
            </li>;
          })}
        </ul>
        {host && <form className="pt-add" onSubmit={(e) => { e.preventDefault(); void change({ action:"add", name:extra.trim() }); }}>
          <label htmlFor="pt-extra">{t("potluck.custom")}</label>
          <div><input id="pt-extra" value={extra} maxLength={64} onChange={(e) => setExtra(e.target.value)} placeholder={t("potluck.sample")} />
            <button className="btn btn-soft" disabled={busy || !extra.trim() || dishes.length >= potluckLimit}><Plus size={16} />{t("add")}</button></div>
        </form>}
      </section>
      <aside id="my-list">
        <Purchases id={id} items={shopping} copy={copy} />
        <p className="pt-privacy">{t("potluck.privacy")}</p>
      </aside>
    </div>
    {picker && host && <PotluckRecipes guests={board.guests} dishes={dishes} onClose={() => setPicker(false)}
      onApply={picks => change({ action: "addRecipes", recipes: recipePayload(picks, board.guests) })} />}
    <dialog ref={dialog} className="pt-dialog" aria-labelledby="pt-question" onCancel={() => {setSelection(null);setError("");}}>
      {selection && <form onSubmit={e => { e.preventDefault(); void change({ action:"claim",index:selection.index,name:name.trim() },selection.version); }}>
        <button className="btn btn-ghost pt-close" type="button" aria-label={t("close")} onClick={() => {setSelection(null);setError("");}}><X size={19}/></button>
        <span className="pt-kicker">{selection.title}</span>
        <h2 id="pt-question">{t("potluck.who")}</h2>
        <input aria-label={t("account.name")} maxLength={32} autoComplete="given-name" autoFocus required value={name} onChange={e => setName(e.target.value)} />
        <p>{t("potluck.nameHint")}</p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}><Check size={18}/>{t("potluck.take")}</button>
      </form>}
    </dialog>
  </main>;
}

function Purchases({ id, items, copy }: { id: string; items: PotluckItem[]; copy: (text: string, list: boolean) => void }) {
  const { t, lang } = useT();
  const key = "racion.potluck.checks." + id;
  const [checked, setChecked] = useState<Record<string, number>>(() => readJSON(key, {}));
  const bought = (i: PotluckItem) => checked[i.id] === i.amount;
  const quantity = (i: PotluckItem) => i.unit ? qty(i.amount, i.unit, lang) : "";
  function toggle(i: PotluckItem) {
    const next = { ...checked };
    if (bought(i)) delete next[i.id];
    else next[i.id] = i.amount;
    setChecked(next);
    writeJSON(key, next);
  }
  function text() {
    return items.map((i, index) => {
      const title = i.pantry && !items[index-1]?.pantry ? "\n" + t("potluck.pantry") + "\n" : "";
      return title + (bought(i) ? "☑ " : "☐ ") + [i.name, quantity(i)].filter(Boolean).join(" · ");
    }).join("\n");
  }
  return <section className="pt-buy">
    <h2><ShoppingBasket size={22} /> {t("potluck.shopping")}</h2>
    {!items.length ? <p>{t("potluck.empty")}</p> : <>
      <small>{t("ok")} · {items.filter(bought).length} / {items.length}</small>
      {items.map((i, index) => <div key={i.id}>
        {i.pantry && !items[index-1]?.pantry && <h3>{t("potluck.pantry")}</h3>}
        <label><input type="checkbox" checked={bought(i)} onChange={() => toggle(i)} />
          <span>{i.name}</span><b>{quantity(i)}</b>
        </label>
      </div>)}
      <button className="btn btn-soft btn-sm" onClick={() => copy(text(),true)}><Copy size={16} /> {t("cart.copy")}</button>
    </>}
  </section>;
}
