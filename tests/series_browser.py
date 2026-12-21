"""Pick, leave and return across multiple local boards for one simulated matchup."""
import os
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect, sync_playwright

fixture = run_path(str(Path(__file__).with_name("browser.py")))
server, layout, saved = fixture["server"], fixture["layout"], fixture["saved"]
KEY = "football-squares.series.v1"


def check(browser, url, width, captures=None):
    ctx = browser.new_context(viewport={"width": width, "height": 900}, has_touch=width < 450)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda req: errors.append(req.url.split("?")[0]) if req.url.startswith("http") and not req.url.startswith(url) else None)
    page.on("response", lambda res: errors.append(res.status) if res.status >= 400 else None)
    main = page.locator("main")
    axes = main.locator(".axis:not(.corner)")

    def click(key):
        main.locator(f'[data-series="{key}"]').click()

    def choose(key, value):
        main.locator(f'[data-series-input="{key}"]').select_option(str(value))

    def hidden():
        expect(axes).to_have_text(["?"] * 20)
        assert saved(page, KEY)["slots"][0]["boards"][-1]["game"]["draw"] == []

    def visible(house):
        expect(axes).to_have_count(20)
        assert sorted(axes.all_inner_texts()) == sorted(list("0123456789") * 2)
        expect(main.locator(".tile.unclaimed")).to_have_count(house)
        expect(main.locator(".legend")).not_to_contain_text("Open")
        expect(main.locator('.tile[aria-disabled="true"]')).to_have_count(100)

    def scene(name):
        layout(page, name)
        if captures:
            main.screenshot(path=str(captures / f"series-{width}-{name}.png"))

    page.goto(url + "#active")
    main.locator('[data-go="series"]').click()
    expect(main.locator(".tile")).to_have_count(100)
    bank = saved(page, "football-squares.bank.v2")
    scene("first")
    main.locator('[data-action="help"]').click()
    expect(page.locator("dialog[open]")).to_contain_text("Pick up to 5 squares here")
    page.keyboard.press("Escape")
    # WebKit can finish dismissing the native dialog after keyup.
    expect(page.locator("dialog[open]")).to_have_count(0)
    first_square=main.locator('[data-room-square="0"]')
    first_square.focus()
    expect(first_square).to_be_focused()
    page.keyboard.press("Space")
    expect(main.locator(".tile.picked")).to_have_count(1)
    for _ in range(5):
        page.keyboard.press("ArrowRight")
        page.keyboard.press("Space")
    expect(main.locator(".tile.picked")).to_have_count(5)
    hidden()
    click("confirm")
    click("fill-98")
    hidden()
    expect(main.locator(".tile.joined")).to_have_count(93)
    expect(main.locator('[data-series="next"]')).to_have_count(0)
    scene("waiting")
    click("fill-100")
    visible(0)
    first = axes.all_inner_texts()
    click("next")
    hidden()
    choose("limit", 10)
    choose("cap", 3)
    click("quick")
    expect(main.locator(".tile.picked")).to_have_count(3)
    hidden()
    click("clear")
    for i in [99, 48, 22, 10]:
        main.locator(f'[data-room-square="{i}"]').click()
    expect(main.locator(".tile.picked")).to_have_count(3)
    click("confirm")
    click("fill-98")
    expect(main.locator(".series-ticket")).to_contain_text("8 confirmed in this matchup")
    expect(main.locator('[data-series="board-0"]')).to_contain_text('Drawn')
    expect(main.locator('[data-series="board-1"]')).to_contain_text('Waiting')
    hidden()
    page.reload()
    hidden()
    click("board-0")
    expect(axes).to_have_text(first)
    click("latest")
    click("cutoff")
    visible(2)
    scene("locked")
    for _ in range(4):
        click("advance")
    expect(main).to_contain_text("Your result")
    expect(main).to_contain_text("Bonus pool contribution")
    scene("result")
    page.locator('.series-page [data-go="active"]').click()
    expect(main.locator(".series-mini")).to_have_count(2)
    expect(main.locator(".series-saved")).to_contain_text("SEA")
    expect(main.locator(".series-saved")).to_contain_text("PHX")
    expect(main.locator(".series-mini .series-pairs span")).to_have_count(8)
    expect(main.locator(".series-saved")).to_contain_text("8 confirmed")
    scene("saved")
    main.locator('[data-go="series"]').click()
    choose("match", 1)
    main.locator('[data-room-square="8"]').click()
    click("confirm")
    click("fill-97")
    click("cutoff")
    expect(main).to_contain_text("10 sample credits returned")
    expect(axes).to_have_count(0)
    click("new")
    page.locator('dialog [data-action="accept"]').click()
    expect(main.locator(".tile.picked")).to_have_count(0)
    assert saved(page, KEY)["slots"][0]["boards"][1]["game"]["phase"] == "final"
    if width == 1300:
        other = ctx.new_page()
        other.goto(url + "#series")
        other.locator('[data-room-square="50"]').click()
        expect(main.locator(".tile.picked")).to_have_count(1)
        other.close()
    assert saved(page, "football-squares.bank.v2") == bank
    assert not errors, errors
    ctx.close()
    print("PASS series", width, flush=True)


if __name__ == "__main__":
    with server() as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for width in (320, 390, 768, 1300):
            check(browser, url, width, Path(os.environ["SERIES_CAPTURES"]) if os.getenv("SERIES_CAPTURES") else None)
        browser.close()
