import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronRight, LogOut, RefreshCw, UserRound } from "lucide-react";
import type { Plan, PlanSummary } from "../lib/types";
import { money } from "../lib/format";
import { dateLabel } from "./data";
import { canSignIn } from "./platform";
import { accountEnabled, failure, historyList, type Profile } from "./profile";

type Props = {
  viewer?: Profile; current?: Plan; guest?: Plan; busy: boolean; message: string;
  login: () => void; logout: () => void; open: (id: string) => void; create: () => void; save: () => void;
};
function weekRange(date: string) {
  const end = new Date(date + "T12:00:00Z");
  if (Number.isNaN(end.valueOf())) return "Меню на неделю";
  end.setUTCDate(end.getUTCDate() + 6);
  return dateLabel(date) + " — " + dateLabel(end.toISOString().slice(0, 10)) + " " + end.getUTCFullYear();
}
export function Cabinet({ viewer, current, guest, busy, message, login, logout, open, create, save }: Props) {
  const [enabled, setEnabled] = useState<boolean>();
  const [rows, setRows] = useState<PlanSummary[]>(viewer?.weeks ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    async function fetchHistory() {
      if (viewer) {
        const list = await historyList();
        if (active) setRows(list);
      } else {
        const ready = await accountEnabled();
        if (active) setEnabled(ready);
      }
    }
    void fetchHistory().catch(e => { if (active) setError(failure(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [viewer, refresh, current?.id]);

  return <section className="vk-account">
    <div className="row"><h1>Кабинет</h1>
      {viewer && <button className="action" disabled={busy} onClick={logout}><LogOut size={17}/>Выйти</button>}
    </div>
    <div className="card summary account-intro">
      <div className="account-person"><span><UserRound size={24}/></span>
        <div><h2>{viewer?.name || (viewer ? "Мой профиль" : "Гостевой режим")}</h2>
          <small>{viewer ? "Вход через VK" : "На этом устройстве"}</small></div>
      </div>
      {viewer ? <p>Новые недели сохраняются здесь. На сайте они доступны при входе через тот же VK ID.</p>
        : enabled && canSignIn ? <>
          <p>Войдите, чтобы видеть свои недели и покупки в VK и на сайте. Если этот VK ID ещё не связан с «Рационом», мы создадим профиль.</p>
          <button className="primary" disabled={busy} onClick={login}>{busy ? "Входим…" : "Войти через VK"}<ArrowRight size={18}/></button>
        </> : enabled ? <p>Для входа откройте «Рацион» заново в приложении ВКонтакте.</p> :
          <p>На этом устройстве сохраняются последняя неделя и отметки покупок.</p>}
    </div>
    {(error || message) && <p className="error" role="alert">{message || error}</p>}
    {viewer && guest && <div className="card summary local-week">
      <h2>Неделя на устройстве</h2>
      <small>{weekRange(guest.days[0].date)} · {guest.store.name} · ≈ {money(guest.totals.cost, guest.country)}</small>
      <button className="primary" onClick={save} disabled={busy}>Сохранить в кабинете</button>
    </div>}
    <div className="row account-list"><h2>{viewer ? "Мои недели" : "Моя неделя"}</h2>
      {(viewer || error) && <button className="action" disabled={loading || busy} onClick={() => reload(n => n + 1)}>
        <RefreshCw size={16}/>Обновить</button>}</div>
    {loading && <small role="status">Загружаем…</small>}
    {viewer ? rows.map(row => <button className="card account-week" key={row.id} disabled={busy} onClick={() => open(row.id)}>
      <CalendarDays size={21}/><span><b>{row.title || weekRange(row.startDate)}</b>
        <small>{row.title && weekRange(row.startDate) + " · "}{row.store} · ≈ {money(row.cost, row.country)}</small>
        {row.checked > 0 && <small>Куплено позиций · {row.checked}</small>}
      </span>{current?.id === row.id ? <Check aria-label="Открыта" size={19}/> : <ChevronRight size={18}/>}
    </button>) : current && <button className="card account-week" disabled={busy} onClick={() => open(current.id)}>
      <CalendarDays size={21}/><span><b>{weekRange(current.days[0].date)}</b>
        <small>{current.store.name} · ≈ {money(current.totals.cost, current.country)}</small></span><ChevronRight size={18}/>
    </button>}
    {!loading && !error && (viewer ? rows.length === 0 : !current) && <small>Пока нет сохранённых недель.</small>}
    <button className={current || guest ? "textbtn" : "primary"} onClick={create} disabled={busy}>
      {current ? "Собрать новую неделю" : "Собрать меню"}<ArrowRight size={17}/></button>
  </section>;
}
