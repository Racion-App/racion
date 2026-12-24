import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import { useT } from "../i18n";

export type SelectOption = { value: string; label: string; sub?: string; disabled?: boolean };

type Props = {
  anchor: RefObject<HTMLElement | null>;
  id: string;
  label?: string;
  options: SelectOption[];
  selected?: string;
  active: number;
  activate: (i: number) => void;
  pick: (option: SelectOption) => void;
  close: () => void;
  children?: ReactNode;
};

// Модальный dialog блокирует клики и фокус за его пределами. Панель должна жить внутри него.
export function SelectMenu({ anchor, id, label, options, selected, active, activate, pick, close, children }: Props) {
  const { t } = useT();
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [upward, setUpward] = useState(false);
  const [visible, show] = useState(false);
  const host = anchor.current?.closest<HTMLDialogElement>("dialog[open]") ?? document.body;

  useLayoutEffect(() => {
    const el = anchor.current;
    const menu = panel.current;
    if (!el || !menu) return;
    const viewport = window.visualViewport;
    const place = () => {
      // Paired fields can share the full row width for long, searchable options.
      const r = (el.closest("[data-select-bounds]") ?? el).getBoundingClientRect();
      // У .bsheet есть transform, поэтому fixed внутри него отсчитывается от края листа.
      const sheet = host.classList.contains("bsheet") ? host.getBoundingClientRect() : null;
      const x = sheet?.left ?? 0;
      const y = sheet?.top ?? 0;
      const vw = Math.min(document.documentElement.clientWidth, document.documentElement.getBoundingClientRect().right);
      const left = Math.max(x, viewport?.offsetLeft ?? 0) + 8;
      const right = Math.min(sheet?.right ?? vw, (viewport?.offsetLeft ?? 0) + (viewport?.width ?? vw)) - 8;
      const top = Math.max(y, viewport?.offsetTop ?? 0) + 8;
      const bottom = Math.min(sheet?.bottom ?? innerHeight, (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight)) - 8;
      const minWidth = el.closest(".apple-select--compact") ? 104 : 190;
      const width = Math.min(Math.max(r.width, minWidth), right - left);
      const align = r.left + r.width / 2 > (left + right) / 2 ? r.right - width : r.left;
      const above = r.top - top - 6;
      const below = bottom - r.bottom - 6;
      const up = below < 280 && above > below;
      setUpward(up);
      Object.assign(menu.style, {
        left: Math.max(left, Math.min(align, right - width)) - x + "px",
        width: width + "px",
        top: up ? "auto" : r.bottom - y + 6 + "px",
        bottom: up ? (sheet?.bottom ?? innerHeight) - r.top + 6 + "px" : "auto",
        maxHeight: Math.min(370, Math.max(0, up ? above : below)) + "px",
      });
    };
    const move = (e: Event) => { if (e.target !== list.current) place(); };
    place();
    const frame = requestAnimationFrame(() => show(true));
    window.addEventListener("resize", place);
    window.addEventListener("scroll", move, true);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", move, true);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
    };
  }, [anchor, host]);

  useLayoutEffect(() => {
    const outside = (e: Event) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [anchor, close]);

  useLayoutEffect(() => {
    const ul = list.current;
    const item = ul?.children[active];
    if (!ul || !item) return;
    const rect = item.getBoundingClientRect();
    const bounds = ul.getBoundingClientRect();
    if (rect.top < bounds.top) ul.scrollTop += rect.top - bounds.top - 6;
    else if (rect.bottom > bounds.bottom) ul.scrollTop += rect.bottom - bounds.bottom + 6;
  }, [active, options]);

  return createPortal(
    <div ref={panel} className={"apple-select__panel" + (visible ? " is-visible" : "") + (upward ? " is-up" : "")}>
      {children}
      <ul className="apple-select__list" role="listbox" id={id} ref={list} aria-label={label}
        onMouseDown={e => e.preventDefault()}>
        {!options.length && <li className="apple-select__empty">{t("select.empty")}</li>}
        {options.map((o, i) => <li key={o.value} id={id + "-" + i} role="option"
          aria-selected={o.value === selected} aria-disabled={o.disabled || undefined}
          className={"apple-select__option" + (i === active ? " is-active" : "") + (o.value === selected ? " is-selected" : "") + (o.disabled ? " is-disabled" : "")}
          onMouseMove={() => activate(i)} onClick={() => { if (!o.disabled) pick(o); }}>
          <span className="apple-select__label">{o.label}{o.sub && <small>{o.sub}</small>}</span>
          {o.value === selected && <Check size={16} aria-hidden />}
        </li>)}
      </ul>
    </div>, host
  );
}
