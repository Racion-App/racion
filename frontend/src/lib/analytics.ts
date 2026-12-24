// При повторном запросе ждём ответа. Выбор проверяем и при отправке отложенных событий.
// Анонимный sid живёт в localStorage; события копятся и уходят пачкой.

import { BUILD } from "./update";
import { guestMode } from "./storage";

const SID_KEY = "racion.sid";
const METRIKA_ID = import.meta.env.VITE_METRIKA_ID as string | undefined;
const privateTable = !!document.querySelector('meta[name="private-table"]');

type Ev = { name: string; props?: Record<string, unknown>; ts: number };

function optedOut() {
  try {
    const choice = (window as Window & { racionAnalyticsChoice?: () => string }).racionAnalyticsChoice;
    // Приложение может загрузиться раньше отложенных скриптов или из офлайн-кэша.
    if (choice) return choice() === "denied";
    return /(?:^|;\s*)racion_analytics(?:_choice|_review|_v2)?=/.test(document.cookie) ||
      ["review", "deniedUntil", "siteOnlyUntil", "v2"].some(key => localStorage.getItem("racion.analytics." + key) !== null);
  } catch { return true; }
}

function sid(): string {
  try {
    let v = localStorage.getItem(SID_KEY);
    if (!v) {
      v = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(SID_KEY, v);
    }
    return v;
  } catch {
    return "anon";
  }
}

const queue: Ev[] = [];
let timer: number | undefined;

function clearPending() {
  if (!optedOut()) return;
  queue.length = 0;
  window.clearTimeout(timer);
  if (opaque) window.clearTimeout(opaque.timer);
  opaque = undefined;
  try { localStorage.removeItem(SID_KEY); } catch { /* хранилище закрыто */ }
}

function flush(useBeacon = false) {
  if (queue.length === 0) return;
  if (optedOut()) { clearPending(); return; }
  const body = JSON.stringify({ sid: sid(), events: queue.splice(0, 50) });
  if (useBeacon && navigator.sendBeacon) {
    navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
    return;
  }
  fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
}

function enqueue(event: Ev) {
  if (optedOut()) return;
  queue.push(event);
  if (queue.length >= 10) flush();
  else {
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(() => flush(), 1500);
  }
}

export function track(name: string, props?: Record<string, unknown>) {
  if (guestMode() || optedOut()) return;
  enqueue({ name, props, ts: Date.now() });
  metrika(name);
  if (name === "quiz_step" || name === "plan_submit" || name === "plan_created") googleEvent(name, props);
}

export function googleEvent(name: "quiz_step" | "plan_submit" | "plan_created", props?: Record<string, unknown>) {
  try {
    (window as Window & { racionGaEvent?: (event: string, props?: Record<string, unknown>) => void }).racionGaEvent?.(name, props);
  } catch { /* Внешний счётчик не должен прервать сборку недели. */ }
}

// goal — цель только для Метрики, без своей аналитики: шаги квиза отдельными целями, чтобы воронка
// в Метрике строилась по шагам (в своей аналитике шаг — свойство события quiz_step).
export function goal(name: string) {
  metrika(name);
}

// Настройки Метрики проверяет общий скрипт. Передаём имя цели
// без свойств анкеты и без адресов персональных страниц.
function metrika(name: string) {
  if (!METRIKA_ID || privateTable) return;
  try {
    (window as Window & { racionYmGoal?: (name: string) => void }).racionYmGoal?.(name);
  } catch { /* Сбой счётчика не должен прервать сборку недели. */ }
}

// При переходе между документами браузер может отменить только анимацию.
// Иногда отклонение приходит уже после pageswap, без самого ViewTransition.
const skippedTransition = /^(?:Transition was skipped|Skipping view transition because skipTransition\(\) was called\.?|Transition was aborted because of invalid state\. (?:ViewTransition opt-in disabled|Viewport size changed))$/i;
const networkError = /^(?:TypeError: )?(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?|AbortError)$/i;

// Браузер может прислать десятки одинаковых «Script error.» подряд без стека.
// Сохраняем число повторов и контекст первого события. Стек и адрес остаются
// только в своей аналитике, чтобы сбой счётчика не вызывал новый вызов счётчика.
let opaque: { url: string; ts: number; count: number; context: string; timer: number } | undefined;

function flushOpaque() {
  if (!opaque) return;
  const { url, ts, count, context, timer } = opaque;
  opaque = undefined;
  window.clearTimeout(timer);
  const message = count === 1 ? "Script error." : `Script error. ×${count}`;
  enqueue({ name: "js_error", ts, props: { message, url, stack: context, count, ua: navigator.userAgent.slice(0, 200) } });
}

function withoutQuery(text: string) {
  return text.replace(/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/gi, "$1");
}

export function reportError(message: string, stack?: string) {
  if (privateTable || optedOut() || networkError.test(message)) return;
  // В параметрах бывают ссылки сброса пароля и приглашения. Для диагностики нужен только шаг.
  const step = new URLSearchParams(location.search).get("s");
  const url = location.pathname + (step && /^[1-7]$/.test(step) ? "?s=" + step : "");
  const ts = Date.now();
  if (!stack && message === "Script error.") {
    if (opaque && opaque.url === url && ts - opaque.ts < 15_000) {
      opaque.count++;
      return;
    }
    flushOpaque();
    const hosts = new Set(Array.from(document.scripts, (s) => {
      if (!s.src) return "";
      try { return new URL(s.src).hostname; } catch { return ""; }
    }).filter((h) => h && h !== location.hostname));
    const context = `Build ${BUILD}\nScripts: ${[...hosts].join(", ").slice(0, 400) || "—"}`;
    opaque = { url, ts, count: 1, context, timer: window.setTimeout(flushOpaque, 15_000) };
    return;
  }
  enqueue({ name: "js_error", ts, props: {
    message: withoutQuery(message).slice(0, 300), stack: `Build ${BUILD}\n${withoutQuery(stack ?? "")}`.slice(0, 1500), url, ua: navigator.userAgent.slice(0, 200),
  } });
}

export function initAnalytics() {
  clearPending();
  window.addEventListener("racion:analytics-choice", clearPending);
  window.addEventListener("pageshow", clearPending);
  const watchTransition = (e: PageSwapEvent | PageRevealEvent) => {
    e.viewTransition?.ready.catch(() => {});
  };
  window.addEventListener("pageswap", watchTransition);
  window.addEventListener("pagereveal", watchTransition);
  window.addEventListener("error", (e) => {
    const message = e.message?.trim();
    const stack = typeof e.error?.stack === "string" ? e.error.stack : undefined;
    const detail = e.error?.message || stack?.split("\n")[0];
    reportError((!message || message === "Uncaught") && detail ? String(detail) : message || String(e.error), stack);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const message = String(e.reason?.message ?? e.reason);
    if (!skippedTransition.test(message)) reportError(message, typeof e.reason?.stack === "string" ? e.reason.stack : undefined);
  });
  const leave = () => { flushOpaque(); flush(true); };
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") leave();
  });
}
