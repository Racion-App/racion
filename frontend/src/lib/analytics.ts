// Собственная аналитика + Яндекс.Метрика (если задан VITE_METRIKA_ID).
// Анонимный sid живёт в localStorage; события копятся и уходят пачкой.

import { BUILD } from "./update";

const SID_KEY = "racion.sid";
const METRIKA_ID = import.meta.env.VITE_METRIKA_ID as string | undefined;
const privateTable = !!document.querySelector('meta[name="private-table"]');

type Ev = { name: string; props?: Record<string, unknown>; ts: number };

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

function flush(useBeacon = false) {
  if (queue.length === 0) return;
  const body = JSON.stringify({ sid: sid(), events: queue.splice(0, 50) });
  if (useBeacon && navigator.sendBeacon) {
    navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
    return;
  }
  fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
}

function enqueue(event: Ev) {
  queue.push(event);
  if (queue.length >= 10) flush();
  else {
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(() => flush(), 1500);
  }
}

export function track(name: string, props?: Record<string, unknown>) {
  enqueue({ name, props, ts: Date.now() });
  metrika("reachGoal", name, props);
}

// goal — цель только для Метрики, без своей аналитики: шаги квиза отдельными целями, чтобы воронка
// в Метрике строилась по шагам (в своей аналитике шаг — свойство события quiz_step).
export function goal(name: string) {
  metrika("reachGoal", name);
}

// Счётчик Метрики стартует после первого касания или через 5 секунд (index.html): до этого window.ym нет.
// Цели и просмотры этого времени ждут его в очереди, а не теряются; через минуту без счётчика
// (отказ от аналитики, не racion.app) очередь выбрасывается.
type Ym = (id: number, method: string, ...args: unknown[]) => void;
function callCounter(ym: Ym, method: string, ...args: unknown[]) {
  try {
    ym(Number(METRIKA_ID), method, ...args);
  } catch {
    // Сбой внешнего счётчика не должен прервать отправку анкеты или переход.
  }
}
const pendingYm: unknown[][] = [];
let ymWait = 0;
function metrika(method: string, ...args: unknown[]) {
  if (!METRIKA_ID || privateTable) return;
  const ym = (window as unknown as { ym?: Ym }).ym;
  if (ym) {
    callCounter(ym, method, ...args);
    return;
  }
  if (pendingYm.length < 50) pendingYm.push([method, ...args]);
  if (ymWait) return;
  const t0 = Date.now();
  const tick = () => {
    const f = (window as unknown as { ym?: Ym }).ym;
    if (f) {
      ymWait = 0;
      const items = pendingYm.splice(0);
      // текущую страницу счётчик посчитал сам при запуске — последний переход на неё второй раз не шлём
      const last = items.map((x) => x[0]).lastIndexOf("hit");
      items.forEach(([m, ...a], i) => {
        if (!(i === last && a[0] === location.href)) callCounter(f, m as string, ...a);
      });
    } else if (Date.now() - t0 < 60_000) ymWait = window.setTimeout(tick, 1000);
    else {
      ymWait = 0;
      pendingYm.length = 0;
    }
  };
  ymWait = window.setTimeout(tick, 1000);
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
  if (privateTable || networkError.test(message)) return;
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
  if (!METRIKA_ID) return;
  // сам счётчик — inline в index.html (так его видит проверка Метрики); здесь просмотры при переходах внутри
  // приложения: они идут через pushState, и Метрика сама их не видит. Раньше перехват ставился, только если
  // счётчик уже загружен, а он грузится позже, — шаги квиза и страница недели в Метрику почти не попадали.
  const push = history.pushState.bind(history);
  history.pushState = (...args: Parameters<History["pushState"]>) => {
    push(...args);
    try {
      metrika("hit", location.href);
    } catch {
      /* счётчик сломался — переход важнее */
    }
  };
}
