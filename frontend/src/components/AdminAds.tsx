import { useEffect, useState } from "react";
import { api, type AdsSettings } from "../lib/api";
import { AdminOffers } from "./AdminOffers";
import { AdminPartners } from "./AdminPartners";
import { useT } from "../i18n";

type AdsMode = "off" | "kuper" | "all";

function modeOf(settings: AdsSettings): AdsMode {
  return settings.enabled ? "all" : settings.kuperOnly ? "kuper" : "off";
}

export function AdminAds({ onToast }: { onToast: (s: string) => void }) {
  const { t, lang } = useT();
  const ru = lang === "ru";
  const [mode, setMode] = useState<AdsMode | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    api.adminAds().then(v => { if (alive) setMode(modeOf(v)); }).catch((e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, []);

  const options = [
    { key: "off", label: ru ? "Выключено" : "Off", hint: ru ? "Партнёрские предложения скрыты. Карточки можно готовить заранее." : "Partner offers are hidden. You can prepare cards in advance." },
    { key: "kuper", label: ru ? "Только Купер" : "Kuper only", hint: ru ? "В России показываем только активную карточку Купера. Остальные предложения и партнёрские ссылки скрыты." : "Only the active Kuper card is shown in Russia. Other offers and partner links are hidden." },
    { key: "all", label: ru ? "Все" : "All", hint: t("admin.ads.on.hint") },
  ] as const;
  const choose = async (next: AdsMode) => {
    if (!mode || mode === next || saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await api.adminSetAds({ enabled: next === "all", kuperOnly: next === "kuper" });
      setMode(modeOf(saved));
      onToast(t("admin.partners.saved"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="admin__section">
        <h2 className="admin__h2" id="ad-mode">{ru ? "Показ рекламы" : "Ad visibility"}</h2>
        <div className="segmented segmented--3" role="radiogroup" aria-labelledby="ad-mode" aria-busy={saving}>
          {options.map(({ key, label }) => (
            <button type="button" key={key} role="radio" aria-checked={mode === key} disabled={!mode || saving} onClick={() => choose(key)}>
              {label}
            </button>
          ))}
        </div>
        {mode && <p className="admin__hint" role="status">{options.find(o => o.key === mode)?.hint}</p>}
        {error && <p className="error-inline" role="alert">{error}</p>}
      </section>
      <h2 className="admin__h2">{t("admin.offers")}</h2>
      <AdminOffers onToast={onToast} />
      <h2 className="admin__h2">{t("admin.partners.stores")}</h2>
      <AdminPartners onToast={onToast} />
    </>
  );
}
