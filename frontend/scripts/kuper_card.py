"""После npm run build: python scripts/kuper_card.py (Playwright + Chrome)."""
import os
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from browser_errors import COUNTRY, DIST, META, SITE, Fixture


ERID = "Test46" + "0" * 40
OFFER = dict(id="kuper-b2c", active=True, affiliate=True, country="RU", place="cart",
             erid=ERID, url=f"https://redirect.example/campaign?erid={ERID}")
ITEM = dict(ingredientId="rice", name="Рис", category="grains", unit="g",
            needed=100, buy=500, packs=1, pack=500, cost=100, usedIn=["Каша"])
PLAN = dict(
    id="test", lang="ru", country=COUNTRY, store=dict(META["stores"][0], priceIndex=1), portions=1,
    params=dict(country="RU", store="test", adults=1, kids=[], goal="none"),
    days=[dict(index=i, date=f"2026-12-{21+i}", label=str(i+1), dishes=[]) for i in range(7)],
    shopping=[dict(category="grains", label="Крупы", items=[ITEM], cost=100)],
    totals=dict(cost=100, items=1, pantryCost=0, usedCost=20), goal=META["goals"][0],
    priceSource=dict(coverage=0), budget=dict(targetWeek=1000), kidsMenus=[], warnings=[], notes=[],
)
CSS = ".kuper__action { display: none !important }"


class Shopping(Fixture):
    def __init__(self, browser, mode):
        self.mode = mode
        super().__init__(browser)

    def serve(self, route):
        url = urlsplit(route.request.url)
        if url.hostname != "racion.test":
            return route.abort()
        if url.path == "/plan/test" and self.mode == "early":
            self.docs += 1
            html = (DIST / "index.html").read_text("utf8")
            return route.fulfill(content_type="text/html", body=html.replace("</head>", f"<style>{CSS}</style></head>"))
        if url.path == "/api/plans/test":
            return route.fulfill(json=PLAN)
        if url.path == "/api/partners":
            return route.fulfill(json=dict(goods=[], grocery=[], queries={}))
        if url.path == "/api/offers" and parse_qs(url.query).get("place") == ["cart"]:
            return route.fulfill(json=[OFFER])
        return super().serve(route)


def check(browser, width, mode):
    f = Shopping(browser, mode)
    f.context.add_cookies([dict(name="racion_analytics", value="0", url=SITE)])
    f.page.set_viewport_size(dict(width=width, height=900))
    page = f.visit("/plan/test?mode=shop")
    expect(page.locator(".wk-search input")).to_be_visible()
    for placement, selector in (("list", ":is(.wk-group, .wk-status)"), ("cart", "dialog[open]")):
        if placement == "cart":
            page.locator(".wk-status .wk-primary:visible, .wk-jump button:nth-child(2):visible").first.click()
            expect(page.locator("dialog[open] .cart__list")).to_be_visible()
        card = page.locator(selector + " .kuper")
        if mode != "early":
            expect(card.locator("a")).to_have_attribute("href", OFFER["url"])
            expect(card.locator("img")).to_have_js_property("naturalWidth", 600)
            expect(card.locator(".kuper__action b")).to_be_visible()
            card.evaluate("el => el.scrollIntoView({block:'center', behavior:'instant'})")
        if mode == "late":
            page.wait_for_timeout(120)
            page.add_style_tag(content=f"{selector} {CSS}")
        # Показ учитывается через секунду. Проверяем и после окончания этого интервала.
        page.wait_for_timeout(1650)
        if mode != "normal":
            assert card.evaluate_all("els => els.every(el => el.getBoundingClientRect().height === 0)"), (mode, placement)
        else:
            expect(card).to_be_in_viewport(ratio=0.5)
    page.evaluate("dispatchEvent(new Event('pagehide'))")
    page.wait_for_timeout(200)
    views = [e["props"]["placement"] for e in f.events if e["name"] == "offer_view"]
    assert views == (["list", "cart"] if mode == "normal" else []), (mode, views)
    f.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL", "chrome"))
        for mode in ("normal", "early", "late"):
            for width in (1366, 390):
                check(browser, width, mode)
                print(width, mode, "ok", flush=True)
        browser.close()
