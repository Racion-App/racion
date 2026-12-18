import { useMemo, useState } from "react";
import { ChevronDown, ShoppingBag } from "lucide-react";
import type { PlanSummary, Purchase } from "../lib/types";
import { dateShort, monthLabel } from "../lib/format";
import { purchaseHistory, type Estimate } from "../lib/monthlyRecap";
import { purchaseLabel } from "../lib/purchaseLabel";
import { useT } from "../i18n";
import { recapText } from "../i18n/monthlyRecap";
import { BudgetChart } from "./BudgetChart";

// История покупок как стопка маленьких чеков: день — один чек с датой, числом позиций и суммой,
// свёрнутый показывает первые три строки и «ещё N», разворачивается на месте. Дни сгруппированы
// по месяцам с итогом месяца, так что даже за год страница остаётся обозримой.

const PREVIEW = 3;

export function PurchaseReceipts({ purchases, plans }: { purchases: Purchase[]; plans: PlanSummary[] }) {
  const { t, tn, lang } = useT();
  const text = recapText(lang);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [monthsShown, setMonthsShown] = useState(2);

  const history = useMemo(() => purchaseHistory(plans, purchases, new Date()), [plans, purchases]);
  const { months } = history;
  const totals = (values: Estimate[], withCode: boolean) => values.map(price =>
    <span key={price.country.currency}>{purchaseLabel(price, lang, withCode)}</span>);

  return (<>
    <p className="quiz__hint purch__hint">{text.estimate} {history.limited && text.limited}</p>
    <BudgetChart history={history} plans={plans} />
    <div className="preceipts">
      {months.slice(0, monthsShown).map(({ month, days, estimates, missingPrices }) => {
        const count = days.reduce((s, day) => s + day.items.length, 0);
        const multi = estimates.length > 1;
        return (
          <section className="preceipts__month" key={month} aria-label={monthLabel(month, lang)}>
            <header className="preceipts__mhead">
              <h3>{monthLabel(month, lang)}</h3>
              <span className="num preceipts__amounts">
                <span>{count} {tn("items", count)}</span>
                {totals(estimates, multi)}
              </span>
            </header>
            {missingPrices && <small className="preceipts__missing">{text.missing}</small>}
            <div className="preceipts__grid">
              {days.map(({ date: day, items, estimates: sums }) => {
                const isOpen = !!open[day];
                const shown = isOpen ? items : items.slice(0, PREVIEW);
                const rest = items.length - PREVIEW;
                return (
                  <article className={"preceipt" + (isOpen ? " is-open" : "")} key={day}>
                    <header className="preceipt__head">
                      <span className="preceipt__icon" aria-hidden>
                        <ShoppingBag size={14} />
                      </span>
                      <b>{dateShort(day, lang)}</b>
                      <span className="preceipt__count num">{items.length} {tn("items", items.length)}</span>
                    </header>
                    <ul className="preceipt__lines">
                      {shown.map(({ item: p, price, shared }) => (
                        <li key={p.id}>
                          <span className="preceipt__name">{p.name}</span>
                          <span className="preceipt__dots" aria-hidden />
                          <span className="preceipt__qty num">{p.qty}</span>
                          <span className="preceipt__cost num">{price ? purchaseLabel(price, lang, multi || shared) : "—"}</span>
                          {shared && <small className="preceipt__shared">{text.shared}</small>}
                        </li>
                      ))}
                    </ul>
                    {rest > 0 && (
                      <button type="button" className="preceipt__more" onClick={() => setOpen({ ...open, [day]: !isOpen })} aria-expanded={isOpen}>
                        <ChevronDown size={14} aria-hidden /> {isOpen ? t("purch.less") : t("purch.more", { n: rest })}
                      </button>
                    )}
                    {sums.length > 0 && <footer className="preceipt__total">
                      <span>{t("purch.total")}</span>
                      <b className="num">{totals(sums, multi)}</b>
                    </footer>}
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
      {months.length > monthsShown && (
        <button type="button" className="btn btn-soft preceipts__older" onClick={() => setMonthsShown(monthsShown + 2)}>
          {t("purch.older", { n: months.length - monthsShown })}
        </button>
      )}
    </div>
  </>);
}
