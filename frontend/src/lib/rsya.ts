import { useEffect } from "react";
import { api } from "./api";

let started = false;

export function useRSYA(loading: boolean, userID?: string) {
  useEffect(() => {
    if (loading || document.querySelector('meta[name="private-table"]')) return;
    let active = true;
    let version = 0;
    async function check() {
      const request = ++version;
      try {
        const { enabled } = await api.rsya();
        if (!active || request !== version) return;
        if (!enabled) {
          // Авторасстановку нельзя остановить, удалив тег уже исполненного скрипта.
          if (started) window.location.reload();
          return;
        }
        if (started) return;
        started = true;
        for (const file of ["context.js", "ap-loader.js"]) {
          const script = document.createElement("script");
          script.async = false;
          if (file === "ap-loader.js") script.dataset.pageId = "20381108";
          script.src = "https://yandex.ru/ads/system/" + file;
          document.head.appendChild(script);
        }
      } catch {
        // Повторяем проверку при возвращении во вкладку.
      }
    }
    const whenVisible = () => { if (!document.hidden) void check(); };
    void check();
    window.addEventListener("pageshow", whenVisible);
    window.addEventListener("rsya-policy-changed", whenVisible);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      active = false;
      window.removeEventListener("pageshow", whenVisible);
      window.removeEventListener("rsya-policy-changed", whenVisible);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [loading, userID]);
}
