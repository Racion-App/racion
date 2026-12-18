import { intlLocale, type Lang } from "../i18n";
import { approx } from "./format";
import type { Estimate } from "./monthlyRecap";

// У разных валют бывает один и тот же символ, например у шведской и норвежской крон.
export function purchaseLabel({ amount, country }: Estimate, lang: Lang, withCode: boolean) {
  if (!withCode) return approx(amount, country, lang);
  return "≈ " + new Intl.NumberFormat(intlLocale(lang), {
    style: "currency", currency: country.currency, currencyDisplay: "code",
    minimumFractionDigits: country.decimals, maximumFractionDigits: country.decimals,
  }).format(amount);
}
