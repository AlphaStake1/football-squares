"""Run with Python Playwright and Node, optionally setting CHROMIUM_PATH.

Uses an ephemeral loopback-only server and a fresh browser context. No access
to existing game saves or the running user's server is required.
"""

import json
import os
from contextlib import contextmanager
from pathlib import Path
from subprocess import PIPE, Popen
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SECTIONS = "overview wallets transfers pages finances security users health management".split()


@contextmanager
def server():
    code = """import { makeServer } from './tools/local.mjs';
      const s = makeServer().listen(0, '127.0.0.1', () => console.log(s.address().port))"""
    proc = Popen(["node", "--input-type=module", "-e", code], cwd=ROOT, stdout=PIPE, text=True)
    try:
        port = int(proc.stdout.readline().strip())
        yield f"http://127.0.0.1:{port}"
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def nav(page, section):
    anchor = page.locator(f'nav a[href="#{section}"]')
    anchor.click()
    expect(anchor).to_have_attribute("aria-current", "page")


def do(page, cmd, key=None):
    selector = f'[data-do="{cmd}"]'
    if key:
        selector += f'[data-id="{key}"]'
    page.locator(selector).first.click()


def shape(page, label):
    problems = page.evaluate("""() => {
        const errors = []
        if (document.documentElement.scrollWidth > innerWidth) errors.push('horizontal page scroll')
        for (const el of document.querySelectorAll('a, button, select, input')) {
            if (el.closest('.scroll')) continue
            const r = el.getBoundingClientRect()
            if (r.width && (r.left < -1 || r.right > innerWidth + 1)) errors.push(el.outerHTML.slice(0, 80))
        }
        return errors
    }""")
    assert not problems, (label, problems)


def populate(page):
    page.evaluate("""async () => {
        const engine = await import('/play/engine.mjs')
        const proof = await import('/play/proof.mjs')
        const { createSession } = await import('/play/sessions.mjs')
        const { fixturesForWeek } = await import('/play/season-fixtures.mjs')
        let game = engine.lock(engine.toggle(engine.createGame(789,1), 17))
        for (let i = 0; i < 4; i++) game = engine.advance(game)
        const salt = '0123456789abcdef'.repeat(2)
        const digest = await proof.commitment(game.seed, game.match, salt)
        const weekly = createSession(0, 0, fixturesForWeek(1)[0], 10)
        const fresh = createSession(420, 1)
        for (const session of [weekly, fresh]) {
            session.game = engine.lock(engine.toggle(session.game, 17))
            session.config.salt = salt
            session.config.digest = await proof.drawCommitment(session.game, salt)
        }
        for (let i = 0; i < 4; i++) fresh.game = engine.advance(fresh.game)
        fresh.config.receipt = await proof.drawReceipt(fresh.game, salt)
        const {game:w,config:c} = weekly
        const key = 'entry:' + w.seed + ':' + w.match
        const ticket = ['v3', c.tier, c.fill, 0, 17, w.limit, w.draw[0], salt, c.digest].join(':')
        const text = 'do-not-display-fixture'
        const set = (key, data) => localStorage.setItem('football-squares.'+key, JSON.stringify(data))
        set('board.v1', {...fresh, other:[{game, config:{tier:0, salt, digest}},weekly]})
        set('club.v1', {name:text, hits:3, boards:4, xp:300, level:4})
        set('studio.v1', {custom:[{src:text, name:text}], featured:[text], collected:[text]})
        set('bank.v2', {cents:499000, seen:[key], tickets:{[key]:ticket},
            entries:[{kind:'Entry', cents:-1000, balance:499000,info:text},
                     {kind:'Starter pack', cents:500000,balance:500000, info:text}]})
        set('season.2026.v1',{favorite:text, games:[{id:text,group:true}]})
        set('community.v1.totals', {finished:2,players:9,squares:35,crowd:165,host:20000,group:5000,seen:[text]})
        set('studio.prompt.v1', {prompt:text})
        window.before = JSON.stringify(localStorage)
    }""")
    do(page, "refresh")
    expect(page.locator(".summary")).to_contain_text("Game day report")
    expect(page.locator("main")).to_contain_text("4,990")


def workflow(page):
    do(page, "staff", "jerry")
    expect(page.locator("dialog")).to_contain_text("Call the huddle")
    page.locator('dialog [data-do="staff"][data-id="qa"]').click()
    expect(page.locator("dialog")).to_contain_text("Make the failure repeatable")
    page.keyboard.press("Escape")
    nav(page, "wallets")
    page.locator("[data-field=event]").select_option("Entry")
    expect(page.locator("tbody tr")).to_have_count(1)
    nav(page, "transfers")
    do(page, "drill")
    do(page, "step", "0:review")
    do(page, "hold", "count")
    expect(page.locator(".cases")).to_contain_text("On hold")
    expect(page.locator(".cases [data-do=step]")).to_have_count(0)
    do(page, "hold", "count")
    do(page, "step", "0:refer")
    do(page, "step", "0:approve")
    expect(page.locator(".cases")).to_contain_text("Accepted")
    nav(page, "pages")
    expect(page.locator(".route")).to_have_count(29)
    page.locator("[data-field=category]").select_option("Community")
    expect(page.locator(".route")).to_have_count(3)
    page.locator('[data-field=check][data-id=host]').select_option("Checked")
    expect(page.locator("main")).to_contain_text("1 / 29 checked")
    page.locator("summary").first.click()
    page.locator("[data-field=review]").first.check()
    expect(page.locator("[data-count=host]")).to_have_text("1 / 4")
    links = page.locator('a[target="_blank"]').evaluate_all("links => links.map(a => a.getAttribute('href'))")
    assert all(link.startswith("/play/#") for link in links)
    nav(page, "finances")
    page.locator("[data-key=tier]").select_option("100")
    page.locator("[data-key=vip]").check()
    page.locator("[data-key=fill]").select_option("90")
    expect(page.locator("#split")).to_contain_text("Below threshold")
    page.locator("[data-key=community]").uncheck()
    expect(page.locator("#group")).not_to_be_visible()
    nav(page, "security")
    expect(page.locator("main")).to_contain_text("2 verified receipts")
    expect(page.locator("main")).to_contain_text("Quick · Legacy")
    expect(page.locator("main")).to_contain_text("Scheduled · V3")
    expect(page.locator("main")).to_contain_text("Opening matched")
    expect(page.locator("main")).not_to_contain_text("0123456789abcdef")
    page.locator("[data-field=auditFilter]").select_option("flags")
    expect(page.locator("main")).to_contain_text("No matching slots")
    nav(page, "users")
    expect(page.locator(".coach")).to_have_count(12)
    for button in page.locator(".coach").all():
        button.click()
        expect(page.locator("dialog")).to_be_visible()
        page.locator('dialog [data-do="coach"]').first.click()
        do(page, "close")
    nav(page, "management")
    do(page, "pause")
    expect(page.locator("[data-do=refresh]")).to_be_disabled()
    do(page, "pause")
    expect(page.locator("[data-do=refresh]")).to_be_enabled()
    with page.expect_download() as download:
        do(page, "export")
    summary = json.loads(download.value.path().read_text(encoding="utf-8"))
    assert summary["practice"]["balance"] == 499000
    assert summary["boards"]["verified"] == 2
    assert "entries" not in summary["practice"]
    assert "0123456789abcdef" not in str(summary)
    assert "do-not-display-fixture" not in str(summary)
    do(page, "reset")
    do(page, "erase")
    nav(page, "transfers")
    expect(page.locator(".case")).to_have_count(0)
    assert page.evaluate("window.before === JSON.stringify(localStorage)")


def main():
    with server() as base, sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 1260, "height": 875})
        page.set_default_timeout(4000)
        errors, traffic = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda res: errors.append(res.url) if res.status >= 400 else None)
        page.on("request", lambda req: traffic.append((req.method, req.url)))
        page.goto(base + "/god-mode")
        expect(page.locator("#connection")).to_have_text("Local service online")
        expect(page.locator(".summary")).to_contain_text("Start a local playtest")
        populate(page)
        workflow(page)
        for width in (320, 390, 820, 1040, 1366):
            page.set_viewport_size({"width": width, "height": 840})
            for section in SECTIONS:
                nav(page, section)
                shape(page, section)
                assert "do-not-display-fixture" not in page.locator("body").inner_text()
        assert not errors, errors
        for method, url in traffic:
            assert method == "GET" and urlsplit(url).netloc == urlsplit(base).netloc, (method, url)
        page.route("**/internal/health", lambda route: route.abort())
        do(page, "refresh")
        expect(page.locator("#connection")).to_have_text("Health unavailable")
        nav(page, "wallets")
        expect(page.locator("main")).to_contain_text("4,990")
        assert page.evaluate("window.before === JSON.stringify(localStorage)")
        browser.close()
        print("Nine dashboard sections, five viewport sizes, isolated rehearsal, export and offline fallback passed.")


if __name__ == "__main__":
    main()
