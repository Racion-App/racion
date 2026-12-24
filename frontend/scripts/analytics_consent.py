"""Проверка согласия без отправки статистики. Необязательный аргумент — локальная копия gtag.js."""
from pathlib import Path
import os
import sys
from urllib.parse import parse_qs, unquote, urlsplit

from playwright.sync_api import sync_playwright

STATIC = Path(__file__).resolve().parents[1] / 'public'
ORIGIN = 'https://racion.app'
TAG = 'G-ZEB40NL4XZ'
PRIVATE = 'PRIVATE_CANARY'


def run(browser, library, slow=True):
    ctx = browser.new_context(locale='ru', service_workers='block', viewport={'width': 390, 'height': 850})
    network, errors = [], []
    held = []

    def serve(route):
        req = route.request
        u = urlsplit(req.url)
        if u.hostname == 'racion.app':
            if req.resource_type == 'document':
                meta = '<meta name="private-table" content="1">' if u.path.startswith('/potluck/') else ''
                route.fulfill(content_type='text/html', body=f'''<!doctype html><meta charset="utf-8">
<title>{PRIVATE}</title>{meta}<link rel="canonical" href="{ORIGIN}{u.path}">
<script defer src="/consent.js"></script><script defer src="/ga4.js"></script>
<button data-change-analytics>Change</button>''')
            elif u.path in ('/ga4.js', '/consent.js'):
                route.fulfill(path=STATIC / u.path[1:], content_type='application/javascript')
            else:
                route.fulfill(status=404)
            return
        network.append((req.url, req.post_data or '', req.headers.get('referer', '')))
        if u.hostname == 'www.googletagmanager.com' and u.path == '/gtag/js':
            held.append(route)
        elif u.hostname == 'mc.yandex.ru' and u.path == '/metrika/tag.js':
            route.fulfill(content_type='application/javascript', body='/* offline */')
        else:
            route.fulfill(status=204)

    def tags():
        return [urlsplit(url).hostname for url, _, _ in network if '/gtag/js' in url or '/metrika/tag.js' in url]

    ctx.route('**/*', serve)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    menu = ORIGIN + '/ja?s=3&dish=' + PRIVATE + '#' + PRIVATE
    for legacy in (None, '0', '1'):
        ctx.clear_cookies()
        if legacy:
            ctx.add_cookies([dict(url=ORIGIN, name='racion_analytics', value=legacy)])
        page.goto('about:blank')
        page.goto(menu, referer=ORIGIN + '/plan/' + PRIVATE)
        assert page.locator('.consent').count() == 1, (legacy, errors, page.evaluate('document.cookie'), page.url)
        page.evaluate("racionGaEvent('quiz_step', {step:2})")
        assert not network and page.evaluate('!window.ym && !window.dataLayer')
        if not legacy:
            page.locator('[data-c="settings"]').click()
            page.locator('[data-c="0"]').click()
            page.reload()
            assert not page.locator('.consent').count() and not network
    page.locator('[data-c="settings"]').click()
    page.locator('[data-switch="site"]').click()
    page.locator('[data-switch="extra"]').click()
    page.locator('[data-c="save"]').click()
    page.wait_for_timeout(160)
    assert sorted(tags()) == ['mc.yandex.ru', 'www.googletagmanager.com'], tags()
    if not slow:
        held.pop().fulfill(content_type='application/javascript', body=library)
        page.wait_for_timeout(500)
    page.evaluate("""token => {
        const props = {source:'recipe', step:3, id:token, goal:token, age:token, store:token,
                       recipePreferred:true, recipeIncluded:false, budgetValue:token};
        window.dispatchEvent(new Event('racion:route-ready'));
        for (const n of ['quiz_step','quiz_step','secret','plan_submit','plan_created']) racionGaEvent(n, props);
        racionYmGoal('plan_created', props);
        history.pushState(null, '', '/ja/plan/' + token);
        window.dispatchEvent(new Event('racion:route-ready'));
        racionGaEvent('plan_created', props);
        racionYmGoal('secret');
    }""", PRIVATE)
    data = page.evaluate('dataLayer.filter(args=>args[0]).map(args=>Array.from(args))')
    assert [a[1] for a in data if a[0] == 'event'] == ['page_view', 'quiz_step', 'plan_submit', 'plan_created']
    assert data[-1][-1]['recipe_included'] == 0 and data[-1][-1]['recipe_priority'] == 1
    assert PRIVATE not in str(data) and not page.evaluate('window["ga-disable-' + TAG + '"] || false')
    ym = page.evaluate('ym.a.map(args=>Array.from(args))')
    assert PRIVATE not in str(ym) and 'secret' not in str(ym)
    assert ym[0][2]['webvisor'] is False and ym[0][2]['defer'] is True
    assert [a[1] for a in ym] == ['init', 'hit', 'reachGoal']
    if held:
        held.pop().fulfill(content_type='application/javascript', body=library or '/* offline */')
    if library:
        page.wait_for_timeout(2500)
        events = []
        for url, post, ref in network:
            for body in post.splitlines() or ['']:
                args = parse_qs(urlsplit(url).query + '&' + body)
                if 'en' in args:
                    assert args.get('tid') == [TAG] and args.get('dl') == [ORIGIN + '/ja']
                    events.extend(args['en'])
        print('gtag events', events)
        assert events.count('plan_created') == 1 and events.count('page_view') == 1
    assert PRIVATE not in unquote(str(network)), [urlsplit(n[0]).path for n in network if PRIVATE in unquote(str(n))]
    total = len(tags())
    for path in ('/plan/' + PRIVATE, '/login', '/potluck/test', '/fitness', '/me', '/recipe/u_personal'):
        page.goto(ORIGIN + path)
        assert len(tags()) == total and page.evaluate('!window.ym && !window.dataLayer'), path
    page.goto(ORIGIN + '/ja/recipe/test?x=' + PRIVATE, wait_until='domcontentloaded')
    page.wait_for_timeout(160)
    assert len(tags()) == total + 2
    held.pop().fulfill(content_type='application/javascript', body='/* offline */')
    assert page.evaluate('dataLayer.at(-1)[2].page_location') == ORIGIN + '/ja/recipe/test'
    page.evaluate("""token => {
        const a = document.createElement('a');
        a.dataset.planEntry = 'recipe';
        a.href = '/ja?s=1&source=recipe&dish=' + token;
        document.body.append(a);
        window.addEventListener('click', e => e.preventDefault(), {once:true});
        a.click();
    }""", PRIVATE)
    click = page.evaluate('Array.from(dataLayer.at(-1))')
    assert click[1] == 'planner_click' and click[2]['entry_point'] == 'recipe'
    assert PRIVATE not in str(click)
    page.evaluate("window.dispatchEvent(new Event('racion:table-start'))")
    table = page.evaluate('Array.from(dataLayer.at(-1))')
    assert table[1] == 'table_click' and table[2]['entry_point'] == 'recipe'
    assert PRIVATE not in str(table)
    legal = ctx.new_page()
    legal.goto(ORIGIN + '/privacy')
    legal.locator('[data-change-analytics]').click()
    with page.expect_event('load'):
        legal.locator('[data-c="0"]').click()
    assert page.evaluate('!window.ym && !window.dataLayer') and len(tags()) == total + 2
    assert not errors, errors
    ctx.close()
    print('OK consent, legacy choices, opt-out across tabs, private routes and event fields, slow =', slow)


def opt_out(browser):
    """Проверяем все режимы с заменой внешних тегов и ответа о регионе."""
    ctx = browser.new_context(locale='ru', service_workers='block', viewport={'width': 390, 'height': 820})
    visits, scripts, checks, late = [], [], [], []
    mode = 'ru'

    def serve(route):
        req = route.request
        u = urlsplit(req.url)
        if u.hostname == 'racion.app':
            if req.resource_type == 'document':
                return route.fulfill(content_type='text/html', body=f'''<!doctype html><meta charset="utf-8">
<link rel="canonical" href="{ORIGIN}{u.path}">
<script defer src="/consent.js"></script><script defer src="/ga4.js"></script>
<button data-change-analytics>Change</button>''')
            if u.path in ('/ga4.js', '/consent.js'):
                return route.fulfill(path=STATIC / u.path[1:], content_type='application/javascript')
            if u.path == '/api/analytics-policy':
                checks.append(mode)
                assert 'referer' not in req.headers
                if mode == 'late':
                    late.append(route)
                    return
                if mode == 'error':
                    return route.fulfill(status=503)
                return route.fulfill(json={'basicMetrika': mode == 'ru', 'fullAnalytics': mode == 'full'})
            if u.path == '/api/events':
                assert not any(k in req.all_headers() for k in ('cookie', 'referer'))
                assert req.post_data_json == {'sid': 'anon', 'events': [{'name': 'public_page_view'}]}
                visits.append(1)
                return route.fulfill(status=204)
            return route.fulfill(status=404)
        scripts.append(u.hostname)
        return route.fulfill(content_type='application/javascript', body='/* offline */')

    ctx.route('**/*', serve)
    p = ctx.new_page()
    p.set_default_timeout(4000)
    url = ORIGIN + '/recipe/test'
    ctx.add_cookies([dict(url=ORIGIN, name='test', value=PRIVATE)])
    p.goto(url)
    p.wait_for_function('window.ym?.a?.length === 2')
    assert p.evaluate("!window.dataLayer && !document.cookie.includes('racion_analytics=1')")
    assert 'Яндекс Метрика' in p.locator('.consent').inner_text()
    assert p.locator('[data-c="ok"]').inner_text() == 'Хорошо'
    p.locator('[data-c="settings"]').click()
    panel = p.locator('dialog.analytics-settings')
    assert panel.is_visible()
    assert panel.locator('[data-switch="site"]').get_attribute('aria-checked') == 'true'
    assert panel.locator('[data-switch="extra"]').get_attribute('aria-checked') == 'false'
    p.keyboard.press('Escape')
    assert not panel.count() and p.locator('.consent').is_visible()
    opts = p.evaluate('ym.a[0][2]')
    assert not any(opts[k] for k in ('webvisor', 'clickmap', 'accurateTrackBounce', 'trackLinks'))
    p.evaluate("racionYmGoal('quiz_step_1'); racionGaEvent('quiz_step', {step:1})")
    assert p.evaluate('ym.a.length') == 2 and len(visits) == 1
    p.locator('[data-change-analytics]').click()
    panel.locator('[data-switch="extra"]').click()
    assert not p.evaluate('!!window.dataLayer')
    panel.locator('[data-c="save"]').click()
    p.wait_for_function('window.dataLayer?.length')
    assert p.evaluate("ym.a.filter(a=>a[1]==='hit').length") == 1 and len(visits) == 1
    assert p.evaluate("dataLayer.filter(a=>a[1]==='page_view').length") == 1
    p.reload()
    p.wait_for_function("window.ym?.a?.[0][2].webvisor === true")
    assert len(checks) == 1
    p.locator('[data-change-analytics]').click()
    with p.expect_event('load'):
        p.locator('[data-c="0"]').click()
    assert p.evaluate('!window.ym && !window.dataLayer')
    baseline = (len(scripts), len(visits), len(checks))
    p.reload()
    assert baseline == (len(scripts), len(visits), len(checks))

    for mode in ('off', 'error', 'late', 'ru'):
        ctx.clear_cookies()
        p.goto(ORIGIN + '/?s=1&dish=' + PRIVATE)
        p.wait_for_timeout(170)
        assert checks[-1] == mode
        if mode == 'ru':
            assert p.evaluate('!!window.ym && !window.dataLayer')
            p.evaluate('localStorage.setItem("racion.sid", "test")')
        else:
            assert p.evaluate('!window.ym && !window.dataLayer')
        p.locator('[data-c="settings"]').click()
        p.locator('[data-c="0"]').click()
        if mode == 'late':
            late.pop().fulfill(json={'basicMetrika': True})
            p.wait_for_timeout(120)
            assert p.evaluate('!window.ym')
        if mode == 'ru':
            assert p.evaluate("ym.a.map(a=>a[1])") == ['destruct']
            assert p.evaluate('localStorage.getItem("racion.sid")') is None
        baseline = (len(scripts), len(visits), len(checks))
        p.evaluate("window.dispatchEvent(new Event('racion:route-ready')); racionYmGoal('quiz_step_1')")
        p.reload()
        assert baseline == (len(scripts), len(visits), len(checks))

    for mode in ('off', 'late', 'error', 'full'):
        ctx.clear_cookies()
        script_count = len(scripts)
        views = len(visits)
        p.goto(url)
        p.wait_for_timeout(140)
        assert p.locator('.consent [data-decline]').count() == int(mode != 'full')
        if mode == 'full':
            p.wait_for_function('window.ym?.a?.[0][2].webvisor === true && window.dataLayer?.length')
            assert 'Включены' in p.locator('.consent').inner_text()
            assert p.evaluate('racionAnalyticsChoice()') == 'pending'
            assert len(scripts) == script_count + 2
            assert not any(c['name'].startswith('racion_analytics') for c in ctx.cookies())
            p.locator('[data-c="settings"]').click()
            assert panel.locator('[data-switch="extra"]').get_attribute('aria-checked') == 'true'
            p.keyboard.press('Escape')
        else:
            assert len(scripts) == script_count
        p.locator('[data-c="ok"]').click()
        assert p.evaluate('racionAnalyticsChoice()') == 'granted' and not p.locator('.consent').count()
        if mode == 'late':
            late.pop().fulfill(json={'fullAnalytics': True})
        p.wait_for_function('window.ym?.a?.length === 2 && window.dataLayer?.length')
        assert len(scripts) == script_count + 2
        assert p.evaluate("dataLayer.filter(a=>a[1]==='page_view').length") == 1 and len(visits) == views + 1
        p.reload()
        p.wait_for_function('window.ym?.a?.[0][2].webvisor === true')
        assert len(scripts) == script_count + 4 and not p.locator('.consent').count()
        p.locator('[data-change-analytics]').click()
        panel.locator('[data-switch="site"]').click()
        assert panel.locator('[data-switch="extra"]').is_disabled()
        with p.expect_event('load'):
            panel.locator('[data-c="save"]').click()
        assert p.evaluate('racionAnalyticsChoice()') == 'denied'

    for mode in ('full', 'late'):
        ctx.clear_cookies()
        p.goto(ORIGIN + '/?s=1&dish=' + PRIVATE)
        p.wait_for_timeout(130)
        if mode == 'full':
            p.wait_for_function('window.ym?.a?.length === 2 && window.dataLayer?.length')
            assert p.evaluate("ym.a[0][2].webvisor === false")
            assert PRIVATE not in str(p.evaluate('JSON.stringify(window.dataLayer)'))
        p.locator('[data-c="settings"]').click()
        if mode == 'late':
            panel.locator('[data-c="0"]').click()
            late.pop().fulfill(json={'fullAnalytics': True})
            p.wait_for_timeout(180)
            assert p.evaluate('!window.ym && !window.dataLayer')
        else:
            panel.locator('[data-switch="extra"]').click()
            with p.expect_event('load'):
                panel.locator('[data-c="save"]').click()
            assert p.evaluate('racionAnalyticsChoice()') == 'basic'
            p.goto(url)
            assert p.evaluate('!window.ym && !window.dataLayer')
            assert not p.locator('.consent').count()
    # Отказ до ответа о стране сохраняется и при переезде в страну с автозапуском.
    ctx.clear_cookies()
    mode = 'late'
    p.goto(url)
    p.locator('.consent [data-decline]').click()
    before = len(scripts), len(visits), len(checks)
    late.pop().fulfill(json={'fullAnalytics': True})
    p.wait_for_timeout(120)
    mode = 'full'
    p.goto(ORIGIN + '/ja/recipe/test')
    assert before == (len(scripts), len(visits), len(checks))
    assert p.evaluate('racionAnalyticsChoice() === "denied" && !window.ym && !window.dataLayer')

    # Настройки в браузере без записи cookie, включая повторную загрузку и отзыв.
    ctx.clear_cookies()
    mode = 'full'
    blocked = ctx.new_page()
    blocked.add_init_script("Object.defineProperty(document, 'cookie', {get:()=>'',set:()=>{}})")
    blocked.goto(url)
    blocked.wait_for_function('window.ym && window.dataLayer')
    blocked.locator('[data-c="settings"]').click()
    blocked.locator('[data-switch="extra"]').click()
    with blocked.expect_event('load'):
        blocked.locator('[data-c="save"]').click()
    assert blocked.evaluate('racionAnalyticsChoice() === "basic" && !window.ym && !window.dataLayer')
    blocked.locator('[data-change-analytics]').click()
    blocked.locator('[data-c="0"]').click()
    blocked.reload()
    assert blocked.evaluate('racionAnalyticsChoice() === "denied" && !window.ym && !window.dataLayer')
    blocked.evaluate('localStorage.clear()')
    blocked.close()
    # Сброс действует даже в регионе с автозапуском и после показа старого напоминания.
    def counts():
        return len(scripts), len(visits), len(checks)

    def verify_reset():
        assert p.locator('.consent[data-renew]').is_visible()
        assert p.locator('.consent [data-decline]').is_visible()
        assert p.locator('.consent [data-c="ok"]').is_visible()
        assert p.evaluate('racionAnalyticsChoice() === "denied" && !window.ym && !window.dataLayer')
        p.evaluate("window.dispatchEvent(new Event('racion:route-ready')); racionGaEvent('quiz_step', {step:2})")
        assert p.evaluate("!localStorage.getItem('racion.sid')")

    baseline = counts()
    for cookie in ('racion_analytics', 'racion_analytics_choice', 'racion_analytics_review', 'racion_analytics_v2'):
        ctx.clear_cookies()
        p.evaluate('localStorage.clear()')
        ctx.add_cookies([dict(url=ORIGIN, name=cookie, value='2026-12' if cookie.endswith('review') else '1')])
        p.goto(url)
        verify_reset()
        p.reload()
        verify_reset()
        assert baseline == counts()
    ctx.clear_cookies()
    for key in ('deniedUntil', 'siteOnlyUntil', 'review'):
        p.evaluate("""key => {
            localStorage.clear();
            localStorage.setItem('racion.analytics.' + key, key === 'review' ? '2026-12' : Date.now()+60000);
        }""", key)
        p.goto(url)
        verify_reset()
        p.locator('[data-decline]').click()
        p.reload()
        assert not p.locator('.consent').count() and baseline == counts()
        ctx.clear_cookies()
    p.evaluate('localStorage.clear()')
    for path in ('/privacy', '/plan/' + PRIVATE, '/login', '/me', '/recipe/u_personal'):
        p.goto(ORIGIN + path)
        assert baseline == counts()
    for value, state in [('0', 'denied'), ('basic', 'basic'), ('1', 'granted')]:
        ctx.clear_cookies()
        p.evaluate("""() => {
            localStorage.clear();
            localStorage.setItem('racion.analytics.review','2026-12');
            localStorage.setItem('racion.sid','old');
            localStorage.setItem('racion.lang','ru');
        }""")
        ctx.add_cookies([dict(url=ORIGIN, name=k, value=value) for k in ('racion_analytics', 'racion_analytics_choice')])
        ctx.add_cookies([dict(url=ORIGIN, name='racion_analytics_review', value='2026-12'),
                         dict(url=ORIGIN, name='test_session', value='preserved', httpOnly=True)])
        start = counts()
        p.goto(url)
        verify_reset()
        legacy = {c['name']: c['value'] for c in ctx.cookies()}
        assert legacy['racion_analytics'] == '0' and 'racion_analytics_v2' not in legacy
        if value != '0':
            assert legacy['racion_analytics_choice'] == 'renew'
            assert p.evaluate("localStorage.getItem('racion.analytics.changed')") == '0:reset'
        p.locator('[data-c="settings"]').click()
        for switch in ('site','extra'):
            assert panel.locator(f'[data-switch="{switch}"]').get_attribute('aria-checked') == 'false'
        p.keyboard.press('Escape')
        p.goto(ORIGIN + '/ja/recipe/test')
        verify_reset()
        p.reload()
        verify_reset()
        assert start == counts()
        if value == '0':
            p.locator('[data-decline]').click()
        elif value == 'basic':
            p.locator('[data-c="settings"]').click()
            panel.locator('[data-switch="site"]').click()
            panel.locator('[data-c="save"]').click()
        else:
            p.locator('[data-c="ok"]').click()
        p.wait_for_timeout(120)
        assert p.evaluate('racionAnalyticsChoice()') == state and not p.locator('.consent').count()
        assert counts() == (start[0] + (2 if value == '1' else 0), start[1] + int(value != '0'), start[2])
        cookies = {c['name']: c['value'] for c in ctx.cookies()}
        assert cookies['racion_analytics_v2'] == value and 'racion_analytics_review' not in cookies
        assert cookies['test_session'] == 'preserved' and p.evaluate("localStorage.getItem('racion.lang')") == 'ru'
        p.goto(url)
        assert not p.locator('.consent').count() and p.evaluate('racionAnalyticsChoice()') == state

    # Изменить прежний отказ можно только явным выбором.
    ctx.clear_cookies()
    p.evaluate('localStorage.clear()')
    ctx.add_cookies([dict(url=ORIGIN, name='racion_analytics_choice', value='0')])
    start = len(scripts), len(visits), len(checks)
    p.goto(url)
    p.locator('[data-c="settings"]').click()
    panel.locator('[data-switch="site"]').click()
    panel.locator('[data-switch="extra"]').click()
    assert start == (len(scripts), len(visits), len(checks))
    panel.locator('[data-c="save"]').click()
    p.wait_for_function('window.ym && window.dataLayer')
    assert p.evaluate('racionAnalyticsChoice()') == 'granted'
    assert len(visits) == start[1] + 1 and len(scripts) == start[0] + 2
    another = ctx.new_page()
    another.goto(ORIGIN + '/privacy')
    assert not another.locator('.consent').count()
    another.locator('[data-change-analytics]').click()
    with p.expect_event('load'):
        another.locator('[data-c="0"]').click()
    assert p.evaluate('racionAnalyticsChoice() === "denied" && !window.ym && !window.dataLayer')
    assert not p.locator('.consent').count()
    print('OK reset, no events before choice, new answers persist, cross-tab opt-out')
    ctx.close()
    print('OK public views, opt-in and automatic modes, OK without duplicates, settings, withdrawal, late responses')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL', 'chrome'),
            args=['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'])
        library = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else None
        run(browser, library)
        opt_out(browser)
        if library:
            run(browser, library, slow=False)
        browser.close()
