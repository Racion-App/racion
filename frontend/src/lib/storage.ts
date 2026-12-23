// VK navigates between React and server-rendered pages. Both use the same
// profile prefix. Keys from the original guest app already have a prefix.
export function localKey(key: string) {
  if (typeof window === "undefined" || !window.racionVK || key.startsWith("racion.vk.")) return key;
  return window.racionVK.storagePrefix + key;
}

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
