import { useState } from "react";
import { Link } from "react-router-dom";
import { Blocks, BookOpen, ChevronRight, Dumbbell, Globe, Heart, Sparkles, Users, type LucideIcon } from "lucide-react";
import { useT } from "../i18n";
import { track } from "../lib/analytics";
import { Sheet } from "./Sheet";
import services from "./home-services.json";

const icons: Record<string, LucideIcon> = { taste: Heart, fitness: Dumbbell, assistant: Sparkles, kitchen: BookOpen, "recipes/cuisine": Globe, "potluck/new": Users };

export function ServiceMenu({ inSheet = false }: { inSheet?: boolean }) {
  const { t, lang } = useT();
  const prefix = lang === "ru" ? "" : `/${lang}`;
  const title = lang === "ru" ? "Сервисы Рациона" : t("nav.services");
  return (
    <nav className="quiz-discover" aria-label={title} id={inSheet ? undefined : "services"}>
      <h2>{title}</h2>
      <div className="quiz-discover__links">
        {services.map(({ route, title, hint, ruTitle, ruHint }) => {
          if (!title && lang !== "ru") return null;
          const Icon = icons[route];
          const href = `${prefix}/${route}`;
          const onClick = () => track("service_open", { service: route, placement: inSheet ? "header" : "quiz" });
          const content = <>
            <span className="service-icon"><Icon size={23} fill={route === "taste" ? "currentColor" : "none"} aria-hidden /></span>
            <b>{title ? t(title) : ruTitle}</b>
            <small>{lang === "ru" ? ruHint : hint && t(hint)}</small>
            <ChevronRight className="service-arrow" size={18} aria-hidden />
          </>;
          return route === "taste"
            ? <Link key={route} to={href} data-service={route} onClick={onClick}>{content}</Link>
            : <a key={route} href={href} data-service={route} onClick={onClick}>{content}</a>;
        })}
      </div>
    </nav>
  );
}

export function ServiceButton() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="sc-services" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { setOpen(true); track("services_view", { placement: "header" }); }}>
        <Blocks aria-hidden />{t("nav.services")}
      </button>
      {open && <Sheet open onClose={() => setOpen(false)} title={t("nav.services")} closeLabel={t("close")}>
        <ServiceMenu inSheet />
      </Sheet>}
    </>
  );
}
