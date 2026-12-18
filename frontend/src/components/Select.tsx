import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Search } from "lucide-react";
import { useT } from "../i18n";
import { SelectMenu, type SelectOption } from "./SelectMenu";

export type { SelectOption };

type Props = {
  id?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  "aria-label"?: string;
  searchable?: boolean;
  className?: string;
};

export function Select({ id, value, options, onChange, placeholder, searchable, className, "aria-label": label }: Props) {
  const { t } = useT();
  const listId = useId() + "-list";
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const withSearch = searchable ?? options.length >= 8;
  const selected = options.find(o => o.value === value);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    // В начале списка — сам город, затем совпадения по области или части названия.
    const first: SelectOption[] = [];
    const others: SelectOption[] = [];
    for (const o of options) {
      const name = o.label.toLowerCase();
      if (name.startsWith(s)) first.push(o);
      else if ((name + " " + (o.sub ?? "").toLowerCase()).includes(s)) others.push(o);
    }
    return first.concat(others);
  }, [q, options]);
  const activeId = open && shown[active] ? listId + "-" + active : undefined;

  const show = (text = "") => {
    setQ(text);
    setActive(text ? 0 : Math.max(0, options.findIndex(o => o.value === value)));
    setOpen(true);
  };
  const hide = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  const pick = (o: SelectOption) => {
    if (o.disabled) return;
    onChange(o.value);
    hide();
  };
  useLayoutEffect(() => {
    if (open) search.current?.focus({ preventScroll: true });
  }, [open]);

  const onKey = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      } else if (withSearch && e.key.length === 1) {
        e.preventDefault();
        show(e.key);
      }
      return;
    }
    if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
      hide();
      return;
    }
    if (e.key === "Enter" || (!withSearch && e.key === " ")) {
      e.preventDefault();
      if (shown[active]) pick(shown[active]);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || (!withSearch && ["Home", "End"].includes(e.key))) {
      e.preventDefault();
      const direction = e.key === "ArrowDown" || e.key === "Home" ? 1 : -1;
      const start = e.key === "Home" ? 0 : e.key === "End" ? shown.length - 1 : active + direction;
      for (let i = start; i >= 0 && i < shown.length; i += direction) {
        if (!shown[i].disabled) { setActive(i); break; }
      }
    }
  };

  return (
    <span className={"apple-select" + (className ? " " + className : "")} onKeyDown={onKey}>
      <button ref={trigger} id={id} type="button" className="apple-select__trigger"
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        aria-controls={open ? listId : undefined} aria-activedescendant={withSearch ? undefined : activeId}
        onClick={() => open ? hide() : show()}>
        <span className={"apple-select__display" + (selected ? "" : " is-placeholder")}>{selected?.label ?? placeholder ?? ""}</span>
        <ChevronDown size={16} className="apple-select__chev" aria-hidden />
      </button>
      {open && <SelectMenu anchor={trigger} id={listId} options={shown} label={label}
        selected={value} active={active} activate={setActive} pick={pick} close={() => setOpen(false)}>
        {withSearch && <div className="apple-select__search">
          <Search size={14} aria-hidden />
          <input ref={search} className="apple-select__search-input" value={q}
            placeholder={t("select.search")} aria-label={t("select.search")} role="combobox" aria-expanded
            aria-controls={listId} aria-activedescendant={activeId} autoComplete="off"
            onChange={e => { setQ(e.target.value); setActive(0); }}/>
        </div>}
      </SelectMenu>}
    </span>
  );
}
