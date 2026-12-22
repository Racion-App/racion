import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Blocks, BookOpen, CalendarDays, Heart, LayoutGrid, ReceiptText, Sparkles, UserRound } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useT } from "../i18n";
import { LangButton } from "./LangDialog";
import { ThemeButton } from "./TopBar";
import { ServiceButton } from "./ServiceMenu";

export function ShowcaseHeader({ planner = false }: { planner?: boolean }) {
  const { t, lang } = useT();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const prefix = lang === "ru" ? "" : `/${lang}`;
  const home = prefix || "/";
  const account = /\/(me|login)\/?$/.test(pathname);
  const service = /\/(taste|potluck|table|event|fitness)(\/|$)/.test(pathname);
  return <header className="topbar sc-head">
    <Link to={home} className="topbar__brand" aria-label={t("brand.home")}>
      <ReceiptText size={22} strokeWidth={2.2} aria-hidden />{t("brand")}
    </Link>
    <nav className="sc-tabs" aria-label={t("foot.nav")}>
      <a href={prefix + "/recipes"}><BookOpen aria-hidden />{t("nav.recipes")}</a>
      <a href={prefix + "/collections"}><LayoutGrid aria-hidden />{t("coll.public.title")}</a>
      <Link to={home} aria-current={planner ? "page" : undefined}><CalendarDays aria-hidden />{t(lang === "ja" ? "week.menu" : "studio.week")}</Link>
      {planner ? <ServiceButton /> : <a href={prefix + "/features"} aria-current={service ? "location" : undefined}><Blocks aria-hidden />{t("nav.services")}</a>}
      <Link to={prefix + "/me"} aria-current={account ? "location" : undefined}><UserRound aria-hidden />{t("account.profile")}</Link>
    </nav>
    <div className="topbar__right">
      {lang === "ru" && <a className="sc-ask" href="/assistant" aria-label="Спросить ИИ"><Sparkles size={18} aria-hidden /><span>Спросить ИИ</span></a>}
      <Link to={prefix + "/me?tab=recipes#favorites"} className="theme-btn sc-heart" aria-label={t("studio.fav")} title={t("studio.fav")}><Heart size={20} aria-hidden /></Link>
      <LangButton />
      <ThemeButton />
      <Link to={prefix + "/me"} className={"theme-btn sc-user" + (user ? " is-user" : "")} aria-label={t("account.profile")} title={t("account.profile")}><UserRound size={18} aria-hidden /></Link>
    </div>
  </header>;
}

// The planner shares the header but keeps its own form and action bar.
export function Showcase({ className, children }: { className?: string; children: ReactNode }) {
  return <div className="showcase">
    <div className={className ? "shell " + className : "shell"}>
      <ShowcaseHeader />
      {children}
    </div>
  </div>;
}
