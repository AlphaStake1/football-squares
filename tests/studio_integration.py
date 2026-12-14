"""Play a fresh local board with custom and gallery markers through the real game UI.

Run with Python Playwright and Node. Set CHROMIUM_PATH to override Playwright's browser.
"""

import os
from pathlib import Path
from runpy import run_path

from playwright.sync_api import expect, sync_playwright

server = run_path(str(Path(__file__).with_name("operator_browser.py")))["server"]


def board_flow(page, base):
    def action(name, ident=None):
        suffix = "" if ident is None else f'[data-id="{ident}"]'
        page.locator(f'[data-action="{name}"]{suffix}').first.click()

    def studio(name):
        page.locator(f'[data-st="{name}"]').first.click()

    def stored(name):
        return page.evaluate("n=>JSON.parse(localStorage.getItem('football-squares.'+n+'.v1'))", name)

    def select_one_marker():
        action("markers")
        action("one", 17)
        action("markerStudio")
        expect(page.locator(".st-lineup")).to_contain_text("Choose a marker for this square")
        page.locator('[data-card="art-22"]').first.click()
        expect(page.locator("[data-st=select]")).to_have_accessible_name("Use for square")
        expect(page.locator(".st-detail")).to_contain_text("Only the selected square changes.")
        studio("select")

    page.goto(base + "/play/#board")
    action("pick", 17)
    action("pick", 20)
    select_one_marker()
    assert stored("board")["config"]["markers"] == {"17": "art-22", "20": "home-helmet-1"}

    # Opening Studio without a specific square changes all picks on this board.
    action("markers")
    action("markerStudio")
    expect(page.locator(".st-lineup")).to_contain_text("Choose a marker for this board")
    expect(page.locator(".st-lineup")).to_contain_text("current and future picks on this board")
    page.locator('[data-card="art-22"]').first.click()
    expect(page.locator("[data-st=select]")).to_have_accessible_name("Use on all picks")
    expect(page.locator(".st-detail")).to_contain_text("current and future picks on this board")
    studio("select")
    action("pick", 27)
    assert stored("board")["config"]["markers"] == {"17": "art-22", "20": "art-22", "27": "art-22"}
    assert stored("studio")["equipped"] == "home-helmet-1"
    action("pick", 27)

    action("markers")
    page.locator("[data-arg=onboarding]").first.click()
    page.locator("[data-key=first]").fill("TestRookie")
    page.locator("[data-make=save]").click()
    expect(page.locator(".st-detail")).to_be_visible()
    expect(page.locator("[data-st=select]")).to_have_count(0)
    expect(page.locator(".st-lineup")).to_contain_text("Your default marker")
    signature = stored("studio")["equipped"]
    assert signature.startswith("made-")
    assert set(stored("board")["config"]["markers"].values()) == {signature}
    studio("close")
    studio("board")

    select_one_marker()
    assert stored("board")["config"]["markers"] == {"17": "art-22", "20": signature}
    action("lock")
    for quarter in range(1, 5):
        page.get_by_role("button", name=f"Play quarter {quarter}").click()
    expect(page.get_by_role("button", name="Play again")).to_be_visible()
    stats = stored("studio")["stats"]
    for marker in (signature, "art-22"):
        assert stats[marker]["squares"] == 1
        assert stats[marker]["games"] == 1
    assert stats[signature]["wins"] + stats["art-22"]["wins"] == stored("club")["hits"]
    page.reload()
    expect(page.get_by_role("button", name="Play again")).to_be_visible()
    assert stats == stored("studio")["stats"]

    page.goto(base + "/play/#locker")
    expect(page.locator(".st-stage-1")).to_be_visible()
    studio("share")
    url = page.locator("[data-url]").input_value()
    assert url.startswith(base + "/play/#locker=")
    assert all(token not in url for token in ("TestRookie", "made-", "data:image"))
    return url


def deep_links(page, base):
    for start in ["signature", "color", "drawing", "prompt", "animated", "gallery", "house", "onboarding"]:
        page.goto(f"{base}/play/#studio/{start}")
        if start in ("gallery", "house"):
            expect(page.locator(".st-tabs [data-st=gallery]")).to_have_attribute("aria-pressed", "true")
            if start == "house":
                expect(page.locator("[data-filter=kind]")).to_have_value("house")
            else:
                page.locator("[data-filter=search]").fill("Victory Moment")
                expect(page.locator(".st-grid .st-card")).to_have_count(1)
                page.locator(".st-grid .st-card").first.click()
                expect(page.locator(".st-detail")).to_contain_text("Victory Moment")
                page.keyboard.press("Escape")
        elif start == "onboarding":
            expect(page.locator("[data-key=first]")).to_be_visible()
        else:
            control = page.locator(f'.st-tools [data-value="{start}"]')
            expect(control).to_have_attribute("aria-pressed", "true")


def main():
    with sync_playwright() as p, server() as base:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        owner = browser.new_page(viewport={"width": 1280, "height": 840})
        guest = browser.new_page(viewport={"width": 390, "height": 820})
        errors = []
        for page in (owner, guest):
            page.set_default_timeout(6000)
            page.on("pageerror", lambda error: errors.append(str(error)))
        guest.goto(board_flow(owner, base))
        expect(guest.locator(".st-visitor")).to_be_visible()
        expect(guest.locator(".st-root")).not_to_contain_text("TestRookie")
        assert guest.evaluate("!localStorage.getItem('football-squares.studio.v1')")
        deep_links(guest, base)
        assert not errors, errors
        browser.close()
    print("Board, signature, all-pick and per-square art, usage counts, guest link and all eight studio routes passed.")


if __name__ == "__main__":
    main()
