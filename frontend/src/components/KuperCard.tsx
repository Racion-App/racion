import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, X } from "lucide-react";
import { track } from "../lib/analytics";
import { kuperLinkErid } from "../lib/api";
import { readJSON, writeJSON } from "../lib/storage";
import type { Offer } from "../lib/types";
import "../styles/kuper.scss";

// Один утверждаемый макет для списка и корзины. Из кабинета партнёра
// подставляются только ссылка и идентификатор этого объявления.
export const kuperDraft: Offer = {
  id: "kuper-b2c", country: "RU", place: "cart", affiliate: true, active: false,
  title: "Продукты привезёт Купер",
  body: "Магнит, АШАН, METRO, Лента Онлайн и ВкусВилл. Выбор зависит от адреса.",
  image: "/partners/kuper-groceries.png", cta: "Выбрать магазин",
  promo: "", regions: [], match: [], priority: 1, startsAt: null, endsAt: null, url: "", erid: "",
};

type Placement = "list" | "cart" | "preview";
const hideKey = "racion.kuper.hiddenUntil";

function isReady(offer: Offer) {
  if (!offer.active || !offer.affiliate || offer.country !== "RU" || offer.place !== "cart" ||
      offer.id !== kuperDraft.id || !offer.erid) return false;
  return kuperLinkErid(offer.url) === offer.erid;
}

function rendered(el: HTMLElement | null | undefined) {
  if (!el?.offsetWidth || !el.offsetHeight) return false;
  const style = getComputedStyle(el);
  return style.visibility === "visible" && style.opacity !== "0";
}

function contentParts(card: HTMLElement) {
  const action = card.querySelector("a");
  return [action, action?.querySelector("img"), action?.querySelector("strong"), action?.querySelector("b")];
}

export function KuperCard({ offer, placement }: { offer: Offer; placement: Placement }) {
  const preview = placement === "preview";
  const [hidden, setHidden] = useState(() => !preview && readJSON(hideKey, 0) > Date.now());
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(false);
  const visible = preview || (!hidden && isReady(offer));
  const id = offer.id;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !visible || preview) return;
    // Ссылка может исчезнуть уже после загрузки. Убираем и обрамление,
    // но не запоминаем это как отказ пользователя от рекламы на сутки.
    const parts = contentParts(el);
    const check = () => {
      if (rendered(el) && !parts.every(rendered)) setHidden(true);
    };
    check();
    if (!("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(check);
    // Закрытый диалог корзины до showModal() не имеет размеров.
    observer.observe(el);
    parts.forEach(part => { if (part) observer.observe(part); });
    return () => observer.disconnect();
  }, [visible, preview]);
  useEffect(() => {
    if (preview || hidden) return;
    // У списка и открытой поверх него корзины одна настройка показа.
    const hide = () => setHidden(true);
    window.addEventListener(hideKey, hide);
    return () => window.removeEventListener(hideKey, hide);
  }, [hidden, preview]);
  useEffect(() => {
    const el = ref.current;
    if (!el || !visible || !loaded || preview || shown.current || !("IntersectionObserver" in window)) return;
    let timer: number | undefined;
    let inView = false;
    // Учитываем только видимую половину объявления в течение одной секунды.
    const check = () => {
      window.clearTimeout(timer);
      if (!inView || shown.current || document.hidden) return;
      timer = window.setTimeout(() => {
        const dialog = document.querySelector("dialog[open]");
        if (document.hidden || (dialog && !el.closest("dialog[open]")) || !rendered(el)) return;
        if (!contentParts(el).every(rendered)) {
          setHidden(true);
          return;
        }
        shown.current = true;
        observer.disconnect();
        track("offer_view", { id, placement });
      }, 1000);
    };
    const bottom = placement === "list" ? document.querySelector(".wk-jump")?.clientHeight ?? 0 : 0;
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.5;
      check();
    }, { threshold: 0.5, rootMargin: `0px 0px -${bottom}px` });
    observer.observe(el);
    document.addEventListener("visibilitychange", check);
    document.addEventListener("close", check, true);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      document.removeEventListener("close", check, true);
    };
  }, [visible, loaded, id, placement, preview]);

  if (!visible) return null;
  return (
    <section ref={ref} className="kuper" aria-label="Реклама Купера" lang="ru">
      <div className="kuper__top">
        <span>Реклама · ООО «Инстамарт Сервис» · 12+</span>
        {!preview && <button type="button" className="kuper__hide" aria-label="Скрыть рекламу на сутки" onClick={() => {
          writeJSON(hideKey, Date.now() + 86400000);
          window.dispatchEvent(new Event(hideKey));
          track("offer_hide", { id, placement });
        }}><X size={15} aria-hidden /></button>}
      </div>
      <a className="kuper__action" href={preview ? undefined : offer.url} target="_blank"
        rel="sponsored nofollow noopener" referrerPolicy="origin" aria-disabled={preview || undefined}
        onClick={() => !preview && track("offer_click", { id, placement })}>
        <img src={kuperDraft.image} alt="Купер. Доставка и сборка — супер!" width="600" height="600"
          onLoad={() => setLoaded(true)} onError={() => setHidden(true)} />
        <div className="kuper__copy">
          <strong>{kuperDraft.title}</strong>
          <span>{kuperDraft.body}</span>
          <b>{kuperDraft.cta}<ArrowUpRight size={16} aria-hidden /></b>
        </div>
      </a>
      <details className="kuper__more" onToggle={e => {
        if (!preview && e.currentTarget.open) track("offer_details", { id, placement });
      }}>
        <summary>Откуда ещё привезут<ChevronDown size={14} aria-hidden /></summary>
        <div>
          <p><b>Готовая еда</b>Вкусно — и точка, ROSTIC’S, Шоколадница</p>
          <p><b>Для питомцев</b>Четыре Лапы, Бетховен</p>
          <p><b>Для дома и ухода</b>Улыбка радуги</p>
          <p>Другие магазины, аптеки и рестораны можно посмотреть на сайте Купера после ввода адреса.</p>
        </div>
      </details>
      {offer.erid && <span className="kuper__id">erid: {offer.erid}</span>}
    </section>
  );
}
