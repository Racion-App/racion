import { useCallback, useState } from "react";
import { Info, ListChecks, ReceiptText, Users, Utensils } from "lucide-react";
import { Sheet } from "./Sheet";
import { track } from "../lib/analytics";
import { useT } from "../i18n";

const POINTS = [
  { key: "menu", Icon: ReceiptText },
  { key: "list", Icon: ListChecks },
  { key: "family", Icon: Users },
  { key: "own", Icon: Utensils },
] as const;

export function Welcome() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const close = useCallback((how: "start" | "skip") => {
    setOpen(false);
    track("welcome_" + how);
  }, []);
  return (
    <>
      <button type="button" className="quiz__help" aria-label={t("features.title")} aria-haspopup="dialog"
        onClick={() => { setOpen(true); track("welcome_open"); }}>
        <Info size={21} aria-hidden />
      </button>
      {open && <Sheet open={open} onClose={() => close("skip")} title={t("welcome.title")} closeLabel={t("close")}>
        <div className="welcome">
          <h2 className="welcome__title">{t("welcome.title")}</h2>
          <p className="bsheet__lead">{t("welcome.lead")}</p>
          <ul className="welcome__list">
            {POINTS.map(({ key, Icon }) => (
              <li key={key} className="welcome__item">
                <span className="welcome__icon" aria-hidden>
                  <Icon size={22} />
                </span>
                <span>
                  <b>{t(`welcome.${key}`)}</b>
                  <small>{t(`welcome.${key}.text`)}</small>
                </span>
              </li>
            ))}
          </ul>
          <div className="welcome__actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => close("start")} autoFocus>
              {t("welcome.start")}
            </button>
            <button type="button" className="btn btn-link" onClick={() => close("skip")}>
              {t("welcome.skip")}
            </button>
          </div>
        </div>
      </Sheet>}
    </>
  );
}
