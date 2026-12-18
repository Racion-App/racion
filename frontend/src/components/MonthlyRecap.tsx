import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChefHat, ChevronRight, ShoppingBasket } from "lucide-react";
import { useT } from "../i18n";
import { recapText } from "../i18n/monthlyRecap";
import { monthLabel } from "../lib/format";
import { purchaseLabel } from "../lib/purchaseLabel";
import { monthlyRecaps } from "../lib/monthlyRecap";
import { readJSON } from "../lib/storage";
import type { PlanSummary, Purchase } from "../lib/types";
import "../styles/_monthly-recap.scss";

type Props = { plans: PlanSummary[]; purchases: Purchase[] };
const cookedKey = "racion.cooked.";

export function MonthlyRecap({ plans, purchases }: Props) {
  const { lang, t, tn } = useT();
  const text = recapText(lang);
  const [selected, select] = useState("");
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith(cookedKey)) refresh(n => n + 1);
    };
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);
  const months = useMemo(() => monthlyRecaps(plans, purchases,
    id => readJSON(cookedKey + id, []), new Date()), [plans, purchases, revision]);
  const active = months.find(m => m.month === selected) ?? months[0];
  if (!active) return null;

  const { cooked, estimates, missingPrices, limited } = active;
  return (
    <section className="monthly-recap" aria-label={text.title}>
      <header>
        <h2>{text.title}</h2>
        {months.length === 1 ? <span>{monthLabel(active.month, lang)}</span> :
          <div className="monthly-recap__tabs">
            {months.map(({ month }) => <button key={month} type="button" aria-pressed={month === active.month}
              onClick={() => select(month)}>{monthLabel(month, lang)}</button>)}
          </div>}
      </header>
      <div className="monthly-recap__stats" aria-live="polite" aria-atomic="true">
        <Link to="?tab=purchases">
          <span><ShoppingBasket size={19} aria-hidden />{t("account.purchases.short")}</span>
          <strong className="num">
            {estimates.length ? estimates.map(price =>
              <span key={price.country.currency}>{purchaseLabel(price, lang, estimates.length > 1)}</span>
            ) : active.purchases ? active.purchases + " " + tn("items", active.purchases) : text.empty}
          </strong>
          {(estimates.length > 0 || missingPrices) &&
            <small>{estimates.length > 0 && text.estimate} {missingPrices && text.missing}</small>}
          <ChevronRight size={17} aria-hidden />
        </Link>
        <Link to="?tab=plans">
          <span><ChefHat size={19} aria-hidden />{t("week.cooked")}</span>
          <strong className="num">{cooked ? cooked + " " + tn("dishes", cooked) : text.empty}</strong>
          <small>{text.cooked}</small>
          <ChevronRight size={17} aria-hidden />
        </Link>
      </div>
      {limited && <p>{text.limited}</p>}
    </section>
  );
}
