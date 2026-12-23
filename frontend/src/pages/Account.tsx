import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Activity, ArrowLeft, ChevronRight, NotepadText, ReceiptText, Settings2, Utensils, CalendarDays, ChefHat, Eye, Heart, Link2, LogOut, MessageCircle, Plus, ShoppingBag, ThumbsDown, ThumbsUp, Trash2, Upload, Users } from "lucide-react";
import { FamilyEditor } from "../components/FamilyEditor";
import { grownKids, markKid } from "../lib/kids";
import { weekCover } from "../lib/weekPhotos";
import { potluckText } from "../i18n/potluck";
import { SiteFooter } from "../components/SiteFooter";
import { Showcase } from "../components/Showcase";
import { OwnRecipeForm } from "../components/OwnRecipeForm";
import { PurchaseReceipts } from "../components/PurchaseReceipts";
import { MonthlyRecap } from "../components/MonthlyRecap";
import { TastePanel } from "../components/TastePanel";
import { memoryText } from "../i18n/tasteMemory";
import { CollectionsPanel } from "../components/CollectionsPanel";
import { TranslationLine } from "../components/TranslationStatus";
import { PhotoField } from "../components/PhotoField";
import { useConfirm } from "../components/Confirm";
import { NotifyCard } from "../components/NotifyCard";
import { InstallCard } from "../components/InstallSheet";
import { MessengerCard } from "../components/MessengerCard";
import { inMiniApp } from "../lib/miniapp";
import { EmptyState } from "../components/EmptyState";
import { api, ApiError } from "../lib/api";
import { readTable } from "../lib/table";
import { dayKey, loadDay, totals } from "../lib/fitness";
import { forgetWeek } from "../lib/weeks";
import { GuestWeeks } from "../vk/GuestWeeks";
import { useAuth } from "../lib/auth";
import { approx, dateShort, weekRange } from "../lib/format";
import { track } from "../lib/analytics";
import type { Family, Favorite, Meta, OwnRecipe, PlanSummary, Purchase } from "../lib/types";
import { slotLabel } from "../lib/types";
import { usePriceCountry } from "../lib/preferences";
import { useT } from "../i18n";

type Tab = "home" | "settings" | "plans" | "family" | "recipes" | "purchases";

// firstLink — первый адрес http(s) из того, чем поделились; null — ссылки нет
function firstLink(...parts: (string | null)[]): string | null {
  for (const p of parts) {
    const m = p?.match(/https?:\/\/[^\s<>"]+/);
    if (m) return m[0];
  }
  return null;
}

export function Account() {
  const { user, admin, loading, setUser } = useAuth();
  const confirm = useConfirm();
  const nav = useNavigate();
  const location = useLocation();
  // вкладка в адресе (?tab=family): «назад» и обновление возвращают туда же
  const [sp, setSp] = useSearchParams();
  const TABS: Tab[] = ["settings", "plans", "family", "recipes", "purchases"];
  const tab: Tab = TABS.includes(sp.get("tab") as Tab) ? (sp.get("tab") as Tab) : "home";
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [purchases, setPurchases] = useState<Purchase[] | null>(null);
  const [recapOwner, setRecapOwner] = useState<string | null>(null);
  const [dislikes, setDislikes] = useState<{ id: string; title: string; slot: string }[] | null>(null);
  const [own, setOwn] = useState<OwnRecipe[] | null>(null);
  const [editing, setEditing] = useState<OwnRecipe | "new" | null>(null);
  // рецепт по ссылке: ?import=<адрес> или страница, которой поделились из браузера (share_target в манифесте —
  // Android кладёт адрес то в url, то в text вместе с заголовком)
  const shared = sp.get("import") ?? firstLink(sp.get("share_url"), sp.get("share_text"), sp.get("share_title"));
  const [importFrom, setImportFrom] = useState<string | undefined>(undefined);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [name, setName] = useState(user?.name ?? "");
  const [nick, setNick] = useState(user?.nick ?? "");
  const [favorites, setFavorites] = useState<Favorite[] | null>(null);
  const [memory, showMemory] = useState(false);
  const [familyRaw, setFamilyRaw] = useState<Family | null>(null);
  // Go отдаёт slots без поля, когда едят всё: приводим к пустому списку
  const setFamily = (f: Family | null) => setFamilyRaw(f && { ...f, adults: f.adults.map((m) => ({ ...m, slots: m.slots ?? [] })), kids: grownKids(f.kids) }); // возраст детей растёт сам с отметки ageAt
  const family = familyRaw;
  const [familyDirty, setFamilyDirty] = useState(false);
  const [familySaving, setFamilySaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const { t, tn, lang } = useT();
  const countryCode = usePriceCountry(lang);
  const country = meta?.countries.find((c) => c.code === countryCode);
  const [pricedIn, setPricedIn] = useState("");
  const pricesReady = !!country && countryCode === pricedIn;

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    api.favorites().then(rows => { if (active) setFavorites(rows); }).catch(() => { if (active) setFavorites([]); });
    api.dislikes().then(rows => { if (active) setDislikes(rows); }).catch(() => { if (active) setDislikes([]); });
    return () => { active = false; };
  }, [user?.id, lang]);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    setOwn(null);
    api.meta(countryCode).then(m => { if (active) setMeta(m); }).catch(() => { if (active) setMeta(null); });
    api.ownRecipes(countryCode).then(rows => {
      if (!active) return;
      setPricedIn(countryCode);
      setOwn(rows);
    }).catch(() => { if (active) setOwn([]); });
    return () => { active = false; };
  }, [user?.id, countryCode, lang]);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setNick(user.nick ?? "");
    // приглашение в семью по ссылке ?family=TOKEN
    const token = sp.get("family");
    if (token) {
      api.familyJoin(token).then((f) => { setFamily(f); setToast(t("account.family.joined")); }).catch((e: Error) => { setToast(e.message); api.family().then(setFamily).catch(() => setFamily(null)); });
      setSp({ tab: "family" }, { replace: true });
    } else {
      api.family().then(setFamily).catch(() => setFamily(null));
    }
    // Сводка ждёт обе выборки одного аккаунта. Ошибка загрузки не равна нулю покупок.
    let active = true;
    setRecapOwner(user.id);
    setPlans(null);
    setPurchases(null);
    api.myPlans().then(rows => { if (active) setPlans(rows); })
      .catch(() => { if (active) { setPlans([]); setRecapOwner(null); } });
    api.purchases(90).then(rows => { if (active) setPurchases(rows); })
      .catch(() => { if (active) { setPurchases([]); setRecapOwner(null); } });
    track("account_view");
    return () => { active = false; };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user || shared === null) return;
    setImportFrom(shared);
    setEditing("new");
    setSp({ tab: "recipes" }, { replace: true });
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return;
    // длинные подсказки (итог проверки уведомлений) держим дольше: примерно 60 мс на символ
    const t = window.setTimeout(() => setToast(null), Math.max(2000, Math.min(12000, toast.length * 60)));
    return () => window.clearTimeout(t);
  }, [toast]);


  const latest = plans?.find(p => !p.occasion);
  const coverId = tab === "home" ? latest?.id : undefined;
  const [pictures, setPictures] = useState<string[]>([]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, editing]);
  const listReady = own !== null && favorites !== null;
  useEffect(() => {
    if (tab !== "recipes" || location.hash !== "#favorites" || !listReady) return;
    const frame = requestAnimationFrame(() => document.getElementById("favorites")?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [location.key, location.hash, tab, listReady]);
  useEffect(() => {
    setPictures([]);
    if (!coverId) return;
    let cancelled = false;
    api.getPlan(coverId, lang).then(plan => {
      if (cancelled) return;
      setPictures(weekCover(plan));
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [coverId, lang]);

  const prefix = lang === "ru" ? "" : "/" + lang;
  if (loading) return null;
  if (!user) {
    if (window.racionVK && !shared && (!sp.get("tab") || sp.get("tab") === "plans")) return <GuestWeeks />;
    const next = shared ? `${prefix}/me?tab=recipes&import=${encodeURIComponent(shared)}`
      : location.pathname + location.search + location.hash;
    return <Navigate to={prefix + "/login?next=" + encodeURIComponent(next)} replace />;
  }

  // React не обрабатывает отклонённые промисы из onClick. При ошибке запроса
  // оставляем данные на экране и показываем ответ, чтобы действие можно было повторить.
  const action = (run: () => Promise<void>) => async () => {
    try {
      await run();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      setToast(error.message);
    }
  };

  const removePlan = (id: string) => action(async () => {
    if (!(await confirm({ title: t("account.plan.confirm"), text: t("account.plan.confirm.text"), ok: t("delete"), danger: true }))) return;
    try {
      await api.deletePlan(id);
      setPlans((list) => list?.filter((x) => x.id !== id) ?? null);
      forgetWeek(id);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      // Неделю могли удалить в соседней вкладке. Сверяемся со списком на сервере.
      const current = await api.myPlans();
      setPlans(current);
      if (!current.some((x) => x.id === id)) forgetWeek(id);
      setToast(error.message);
    }
  });

  const logout = async () => {
    await api.logout();
    setUser(null);
    nav(prefix + "/");
  };

  const saveName = async () => {
    const u = await api.updateMe({ name });
    setUser(u);
    setToast(t("account.saved"));
  };
  const saveNick = async () => {
    try {
      const u = await api.updateMe({ nick });
      setUser(u);
      setNick(u.nick ?? "");
      setToast(t("account.saved"));
    } catch (e) {
      setToast((e as Error).message);
    }
  };
  const saveFamily = async () => {
    if (!family) return;
    setFamilySaving(true);
    try {
      setFamily(await api.saveFamily({ name: family.name, adults: family.adults, kids: family.kids }));
      setFamilyDirty(false);
      setToast(t("account.family.saved"));
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setFamilySaving(false);
    }
  };
  const inviteFamily = async () => {
    try {
      const { token } = await api.familyInvite();
      const url = `${window.location.origin}${prefix}/me?family=${token}`;
      if (navigator.share) {
        await navigator.share({ title: t("account.family.invite.title"), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast(t("account.family.invite.copied"));
    } catch (e) {
      setToast((e as Error).message);
    }
  };
  const recipeHref = (id: string) => `${prefix}/recipe/${id}`;
  const shareOwn = async (r: OwnRecipe) => {
    const url = window.location.origin + recipeHref(r.id);
    try {
      if (r.status !== "approved") {
        const { status } = await api.publishOwn(r.id);
        setOwn((own ?? []).map((x) => (x.id === r.id ? { ...x, status: status as OwnRecipe["status"], public: status === "approved" } : x)));
        if (status !== "approved") setToast(t("own.publish.sent"));
      }
      if (navigator.share) {
        await navigator.share({ title: r.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast(t("social.copied"));
    } catch (e) {
      setToast((e as Error).message);
    }
  };

  const names = family && [...family.adults, ...family.kids].map(m => m.name).filter(Boolean).join(", ");
  const today = new Date();
  const log = tab === "home" ? totals(loadDay("racion.fitness.v1." + user.id + "." + dayKey(today), today).entries) : null;
  const images = latest ? pictures : ["pasta_bolognese", "syrniki", "bowl_chicken_teriyaki"].map(id => `/images/recipes/${id}.webp`);
  const headings = {
    settings: "sc.member.settings", plans: "account.plans.aria", family: "account.family",
    recipes: "account.recipes", purchases: "account.purchases",
  };
  const row = (to: string, Icon: typeof Heart, title: string, summary: string) => (
    <Link className="sc-m-row" to={to}>
      <span className="sc-m-icon"><Icon size={21} aria-hidden /></span>
      <span><strong>{t(title)}</strong><small>{summary}</small></span>
      <ChevronRight size={17} aria-hidden />
    </Link>
  );
  return (
    <Showcase className="shell--wide sc-member-shell">
      <main className="account sc-member">
        {tab === "home" ? <>
          <header className="sc-m-head">
            <div>
              <h1>{user.name ? t("account.hi", { name: user.name }) : t("account.profile")}</h1>
              <p>{t("sc.member.account")}</p>
            </div>
            <Link to="?tab=settings" aria-label={t("sc.member.settings")}>
              <span className={"account__avatar" + (user.avatar ? " account__avatar--img" : "")} aria-hidden>
                {user.avatar ? <img src={user.avatar} alt="" /> : (user.name || user.email).slice(0, 1).toUpperCase()}
              </span>
              <span>{t("account.profile")}</span>
            </Link>
          </header>
          {plans === null ? <div className="skeleton sc-m-hero" /> :
            <section className="sc-m-hero">
              <div>
                {latest && <p>{weekRange(latest.startDate, lang)}</p>}
                <h2>{latest?.title || t("sc.member.week")}</h2>
                <Link className="sc-m-primary" to={prefix + (latest ? "/plan/" + latest.id : "/")}>
                  {t(latest ? "sc.member.open" : "page.foot.plan")}
                </Link>
              </div>
              <div className="sc-m-images" aria-hidden>
                {images.length ? images.map(src =>
                  <img key={src} src={src} alt="" onError={() => setPictures(current => current.filter(url => url !== src))} />
                ) : <CalendarDays size={70} />}
              </div>
            </section>}
          {recapOwner === user.id && plans && purchases && <MonthlyRecap plans={plans} purchases={purchases} />}
          <h2 className="sc-m-title">{t("sc.member.meals")}</h2>
          <div className="sc-m-columns">
            <nav className="sc-m-list" aria-label={t("account.tabs")}>
              {row("?tab=family", Users, "account.family", names || user.name || t("sc.member.shared"))}
              <button type="button" className="sc-m-row tm-link" aria-haspopup="dialog" onClick={() => showMemory(true)}>
                <span className="sc-m-icon"><Heart size={21} aria-hidden /></span>
                <span><strong>{memoryText(lang).title}</strong><small>{memoryText(lang).subtitle}</small></span>
                <ChevronRight size={17} aria-hidden />
              </button>
              {row("?tab=plans", CalendarDays, "account.plans.aria", t("sc.member.plans"))}
              {row(prefix + "/potluck/new", Users, "potluck.title", potluckText(lang).tables)}
              {row("?tab=purchases", ReceiptText, "account.purchases", t("sc.member.period"))}
              {row("?tab=recipes", NotepadText, "account.recipes", t("account.recipes.add"))}
            </nav>
            <div className="sc-m-side">
              <div className="sc-m-list">
                {row(prefix + "/fitness", Activity, "fit.name", log?.minutes ? t("fit.today") + " · " + Math.ceil(log.minutes) + " " + t("fit.min") : t("sc.member.home"))}
                {row(prefix + "/fitness?diary=1", Utensils, "sc.member.diary", log?.kcal ? t("fit.today") + " · " + Math.round(log.kcal) + " " + t("kcal") : t("fit.addFood"))}
              </div>
              <div className="sc-m-quick">
                <Link to="?tab=recipes#favorites"><Heart size={18}/>{t("account.favs")}{favorites && " · " + favorites.length}</Link>
                <Link to={prefix + "/table"}><ChefHat size={19}/>{t("table.title")} · {readTable().length}</Link>
              </div>
              <Link className="sc-m-settings" to="?tab=settings"><Settings2 size={18}/>{t("sc.member.settings")}</Link>
            </div>
          </div>
          {memory && <TastePanel key={user.id} family={family ? { members: family.adults, kids: family.kids } : user.defaults}
            favorites={favorites} onFavorites={setFavorites} onClose={() => showMemory(false)} />}
          {!!favorites?.length && <>
            <div className="sc-m-title">
              <h2>{t("account.favs")}</h2>
              <Link to="?tab=recipes#favorites">{t("catalog.all")} <ChevronRight size={17}/></Link>
            </div>
            <div className="sc-m-favs">
              {favorites.slice(0, 4).map(f => <a key={f.id} href={recipeHref(f.id)}>
                <span>{f.own && !f.image ? <ChefHat size={40}/> :
                  <img loading="lazy" src={f.image || "/images/recipes/" + f.id + ".webp"} alt="" />}</span>
                <strong>{f.title}</strong>
              </a>)}
            </div>
          </>}
        </> : <header className="sc-m-subhead">
          <Link to={prefix + "/me"}><ArrowLeft size={17}/>{t("account.profile")}</Link>
          <h1>{t(headings[tab])}</h1>
        </header>}

        {tab === "recipes" && (
          <section aria-label={t("account.recipes")} className="account__section">
            {editing ? (
              <OwnRecipeForm
                initial={editing === "new" ? null : { ...editing, cost: pricesReady ? own?.find(r => r.id === editing.id)?.cost : undefined }}
                equipment={meta?.equipment ?? []}
                ai={meta?.ai}
                photos={meta?.photos}
                importFrom={editing === "new" ? importFrom : undefined}
                country={country}
                onSaved={(r) => {
                  setOwn(editing === "new" ? [r, ...(own ?? [])] : (own ?? []).map((x) => (x.id === r.id ? r : x)));
                  setEditing(null);
                  setImportFrom(undefined);
                  setToast(t("account.recipe.saved"));
                  track(editing === "new" ? "own_recipe_create" : "own_recipe_update");
                }}
                onCancel={() => {
                  setEditing(null);
                  setImportFrom(undefined);
                }}
              />
            ) : (
              <>
                <p className="quiz__hint">{t("account.recipes.hint")}</p>
                {own === null && <div className="skeleton" style={{ height: 80 }} />}
                {own?.length === 0 && <EmptyState icon={<ChefHat size={20} />} text={t("account.recipes.empty")} />}
                {own?.map((r) => (
                  <div className="planrow" key={r.id}>
                    <button type="button" className="planrow__main planrow__main--btn" onClick={() => setEditing(r)} aria-label={t("account.recipe.edit", { title: r.title })}>
                      <span className="planrow__title">{r.title}</span>
                      <span className="planrow__meta">
                        {t("account.recipe.meta", { slot: slotLabel(lang, r.slot), time: r.timeMin, kcal: Math.round(r.kcal ?? 0), cost: pricesReady ? approx(r.cost ?? 0, country, lang) : "—" })}
                      </span>
                      {r.status && r.status !== "private" && (
                        <span className={"planrow__status planrow__status--" + r.status}>{t(`own.status.${r.status}`, { note: r.note?.startsWith("auto-check") ? "" : (r.note ?? "") })}</span>
                      )}
                      {r.status === "approved" && (
                        <span className="planrow__stats" aria-label={t("own.stats")}>
                          <span title={t("own.stats.views")}><Eye size={13} aria-hidden /> {r.views ?? 0}</span>
                          <span title={t("own.stats.likes")}><ThumbsUp size={13} aria-hidden /> {r.likes ?? 0}</span>
                          <span title={t("own.stats.favorites")}><Heart size={13} aria-hidden /> {r.favorites ?? 0}</span>
                          <span title={t("own.stats.comments")}><MessageCircle size={13} aria-hidden /> {r.comments ?? 0}</span>
                        </span>
                      )}
                      {r.status === "improve" && r.suggestion && (
                        <span className="suggest-card" onClick={(e) => e.stopPropagation()} role="group" aria-label={t("own.suggest.title")}>
                          <b>{t("own.suggest.title")}</b>
                          {r.note && <small>{r.note}</small>}
                          <em>{r.suggestion.title}</em>
                          {r.suggestion.description && <span>{r.suggestion.description}</span>}
                          <ol>
                            {r.suggestion.steps.map((st, i) => (
                              <li key={i}>{st}</li>
                            ))}
                          </ol>
                          <span className="suggest-card__actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  const { status } = await api.suggestionOwn(r.id, true);
                                  setOwn((own ?? []).map((x) => (x.id === r.id ? { ...x, ...r.suggestion, status: status as OwnRecipe["status"], suggestion: undefined, public: status === "approved" } : x)));
                                  setToast(t("own.suggest.accepted"));
                                } catch (err) {
                                  setToast((err as Error).message);
                                }
                              }}
                            >
                              {t("own.suggest.accept")}
                            </button>
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  const { status } = await api.suggestionOwn(r.id, false);
                                  setOwn((own ?? []).map((x) => (x.id === r.id ? { ...x, status: status as OwnRecipe["status"], suggestion: undefined } : x)));
                                  setToast(t("own.publish.sent"));
                                } catch (err) {
                                  setToast((err as Error).message);
                                }
                              }}
                            >
                              {t("own.suggest.keep")}
                            </button>
                          </span>
                        </span>
                      )}
                    </button>
                    <span className="planrow__actions">
                    {(!r.status || r.status === "private" || r.status === "rejected") && !r.source && (
                      <button type="button" className="btn btn-soft btn-sm planrow__publish" onClick={() => shareOwn(r)} title={t("own.publish.hint")}>
                        <Upload size={15} aria-hidden /> {t("own.publish")}
                      </button>
                    )}
                    {r.status === "approved" && (
                      <button type="button" className="planrow__del planrow__share" aria-label={t("account.recipe.share")} title={t("account.recipe.public")} onClick={() => shareOwn(r)}>
                        <Link2 size={16} aria-hidden />
                      </button>
                    )}
                    <button
                      type="button"
                      className="planrow__del"
                      aria-label={t("account.recipe.delete")}
                      onClick={action(async () => {
                        if (!(await confirm({ title: t("account.recipe.confirm.title", { title: r.title }), text: t("account.recipe.confirm"), ok: t("delete"), danger: true }))) return;
                        await api.deleteOwnRecipe(r.id);
                        setOwn((list) => list?.filter((x) => x.id !== r.id) ?? null);
                        setToast(t("account.recipe.deleted"));
                      })}
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                    </span>
                    <TranslationLine recipeId={r.id} summary={r.translations} onToast={setToast} />
                  </div>
                ))}
                <div className="account__actions">
                  <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
                    <Plus size={16} aria-hidden /> {t("account.recipes.add")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => {
                      setImportFrom("");
                      setEditing("new");
                    }}
                  >
                    <Link2 size={16} aria-hidden /> {t("import.open")}
                  </button>
                </div>
            <CollectionsPanel onToast={setToast} />
              </>
            )}
            {(!editing || location.hash === "#favorites") && <>
            <h3 className="account__sub" id="favorites">{t("account.favs")}</h3>
            <p className="quiz__hint">{t("account.favs.hint")}</p>
            {favorites === null && <div className="skeleton" style={{ height: 80 }} />}
            {favorites?.length === 0 && <EmptyState icon={<Heart size={20} />} text={t("account.favs.empty")} action={<a className="btn btn-soft" href={prefix + "/recipes"}>{t("nav.recipes")}</a>} />}
            {favorites?.map((f) => (
              <div className="planrow" key={f.id}>
                <a className="planrow__main" href={recipeHref(f.id)}>
                  <span className="planrow__title">
                    {f.title}
                    {f.own && <span className="dish__own">{t("own.badge")}</span>}
                  </span>
                  <span className="planrow__meta">{slotLabel(lang, f.slot)}</span>
                </a>
                <button
                  type="button"
                  className="planrow__del"
                  aria-label={t("social.unfav")}
                  onClick={action(async () => {
                    await api.favorite(f.id, false);
                    setFavorites((list) => list?.filter((x) => x.id !== f.id) ?? null);
                    setToast(t("social.unfav.done"));
                  })}
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            ))}
            <h3 className="account__sub">{t("account.dislikes")}</h3>
            <p className="quiz__hint">{t("account.dislikes.hint")}</p>
            {dislikes === null && <div className="skeleton" style={{ height: 80 }} />}
            {dislikes?.length === 0 && <EmptyState icon={<ThumbsDown size={20} />} text={t("account.dislikes.empty")} />}
            {dislikes?.map((d) => (
              <div className="planrow" key={d.id}>
                <a className="planrow__main" href={recipeHref(d.id)}>
                  <span className="planrow__title">{d.title}</span>
                  <span className="planrow__meta">{slotLabel(lang, d.slot)}</span>
                </a>
                <button
                  type="button"
                  className="planrow__del"
                  aria-label={t("account.dislike.restore")}
                  onClick={action(async () => {
                    await api.undislike(d.id);
                    setDislikes((list) => list?.filter((x) => x.id !== d.id) ?? null);
                    setToast(t("account.restored"));
                  })}
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            ))}
            </>}
          </section>
        )}

        {tab === "family" && (
          <div className="sc-m-family">
          <section aria-label={t("account.family")} className="account__section">
            <p className="quiz__hint">{t("account.family.hint")}</p>
            {family === null && <div className="skeleton" style={{ height: 120 }} />}
            {family && (
              <>
                <FamilyEditor
                  adults={family.adults}
                  kids={family.kids}
                  meta={meta}
                  onChange={(next) => { setFamily({ ...family, ...next }); setFamilyDirty(true); }}
                  onDiary={async (kidId, food) => {
                    // снимаем отметку сразу на сервере, а в форме меняем только этого ребёнка: несохранённые правки семьи не теряются
                    await api.familyDiary(kidId, food, "").catch(() => undefined);
                    setFamily({ ...family, kids: family.kids.map((k) => (k.id === kidId ? markKid(k, food, "", "") : k)) });
                  }}
                />
                {familyDirty && (
                  <button type="button" className="btn btn-primary" onClick={saveFamily} disabled={familySaving}>
                    {t("account.family.save")}
                  </button>
                )}
                <h3 className="account__sub">{t("account.family.accounts")}</h3>
                <p className="quiz__hint">{t("account.family.accounts.hint")}</p>
                {family.accounts.map((a) => (
                  <div className="planrow" key={a.userId}>
                    <div className="planrow__main">
                      <span className="planrow__title">
                        {a.name}
                        {a.you && <span className="dish__own">{t("account.family.you")}</span>}
                      </span>
                      <span className="planrow__meta">
                        {a.nick ? `@${a.nick}` : ""}
                        {a.owner && <> {a.nick ? "· " : ""}{t("account.family.owner")}</>}
                      </span>
                    </div>
                    {family.owner && !a.you && (
                      <button type="button" className="planrow__del" aria-label={t("account.family.remove")} onClick={action(async () => { await api.familyRemove(a.userId); setFamily({ ...family, accounts: family.accounts.filter((x) => x.userId !== a.userId) }); })}>
                        <Trash2 size={16} aria-hidden />
                      </button>
                    )}
                  </div>
                ))}
                {family.accounts.length === 0 && <EmptyState icon={<Users size={20} />} text={t("account.family.accounts.empty")} />}
                <div className="account__actions">
                  {(family.owner || family.accounts.length === 0) && (
                    <button type="button" className="btn btn-soft" onClick={inviteFamily}>
                      <Link2 size={16} aria-hidden /> {t("account.family.invite")}
                    </button>
                  )}
                  {!family.owner && family.id && (
                    <button type="button" className="btn btn-ghost" onClick={action(async () => { await api.familyLeave(); setFamily(await api.family()); setToast(t("account.family.left")); })}>
                      {t("account.family.leave")}
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
          <aside className="sc-m-family-card">
            <img src="/images/recipes/khachapuri_adjaruli.webp" alt="" />
            <h2>{t("sc.member.family")}</h2>
            {names && <p>{names}</p>}
            {familyDirty
              ? <button className="sc-m-primary" onClick={saveFamily} disabled={familySaving}>{t("account.family.save")}</button>
              : <Link className="sc-m-primary" to={prefix + "/"}>{t("page.foot.plan")}</Link>}
          </aside>
          </div>
        )}

        {tab === "plans" && (
          <section aria-label={t("account.plans.aria")} className="account__section">
            {plans === null && <div className="skeleton" style={{ height: 120 }} />}
            {plans?.length === 0 && (
              <EmptyState icon={<CalendarDays size={20} />} text={t("account.plans.empty")} hint={t("account.plans.empty.hint")} action={<Link to={prefix + "/"} className="btn btn-primary">{t("account.plans.first")}</Link>} />
            )}
            {plans?.map((p) => (
              <div className="planrow" key={p.id}>
                <Link to={`${prefix}/plan/${p.id}`} className="planrow__main">
                  <span className="planrow__title">
                    {p.title || (p.occasion ? `${p.occasion.title} ${t("occ.for", { n: p.occasion.guests, guests: tn("guests", p.occasion.guests) })}` : t("plan.title", { range: weekRange(p.startDate, lang) }))}
                    {p.shared && <span className="dish__own">{t("plan.shared")}</span>}
                  </span>
                  <span className="planrow__meta">
                    {p.occasion ? t("account.plan.meta.occ", { date: dateShort(p.date || p.startDate, lang), store: p.store, cost: approx(p.cost, p.country, lang) }) : t("account.plan.meta", { store: p.store, portions: p.portions, cost: approx(p.cost, p.country, lang) })}
                    {p.items > 0 && <> {t("account.plan.bought", { n: p.checked, total: p.items })}</>}
                  </span>
                </Link>
                {!p.shared && (
                  <button type="button" className="planrow__del" aria-label={t("account.plan.delete")} onClick={removePlan(p.id)}>
                    <Trash2 size={16} aria-hidden />
                  </button>
                )}
              </div>
            ))}
            {plans && plans.length > 0 && (
              <Link to={prefix + "/"} className="btn btn-soft">
                {t("account.plans.new")}
              </Link>
            )}
          </section>
        )}

        {tab === "purchases" && (
          <section aria-label={t("account.purchases")} className="account__section">
            <p className="quiz__hint purch__hint">{t("account.purchases.hint")}</p>
            {purchases === null || plans === null ? <div className="skeleton" style={{ height: 120 }} /> :
              recapOwner !== user.id ? <p role="alert">{t("api.server")}</p> : <>
              <PurchaseReceipts purchases={purchases} plans={plans} />
              {purchases.length === 0 && <EmptyState icon={<ShoppingBag size={20} />} text={t("account.purchases.empty")} />}
            </>}
          </section>
        )}


        {tab === "settings" && <section className="account__profile" aria-label={t("account.profile")}>
          <div className="account__card">
            {!user.email.endsWith("@login.racion.app") && <p className="account__email">{user.email}</p>}
            <label className="auth__field">
              <span>{t("account.name")}</span>
              <div className="account__name">
                <input className="form-control" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
                <button type="button" className="btn btn-secondary" onClick={action(saveName)} disabled={name === user.name}>
                  {t("save")}
                </button>
              </div>
            </label>
            {meta?.photos && (
              <div className="auth__field">
                <span>{t("photo.avatar")}</span>
                <PhotoField
                  value={user.avatar ?? ""}
                  kind="avatar"
                  round
                  onChange={(url) => {
                    api.updateMe({ avatar: url }).then((u) => setUser(u)).catch((e: Error) => setToast(e.message));
                  }}
                />
              </div>
            )}
            <label className="auth__field">
              <span>{t("account.nick")}</span>
              <div className="account__name">
                <input className="form-control" value={nick} onChange={(e) => setNick(e.target.value.toLowerCase())} maxLength={24} placeholder="vadim_k" autoComplete="off" spellCheck={false} />
                <button type="button" className="btn btn-secondary" onClick={saveNick} disabled={nick === (user.nick ?? "")}>
                  {t("save")}
                </button>
              </div>
              <small>{t("account.nick.hint")}</small>
            </label>
            <p className="quiz__hint">{t("account.remember")}</p>
            {admin && !window.racionVK && (
              <Link to={prefix + "/admin"} className="btn btn-soft">
                <Activity size={16} aria-hidden /> {t("admin.title")}
              </Link>
            )}
            <button type="button" className="btn btn-ghost" onClick={action(logout)}>
              <LogOut size={16} aria-hidden /> {t("account.logout")}
            </button>
          </div>
          <MessengerCard platform="telegram" onToast={setToast} />
          <MessengerCard platform="max" onToast={setToast} />
          <NotifyCard onToast={setToast} />
          {!inMiniApp() && <InstallCard />}
        </section>}
      </main>
      <SiteFooter />
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Showcase>
  );
}
