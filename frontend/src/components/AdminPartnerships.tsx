import { useEffect, useState } from "react";
import { Handshake } from "lucide-react";
import { api } from "../lib/api";
import { useT } from "../i18n";
import type { PartnershipRequest } from "../lib/types";
import { EmptyState } from "./EmptyState";

const messengers = { telegram: "Telegram", whatsapp: "WhatsApp", max: "MAX" };

export function AdminPartnerships() {
  const { t, lang } = useT();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ items: PartnershipRequest[]; hasNext: boolean } | null>(null);
  const [error, setError] = useState("");
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" });

  useEffect(() => {
    let active = true;
    setResult(null);
    setError("");
    api.adminPartnerships(page)
      .then((data) => { if (active) setResult(data); })
      .catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [page]);

  return (
    <section className="admin__section partnership-inbox" aria-labelledby="partnership-inbox-title">
      <h2 className="admin__h2" id="partnership-inbox-title">{t("admin.partnership.title")}</h2>
      {error && <p className="error-inline" role="alert">{error}</p>}
      {!result && !error && <p className="admin__hint" role="status">{t("admin.partnership.loading")}</p>}
      {result?.items.length === 0 && <EmptyState icon={<Handshake size={20} />} text={t("admin.partnership.empty")} />}
      {result?.items.map((item) => (
        <details className="admin__panel" key={item.id}>
          <summary>{item.company} <time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time></summary>
          <p className="partnership-inbox__contact"><strong>{item.name}</strong> · {messengers[item.messenger]} · {item.contact}</p>
          <p className="partnership-inbox__proposal">{item.proposal}</p>
          {item.documents.length > 0 && (
            <ul className="partnership-inbox__documents" aria-label={t("admin.partnership.documents")}>
              {item.documents.map((doc) => (
                <li key={doc.number}>
                  <a href={`/api/admin/partnerships/${encodeURIComponent(item.id)}/documents/${doc.number}`} download>{doc.name}</a>
                </li>
              ))}
            </ul>
          )}
        </details>
      ))}
      {(page > 1 || result?.hasNext) && <div className="partnership-inbox__pages">
        <button type="button" className="btn btn-outline-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>{t("admin.partnership.prev")}</button>
        <button type="button" className="btn btn-outline-secondary" disabled={!result?.hasNext} onClick={() => setPage(page + 1)}>{t("admin.partnership.next")}</button>
      </div>}
    </section>
  );
}
