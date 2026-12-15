import { useT } from "../i18n";
import { track } from "../lib/analytics";

// Те же профили есть в серверном подвале templates/layout.html.
const profiles = [
  { id: "vk", name: "VK", href: "https://vk.ru/racionapp" },
  { id: "telegram", name: "Telegram", href: "https://t.me/racionapp" },
  { id: "youtube", name: "YouTube", href: "https://www.youtube.com/@racionapp" },
  { id: "dzen", name: "Dzen", href: "https://dzen.ru/racion" },
  { id: "ok", name: "OK", href: "https://ok.ru/group/70000062166598" },
  { id: "instagram", name: "Instagram", href: "https://www.instagram.com/racionappru/" },
] as const;

export function SocialChannels({ placement }: { placement: "home" | "footer" }) {
  const { t, lang } = useT();
  return (
    <nav className="social-channels" aria-labelledby="social-channels-title">
      <div className="social-channels__body">
        <img className="social-channels__cast" src="/racion-show.webp" alt="" loading="lazy" decoding="async" />
        <div className="social-channels__intro">
          <h2 id="social-channels-title">{t("community.title")}</h2>
          <p>{t("community.text")}</p>
        </div>
        <div className="social-channels__links">
          {profiles.map(({ id, name, href }) => (
            <a key={id} href={href} target="_blank" rel="noopener noreferrer" data-channel={id}
              onClick={() => {
                if (!document.cookie.includes("racion_analytics=0")) track("social_open", { platform: id, placement });
              }}>
              <svg width="24" height="24" aria-hidden="true"><use href={`/icons/channels.svg#${id}`} /></svg>
              {lang === "ru" && id === "vk" ? "ВКонтакте" : lang === "ru" && id === "dzen" ? "Дзен" : name}
            </a>
          ))}
        </div>
      </div>
    </nav>
  );
}
