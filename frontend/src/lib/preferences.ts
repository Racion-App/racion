import { useSyncExternalStore } from "react";
import { langCountry } from "../i18n";
import { DRAFT_KEY } from "./draft";
import { guestMode, readJSON, removeKey, writeJSON } from "./storage";

export type Preferences = { country: string; region: string; lang: string };

// Короткая подпись в шапке нужна и там, где /api/meta не загружается.
// Цены, доступные рынки и валюты в самой панели всегда приходят с сервера.
const symbols: Record<string, string> = {
  RU: "₽", BY: "Br", KZ: "₸", JP: "¥", US: "$", GB: "£", PL: "zł", CZ: "Kč", SE: "kr", NO: "kr", CH: "CHF",
  DE: "€", AT: "€", FR: "€", IT: "€", ES: "€", PT: "€", NL: "€", BE: "€", FI: "€", LT: "€", LV: "€", EE: "€",
};
export const currencySymbol = (country: string) => symbols[country];
export const validCountry = (code?: string): code is string => !!code && Object.hasOwn(symbols, code);
export const priceHintKey = (code: string) => code === "JP" || code === "RU" ? "quiz.q1.hint." + code : "quiz.q1.hint";

const chosenKey = "racion.country.chosen";
const countryCookie = () => document.cookie.match(/(?:^|;\s*)racion_country=([A-Z]{2})(?:;|$)/)?.[1];
const chosenCookie = () => /(?:^|;\s*)racion_country_chosen=1(?:;|$)/.test(document.cookie);
const draftCountry = () => readJSON<{ country?: string }>(DRAFT_KEY, {})?.country;

// SSR запоминает явный ?country= в cookie. У старых анкет признак выбора остался в localStorage.
// Страна, которую подставили по языку или геолокации, сама по себе выбором не считается.
export function hasChosenCountry() {
  if (guestMode()) return true;
  const saved = validCountry(countryCookie());
  return (saved && chosenCookie()) ||
    (readJSON<number>(chosenKey, 0) === 1 && (saved || validCountry(draftCountry())));
}

export function syncPriceCountry(country: string, chosen: boolean) {
  if (guestMode()) return;
  const attrs = ";path=/;max-age=31536000;samesite=lax";
  document.cookie = "racion_country=" + country + attrs;
  if (chosen) {
    document.cookie = "racion_country_chosen=1" + attrs;
    writeJSON(chosenKey, 1);
  } else {
    // Удаляем оставшийся без страны признак, иначе после перезагрузки он закрепит автоопределение.
    if (chosenCookie()) document.cookie = "racion_country_chosen=;path=/;max-age=0;samesite=lax";
    removeKey(chosenKey);
  }
}

export function priceCountry(lang: string) {
  if (guestMode()) return draftCountry() || "RU";
  const cookie = countryCookie();
  if (validCountry(cookie)) return cookie;
  const draft = draftCountry();
  if (validCountry(draft)) return draft;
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
