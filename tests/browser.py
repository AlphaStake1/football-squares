"""End-to-end checks. Run with Python Playwright and an installed Chromium.

    python tests/browser.py

CHROMIUM_PATH may point to a custom Chromium executable. Each viewport uses
a fresh temporary browser context and only the local game folder is served.
"""

import json
import os
import re
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import quote, unquote, urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1] / "public" / "play"
BOARD = "football-squares.board.v1"
CLUB = "football-squares.club.v1"


class GameFiles(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}

    def log_message(self, *args):
        pass


@contextmanager
def server():
    handler = partial(GameFiles, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as http:
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}/"
        finally:
            http.shutdown()
            thread.join()


def saved(page, key=BOARD):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", key)


def layout(page, scene):
    page.evaluate("document.fonts.ready")
    width, document_width = page.evaluate("[innerWidth,document.documentElement.scrollWidth]")
    assert document_width <= width, f"{scene} exceeds viewport: {document_width} > {width}"
    for selector in (".tile", "nav button", ".primary", ".arc-play", ".club-btn"):
        bad = page.locator(selector).evaluate_all("""items => items.filter(el => {
            const r = el.getBoundingClientRect();
            return r.width && (r.left < -1 || r.right > innerWidth + 1);
        }).map(el => el.innerText)""")
        assert not bad, f"{scene} controls outside viewport: {bad}"


def nav(page, view):
    link = page.locator(f'nav [data-action="{view}"]')
    link.click()
    expect(link).to_have_attribute("aria-current", "page")


def watermarks(browser, url, touch=False):
    """Only an actively hovered cell may display its square number."""
    ctx = browser.new_context(viewport={"width": 390 if touch else 1280, "height": 860},
                              has_touch=touch, reduced_motion="reduce", service_workers="block")
    page = ctx.new_page()
    page.set_default_timeout(7000)
    try:
        page.goto(url)
        squares = page.locator(".tiles .tile")
        numbers = squares.locator(".square-number")
        expect(numbers).to_have_count(100)
        assert numbers.all_text_contents() == [f"{i:02}" for i in range(1, 101)]
        assert squares.evaluate_all("""buttons => buttons.every((b,i) =>
          b.getAttribute("aria-label") === "Square " + (i + 1) && !b.hasAttribute("title")
          && b.querySelector('.square-number[aria-hidden=true]'))""")

        def visible():
            return numbers.evaluate_all("""nodes => nodes.filter(n =>
                getComputedStyle(n).opacity !== '0').map(n => n.textContent)""")

        page.mouse.move(2, 2)
        assert visible() == []
        if touch:
            expect(page.locator('.grid-tools .zoom-label')).to_be_visible()
            assert page.locator('.grid-tools button').evaluate_all('els=>els.every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)')
            squares.first.tap()
            expect(page.locator(".slot").first).to_contain_text("01")
            assert page.locator('[data-action=lock]').evaluate(
                "el=>el.getBoundingClientRect().bottom+scrollY<=document.querySelector('nav').getBoundingClientRect().top")
            page.locator('.slots button').first.focus()
            page.keyboard.press('Tab')
            quick=page.locator('.ticket [data-action=quick]')
            expect(quick).to_be_focused()
            assert quick.bounding_box()['y']>page.locator('.slots').bounding_box()['y']
            assert visible() == []
            squares.last.tap()
            expect(page.locator(".slot").nth(1)).to_contain_text("100")
            assert visible() == []
            print("PASS touch selections without sticky square numbers")
            return

        for i in range(100):
            squares.nth(i).hover()
            assert visible() == [f"{i + 1:02}"]
        expect(numbers.last).to_have_css("opacity", "0.5")
        expect(numbers.last).to_have_css("pointer-events", "none")
        page.mouse.move(2, 2)
        assert visible() == []
        squares.first.focus()
        page.keyboard.press("ArrowRight")
        expect(squares.nth(1)).to_be_focused()
        assert visible() == []
        page.keyboard.press("Space")
        expect(page.locator(".slot").first).to_contain_text("02")
        selected = squares.nth(1)
        selected.hover()
        expect(selected.locator("img")).to_be_visible()
        assert visible() == ["02"]
        page.locator('[data-action="lock"]').click()
        expect(page.locator('[data-action="advance"]')).to_be_visible()
        page.mouse.move(2, 2)
        assert visible() == []
        selected.hover()
        assert visible() == ["02"]
        for axis in ("x", "y"):
            digits = page.locator(".axis." + axis)
            assert sorted(digits.all_text_contents()) == list("0123456789")
            expect(digits.first).to_have_css("opacity", "1")
        page.locator('[data-action="advance"]').click()
        winner = page.locator(".tile.winner")
        winner.hover()
        assert visible() == [f"{int(winner.get_attribute('data-id')) + 1:02}"]
        page.mouse.move(2, 2)
        assert visible() == []
        print("PASS 100 isolated watermarks, keyboard, artwork, score digits and winner")
    finally:
        ctx.close()


def picking(page, url):
    page.goto(url)
    tiles = page.locator(".tile")
    expect(tiles).to_have_count(100)
    layout(page, "board")
    expect(page.locator('[data-action="lock"]')).to_be_disabled()
    page.locator(".fieldhead [data-action=help]").click()
    expect(page.get_by_role("dialog")).to_be_visible()
    page.keyboard.press("Escape")
    page.locator(".matchmenu").click()
    expect(page.locator("[data-action=match]")).to_have_count(4)
    page.locator('[data-action=match][data-id="2"]').click()
    assert saved(page)["game"]["match"] == 2
    tiles.first.focus()
    for key in ["ArrowRight", "ArrowDown", "Space", "End", "Enter", "Home", "Space"]:
        page.keyboard.press(key)
    expect(tiles.first).to_be_focused()
    assert saved(page)["game"]["picks"] == [11, 99, 0]
    expect(page.locator("[data-action=quick]")).to_be_disabled()
    tiles.nth(71).click()
    expect(tiles.nth(71)).to_have_attribute("aria-pressed", "false")
    tiles.nth(11).click()
    tiles.nth(71).click()
    assert saved(page)["game"]["picks"] == [99, 0, 71]
    page.reload()
    expect(page.locator(".picked")).to_have_count(3)
    page.get_by_role("button", name="Remove square 100").click()
    expect(page.locator(".picked")).to_have_count(2)
    page.locator("[data-action=clear]").click()
    expect(page.locator(".picked")).to_have_count(0)
    tiles.nth(1).click()
    # Broken challenge URLs must leave an unfinished board intact.
    page.goto(url + "#challenge=%")
    expect(page.locator("#notice")).to_contain_text("incomplete")
    expect(page.get_by_role("dialog")).not_to_be_visible()
    assert saved(page)["game"]["picks"] == [1]


def challenge(page, url):
    incoming = [22, 0, "Captain", [65, 68]]
    page.goto(url + "#challenge=" + quote(json.dumps(incoming)))
    expect(page.locator("#modalTitle")).to_have_text("Friend challenge")
    expect(page.locator("#modal")).to_contain_text("Legacy draw")
    assert not urlsplit(page.url).fragment
    page.locator("[data-action=accept]").click()
    page.locator("[data-action=quick]").click()
    page.locator("[data-action=lock]").click()
    page.locator(".tile").nth(99).click()
    assert saved(page)["game"]["picks"] == [99, 59, 14]
    for axis in ("x", "y"):
        digits = page.locator(f".axis.{axis}").all_text_contents()
        assert sorted(digits) == list("0123456789")
    advance = page.locator("[data-action=advance]")
    for number, index in enumerate([65, 68, 45, 14], 1):
        advance.click()
        expect(page.locator(".winner")).to_have_attribute("data-id", str(index))
        expect(page.locator(".log button")).to_have_count(5 if number == 4 else number)
        if number == 2:
            before = saved(page)
            page.reload()
            expect(advance).to_contain_text("3")
            assert saved(page) == before
    expect(page.locator(".call")).to_contain_text("overtime")
    expect(page.locator(".summary")).to_contain_text("1 of 5 periods won")
    assert saved(page, CLUB)["periods"] == saved(page, CLUB)["history"][0]["periods"] == 5
    regulation = page.locator('.log [data-id="3"]')
    overtime = page.locator('.log [data-id="4"]')
    expect(regulation).to_contain_text("#75")
    expect(overtime).to_contain_text("#15")
    regulation.click()
    expect(regulation).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".winner")).to_have_attribute("data-id", "74")
    expect(page.locator(".call")).to_contain_text("regulation")
    expect(page.locator(".result-heading")).to_contain_text("Q4")
    expect(page.locator(".co-advisor button")).to_have_attribute("data-question", "Who won Q4?")
    overtime.click()
    expect(overtime).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".winner")).to_have_attribute("data-id", "14")
    expect(page.locator(".result-heading")).to_contain_text("OT")
    expect(page.locator(".co-advisor button")).to_have_attribute("data-question", "Who won OT?")
    expect(page.locator(".call")).to_contain_text("overtime")
    expect(page.locator(".summary")).to_contain_text("Captain won 2")
    expect(page.locator(".summary")).to_contain_text("+95 XP")
    # 25 for the board, 40 for one hit and two daily goals worth 15 each.
    assert saved(page, CLUB)["xp"] == 95
    page.locator(".log button").first.click()
    expect(page.locator(".winner")).to_have_attribute("data-id", "65")
    page.reload()
    expect(page.locator(".winner")).to_have_attribute("data-id", "14")
    assert saved(page, CLUB)["boards"] == 1
    layout(page, "final")


def player_and_lounge(page):
    page.locator("#player").click()
    nickname = page.locator("#club-name")
    nickname.fill("Fan!")
    page.locator(".club-form button").click()
    assert saved(page, CLUB)["name"] == "Rookie"
    nickname.fill("Sunday Captain")
    page.locator(".club-form button").click()
    expect(page.locator("#player")).to_have_accessible_name(re.compile("Sunday Captain"))
    expect(page.locator(".club-award.club-active")).to_have_count(2)
    layout(page, "profile")
    nav(page, "board")
    page.locator("[data-action=share]").click()
    link = page.locator("#link").input_value()
    fragment = urlsplit(link).fragment
    assert fragment.startswith("challenge=")
    assert json.loads(unquote(fragment.split("=", 1)[1])) == [22, 0, "Sunday Captain", [99, 59, 14]]
    page.keyboard.press("Escape")
    nav(page, "lounge")
    expect(page.locator(".club-match")).to_have_count(1)
    expect(page.locator(".club-match")).to_contain_text("1 of 5 periods won")
    expect(page.locator(".club-task.club-active")).to_have_count(2)
    layout(page, "lounge")
    page.locator("[data-club=pass]").click()
    page.locator(".tile").nth(74).click()
    page.locator("[data-action=lock]").click()
    for _ in range(4):
        page.locator("[data-action=advance]").click()
    expect(page.locator(".summary")).to_contain_text("Replay complete")
    expect(page.locator(".summary")).to_contain_text("1 of 5 periods won")
    expect(page.locator('.log [data-id="3"]')).to_contain_text("Hit")
    expect(page.locator('.log [data-id="4"]')).to_contain_text("Miss")
    assert saved(page, CLUB)["periods"] == 5
    assert saved(page, CLUB)["xp"] == 95
    nav(page, "lounge")
    page.locator("[data-club=daily]").click()
    expect(page.locator(".tile")).to_have_count(100)
    assert saved(page)["game"]["phase"] == "picking"


def arcade(page):
    nav(page, "arcade")
    play = page.locator(".arc-play")
    layout(page, "kicking")
    page.get_by_role("slider", name="Kick power").press("ArrowRight")
    for step in range(5):
        play.click()
        expect(play).to_have_text("Next kick" if step < 4 else "Play again")
        if step < 4:
            play.click()
    assert saved(page, CLUB)["kick"] == 1
    assert saved(page, CLUB)["xp"] > 95
    page.locator(".arc-tabs [data-arc=rush]").click()
    layout(page, "route rush")
    # Read the actual sequence from the game instead of overriding Math.random.
    route = page.locator(".arc-route-label")
    play.click()
    keys = []
    for i in (1, 2):
        expect(route).to_contain_text(f"{i} / 2")
        keys.append(route.text_content().split()[-1])
    expect(route).to_have_text("Your turn")
    for direction in keys:
        page.keyboard.press("Arrow" + direction)
    expect(play).to_have_text("Next route")
    expect(page.locator("[data-score]")).to_have_text("2")
    play.click()
    nav(page, "board")
    expect(page.locator(".tile")).to_have_count(100)
    page.reload()
    assert saved(page, CLUB)["name"] == "Sunday Captain"
    assert saved(page, CLUB)["rush"] == 0


def game_night(page):
    def click(action):
        page.locator(f'[data-action="{action}"]').first.click()

    click("party")
    inputs = page.locator(".names input")
    inputs.nth(1).fill("Sunday Captain")
    click("host")
    expect(page.locator("#partyNote")).to_contain_text("different")
    for i in range(1,4):
        inputs.nth(i).fill(f"Seat {i+1}")
    click("host")
    for turn in range(4):
        if turn:
            click("ready")
            page.locator(".tile").first.click()
            assert saved(page)["party"]["players"][turn]["picks"] == []
        else:
            page.locator(".tile").first.click()
        click("quick")
        if turn == 1:
            previous = saved(page)
            page.reload()
            assert saved(page) == previous
        click("lock")
    # All twelve picks can already be visible before the async lock completes.
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    expect(page.locator(".tile[data-seat]")).to_have_count(12)
    opening = saved(page)
    assert len(opening["game"]["draw"]) == 1 and len(opening["config"]["digest"]) == 64
    page.reload()
    assert saved(page) == opening
    expect(page.locator(".seat")).to_have_count(4)
    for turn in range(1, 5):
        click("advance")
        page.wait_for_function("([key,n])=>JSON.parse(localStorage.getItem(key)).game.quarters.length===n",
                               arg=[BOARD, turn])
        assert len(saved(page)["game"]["draw"]) == turn + 1
    game = saved(page)["game"]
    assert game["phase"] == "final"
    for seat in saved(page)["party"]["players"]:
        periods = [q["index"] for q in game["quarters"]]
        if "regulation" in game["quarters"][3]:
            periods.append(game["quarters"][3]["regulation"]["index"])
        count = sum(i in seat["picks"] for i in periods)
        expect(page.locator(".seat").filter(has_text=seat["name"])).to_contain_text(f"{count} hit")
    layout(page,"group standings")
    page.locator(".matchmenu").click()
    click("match")
    click("quick")
    click("lock")
    click("predict")
    page.reload()
    assert saved(page)["calls"] == ["home"]
    click("auto")
    expect(page.locator(".log button")).to_have_count(1)
    click("auto")
    expect(page.locator("[data-action=auto]")).to_have_text("Auto play")


def run(browser, url, width):
    context = browser.new_context(viewport={"width": width, "height": 820},
                                  reduced_motion="reduce", service_workers="block")
    page = context.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    try:
        picking(page, url)
        challenge(page, url)
        player_and_lounge(page)
        arcade(page)
        game_night(page)
        assert not errors, errors
        print(f"PASS {width}px board, challenge, progression, lounge, arcade and layout")
    finally:
        context.close()


if __name__ == "__main__":
    with server() as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None)
        try:
            watermarks(browser, url)
            watermarks(browser, url, touch=True)
            for width in (1280, 360):
                run(browser, url, width)
        finally:
            browser.close()
