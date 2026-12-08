import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { useT } from "../i18n";
import { api } from "../lib/api";
import { dateShort } from "../lib/format";
import type { AdminUser, RSYAGroup } from "../lib/types";
import { AList, ARow, Monogram } from "./AdminList";
import { EmptyState } from "./EmptyState";
import { Select } from "./Select";

const roles: RSYAGroup[] = ["user", "moderator", "admin"];

export function AdminUsers({ actorID, canSetRoles, onToast }: {
  actorID: string; canSetRoles: boolean; onToast: (message: string) => void;
}) {
  const { t, lang } = useT();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [groups, setGroups] = useState<Record<RSYAGroup, boolean> | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.adminRSYAGroups().then(value => { if (active) setGroups(value); })
      .catch((e: Error) => { if (active) onToast(e.message); });
    return () => { active = false; };
  }, [onToast]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      api.adminUsers(query.trim()).then(value => {
        if (active) { setUsers(value); setError(""); }
      }).catch((e: Error) => { if (active) setError(e.message); });
    }, query ? 200 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, revision]);

  async function save(change: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await change();
      setRevision(value => value + 1);
      window.dispatchEvent(new Event("rsya-policy-changed"));
      onToast(t("admin.users.saved"));
    } catch (e) { onToast((e as Error).message); }
    finally { setBusy(false); }
  }

  return <section className="admin__section">
    <h2 className="admin__h2">{t("admin.rsya.groups")}</h2>
    <p className="admin__hint">{t("admin.rsya.groups.hint")}</p>
    <div className="chips">
      {roles.map(role => <button key={role} type="button" className="chip" disabled={!groups || busy}
        aria-pressed={groups?.[role] ?? false}
        onClick={() => void save(async () => {
          const disabled = !groups?.[role];
          await api.adminSetGroupRSYA(role, disabled);
          setGroups(prev => prev && { ...prev, [role]: disabled });
        })}>{t("admin.role." + role)}</button>)}
    </div>
    <h2 className="admin__h2">{t("admin.tab.users")}</h2>
    <label className="field">
      <span>{t("admin.users.search")}</span>
      <input className="form-control" type="search" value={query} maxLength={200}
        onChange={e => { setUsers(null); setError(""); setQuery(e.target.value); }} />
    </label>
    <p className="admin__hint">{t("admin.users.search.hint")}</p>
    {error && <p className="error-inline" role="alert">{error}</p>}
    <AList empty={users?.length === 0 && <EmptyState icon={<Users size={20} />} text={t("admin.users.empty")} />}>
      {users?.map(u => {
        const role = (u.role || "user") as RSYAGroup;
        const name = u.name || u.nick || u.email.split("@")[0];
        return <ARow key={u.id} media={<Monogram text={name} />}
          title={<>{name}{u.role && <span className={"badge badge--" + u.role}>{t("admin.role." + role)}</span>}</>}
          meta={<>{u.nick && <span>@{u.nick} · </span>}{u.email} · {u.id}<br />
            {t("admin.joined")} {dateShort(u.createdAt.slice(0, 10), lang)}
            {u.lastSeen && <> · {t("admin.seen")} {dateShort(u.lastSeen.slice(0, 10), lang)}</>}
            {groups?.[role] && <> · {t("admin.rsya.byGroup")}</>}</>}
          right={<span className="alist__num"><b className="num">{u.plans}</b><small>{t("admin.plans").toLowerCase()}</small></span>}
          actions={<>
            <button type="button" className="chip" aria-pressed={u.rsyaDisabled}
              aria-label={t("admin.rsya.personal") + " · " + name} disabled={busy}
              onClick={() => void save(async () => {
                await api.adminSetUserRSYA(u.id, !u.rsyaDisabled);
                setUsers(prev => prev?.map(row => row.id === u.id ? { ...row, rsyaDisabled: !u.rsyaDisabled } : row) ?? null);
              })}>{t("admin.rsya.personal")}</button>
            {canSetRoles && (u.id === actorID ? <span className="admin__me">{t("admin.role.you")}</span> :
              <Select aria-label={t("admin.role")} value={u.role} onChange={value => void save(() => api.adminSetRole(u.id, value))}
                options={roles.map(r => ({ value: r === "user" ? "" : r, label: t("admin.role." + r) }))} />)}
          </>} />;
      })}
    </AList>
  </section>;
}
