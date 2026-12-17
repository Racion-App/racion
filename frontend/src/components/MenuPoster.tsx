import { useEffect, useState } from "react";
import { Check, Download, Images, Link2, Share2 } from "lucide-react";
import { useT } from "../i18n";
import { track } from "../lib/analytics";
import type { Plan } from "../lib/types";
import { Sheet } from "./Sheet";

type Props = { plan: Plan; lang: "ru" | "en" };
type Poster = { price: boolean; src: string; file: File };
type Draw = (price: boolean) => Promise<Blob>;

// Политика сайта допускает data: для img. Файл остаётся в памяти открытого окна.
function preview(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function PosterPreview({ plan, lang }: Props) {
  const { t } = useT();
  const [price, setPrice] = useState(false);
  const [card, setCard] = useState<{ draw: Draw; url: string } | null>(null);
  const [link, setLink] = useState<"idle" | "copied" | "manual">("idle");
  const [poster, setPoster] = useState<Poster | null>(null);
  const [error, setError] = useState(false);
  const [shareError, setShareError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setError(true);
    }, 18000);
    setCard(null);
    setLink("idle");
    setPoster(null);
    setError(false);
    import("../lib/menuPoster")
      .then(async ({ prepareMenuPoster, menuCardURL }) => {
        const draw = await prepareMenuPoster(plan, lang, controller.signal);
        if (!controller.signal.aborted) setCard({ draw, url: menuCardURL(lang) });
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => window.clearTimeout(timeout));
    return () => { controller.abort(); window.clearTimeout(timeout); };
  }, [lang, plan, retry]);

  useEffect(() => {
    if (!card) return;
    let active = true;
    setShareError(false);
    card.draw(price).then(async blob => {
      const file = new File([blob], "racion-week.jpg", { type: "image/jpeg" });
      const src = await preview(file);
      if (active) setPoster({ price, file, src });
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [card, price]);

  const current = poster?.price === price ? poster : null;
  const copyLink = async () => {
    if (!card) return;
    try {
      await navigator.clipboard.writeText(card.url);
      setLink("copied");
      track("menu_card_link");
    } catch {
      setLink("manual");
    }
  };
  const share = async () => {
    if (!current) return;
    try {
      await navigator.share({ files: [current.file], title: t("plan.share.title") });
      track("menu_card_share");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setShareError(true);
    }
  };

  return (
    <div className="menu-poster">
      <h2>{t("plan.card.title")}</h2>
      <p>{t("plan.card.info")}</p>
      {error ? <>
        <p role="alert">{t("plan.card.error")}</p>
        <button type="button" className="btn btn-soft" onClick={() => setRetry(n => n + 1)}>{t("offline.retry")}</button>
      </> : <>
        {current ? <img src={current.src} alt={t("plan.share.title")} width={1080} height={1920} />
          : <div className="skeleton" role="status" aria-label={t("plan.card.loading")} />}
        {plan.totals.cost > 0 && (
          <button type="button" className="switch" role="switch" aria-checked={price} disabled={!card}
            onClick={() => setPrice(v => !v)}>
            <span className="switch__text">{t("plan.card.price")}</span>
            <span className="switch__track" aria-hidden><span className="switch__knob" /></span>
          </button>
        )}
        {shareError && <p role="alert">{t("plan.card.manual")}</p>}
        <div className="menu-poster__actions">
          {current && <>
            <a className="btn btn-soft" href={current.src} download={current.file.name} onClick={() => track("menu_card_download")}>
              <Download size={18} aria-hidden />{t("plan.card.save")}
            </a>
            {navigator.canShare?.({ files: [current.file] }) && (
              <button type="button" className="btn btn-primary" onClick={share}>
                <Share2 size={18} aria-hidden />{t("plan.share")}
              </button>
            )}
          </>}
        </div>
        {card && (link === "manual"
          ? <input className="form-control" readOnly aria-label={t("plan.card.link")} value={card.url} autoFocus onFocus={e => e.currentTarget.select()} />
          : <button type="button" className="btn btn-link" onClick={copyLink} aria-live="polite">
              {link === "copied" ? <><Check size={17} aria-hidden />{t("plan.share.copied")}</>
                : <><Link2 size={17} aria-hidden />{t("plan.card.link")}</>}
            </button>
        )}
      </>}
    </div>
  );
}

export function MenuPoster({ plan, lang }: Props) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-soft receipt__poster" aria-haspopup="dialog"
        onClick={() => { track("menu_card_open"); setOpen(true); }}>
        <Images size={18} aria-hidden />{t("plan.card.title")}
      </button>
      {open && <Sheet open onClose={() => setOpen(false)} title={t("plan.card.title")} closeLabel={t("close")}>
        <PosterPreview plan={plan} lang={lang} />
      </Sheet>}
    </>
  );
}
