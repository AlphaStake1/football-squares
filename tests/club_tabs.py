"""Two-tab profile, history and Lounge checks in isolated local browsers.

Run with Python Playwright and CHROMIUM_PATH if using system Chromium.
"""
import json
import os
from pathlib import Path
from runpy import run_path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright


fixture = run_path(str(Path(__file__).with_name("browser.py")))
server, saved, layout = (fixture[name] for name in ("server", "saved", "layout"))


def finish(page):
    for action in ("quick", "lock", "advance", "advance", "advance", "advance"):
        page.locator(f'[data-action="{action}"]').first.click()
    expect(page.locator(".summary")).to_be_visible()


def check(browser, url, width):
    context = browser.new_context(viewport={"width": width, "height": 820})
    # Simulate a browser with manual link copying, never write the real clipboard.
    context.add_init_script("Object.defineProperty(navigator, 'clipboard', {value:undefined})")
    page = context.new_page()
    other = context.new_page()
    failures = []
    for tab in (page, other):
        tab.set_default_timeout(4000)
        tab.on("pageerror", lambda error: failures.append(str(error)))
    page.goto(url)
    finish(page)
    original = saved(page)["game"]
    key = f"{original['seed']}:{original['match']}"
    page.locator("#player").click()
    name = page.locator("#club-name")
    name.fill("My draft")
    name.evaluate("input=>input.setSelectionRange(1,4)")

    other.goto(url + "#profile")
    other.locator("#club-name").fill("New name")
    other.locator(".club-form button").click()
    expect(page.locator(".club-heroName")).to_contain_text("New name")
    expect(name).to_have_value("My draft")
    expect(name).to_be_focused()
    assert name.evaluate("input=>[input.selectionStart,input.selectionEnd]") == [1, 4]
    expect(page.locator(".club-form p")).to_contain_text("Save to use your draft")

    # Keep keyboard focus on the same result while a new result is prepended.
    rematch = page.locator(f'[data-club="replay-{key}"]')
    rematch.focus()
    other.locator(".crew-stamps button").first.click()
    finish(other)
    expect(page.locator(".club-match")).to_have_count(2)
    expect(page.locator(".club-match").first).to_contain_text("Coach B")
    expect(page.locator(".club-player .club-stats strong").first).to_have_text("2")
    expect(name).to_have_value("My draft")
    expect(rematch).to_be_focused()
    layout(page, "profile after remote game")

    page.bring_to_front()
    page.locator(f'[data-club="share-{key}"]').click()
    link = page.get_by_label("Challenge link", exact=True)
    data = json.loads(unquote(urlsplit(link.input_value()).fragment.split("=", 1)[1]))
    assert data == {"version": 3, "match": original["match"], "name": "New name", "picks": original["picks"]}
    assert "seed" not in data and "draw" not in data
    name.press("Enter")
    expect(other.locator("#player")).to_have_accessible_name("Player profile, My draft, level " +
        str(saved(page, fixture["CLUB"])["level"]) + ", " + str(saved(page, fixture["CLUB"])["xp"]) + " XP")
    assert saved(page, fixture["CLUB"])["boards"] == 2
    rematch.press("Enter")
    expect(page.locator(".tile")).to_have_count(100)
    assert saved(page)["game"]["seed"] == original["seed"]
    assert saved(page)["rival"]["picks"] == original["picks"]
    assert saved(page)["config"]["replayDraw"] == original["draw"]

    page.locator('nav [data-action="lounge"]').click()
    other.bring_to_front()
    other.locator("#player").click()
    other.locator(".crew-stamps button").nth(1).click()
    finish(other)
    expect(page.locator(".club-match")).to_have_count(3)
    expect(page.locator(".club-match").first).to_contain_text("Coach 101")
    layout(page, "lounge after remote game")
    assert not failures, failures
    context.close()


if __name__ == "__main__":
    with server() as base, sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        for size in (320, 1280):
            check(chromium, base, size)
            print(f"PASS {size}px profile draft, focus, cross-tab history, sharing and rematch")
        chromium.close()
