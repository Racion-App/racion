"""Локальная проверка настроек и цен в серверной разметке. Сборка не требуется."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


PUBLIC = Path(__file__).resolve().parents[1] / "public"
ROW = """
<div data-shop-row data-need="100" data-size="1000" data-weight="true" data-measure="g" data-price="104">
  <input type="checkbox"><b data-shop-qty></b><span data-shop-cost></span>
  <small class="shop-check__left"><span></span></small>
</div>"""
PAGE = """<!doctype html><html lang="ja"><meta charset="utf-8">
<button data-preferences="country">国</button>
<script type="application/json" id="pref-data">
{"country":"JP","lang":"ja","languages":[{"Lang":"ja","Name":"日本語"}],"hintJP":"価格は目安です。","save":"保存"}
</script>
<main class="pages"><aside class="catside">
<div data-price-slider data-symbol="¥" data-decimals="0" data-min="0" data-max="5000">
  <input data-price-min value="0"><input data-price-max value="1234">
</div>
<output data-price-out data-upto="{0}以下" data-range="{0}–{1}"></output>
</aside></main>
<span id="portions-out">1</span><div class="ings" data-u-g="g"></div>
<div data-shop-check data-locale="ja-JP" data-prefix="true" data-symbol="¥" data-decimals="0">
  <div class="shop-check__controls"><button data-shop-clear></button></div>
  <output data-shop-total></output>""" + ROW * 2 + "</div></html>"


def check(browser):
    context = browser.new_context(service_workers="block")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def serve(route):
        url = urlsplit(route.request.url)
        if url.hostname == "racion.test" and url.path == "/ja/recipes":
            return route.fulfill(content_type="text/html", body=PAGE)
        if url.hostname == "racion.test" and url.path == "/api/meta":
            return route.fulfill(json={"countries": [dict(code="JP", label="日本", currency="JPY", symbol="¥")],
                                       "regions": [], "stores": []})
        return route.abort()

    context.route("**/*", serve)
    page.goto("https://racion.test/ja/recipes")
    page.add_script_tag(path=PUBLIC / "preferences.js")
    page.add_script_tag(path=PUBLIC / "ssr.js")
    expect(page.locator("[data-price-out]")).to_have_text("¥1,234以下")
    page.locator("[data-price-min]").fill("500")
    expect(page.locator("[data-price-out]")).to_have_text("¥500–¥1,234")
    expect(page.locator("[data-shop-total]")).to_have_text("≈ ¥20")
    page.locator("[data-shop-row] input").first.check()
    expect(page.locator("[data-shop-total]")).to_have_text("≈ ¥10")
    page.locator("[data-preferences]").click()
    page.locator(".pref-option").click()
    expect(page.locator(".pref-hint").first).to_have_text("価格は目安です。")
    page.locator(".pref-save").click()
    cookies = {c["name"]: c["value"] for c in context.cookies()}
    assert cookies["racion_country"] == "JP" and cookies["racion_country_chosen"] == "1"
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL", "chrome"),
                                    args=["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND"])
        check(chrome)
        chrome.close()
