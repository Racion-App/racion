import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Beer, Cake, Circle, Drumstick, Egg, Flower2, Ghost, Gift, Heart, Leaf, Minus, Plus, Sparkles, Sun, Users } from "lucide-react";
import { SiteFooter } from "../components/SiteFooter";
import { Showcase } from "../components/Showcase";
import { Select } from "../components/Select";
import { StoreMark } from "../components/StoreMark";
import { api } from "../lib/api";
import { track } from "../lib/analytics";
import { clearDraftLimits, readDraft } from "../lib/draft";
import { usePriceCountry, type Preferences } from "../lib/preferences";
import { storesForRegion } from "../lib/types";
import type { Meta, OccasionView, Params } from "../lib/types";
import { useT, useLang } from "../i18n";

// Событие вместо недели: гости, страна и магазин (из черновика квиза) → «Собрать стол» → чек события.
// Для событий-недель (Пост) кнопка ведёт в квиз с готовыми ограничениями.

const ICONS = { sparkles: Sparkles, users: Users, cake: Cake, sun: Sun, circle: Circle, leaf: Leaf, egg: Egg, ghost: Ghost, drumstick: Drumstick, gift: Gift, heart: Heart, flower: Flower2, beer: Beer } as const;

export function OccasionIcon({ name, size = 18 }: { name: string; size?: number }) {
  const I = ICONS[name as keyof typeof ICONS] ?? Sparkles;
  return <I size={size} aria-hidden />;
}

export function Occasion() {
  const { id = "" } = useParams<{ id: string }>();
  const nav = useNavigate();
  const { t, tn, lang } = useT();
  const prefix = lang === "ru" ? "" : "/" + lang;
  const { ready } = useLang();
  const [list, setList] = useState<OccasionView[] | null>(null);
  const [draft, setDraft] = useState<Partial<Params>>(() => readDraft());
  const priceCountry = usePriceCountry(lang);
  const [localCountry, setCountry] = useState("");
  const country = localCountry || priceCountry;
  const region = country === "RU" ? draft.region ?? "" : "";
  const [selectedStore, setStore] = useState(draft.store || "");
  // ?guests=6 — со страницы «Новогодний стол»: стол открывается на то же число гостей, что и вкладка
  const [guests, setGuests] = useState(() => Math.min(40, Math.max(0, Number(new URLSearchParams(location.search).get("guests")) || 0)));
  const query = new URLSearchParams(location.search);
  const [style, setStyle] = useState(() => ["lavish", "buffet"].includes(query.get("style") ?? "") ? query.get("style")! : "home");
  const [extraDays, setExtraDays] = useState(() => query.get("january") === "1");
  const [january, setJanuary] = useState([0, 0, 0]);
  const [alcohol, setAlcohol] = useState(false);
  const [tableWine, setTableWine] = useState(true);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sync = (event: Event) => {
      const { country, region } = (event as CustomEvent<Preferences>).detail;
      const current = readDraft();
      setDraft({ ...current, country, region });
      setCountry("");
      setStore(current.store ?? "");
      setError(null);
    };
    window.addEventListener("racion:preferences", sync);
    return () => window.removeEventListener("racion:preferences", sync);
  }, []);
  useEffect(() => {
    let active = true;
    api.occasions(lang).then(rows => { if (active) setList(rows); })
      .catch(() => { if (active) setList([]); });
    return () => { active = false; };
  }, [lang]);
  useEffect(() => {
    let active = true;
    api.meta(country).then(m => { if (active) setMeta(m); })
      .catch(() => { if (active) setMeta(null); });
    return () => { active = false; };
  }, [country, lang]);
  const occ = list?.find((o) => o.id === id);
  useEffect(() => {
    if (occ && guests === 0) setGuests(occ.guests);
  }, [occ, guests]);
  if (!ready) return null;
  if (list && !occ) return <Showcase><main className="state errpage"><div className="state__box"><h2>{t("page.404.title")}</h2><Link className="btn btn-primary" to={prefix + "/"}>{t("page.err.home")}</Link></div></main></Showcase>;

  const stores = storesForRegion(meta?.stores ?? [], country, region);
  const shop = stores.find(s => s.code === selectedStore) ?? stores[0];
  const store = shop?.code ?? "";

  const build = async () => {
    if (!occ) return;
    if (occ.kind === "week") {
      track("occasion_week", { id });
      nav(`${prefix}/?s=1&event=${id}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // анкету не проходили — считаем, что плита, духовка и микроволновка есть (как в квизе по умолчанию)
      const equipment = draft.equipment?.length ? draft.equipment : ["stove", "oven", "microwave"];
      const thrifty = id === "newyear" && new URLSearchParams(location.search).get("thrifty") === "1";
      const newYear = id === "newyear" ? { style: thrifty && style === "home" ? "cheap" : style, january: extraDays ? january : [0, 0, 0], alcohol, tableWine } : undefined;
      const plan = await api.createOccasion(id, guests, { ...draft, newYear, equipment, country, store, region } as Params, thrifty);
      track("occasion_built", { id, guests });
      nav(`${prefix}/plan/${plan.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // Ограничения из анкеты действуют и на праздничный стол — показываем, чтобы было ясно, почему нет блинов или мяса
  const limits: string[] = [
    ...(meta?.excludePresets ?? []).filter((x) => (x.kind === "tag" ? draft.excludeTags?.includes(x.id) : draft.exclude?.includes(x.id))).map((x) => x.label),
    ...(draft.excludeTags ?? []).filter((id) => !meta?.excludePresets.some((x) => x.kind === "tag" && x.id === id)).map((id) => t("tag." + id)),
    ...(meta?.allergens ?? []).filter((a) => draft.allergens?.includes(a.id)).map((a) => a.label),
  ];

  return (
    <Showcase>
      <main className="occ">
        <Link to={prefix + "/"} className="occ__back">
          <ArrowLeft size={16} aria-hidden /> {t("home")}
        </Link>
        {!occ && <div className="skeleton" style={{ height: 160 }} />}
        {occ && (
          <>
            <div className="occ__head">
              <span className="occ__icon" aria-hidden>
                <OccasionIcon name={occ.icon} size={26} />
              </span>
              <div>
                <h1 className="occ__title">{occ.title}</h1>
                <p className="occ__lead">{occ.lead}</p>
              </div>
            </div>
            {occ.kind === "menu" && (
              <>
                {id !== "newyear" && <div className="occ__courses">
                  {occ.courses.map((c) => (
                    <span key={c} className="chip chip--sm">{c}</span>
                  ))}
                </div>}
                {id === "newyear" && <>
                  <div className="occ__row">
                    <label htmlFor="feast-style">{t("feast.style.label")}</label>
                    <Select id="feast-style" value={style} onChange={setStyle}
                      aria-label={t("feast.style.label")}
                      options={["home", "lavish", "buffet"].map(key => ({ value: key, label: t("feast.style." + key) }))} />
                  </div>
                  <button type="button" className="switch" role="switch" aria-checked={tableWine} onClick={() => setTableWine(!tableWine)}>
                    <span className="switch__text">{t("feast.tableWine")}</span>
                    <span className="switch__track" aria-hidden><span className="switch__knob" /></span>
                  </button>
                  <button type="button" className="switch" role="switch" aria-checked={alcohol} onClick={() => setAlcohol(!alcohol)}>
                    <span className="switch__text">{t("feast.alcohol")}</span>
                    <span className="switch__track" aria-hidden><span className="switch__knob" /></span>
                  </button>
                  <Link to={prefix + "/collection/cocktails"} reloadDocument>{t("feast.bar.catalog")}</Link>
                  <label><input type="checkbox" checked={extraDays} onChange={(e) => setExtraDays(e.target.checked)} /> {t("feast.january.add")}</label>
                  {extraDays && <fieldset className="agesec"><legend>{t("feast.january.guests")}</legend><p>{t("feast.january.hint")}</p>
                    {january.map((n,i) => <label key={i} className="occ__row"><span>{t("feast.january.date",{n:i+1})}</span>
                      <input className="form-control" type="number" min={0} max={40} value={n || ""} placeholder="0" onChange={(e) => setJanuary(january.map((old,j) => j === i ? Math.min(40, Math.max(0, Math.trunc(Number(e.target.value)))) : old))} />
                    </label>)}</fieldset>}
                </>}
                <div className="occ__row">
                  <span className="occ__label">{t("occ.guests")}</span>
                  <div className="counter occ__counter">
                    <button type="button" className="counter__btn" onClick={() => setGuests(Math.max(1, guests - 1))} aria-label="−">
                      <Minus size={16} aria-hidden />
                    </button>
                    <output className="num">{guests}</output>
                    <button type="button" className="counter__btn" onClick={() => setGuests(Math.min(40, guests + 1))} aria-label="+">
                      <Plus size={16} aria-hidden />
                    </button>
                  </div>
                </div>
                <div className="occ__row">
                  <span className="occ__label">{t("quiz.country")}</span>
                  <Select value={country} onChange={setCountry} searchable options={(meta?.countries ?? []).map((c) => ({ value: c.code, label: `${c.label} · ${c.symbol}` }))} />
                </div>
                <div className="occ__row">
                  <span className="occ__label">{t("quiz.store")}</span>
                  <Select value={store} onChange={setStore} options={stores.map((s) => ({ value: s.code, label: s.name }))} />
                  {shop && <span className="occ__mark"><StoreMark code={store} name={shop.name} /></span>}
                </div>
                {limits.length > 0 && (
                  <div className="occ__limits" role="status">
                    <AlertTriangle size={16} aria-hidden />
                    <span>
                      {t("occ.limits", { list: limits.join(", ") })} {t("occ.limits.why")}
                    </span>
                    <span className="occ__limits-actions">
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => { setDraft(clearDraftLimits()); track("occasion_limits_clear", { id }); }}>{t("occ.limits.clear")}</button>
                      <Link className="btn btn-link btn-sm" to={prefix + "/?s=4"}>{t("occ.limits.edit")}</Link>
                    </span>
                  </div>
                )}
                <p className="quiz__hint">{t("occ.hint")}</p>
              </>
            )}
            {error && <p className="error-inline">{error}</p>}
            <button type="button" className="btn btn-primary btn-lg occ__go" onClick={build} disabled={busy || (occ.kind === "menu" && !store)}>
              {occ.kind === "week" ? t("occ.build.week") : `${t("occ.build")} ${t("occ.for", { n: guests, guests: tn("guests", guests) })}`}
            </button>
          </>
        )}
      </main>
      <SiteFooter />
    </Showcase>
  );
}
