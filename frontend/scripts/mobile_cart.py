"""После npm run build: python scripts/mobile_cart.py (Playwright + Chrome)."""
import os

from playwright.sync_api import expect, sync_playwright

from browser_errors import SITE
from kuper_card import Shopping


def check_button(button, label):
    expect(button).to_be_visible()
    expect(button).to_be_enabled()
    expect(button).to_have_accessible_name(label)
    expect(button).to_have_text(label, use_inner_text=True)
    expect(button).to_be_in_viewport(ratio=1)
    # Проверяем также края кнопки, по центру Playwright нажмёт и при частичном перекрытии.
    assert button.evaluate("""button => {
        const r = button.getBoundingClientRect();
        return button.scrollWidth <= button.clientWidth && button.scrollHeight <= button.clientHeight &&
            [r.left + 2, r.left + r.width / 2, r.right - 2].every(x =>
                button.contains(document.elementFromPoint(x, r.top + r.height / 2)));
    }"""), label


def check(browser, width, height):
    f = Shopping(browser, "normal")
    f.context.add_cookies([dict(name="racion_analytics", value="0", url=SITE)])
    f.page.set_viewport_size(dict(width=width, height=height))
    page = f.visit("/plan/test?mode=shop")
    expect(page.locator(".wk-search input")).to_be_visible()
    page.evaluate("document.fonts.ready")

    mobile = width <= 760
    bar = page.locator(".wk-jump")
    desktop = page.locator(".wk-status .wk-primary")
    cart = bar.locator("button:nth-child(2)") if mobile else desktop
    controls = bar if mobile else page.locator(".wk-status")
    departments = controls.get_by_role("button", name="Отделы", exact=True)
    expect(desktop if mobile else bar).to_be_hidden()
    check_button(cart, "Собрать корзину")
    check_button(departments, "Отделы")
    if mobile:
        assert bar.evaluate("el => Math.abs(el.getBoundingClientRect().bottom - innerHeight) < 1")
        assert bar.locator("button").evaluate_all("""buttons => {
            const rects = buttons.map(b => b.getBoundingClientRect());
            return rects.every((r, i) => !i || rects[i-1].right <= r.left);
        }"""), width

    dialog = page.locator("dialog[open]")
    cart.click()
    expect(dialog).to_have_count(1)
    expect(dialog.locator(".cart__list")).to_contain_text("Рис")
    dialog.get_by_role("button", name="Закрыть", exact=True).click()
    expect(dialog).to_have_count(0)
    departments.click()
    expect(dialog.locator("h2")).to_have_text("Отделы")
    dialog.locator(".wk-action", has_text="Крупы").click()
    expect(dialog).to_have_count(0)
    expect(page.locator("#wk-group-grains h2")).to_be_in_viewport()
    check_button(cart, "Собрать корзину")

    page.evaluate("dispatchEvent(new Event('pagehide'))")
    page.wait_for_timeout(200)
    places = [e.get("props", {}).get("place") for e in f.events if e["name"] == "cart_open_sheet"]
    assert places == ["mobile_bar" if mobile else "status"], (width, places)
    assert not any(e["name"] == "store_mode_on" for e in f.events), width
    f.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL", "chrome"))
        for width, height in ((320, 568), (390, 844), (1366, 900)):
            check(browser, width, height)
            print(width, "ok", flush=True)
        browser.close()
