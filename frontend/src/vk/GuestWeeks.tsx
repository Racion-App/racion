import { CalendarDays, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { Showcase } from "../components/Showcase";
import { SiteFooter } from "../components/SiteFooter";
import { useT } from "../i18n";
import { weekRange } from "../lib/format";
import { recentWeeks } from "../lib/weeks";

export function GuestWeeks() {
  const { t, lang } = useT();
  const prefix = lang === "ru" ? "" : "/" + lang;
  const [last, ...older] = recentWeeks();
  return <Showcase className="shell--wide sc-member-shell">
    <main className="account sc-member">
      <header className="sc-m-head">
        <div><h1>{t("account.plans.aria")}</h1><p>{t("account.profile")} · VK</p></div>
      </header>
      <section className="sc-m-hero">
        <div>
          {last && <p>{weekRange(last.startDate, lang)}</p>}
          <h2>{last?.store || t("sc.member.week")}</h2>
          <Link className="sc-m-primary" to={prefix + (last ? "/plan/" + last.id : "/")}>
            {t(last ? "sc.member.open" : "page.foot.plan")}
          </Link>
        </div>
        <div className="sc-m-images" aria-hidden><CalendarDays size={70} /></div>
      </section>
      <section className="account__section">
        {older.map(p => <div className="planrow" key={p.id}>
          <Link to={prefix + "/plan/" + p.id} className="planrow__main">
            <span className="planrow__title">{t("plan.title", { range: weekRange(p.startDate, lang) })}</span>
            <span className="planrow__meta">{p.store} {t("account.plan.bought", { n: p.checked, total: p.items })}</span>
          </Link>
        </div>)}
        {last && <Link className="btn btn-soft" to={prefix + "/"}>{t("account.plans.new")}</Link>}
        <a className="btn btn-soft" href={prefix + "/me"} target="_blank" rel="noopener noreferrer">
          {t("sc.member.account")} · racion.app <ExternalLink size={16} aria-hidden />
        </a>
      </section>
    </main>
    <SiteFooter />
  </Showcase>;
}
