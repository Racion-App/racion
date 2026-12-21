import { SuggestInput } from "./SuggestInput";
import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink, Plus, Truck, Trash2 } from "lucide-react";
import { api, ApiError, kuperLinkErid } from "../lib/api";
import type { Meta, Offer } from "../lib/types";
import { AList, ARow } from "./AdminList";
import { useConfirm } from "./Confirm";
import { OfferCard } from "./OfferCard";
import { kuperDraft, KuperCard } from "./KuperCard";
import { PhotoField } from "./PhotoField";
import { useT } from "../i18n";

// Рекламные предложения: конкретный товар или акция магазина. Показываются одним блоком там, где уместны:
// у корзины (промокод на первый заказ), в рецепте (техника или продукт из рецепта), над списком покупок.
// Таргетинг: страна, при желании регионы или города Росстата, даты и приоритет.

const EMPTY: Offer = { id: "", country: "RU", regions: [], place: "cart", match: [], title: "", body: "", cta: "", url: "", image: "", promo: "", affiliate: true, erid: "", startsAt: null, endsAt: null, active: true, priority: 1 };
const PLACES = ["cart", "recipe", "plan"] as const;

export function AdminOffers({ onToast }: { onToast: (s: string) => void }) {
  const { t, lang } = useT();
  const ru = lang === "ru";
  const confirm = useConfirm();
  const [list, setList] = useState<Offer[] | null>(null);
  const [editing, setEditing] = useState<Offer | "new" | null>(null);
  const load = () => api.adminOffers().then(rows => setList(rows ?? [])).catch((e: Error) => onToast(e.message));
  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const kuper = list?.find(o => o.id === kuperDraft.id);
  const onSaved = (saved: Offer) => {
    setList(rows => [saved, ...(rows ?? []).filter(o => o.id !== saved.id)]);
    setEditing(null);
    onToast(t("admin.partners.saved"));
    void load();
  };
  const onCancel = () => setEditing(null);
  if (editing && editing !== "new" && editing.id === kuperDraft.id) {
    return <KuperForm initial={editing} onSaved={onSaved} onCancel={onCancel} />;
  }
  if (editing) return <OfferForm initial={editing === "new" ? null : editing} onSaved={onSaved} onCancel={onCancel} />;
  return (
    <section className="admin__section">
      <p className="admin__hint">{t("admin.offers.lead")}</p>
      <div className="ownform__actions">
        <button type="button" className="btn btn-soft" disabled={!list} onClick={() => setEditing(kuper ?? { ...kuperDraft, active: false })}>
          <Truck size={16} aria-hidden />
          {kuper ? (ru ? "Настроить Купер" : "Edit Kuper") : (ru ? "Добавить Купер" : "Add Kuper")}
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
          <Plus size={16} aria-hidden /> {t("admin.offers.add")}
        </button>
      </div>
      {list && list.length === 0 && <p className="ownform__empty">{t("admin.offers.empty")}</p>}
      <AList>
        {(list ?? []).map((o) => (
          <ARow
            key={o.id}
            title={
              <>
                <span className={`fi fi-${o.country.toLowerCase()}`} aria-hidden /> {o.title}
                <span className="badge">{t("admin.offers.place." + o.place)}</span>
                {o.regions?.length > 0 && <span className="badge badge--moderator">{t("admin.offers.regions.n", { n: o.regions.length })}</span>}
                {!o.active && <span className="badge badge--muted">{t("admin.coll.draft")}</span>}
              </>
            }
            meta={[o.promo && `${t("offer.promo")} ${o.promo}`, o.endsAt && `${t("admin.offers.until")} ${o.endsAt}`, o.url.replace(/^https:\/\//, "")].filter(Boolean).join(" · ")}
            onClick={() => setEditing(o)}
            right={o.url && o.id !== kuperDraft.id && (
              <a className="alist__id" href={o.url} target="_blank" rel="noopener nofollow" aria-label={o.title}>
                <ExternalLink size={16} aria-hidden />
              </a>
            )}
            actions={
              <button
                type="button"
                className="planrow__del"
                aria-label={t("delete")}
                onClick={async () => {
                  if (!(await confirm({ title: `${t("admin.partners.delete")}: ${o.title}?`, ok: t("delete"), danger: true }))) return;
                  try {
                    await api.adminDeleteOffer(o.id);
                    void load();
                  } catch (e) {
                    onToast((e as Error).message);
                  }
                }}
              >
                <Trash2 size={16} aria-hidden />
              </button>
            }
          />
        ))}
      </AList>
    </section>
  );
}

function KuperForm({ initial, onSaved, onCancel }: { initial: Offer; onSaved: (o: Offer) => void; onCancel: () => void }) {
  const { t, lang } = useT();
  const ru = lang === "ru";
  const [o, setO] = useState<Offer>(() => ({ ...kuperDraft, url: initial.url, erid: initial.erid, active: initial.active }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const url = o.url.trim();
  const erid = o.erid.trim();
  const fromLink = kuperLinkErid(url);
  const set = (patch: Partial<Pick<Offer, "url" | "erid" | "active">>) => {
    setError("");
    setO({ ...o, ...patch });
  };
  let issue = "";
  if (o.active || url || erid) {
    if (!url || fromLink === null) {
      issue = ru ? "Вставьте готовую партнёрскую HTTPS-ссылку из кабинета Купера." : "Paste the final HTTPS tracking link from your Kuper dashboard.";
    } else if (!fromLink) {
      issue = ru ? "В ссылке нужен один параметр erid из 8–64 латинских букв и цифр." : "The link needs a single erid parameter with 8–64 letters (A–Z, a–z) or digits.";
    } else if (erid !== fromLink) {
      issue = ru ? "ERID должен совпадать с параметром erid в ссылке." : "The ERID must match the erid parameter in the link.";
    }
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (issue || saving) return;
    setSaving(true);
    setError("");
    try {
      onSaved(await api.adminSaveOffer({ ...o, url, erid }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <form className="ownform" onSubmit={submit}>
      <h2 className="ownform__title">{ru ? "Доставка Купера" : "Kuper delivery"}</h2>
      <div className="ownform__actions">
        <a className="admin__ext" href="https://cpa.kuper.ru/request-ord" target="_blank" rel="noopener noreferrer">
          {ru ? "Запросить ERID" : "Request an ERID"} <ExternalLink size={14} aria-hidden />
        </a>
        <a className="admin__ext" href="https://cpa.kuper.ru/offers/ac5ff6f6-741e-4214-b798-98367c737318/menu/links" target="_blank" rel="noopener noreferrer">
          {ru ? "Ссылки Купера" : "Kuper tracking links"} <ExternalLink size={14} aria-hidden />
        </a>
      </div>
      <label className="auth__field">
        <span>{ru ? "Партнёрская ссылка" : "Tracking link"}</span>
        <input className="form-control" value={o.url} placeholder="https://…" inputMode="url" autoComplete="off" spellCheck={false}
          disabled={saving} aria-invalid={!!issue && !fromLink}
          onChange={e => set({ url: e.target.value, erid: kuperLinkErid(e.target.value.trim()) || "" })} />
      </label>
      <label className="auth__field">
        <span>ERID</span>
        <input className="form-control" value={o.erid} maxLength={64} autoComplete="off" spellCheck={false}
          disabled={saving} aria-invalid={!!issue && !!fromLink} onChange={e => set({ erid: e.target.value })} />
        <span className="quiz__hint">{ru ? "ERID подставится из ссылки. Для черновика можно оставить оба поля пустыми." : "ERID fills in from the link. You can leave both fields blank for a draft."}</span>
      </label>
      <button type="button" className="switch switch--big" role="switch" disabled={saving} aria-checked={o.active} onClick={() => set({ active: !o.active })}>
        <span className="switch__text">
          {ru ? "Активная карточка" : "Active card"}
          <small>{ru ? "Появится в России, если выбран режим «Только Купер» или «Все»." : "Visible in Russia when ad visibility is set to Kuper only or All."}</small>
        </span>
        <span className="switch__track" aria-hidden><span className="switch__knob" /></span>
      </button>
      {(issue || error) && <p className="error-inline" role="alert">{issue || error}</p>}
      <div className="auth__field">
        <span>{t("admin.offers.preview")}</span>
        <KuperCard offer={o} placement="preview" />
      </div>
      <div className="ownform__actions">
        <button type="submit" className="btn btn-primary" disabled={saving || !!issue}>
          {o.active ? t("admin.partners.save") : (ru ? "Сохранить черновик" : "Save draft")}
        </button>
        <button type="button" className="btn btn-soft" disabled={saving} onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}

function OfferForm({ initial, onSaved, onCancel }: { initial: Offer | null; onSaved: (o: Offer) => void; onCancel: () => void }) {
  const { t, lang } = useT();
  const [o, setO] = useState<Offer>(initial ?? EMPTY);
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => {
    if (o.country.length === 2) api.meta(o.country).then(setMeta).catch(() => undefined);
  }, [o.country]);
  const [regionQ, setRegionQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Offer>) => setO({ ...o, ...patch });
  const regions = meta?.regions ?? [];
  const regionName = (code: string) => regions.find((r) => r.code === code)?.name ?? code;
  const q = regionQ.trim().toLowerCase();
  const hits = q ? regions.filter((r) => r.kind !== "rf" && !o.regions.includes(r.code) && r.name.toLowerCase().includes(q)).slice(0, 8) : [];
  const [matchText, setMatchText] = useState(() => (o.match ?? []).join(", "));
  const matchOptions = [...(meta?.equipment ?? []), ...(meta?.ingredients ?? [])];
  const reserved = o.id.trim().toLowerCase() === kuperDraft.id;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (reserved || saving) return;
    setError(null);
    setSaving(true);
    try {
      const match = matchText.split(",").map(s => s.trim()).filter(Boolean);
      onSaved(await api.adminSaveOffer({ ...o, match }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <form className="ownform" onSubmit={submit}>
      <h2 className="ownform__title">{initial ? o.title : t("admin.offers.add")}</h2>
      <div className="ownform__grid">
        <label className="auth__field">
          <span>ID</span>
          <input className="form-control" value={o.id} onChange={(e) => set({ id: e.target.value })} aria-invalid={reserved} pattern="[a-z0-9][a-z0-9_-]{1,63}" placeholder="ru_5ka_first" required disabled={!!initial} />
          {reserved && <span className="error-inline" role="alert">{lang === "ru" ? "Этот ID занят. Для Купера откройте отдельную форму в списке предложений." : "This ID is reserved. Use the Kuper form in the offers list."}</span>}
        </label>
        <label className="auth__field">
          <span>{t("quiz.q1")}</span>
          <input className="form-control" value={o.country} onChange={(e) => set({ country: e.target.value.toUpperCase() })} maxLength={2} pattern="[A-Za-z]{2}" required />
        </label>
      </div>
      <div className="segmented" role="radiogroup" aria-label={t("admin.offers.place")}>
        {PLACES.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={o.place === k} onClick={() => set({ place: k })}>
            {t("admin.offers.place." + k)}
          </button>
        ))}
      </div>
      <p className="quiz__hint">{t("admin.offers.place.hint." + o.place)}</p>
      <label className="auth__field">
        <span>{t("own.title")}</span>
        <input className="form-control" value={o.title} onChange={(e) => set({ title: e.target.value })} maxLength={80} required autoFocus={!initial} />
      </label>
      <label className="auth__field">
        <span>{t("admin.offers.body")}</span>
        <textarea className="form-control" value={o.body} onChange={(e) => set({ body: e.target.value })} maxLength={300} rows={2} />
      </label>
      <div className="ownform__grid">
        <label className="auth__field">
          <span>{t("admin.offers.cta")}</span>
          <input className="form-control" value={o.cta} onChange={(e) => set({ cta: e.target.value })} maxLength={30} placeholder={t("offer.open")} />
        </label>
        <label className="auth__field">
          <span>{t("admin.offers.promo")}</span>
          <input className="form-control" value={o.promo} onChange={(e) => set({ promo: e.target.value })} maxLength={30} />
        </label>
      </div>
      <label className="auth__field">
        <span>URL</span>
        <input className="form-control" value={o.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" required inputMode="url" />
      </label>
      <div className="auth__field">
        <span>{t("admin.offers.image")}</span>
        <PhotoField value={o.image} onChange={(url) => set({ image: url })} kind="offer" />
      </div>
      {o.country === "RU" && (
        <div className="auth__field">
          <span>{t("admin.offers.regions")}</span>
          {o.regions.length > 0 && (
            <div className="chips">
              {o.regions.map((code) => (
                <button key={code} type="button" className="chip chip--remove" onClick={() => set({ regions: o.regions.filter((c) => c !== code) })}>
                  {regionName(code)}
                </button>
              ))}
            </div>
          )}
          <input className="form-control" value={regionQ} onChange={(e) => setRegionQ(e.target.value)} placeholder={t("quiz.region.placeholder")} autoComplete="off" />
          {hits.length > 0 && (
            <div className="suggest" role="listbox">
              {hits.map((r) => (
                <button key={r.code} type="button" role="option" aria-selected={false} onClick={() => { set({ regions: [...o.regions, r.code] }); setRegionQ(""); }}>
                  {r.name}
                  {r.kind === "city" && <span className="suggest__sub"> · {regionName(r.parent)}</span>}
                </button>
              ))}
            </div>
          )}
          <p className="quiz__hint">{t("admin.offers.regions.hint")}</p>
        </div>
      )}
      {o.place === "recipe" && (
        <label className="auth__field">
          <span>{t("admin.offers.match")}</span>
          <SuggestInput label={t("admin.offers.match")} value={matchText} onChange={setMatchText} multiple
            placeholder="blender, airfryer, salmon"
            options={matchOptions.map(x => ({ value: x.id, label: x.label, sub: x.id }))}/>
          <span className="quiz__hint">{t("admin.offers.match.hint")}</span>
        </label>
      )}
      <div className="ownform__grid">
        <label className="auth__field">
          <span>{t("admin.offers.from")}</span>
          <input className="form-control" type="date" value={o.startsAt ?? ""} onChange={(e) => set({ startsAt: e.target.value || null })} />
        </label>
        <label className="auth__field">
          <span>{t("admin.offers.until")}</span>
          <input className="form-control" type="date" value={o.endsAt ?? ""} onChange={(e) => set({ endsAt: e.target.value || null })} />
        </label>
      </div>
      <button type="button" className="switch" role="switch" aria-checked={o.affiliate} onClick={() => set({ affiliate: !o.affiliate })}>
        <span className="switch__text">{t("admin.partners.affiliate")}</span>
        <span className="switch__track" aria-hidden><span className="switch__knob" /></span>
      </button>
      {o.affiliate && (
        <label className="auth__field">
          <span>erid</span>
          <input className="form-control" value={o.erid} onChange={(e) => set({ erid: e.target.value })} maxLength={40} placeholder="2VtzqvXXXXX" />
        </label>
      )}
      <div className="ownform__grid">
        <label className="auth__field">
          <span>#</span>
          <input className="form-control" type="number" value={o.priority} onChange={(e) => set({ priority: Number(e.target.value) || 0 })} min={0} max={99} />
        </label>
        <button type="button" className="switch" role="switch" aria-checked={o.active} onClick={() => set({ active: !o.active })}>
          <span className="switch__text">{t("admin.partners.active")}</span>
          <span className="switch__track" aria-hidden><span className="switch__knob" /></span>
        </button>
      </div>
      {!reserved && o.title && o.url && (
        <div className="auth__field">
          <span>{t("admin.offers.preview")}</span>
          <OfferCard offer={o} />
        </div>
      )}
      {error && <p className="error-inline">{error}</p>}
      <div className="ownform__actions">
        <button type="submit" className="btn btn-primary" disabled={saving || reserved}>{t("admin.partners.save")}</button>
        <button type="button" className="btn btn-soft" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}
