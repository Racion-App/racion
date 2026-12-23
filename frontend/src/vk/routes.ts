// React Router adds the basename for Link/navigate. Plain links, forms and full
// page navigations between React and the Go templates need the same prefix.
const sitePage = /^\/(?:(?:cs|de|en|es|fr|it|ja|kk|nl|pl|pt|ru|tr|uk|zh)(?:\/|$))?(?:(?:login|me|table|fitness|taste|plan|event|potluck|cook|assistant|kitchen|products|recipes|recipe|collections|collection|menu|weaning|preserves|quick-pickles|features|changelog|terms|privacy|developers|status|partnership)(?:\/|$)|$)/;

export function sitePath(path: string) {
  return path.replace(/^\/vk(?=\/|$)/, "") || "/";
}

export function vkDestination(input: string, base: string) {
  const page = new URL(base);
  const target = new URL(input, page);
  if (target.origin !== page.origin || !sitePage.test(target.pathname)) return input;
  return "/vk" + target.pathname + target.search + target.hash;
}

export function cleanLaunch(url: URL) {
  for (const key of Array.from(url.searchParams.keys())) {
    if (key.startsWith("vk_") || key === "sign") url.searchParams.delete(key);
  }
  return url.pathname + url.search + url.hash;
}

declare global {
  interface Window {
    racionVK?: {
      storagePrefix: string;
      preferenceCookie: string;
      url: (raw: string) => string;
      share?: (link: string) => Promise<void>;
      haptic: () => void;
      back: (root: boolean) => void;
    };
  }
}

export function pageURL(raw: string) {
  return window.racionVK?.url(raw) ?? raw;
}
