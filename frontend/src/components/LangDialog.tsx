import { locales, localeMeta, useT } from "../i18n";
import { currencySymbol, usePriceCountry } from "../lib/preferences";

// Разметку диалога создаёт /preferences.js. Go-страницы используют тот же диалог.
export function LangButton({ footer }: { footer?: boolean } = {}) {
  const { t, lang } = useT();
  const country = usePriceCountry(lang);
  const title = t("preferences.title");
  const name = localeMeta(lang)?.name ?? lang;
  const symbol = currencySymbol(country);
  const config = {
    lang, country, name, title, language: t("lang"), prices: t("catalog.prices"), region: t("quiz.region"),
    all: t("quiz.region.all"), hint: t("country.hint"), hintJP: t("quiz.q1.hint.JP"),
    save: t("save"), back: t("back"), close: t("close"),
    search: t("select.search"), empty: t("select.empty"), error: t("api.offline"), retry: t("offline.retry"),
    languages: locales().map(l => ({ code: l.code, label: l.name, note: l.english, flag: l.flag })),
  };
  return (
    <button type="button" className={footer ? "sitefoot__lang" : "theme-btn pref-trigger"}
      data-preferences="" data-pref-config={JSON.stringify(config)} aria-haspopup="dialog"
      aria-label={`${title} · ${name} · ${t("country." + country)} · ${symbol}`} title={title}>
      {footer ? title : <>
        <span className={`fi fi-${country.toLowerCase()}`} aria-hidden />
        <span>{lang}</span><span className="pref-trigger__cur">{symbol}</span>
      </>}
    </button>
  );
}
