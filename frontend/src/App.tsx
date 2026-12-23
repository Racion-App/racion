import type { Preferences } from "./lib/preferences";
import React, { Fragment, lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Quiz } from "./pages/Quiz";
import { reportError } from "./lib/analytics";
import { LANG_PREFIXES, LangProvider, langFromPath, useLang, useT } from "./i18n";
import { AuthProvider } from "./lib/auth";
import { ConfirmProvider } from "./components/Confirm";
import { UpdateBar } from "./components/UpdateBar";
import { TelegramBridge } from "./components/TelegramBridge";

function PageLoadError() {
  const { t } = useT();
  return (
    <div className="state" role="alert">
      <div className="state__box">
        <p>{t(navigator.onLine ? "api.server" : "api.offline")}</p>
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>{t("offline.retry")}</button>
      </div>
    </div>
  );
}

// Квиз — в основном бандле (главная), остальные страницы подгружаются по маршруту: первый экран легче.
// После выкладки старого файла на сервере может уже не быть. Помечаем попытку в истории
// этой страницы: даже без sessionStorage и при медленной загрузке не будет цикла обновлений.
const retryKey = "racion.chunk.reload";
const importFailure = /dynamically imported module|importing a module script failed|unable to preload CSS/i;

function retryImport(url: string) {
  if (!navigator.onLine || location.href !== url) return false;
  try {
    if (history.state?.[retryKey]) return false;
    history.replaceState({ ...history.state, [retryKey]: true }, "");
    location.reload();
    return true;
  } catch {
    return false;
  }
}

function page<T>(load: () => Promise<T>, pick: (m: T) => React.ComponentType): React.LazyExoticComponent<React.ComponentType> {
  return lazy(async () => {
    const url = location.href;
    window.dispatchEvent(new Event("racion:route-pending"));
    try {
      const m = await load();
      return { default: pick(m) };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!importFailure.test(message) || !retryImport(url)) {
        reportError(message, error instanceof Error ? error.stack : undefined);
      }
      return { default: PageLoadError };
    }
  });
}
// При переходе через Link React может оставить старую страницу вместо fallback.
// Гасим индикатор после отрисовки текущего маршрута, даже если предыдущий ещё грузится.
function RouteReady() {
  const location = useLocation();
  const navigate = useNavigate();
  const { lang, setLang } = useLang();
  React.useEffect(() => {
    function apply(e: Event) {
      const next = (e as CustomEvent<Preferences>).detail.lang;
      if (next === lang) return;
      const prefix = langFromPath(location.pathname);
      const path = prefix ? location.pathname.slice(prefix.length + 1) : location.pathname;
      const url = (next === "ru" ? "" : "/" + next) + (path === "/" ? "" : path);
      const query = new URLSearchParams(location.search);
      query.delete("lang");
      setLang(next);
      navigate({ pathname: url || "/", search: query.toString(), hash: location.hash }, { replace: true, state: location.state });
    }
    window.addEventListener("racion:preferences", apply);
    return () => window.removeEventListener("racion:preferences", apply);
  }, [lang, location, navigate, setLang]);
  React.useLayoutEffect(() => {
    window.racionVK?.back(/^\/(?:[a-z]{2}\/?)?$/.test(location.pathname) && !new URLSearchParams(location.search).has("s"));
    window.dispatchEvent(new Event("racion:route-ready"));
  }, [location]);
  return null;
}

const Plan = page(() => import("./pages/Plan"), (m) => m.Plan);
const Login = page(() => import("./pages/Login"), (m) => m.Login);
const Account = page(() => import("./pages/Account"), (m) => m.Account);
const Admin = page(() => import("./pages/Admin"), (m) => m.Admin);
const NotFound = page(() => import("./pages/NotFound"), (m) => m.NotFound);
const Occasion = page(() => import("./pages/Occasion"), (m) => m.Occasion);
const Table = page(() => import("./pages/Table"), (m) => m.Table);
const Potluck = page(() => import("./pages/Potluck"), (m) => m.Potluck);
const Taste = page(() => import("./pages/Taste"), (m) => m.Taste);
const Fitness = page(() => import("./pages/Fitness"), (m) => m.Fitness);
const Cook = page(() => import("./pages/Cook"), (m) => m.Cook);

export function App() {
  return (
    <LangProvider>
    <AuthProvider>
      <ConfirmProvider>
      <BrowserRouter basename={window.racionVK ? "/vk" : "/"}>
        <Suspense fallback={<div className="boot" role="status" aria-busy="true"><span className="boot__spin" /></div>}>
        <Routes>
          {/* те же экраны с языковым префиксом: /en, /de/plan/… — ссылка из другой локали не должна давать 404 */}
          {["", ...LANG_PREFIXES].map((p) => (
            <Fragment key={p || "root"}>
              <Route path={`${p}/`} element={<Quiz />} />
              <Route path={`${p}/plan/:id`} element={<Plan />} />
              <Route path={`${p}/login`} element={<Login />} />
              <Route path={`${p}/me`} element={<Account />} />
              {!window.racionVK && <>
                <Route path={`${p}/admin`} element={<Admin />} />
                <Route path={`${p}/admin/:tab`} element={<Admin />} />
                <Route path={`${p}/admin/recipes/:id`} element={<Admin />} />
              </>}
              <Route path={`${p}/event/:id`} element={<Occasion />} />
              <Route path={`${p}/table`} element={<Table />} />
              <Route path={`${p}/potluck/:id`} element={<Potluck />} />
              <Route path={`${p}/taste/:id?`} element={<Taste />} />
              <Route path={`${p}/fitness`} element={<Fitness />} />
              <Route path={`${p}/cook/:id`} element={<Cook />} />
            </Fragment>
          ))}
          <Route path="*" element={<NotFound />} />
        </Routes>
        <RouteReady />
        </Suspense>
        <UpdateBar />
        <TelegramBridge />
      </BrowserRouter>
      </ConfirmProvider>
    </AuthProvider>
    </LangProvider>
  );
}
