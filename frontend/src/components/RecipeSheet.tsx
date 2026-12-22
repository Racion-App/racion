import { useEffect, useState } from "react";
import { ArrowLeftRight, ChefHat, Clock, Flame, Undo2, Users } from "lucide-react";
import { CookMode } from "./CookMode";
import { CollectionButton } from "./CollectionPicker";
import { Sheet } from "./Sheet";
import { PartnerRow } from "./PartnerRow";
import { SocialBar } from "./SocialBar";
import { api } from "../lib/api";
import type { Recipe, SubOption, SubRow } from "../lib/types";
import { recipeQty } from "../lib/format";
import { intlLocale, useT } from "../i18n";
import { portionHint } from "../i18n/portionHint";
import { IngredientPic } from "./IngredientPic";

function recipeSource(source?: string) {
  if (!source) return;
  try {
    const url = new URL(source);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url;
  } catch {
    // У старого рецепта может остаться неполная ссылка.
  }
}

export function RecipeSheet({ recipeId, portions, country, ingredientId, onClose }: { recipeId: string | null; portions: number; country?: string; ingredientId?: string; onClose: () => void }) {
  const { t, tn, lang } = useT();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cooking, setCooking] = useState(false);
  // замены продуктов: варианты с сервера, выбранные — в состоянии (без сохранения)
  const [subs, setSubs] = useState<SubRow[]>([]);
  const [openSub, setOpenSub] = useState<string | null>(null);
  const [swapped, setSwapped] = useState<Record<string, SubOption>>({});
  useEffect(() => {
    if (!recipeId) return;
    let alive = true;
    setSubs([]);
    setSwapped({});
    setOpenSub(null);
    api.recipeSubs(recipeId, country).then((rows) => alive && setSubs(rows)).catch(() => {});
    return () => { alive = false; };
  }, [recipeId, lang, country]);
  const subsFor = (id: string) => subs.find((r) => r.ingredientId === id)?.options ?? [];
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2000);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    setRecipe(null);
    setError(null);
    setCooking(false);
    if (!recipeId) return;
    let alive = true;
    api
      .recipe(recipeId, country)
      .then((r) => alive && setRecipe(r))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [recipeId, lang, country]);

  const isKid = recipe?.tags?.includes("kidmenu");
  const source = recipeSource(recipe?.source);
  const channel = recipe?.sourceChannel?.trim();
  const p = Number.isFinite(portions) && portions > 0 ? portions : 1;
  const hint = recipe && portionHint(lang, p, recipe.steps);
  const changes = Object.values(swapped);
  const kcal = (recipe?.kcal ?? 0) + changes.reduce((sum, option) => sum + option.kcalDelta, 0);

  return (
    <Sheet open={recipeId !== null} onClose={onClose} title={recipe?.title ?? t("recipe")} closeLabel={t("close")}>
      {error && <p className="error-inline">{error}</p>}
      {!recipe && !error && (
        <div style={{ display: "grid", gap: 10, paddingTop: 12 }} aria-busy="true" aria-label={t("recipe.loading")}>
          <div className="skeleton" style={{ height: 26, width: "70%" }} />
          <div className="skeleton" style={{ height: 14, width: "45%" }} />
          <div className="skeleton" style={{ height: 120 }} />
        </div>
      )}
      {recipe && (
        <>
          {recipe.image && <img className="bsheet__img" src={recipe.image} alt="" width={768} height={512} loading="lazy" />}
          <h2>
            {recipe.title}
            {recipe.own && !channel && <span className="dish__own">{t("own.badge")}</span>}
          </h2>
          <div className="bsheet__meta">
            <span>
              <Clock size={14} aria-hidden /> {recipe.timeMin} {t("min")}
            </span>
            {p !== 1 && <span><span className="num">{Math.round(kcal)}</span> {t("recipe.perPortion")}</span>}
            <span>
              <Users size={14} aria-hidden /> {isKid && p === 1 ? t("recipe.kidPortion") : t("recipe.for", { n: p.toLocaleString(intlLocale(lang)), portions: tn("portions", Number.isInteger(p) ? p : 2) })}
            </span>
            <span className="num">
              <Flame size={14} aria-hidden /> {p !== 1 && <>{t("fit.total")} · </>}
              {changes.length ? `${Math.round(kcal * p)} ${t("kcal")}` : t("totals.macros", {
                kcal: Math.round(kcal * p), p: Math.round(recipe.protein * p), f: Math.round(recipe.fat * p), c: Math.round(recipe.carb * p),
              })}
            </span>
          </div>
          {recipe.author && !channel && <p className="social__by">{t("recipe.by", { nick: recipe.author })}</p>}
          {source && (
            <p className="social__by">
              <a className="social__src" href={source.href} target="_blank"
                rel={channel ? "noopener noreferrer" : "noopener noreferrer nofollow ugc"}
                style={{ overflowWrap: "anywhere", textDecoration: "underline", color: "var(--sc-accent, light-dark(#0665dc, #83b9ff))" }}>
                {channel ? t("recipe.adaptedFrom", { channel }) : t("recipe.source", { host: source.host.replace(/^www\./, "") })}
              </a>
            </p>
          )}
          {recipe.description && <p className="bsheet__lead">{recipe.description}</p>}
          <SocialBar recipeId={recipe.id} initial={recipe.stats} onToast={setToast} extra={<CollectionButton recipeId={recipe.id} onToast={setToast} />} />
          {recipe.steps.length > 0 && (
            <button type="button" className="btn btn-primary cook-btn" onClick={() => setCooking(true)}>
              <ChefHat size={18} aria-hidden /> {t("cook.open")}
            </button>
          )}
          {cooking && (
            <CookMode fromPlan portions={p} onClose={() => setCooking(false)} recipe={changes.length ? {
              ...recipe,
              ingredients: recipe.ingredients.map(i => {
                const sw = swapped[i.ingredientId];
                return sw ? { ...i, name: sw.name, amount: sw.amount, unit: sw.unit, image: undefined } : i;
              }),
            } : recipe} />
          )}
          {toast && (
            <div className="toast toast--sheet" role="status">
              {toast}
            </div>
          )}
          <h3>{t("recipe.products")}</h3>
          <div>
            {recipe.ingredients.map((i, index) => {
              const sw = swapped[i.ingredientId];
              const opts = subsFor(i.ingredientId);
              return (
                <div key={`${i.ingredientId}-${index}`} className={"ing" + (i.pantry ? " ing--pantry" : "") + (sw ? " ing--swapped" : "") + (ingredientId === i.ingredientId && !sw ? " ing--from-list" : "")}>
                  <span>
                    {sw ? sw.name : i.name}
                    <IngredientPic src={sw ? undefined : i.image} />
                    {opts.length > 0 && !sw && (
                      <button type="button" className="ings__swap" onClick={() => setOpenSub(openSub === i.ingredientId ? null : i.ingredientId)} aria-expanded={openSub === i.ingredientId} aria-label={t("subs.button")} title={t("subs.button")}>
                        <ArrowLeftRight size={13} aria-hidden />
                      </button>
                    )}
                    {sw && (
                      <button type="button" className="subs__back" onClick={() => setSwapped(({ [i.ingredientId]: _x, ...rest }) => rest)} aria-label={t("subs.back")}>
                        <Undo2 size={13} aria-hidden /> {t("subs.back")}
                      </button>
                    )}
                  </span>
                  <span className="num">{recipeQty((sw ? sw.amount : i.amount) * p, sw ? sw.unit : i.unit, lang)}</span>
                  {openSub === i.ingredientId && (
                    <div className="subs__pop" role="menu">
                      <div className="subs__title">{t("subs.title")}</div>
                      {opts.map((o) => (
                        <button key={o.id} type="button" role="menuitem" className="subs__opt" onClick={() => { setSwapped({ ...swapped, [i.ingredientId]: o }); setOpenSub(null); }}>
                          <b>{o.name}</b>
                          <span className="num">{recipeQty(o.amount * p, o.unit, lang)}</span>
                          {o.note && <small>{o.note}</small>}
                          {(o.kcalDelta !== 0 || o.costDelta !== 0) && (
                            <small className="subs__delta">
                              {o.kcalDelta !== 0 ? `${o.kcalDelta > 0 ? "+" : "−"}${Math.abs(o.kcalDelta * p).toLocaleString(intlLocale(lang))} ${t("kcal")}` : ""}
                              {o.kcalDelta !== 0 && o.costDelta !== 0 ? " · " : ""}
                              {o.costDelta !== 0 ? `${o.costDelta > 0 ? "+" : "−"}${Math.abs(o.costDelta * p).toLocaleString(intlLocale(lang), { maximumFractionDigits: 2 })}${o.symbol ? ` ${o.symbol}` : ""}` : ""}
                            </small>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <h3>{t("recipe.steps")}</h3>
          {hint && <p className="bsheet__lead">{hint}</p>}
          <ol>
            {recipe.steps.map((s, n) => (
              <li key={n}>{s}</li>
            ))}
          </ol>
          <PartnerRow equipment={recipe.equipment} country={country} onToast={setToast} />
        </>
      )}
    </Sheet>
  );
}
