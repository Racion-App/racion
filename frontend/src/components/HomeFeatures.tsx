import { ChevronRight } from "lucide-react";
import { money } from "../lib/format";
import type { Country } from "../lib/types";
import { useT } from "../i18n";
import holidayLinks from "./holiday-links.json";
import menus from "./home-menus.json";
import { de, it, ja } from "../../home-seo.json";
import { track } from "../lib/analytics";

// HomeFeatures — «Что умеет Рацион» под первым вопросом квиза: несколько строк чека с ценой «0»
// и ссылка на страницу возможностей. Квиз остаётся главным, блок — для тех, кто сначала читает.
// Тот же список лежит в HTML главной для роботов (scripts/home-pages.mjs).
const HOME_FEATURES = [2, 3, 4, 5, 7, 11];
const topicPages = { de, it, ja };

export function HomeFeatures({ country }: { country?: Country }) {
  const { t, lang } = useT();
  const zero = country ? money(0, country, lang) : "0";
  const prefix = lang === "ru" ? "" : `/${lang}`;
  const topics = lang === "de" || lang === "it" || lang === "ja"
    ? topicPages[lang].links.filter(link => link.href.startsWith(`${prefix}/collection/`))
    : [];
  return (
    <>
      {lang === "ru" && <nav className="home-menus" aria-labelledby="home-menus-title">
        <h2 id="home-menus-title">{menus.title}</h2>
        <p>{menus.intro}</p>
        <div>
          {menus.items.map(({ href, image, label, hint }) => (
            <a key={href} href={href} onClick={() => track("home_menu_open", { href })}>
              <img src={`/images/recipes/${image}.webp`} width={72} height={72} alt="" loading="lazy" />
              <span><b>{label}</b><small>{hint}</small></span>
              <ChevronRight size={18} aria-hidden />
            </a>
          ))}
        </div>
      </nav>}
      {lang === "ru" && <nav className="jarnav" aria-label="К праздничному столу">
        {holidayLinks.map(({ href, label }) => <a className="chip" key={href} href={href}>{label}</a>)}
      </nav>}
      {topics.length > 0 && <nav className="jarnav" aria-label={t("coll.public.title")}>
        {topics.map(({ href, text }) =>
          <a className="chip" key={href} href={href}>{text}</a>)}
      </nav>}
      <section className="feat feat--home" aria-labelledby="feat-home">
        <h2 className="feat__rtitle" id="feat-home">{t("features.title")}</h2>
        <p className="feat__sub">{t("features.home")}</p>
        <ol className="feat__rows">
          {HOME_FEATURES.map((n) => (
            <li key={n} className="feat__row">
              <div className="feat__item"><h3>{t(`features.${n}.t`)}</h3></div>
              <span className="feat__price num">{zero}</span>
            </li>
          ))}
        </ol>
        <a className="feat__more" href={`${prefix}/features`}>
          {t("features.all")} <ChevronRight size={16} aria-hidden />
        </a>
      </section>
    </>
  );
}
