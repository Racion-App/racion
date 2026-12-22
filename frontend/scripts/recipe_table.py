"""Проверка перехода с праздничного рецепта к покупкам без запросов к серверу."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ORIGIN = "https://example.test"
SCRIPT = (Path(__file__).resolve().parents[1] / "public" / "table.js").read_text("utf8")


def scenario(browser, lang):
    ctx = browser.new_context(service_workers="block")
    start = f"{ORIGIN}/{lang}/recipe/punch"
    table = f"{ORIGIN}/{lang}/table"

    def offline(route):
        if route.request.url == start:
            return route.fulfill(content_type="text/html", body=f"""
              <button hidden data-table-start="punch" data-table-href="/{lang}/table"
                data-storage="storage" data-full="full">Add</button><span hidden role="status"></span>
              <script src="/table.js"></script>""")
        if route.request.url == ORIGIN + "/table.js":
            return route.fulfill(content_type="application/javascript", body=SCRIPT)
        if route.request.url == table:
            return route.fulfill(content_type="text/html", body="<main>table</main>")
        return route.abort()

    ctx.route("**/*", offline)
    page = ctx.new_page()
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    action = page.locator("[data-table-start]")
    full = [dict(id=str(n), servings=1) for n in range(30)]
    existing = [dict(id="punch", servings=3)] + full[1:]
    for items, warning in [([], ""), (existing, ""), (full, "full"), ([], "storage")]:
        page.goto(start)
        page.evaluate("list => localStorage.setItem('racion.table', JSON.stringify(list))", items)
        if warning == "storage":
            page.evaluate("() => { Storage.prototype.setItem = () => { throw Error('blocked') } }")
        action.click()
        if warning:
            expect(page.get_by_role("status")).to_have_text(warning)
            expect(page).to_have_url(start)
        else:
            expect(page).to_have_url(table)
        after = page.evaluate("JSON.parse(localStorage.getItem('racion.table'))")
        assert after == (items if items or warning else [dict(id="punch", servings=0)])
    assert not errors, errors
    ctx.close()
    print(lang, "OK")


if __name__ == "__main__":
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(channel="chrome", headless=True)
        for language in ("de", "it"):
            scenario(chrome, language)
        chrome.close()
