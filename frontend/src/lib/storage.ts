// The standalone guest planner shares the quiz, but never the site's drafts.
let guestPrefix = "";
export function setGuestSpace(prefix: string) { guestPrefix = prefix; }
export function guestMode() { return !!guestPrefix; }
export function localKey(key: string) { return guestPrefix + key; }

// localStorage с защитой: приватный режим или отключённое хранилище — всё тихо деградирует.
export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(localKey(key));
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(localKey(key), JSON.stringify(value));
  } catch {
    // нет хранилища — работаем в памяти
  }
}

export function removeKey(key: string) {
  try {
    localStorage.removeItem(localKey(key));
  } catch {
    // ignore
  }
}
