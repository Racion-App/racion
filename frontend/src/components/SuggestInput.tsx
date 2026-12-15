import { useId, useRef, useState } from "react";
import { SelectMenu, type SelectOption } from "./SelectMenu";

type Props = {
  label: string;
  placeholder: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  multiple?: boolean;
  commit?: (value: string) => void;
};

// У тегов и привязок к продуктам разрешён свободный ввод, в том числе новых значений.
export function SuggestInput({ label, placeholder, options, value, onChange, commit, multiple }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const parts = multiple ? value.split(",") : [value];
  const query = parts.pop()!.trim().toLowerCase();
  const taken = new Set(parts.map(s => s.trim()).filter(Boolean));
  const shown = open ? options.filter(o => !taken.has(o.value) && (o.label + " " + o.value).toLowerCase().includes(query)) : [];
  const expanded = open && shown.length > 0;
  const pick = (o: SelectOption) => {
    (commit ?? onChange)(multiple ? [...taken, o.value].join(", ") : o.value);
    setOpen(false);
    setActive(-1);
  };

  return <>
    <input className="form-control" ref={input} placeholder={placeholder} autoComplete="off" value={value}
      role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={expanded}
      aria-controls={expanded ? id : undefined} aria-activedescendant={expanded && shown[active] ? id + "-" + active : undefined}
      onFocus={() => { setOpen(true); setActive(-1); }}
      onClick={() => setOpen(true)}
      onChange={e => { onChange(e.target.value); setOpen(true); setActive(-1); }}
      onBlur={() => { setOpen(false); if (value) commit?.(value); }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape" && expanded) {
          e.preventDefault(); e.stopPropagation(); setOpen(false);
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          setOpen(true);
          setActive(e.key === "ArrowDown" ? Math.min(active + 1, shown.length - 1) : Math.max(0, active - 1));
        } else if (e.key === "Enter" && expanded && shown[active]) {
          e.preventDefault(); pick(shown[active]);
        } else if (commit && (e.key === "Enter" || e.key === ",")) {
          e.preventDefault(); commit(value); setActive(-1); setOpen(false);
        }
      }}/>
    {expanded && <SelectMenu anchor={input} id={id} options={shown} label={label} active={active}
      activate={setActive} pick={pick} close={() => setOpen(false)}/>}
  </>;
}
