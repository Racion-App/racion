import { useState } from "react";
import { Check, ChevronRight, ShoppingBasket } from "lucide-react";
import { useT } from "../i18n";
import { approx, dateShort, recipeQty } from "../lib/format";
import { shoppingAmounts } from "../lib/shoppingQuantity";
import { slotLabel, type Plan, type ShopItem, type ShopUse } from "../lib/types";
import { Sheet } from "./Sheet";

type Props = {
  plan: Plan;
  item: ShopItem;
  checked: boolean;
  onCheck: (id: string, name: string, amount: string, cost: number) => void;
  onRecipe: (id: string, portions: number, ingredientId: string) => void;
  initialOpen?: boolean;
};

function ProductUses({ item, plan, onRecipe }: Pick<Props, "item" | "plan" | "onRecipe">) {
  const { t, lang } = useT();
  function usage(entry: ShopUse) {
    const day = entry.day == null ? undefined : plan.days[entry.day];
    const when = day ? [day.label, day.date && dateShort(day.date, lang)].filter(Boolean).join(", ") : undefined;
    const context = [when, entry.slot && slotLabel(lang, entry.slot), entry.side && t("dish.side"), entry.batch && t("menu.batch")].filter(Boolean).join(" · ");
    const content = (
      <>
        {entry.image && <img src={entry.image} width={66} height={54} loading="lazy" alt="" onError={e => { e.currentTarget.hidden = true; }} />}
        <span className="wk-use-title">
          {context && <small>{context}</small>}
          <strong>{entry.title}</strong>
        </span>
        <span className="wk-use-amount">{recipeQty(entry.amount, item.unit, lang)}</span>
      </>
    );
    const id = entry.recipeId;
    return id ? (
      <button className="wk-use" type="button" onClick={() => onRecipe(id, entry.portions ?? 1, item.ingredientId)}>
        {content}<ChevronRight size={15} aria-hidden />
      </button>
    ) : <div className="wk-use">{content}</div>;
  }
  return (
    <ul className="wk-uses">
      {item.uses?.length
        ? item.uses.map((entry, i) => <li key={i}>{usage(entry)}</li>)
        : item.usedIn?.map((title, i) => <li className="wk-use" key={i}>{title}</li>)}
    </ul>
  );
}

export function ShoppingItem({ plan, item, checked, onCheck, onRecipe, initialOpen }: Props) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(!!initialOpen);
  const uses = item.uses?.length || item.usedIn?.length || 0;
  const amounts = shoppingAmounts(item, plan, lang);
  const price = approx(item.cost, plan.country, lang);
  const picture = item.image && <img src={item.image} width={44} height={44} alt="" loading="lazy" />;
  const tick = () => onCheck(item.ingredientId, item.name, amounts.amount, item.cost);
  const left = Math.max(0, item.buy + (item.home || 0) - item.needed);
  return (
    <div className={"wk-product" + (checked ? " is-checked" : "")}>
      {!item.atHome && <button type="button" role="checkbox" className="wk-check" aria-checked={checked}
        aria-label={`${item.name}: ${checked ? t("item.bought") : t("item.notBought")}`} onClick={tick}>
        <span>{checked && <Check size={16} aria-hidden />}</span>
      </button>}
      <button type="button" className="wk-product-main" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {picture}
        <span className="wk-product-copy">
          <strong>{item.name}</strong>
          <small>{amounts.usage}</small>
          <small className="wk-buy">{amounts.shortBuy}</small>
          {amounts.shortAlternative && <small>{amounts.shortAlternative}</small>}
          {uses > 0 && <span className="wk-where">{t("item.where")}<b>{uses}</b><ChevronRight size={13} aria-hidden /></span>}
        </span>
        {!item.atHome && <b>{price}</b>}
      </button>
      {open && <Sheet open onClose={() => setOpen(false)} title={item.name} closeLabel={t("close")}>
        <div className="wk-sheet">
          <h2>{item.name}</h2>
          <div className="wk-quantity">
            {picture}
            <div><small>{amounts.needLabel}</small><strong>{recipeQty(item.needed, item.unit, lang)}</strong></div>
            <div><small>{amounts.label}</small><b>{amounts.total}</b></div>
            <progress max={Math.max(item.needed, item.buy + (item.home || 0), 1)} value={item.needed} />
            <span>{[amounts.home, left > 0 && t("week.remaining") + " " + recipeQty(left, item.unit, lang)].filter(Boolean).join(" · ")}</span>
            {!item.atHome && <span>{price}</span>}
            {amounts.amount !== amounts.total && <small>{amounts.amount}</small>}
            {amounts.alternative && <small>{amounts.alternative}</small>}
            {amounts.packed && <small>{amounts.packed}</small>}
            {!!item.pieces && <small>{t("item.pieceHint")}</small>}
          </div>
          {uses > 0 && <><h3>{t("item.where")} · {uses}</h3>
            <ProductUses item={item} plan={plan} onRecipe={onRecipe} /></>}
          {!item.atHome && <div className="wk-footer">
            <button type="button" className="wk-primary" onClick={() => { setOpen(false); tick(); }}>
              {checked ? <Check size={18} aria-hidden /> : <ShoppingBasket size={18} aria-hidden />}
              {checked ? t("item.notBought") : t("week.add") + " · " + price}
            </button>
          </div>}
        </div>
      </Sheet>}
    </div>
  );
}
