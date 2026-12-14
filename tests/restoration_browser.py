"""Run connected game flows with temporary profiles and a synthetic local wallet.

An isolated loopback instance is used by default. Optionally set GAME_BASE to
the trusted preview's /play/ URL. No real accounts or transactions are used.
"""
import json
import os
from contextlib import nullcontext
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

server = run_path(str(Path(__file__).with_name("operator_browser.py")))["server"]
BANK = "football-squares.bank.v2"
GAME = "football-squares.board.v1"
CLUB = "football-squares.club.v1"
SEASON = "football-squares.season.2026.v1"


def saved(page, name=GAME):
    return page.evaluate("k=>JSON.parse(localStorage.getItem(k))", name)


def action(page, which):
    page.locator(f'[data-action="{which}"]').first.click()


def sn(page, which):
    page.locator(f'[data-sn="{which}"]').first.click()


def route(page, which):
    page.evaluate("name=>location.hash=name", which)
    expect(page.locator("main")).to_have_attribute("data-view", which)


def fit(page):
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url
    for image in page.locator("img").all():
        assert image.evaluate("el=>!el.complete || el.naturalWidth>0"), image.get_attribute("src")


def require_credit(page, amount):
    page.wait_for_function("([k,n])=>JSON.parse(localStorage.getItem(k))?.cents===n", arg=[BANK, amount])


def week(page, number, tier):
    route(page, "schedule")
    field = page.locator('[data-sn-field="week"]')
    if field.is_visible():
        field.select_option(str(number))
    else:
        sn(page, "week-" + str(number))
    page.locator('[data-sn-field="tier"]').select_option(str(tier))


def first_game(page):
    selector = '[data-sn^="play-"]'
    item = page.locator(selector).first
    chosen = item.get_attribute("data-sn")
    item.click()
    expect(page.locator(".tile")).to_have_count(100)
    return chosen


def wallet_flow(page, base):
    page.add_init_script("""
        window.discoveries = 0; window.attempts = 0;
        const chains = ['solana:localnet'];
        const synthetic = {name:'Fixture', chains, features:{'standard:connect': {
          connect:async()=>{
            if (++window.attempts===1) throw new Error('Declined by test player');
            return {accounts:[{chains,address:'A'.repeat(32)}]};
          }
        }}};
        window.addEventListener('wallet-standard:app-ready',e=>{
          ++window.discoveries;
          e.detail.register(synthetic,synthetic);
        });
    """)
    page.goto(base + "#wallet")
    expect(page.locator("[data-find]")).to_be_visible()
    assert not page.evaluate("window.discoveries || window.attempts")
    for n in range(1, 4):
        page.locator("[data-find]").click()
        expect(page.locator("[data-wallet-choices] button")).to_have_count(1)
        assert page.evaluate("window.attempts") == n - 1
        page.locator("[data-wallet-choices] button").click()
        status = page.locator("[data-wallet-status]")
        if n == 1:
            expect(status).to_contain_text("No account shared")
        else:
            expect(status).to_contain_text("AAAAA…AAAAA")
            assert "A" * 32 not in page.content()
            assert "A" * 32 not in page.evaluate("JSON.stringify(localStorage)")
            page.locator("[data-forget]").click()
    route(page, "board")
    assert "AAAAA…AAAAA" not in page.content()
    fit(page)


def credit_flow(context, page, base):
    second = context.new_page()
    second.goto(base)
    expect(second.locator(".tile")).to_have_count(100)
    week(page, 1, 10)
    fixture = first_game(page)
    action(page, "quick")
    assert len(saved(page)["game"]["picks"]) == 5
    assert saved(page)["config"]["tier"] == 10
    action(page, "lock")
    expect(page.locator("#modal")).to_contain_text("50 practice credits")
    assert not saved(page, BANK)
    action(page, "accept")
    require_credit(page, 495000)
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    action(second, "quick")
    page.reload()
    route(page, "active")
    page.locator('[data-list="credit"]').click()
    expect(page.locator("[data-resume]")).to_have_count(1)
    page.locator("[data-resume]").click()
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    assert saved(page)["config"]["fixture"] == fixture[5:]
    assert len(saved(page)["other"]) == 1
    second.close()
    page.bring_to_front()
    action(page, "auto")
    page.locator(".co-float").click()
    expect(page.locator(".co-modal")).to_be_visible()
    expect(page.locator('[data-action="auto"]')).to_have_text("Auto play")
    page.keyboard.press("Escape")
    assert len(saved(page)["game"]["quarters"]) == 1
    for _ in range(3):
        action(page, "advance")
    expect(page.locator(".summary")).to_be_visible()
    fit(page)
    page.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).entries[0].kind==='Prize'", arg=BANK)
    original = saved(page, BANK)
    club = saved(page, CLUB)
    season = saved(page, SEASON)
    assert len(original["entries"]) == 3
    assert original["cents"] == 495000 + original["entries"][0]["cents"]
    assert club["boards"] == len(season["games"]) == 1
    page.reload()
    expect(page.locator(".summary")).to_be_visible()
    route(page, "verify")
    page.locator("[data-guide=verify]").click()
    expect(page.locator("[data-verification]")).to_contain_text("Verified")
    with page.expect_download() as proof:
        page.locator("[data-guide=proof]").click()
    data = json.loads(proof.value.path().read_text("utf-8"))
    assert len(data["quarters"]) == 4 and len(data["digest"]) == 64
    assert "name" not in data and "picks" not in data
    week(page, 1, 50)
    sn(page, fixture)
    expect(page.locator("#modal")).to_contain_text("Replay")
    action(page, "accept")
    action(page, "quick")
    action(page, "lock")
    for _ in range(4):
        action(page, "advance")
    expect(page.locator(".summary")).to_be_visible()
    assert saved(page, BANK) == original
    assert saved(page, CLUB)["xp"] == club["xp"]
    assert saved(page, SEASON)["games"] == season["games"]


def vip_flow(page, base):
    page.goto(base + "#season")
    sn(page, "format-full")
    sn(page, "review-pass")
    sn(page, "enroll")
    assert saved(page, SEASON)["passes"]["full"]
    sn(page, "advance")
    fit(page)
    week(page, 17, 1000)
    first_game(page)
    action(page, "quick")
    assert len(saved(page)["game"]["picks"]) == 10
    fit(page)
    action(page, "lock")
    expect(page.locator("#modal")).to_contain_text("Free refill")
    page.locator('#modal [data-go="wallet"]').click()
    page.locator('[data-guide="refill"]').click()
    require_credit(page, 1000000)
    route(page, "board")
    action(page, "lock")
    action(page, "accept")
    require_credit(page, 0)
    page.reload()
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    fit(page)
    for _ in range(4):
        action(page, "advance")
    expect(page.locator(".summary")).to_be_visible()
    fit(page)
    route(page, "privacy")
    with page.expect_download() as progress:
        page.locator("[data-guide=export]").click()
    data = json.loads(progress.value.path().read_text("utf-8"))
    assert data["boards"] == 1 and "name" not in data
    assert "picks" not in data and "seen" not in data
    page.evaluate("localStorage.setItem('another-app','keep')")
    page.locator("[data-guide=erase]").click()
    action(page, "accept")
    page.wait_for_function("k=>!localStorage.getItem(k)", arg=BANK)
    expect(page.locator('main[data-view=privacy]')).to_be_visible()
    assert page.evaluate("localStorage.getItem('another-app')") == "keep"
    assert all(saved(page, k) is None for k in (BANK, CLUB, SEASON))


def main():
    override = os.environ.get("GAME_BASE")
    with (nullcontext(override) if override else server()) as site, sync_playwright() as pw:
        base = site if override else site + "/play/"
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None)
        for width in (1366, 320, 390):
            errors = []
            context = browser.new_context(viewport={"width":width, "height":850}, reduced_motion="reduce")
            context.on("page", lambda p: p.on("pageerror", lambda err: errors.append(str(err))))
            context.on("request", lambda req: errors.append("External request " + urlsplit(req.url).hostname)
                       if req.url.startswith("http") and urlsplit(req.url).netloc != urlsplit(base).netloc else None)
            page = context.new_page()
            page.set_default_timeout(8000)
            if width == 1366:
                wallet_flow(page, base)
                credit_flow(context, page, base)
                print("PASS account consent, two tabs, credit settlement, replay, coach pause and draw proof")
            else:
                vip_flow(page, base)
                print(f"PASS {width} VIP pass, standings, 10 picks, refill, summary and local erase")
            assert not errors, errors
            context.close()
        browser.close()


if __name__ == "__main__":
    main()
