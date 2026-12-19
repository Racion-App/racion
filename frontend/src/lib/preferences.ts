import { useSyncExternalStore } from "react";
import { langCountry } from "../i18n";
import { DRAFT_KEY } from "./draft";
import { readJSON } from "./storage";

export type Preferences = { country: string; region: string; lang: string };

// Короткая подпись в шапке нужна и там, где /api/meta не загружается.
// Цены, доступные рынки и валюты в самой панели всегда приходят с сервера.
const symbols: Record<string, string> = {
  RU: "₽", BY: "Br", KZ: "₸", US: "$", GB: "£", PL: "zł", CZ: "Kč", SE: "kr", NO: "kr", CH: "CHF",
  DE: "€", AT: "€", FR: "€", IT: "€", ES: "€", PT: "€", NL: "€", BE: "€", FI: "€", LT: "€", LV: "€", EE: "€",
};
export const currencySymbol = (country: string) => symbols[country];
export const validCountry = (code?: string): code is string => !!code && Object.hasOwn(symbols, code);

export function priceCountry(lang: string) {
  const cookie = document.cookie.match(/(?:^|;\s*)racion_country=([A-Z]{2})(?:;|$)/)?.[1];
  if (validCountry(cookie)) return cookie;
  const draft = readJSON<{ country?: string }>(DRAFT_KEY, {});
  if (validCountry(draft?.country)) return draft.country;
  const fallback = lang === "pt" ? "PT" : langCountry(lang);
  return validCountry(fallback) ? fallback : "RU";
}
function listen(fn: () => void) {
  window.addEventListener("racion:preferences", fn);
  window.addEventListener("racion:market", fn);
  return () => {
    window.removeEventListener("racion:preferences", fn);
    window.removeEventListener("racion:market", fn);
  };
}
export function usePriceCountry(lang: string) {
  return useSyncExternalStore(listen, () => priceCountry(lang));
}
