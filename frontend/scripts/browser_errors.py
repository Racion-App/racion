"""После npm run build: python scripts/browser_errors.py (Playwright + Chrome)."""
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

FRONT = Path(__file__).resolve().parents[1]
DIST = FRONT / "dist"
SITE = "https://racion.test"
COUNTRY = dict(code="RU", label="Россия", currency="RUB", locale="ru-RU", symbol="₽", decimals=0)
META = dict(countries=[COUNTRY], stores=[], goals=[], equipment=[], ingredients=[], regions=[],
            budgetPresets=[], allergens=[dict(id="nuts", label="Орехи")],
            excludePresets=[dict(id="meat", kind="tag", label="Мясо")],
            slots=[dict(id="breakfast", label="Завтрак"), dict(id="snack", label="Перекус")])
WEEK = dict(startDate="2026-12-14", country=COUNTRY, store="Тест", cost=100, portions=2, items=1, checked=0)


class Fixture:
    def __init__(self, browser):
        self.context = browser.new_context(locale="ru-RU", service_workers="block")
        self.page = self.context.new_page()
        self.page.set_default_timeout(5000)
        self.errors = []
        self.events = []
        self.docs = 0
        self.missing = 0
        self.delete_status = 404
        self.plans = [dict(WEEK, id="mine", title="Моя неделя"), dict(WEEK, id="shared", title="Общая", shared=True)]
        self.context.route("**/*", self.serve)
        self.page.on("pageerror", lambda exc: self.errors.append(exc.message))
        self.page.add_init_script("""localStorage.setItem("racion.welcomed", "1");
            Object.defineProperty(window, 'sessionStorage', {get() {throw new DOMException('blocked', 'SecurityError')}});
            Object.defineProperty(navigator, 'sendBeacon', {value: undefined});
        """)

    def serve(self, route):
        url = urlsplit(route.request.url)
        path = url.path
        if url.hostname != "racion.test":
            return route.abort()
        if route.request.is_navigation_request():
            self.docs += 1
            return route.fulfill(path=DIST / "index.html")
        if path.startswith("/assets/CookMode-") and self.docs <= self.missing:
            return route.fulfill(status=404, body="missing")
        if path.startswith("/api/locales/"):
            return route.fulfill(path=FRONT.parent / "backend/locales" / (path.split("/")[-1] + ".json"))
        if path == "/api/events":
            self.events.extend(route.request.post_data_json["events"])
            return route.fulfill(status=204, body="")
        if path == "/api/plans/mine" and route.request.method == "DELETE":
            if self.delete_status == 404:
                self.plans = self.plans[1:]
            return route.fulfill(status=self.delete_status, json={})
        if path == "/api/plans" and route.request.method == "POST":
            return route.fulfill(status=503, json={})
        if path.startswith("/api/"):
            data = {
                "/api/locales": [dict(code="ru", name="Русский", country="RU", hash="1")],
                "/api/meta": META,
                "/api/me": dict(user=dict(id="user", name="Тест", email="test@example.org")),
                "/api/me/plans": self.plans,
                "/api/me/family": dict(adults=[], kids=[], accounts=[]),
                "/api/rsya": dict(enabled=False),
                "/api/recipes/soup": dict(title="Суп", tags=[], ingredients=[], steps=["Варите 10 минут."]),
            }
            return route.fulfill(json=data.get(path, []))
        file = DIST / path.lstrip("/")
        return route.fulfill(path=file) if file.is_file() else route.fulfill(status=404, body="")

    def visit(self, path):
        self.page.goto(SITE + path, wait_until="domcontentloaded")
        return self.page

    def close(self):
        self.context.close()
        assert not self.errors, self.errors


def translate(page):
    # Переводчики подменяют текстовые узлы внутри кнопок на новые элементы.
    page.evaluate("""() => {
      for (const button of document.querySelectorAll('button.chip, .actionbar button')) {
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        for (const node of nodes) {
          const font = document.createElement('font');
          font.textContent = node.data;
          node.replaceWith(font);
        }
      }
    }""")


def quiz(browser):
    f = Fixture(browser)
    page = f.visit("/?s=4")
    for label in ["Орехи", "Мясо", "Перекус"]:
        chip = page.get_by_role("button", name=label, exact=True)
        expect(chip).to_be_visible()
        translate(page)
        chip.click()
        expect(chip).to_have_attribute("aria-pressed", "true")
        expect(chip.locator("svg")).to_have_count(1)
        page.locator(".actionbar .btn-primary").click()
    page.locator("#budget").fill("600")
    translate(page)
    page.locator(".actionbar .btn-primary").click()
    expect(page.locator(".quiz .error-inline")).to_be_visible()
    expect(page.locator(".actionbar .btn-primary")).to_be_enabled()
    f.close()


def account(browser):
    f = Fixture(browser)
    page = f.visit("/me")
    expect(page.locator(".planrow")).to_have_count(2)
    expect(page.locator(".planrow__del")).to_have_count(1)
    for status in (500, 404):
        f.delete_status = status
        page.locator(".planrow__del").click()
        page.locator("dialog.confirm .btn-danger").click()
        expect(page.locator(".toast")).to_be_visible()
        expect(page.locator(".planrow")).to_have_count(2 if status == 500 else 1)
    expect(page.locator(".planrow__del")).to_have_count(0)
    f.close()


def modules(browser):
    files = [p.name for p in (DIST / "assets").glob("*.js")]
    assert "app.js" in files
    assert any(f.startswith("CookMode-") for f in files)
    assert all(f == "app.js" or re.search(r"-[\w-]{8}\.js$", f) for f in files)
    for misses in [0, 1, 2]:
        f = Fixture(browser)
        f.missing = misses
        page = f.visit("/cook/soup")
        if misses == 2:
            retry = page.locator("button", has_text="Попробовать снова")
            expect(retry).to_be_visible()
            assert f.docs == 2
            retry.click()
            expect(page.locator(".cook__title")).to_have_text("Суп")
        else:
            expect(page.locator(".cook__title")).to_have_text("Суп")
        assert f.docs == 1 + misses, (misses, f.docs)
        f.close()


def diagnostics(browser):
    f = Fixture(browser)
    page = f.visit("/login?reset=testsecret")
    expect(page.locator(".auth")).to_be_visible()
    with page.expect_response("**/api/events"):
        page.evaluate("""() => {
            for (let i=0; i<10; i++) dispatchEvent(new ErrorEvent('error', {message:'Script error.'}));
            for (const message of ['Skipping view transition because skipTransition() was called.',
                'Transition was aborted because of invalid state. ViewTransition opt-in disabled',
                'Transition was aborted because of invalid state. Viewport size changed', 'Actual error']) {
              dispatchEvent(new PromiseRejectionEvent('unhandledrejection', {reason:new Error(message), promise:Promise.resolve()}));
            }
            const error = new Error('Underlying error');
            error.stack += " at " + location.href;
            dispatchEvent(new ErrorEvent('error', {message:'Uncaught ', error}));
            dispatchEvent(new Event('pagehide'));
        }""")
    reports = [e["props"] for e in f.events if e["name"] == "js_error"]
    assert sorted(e["message"] for e in reports) == ["Actual error", "Script error. ×10", "Underlying error"], reports
    assert all(e["url"] == "/login" and "testsecret" not in json.dumps(e) for e in reports)
    f.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL", "chrome"))
        for check in [quiz, account, modules, diagnostics]:
            check(browser)
            print(check.__name__, "ok")
        browser.close()
