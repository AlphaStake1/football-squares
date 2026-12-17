"""Exercise all three local practice games. Run python tests/arcade-browser.py.

Requires Python Playwright and Chromium. CHROMIUM_PATH can select an installed
Chromium. Uses an in-memory fixture, no player data and no external requests.
"""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright

PLAY = Path(__file__).resolve().parents[1] / "public" / "play"
PAGE = """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="game.css"><link rel="stylesheet" href="arcade.css">
<style>body{margin:0;background:#f6f1e7} #fixture{margin:auto;width:92%;max-width:1160px}</style>
<div id="fixture"></div>
<script type="module">
import {mountArcade} from './arcade.mjs'
window.played = []
window.leave = mountArcade(document.getElementById('fixture'),{
  onResult:(key,value)=>window.played.push([key,value]), best:{snap:50}
})
</script>"""


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}

    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == "/":
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(PAGE.encode())
        else:
            super().do_GET()


@contextmanager
def server():
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(PLAY))) as http:
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}/"
        finally:
            http.shutdown()
            thread.join()


def layout(page):
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not page.locator(".arc-shell button").evaluate_all("""items => items.some(el=>{
      const r=el.getBoundingClientRect()
      return r.width && (r.left < -1 || r.right > innerWidth+1 || el.scrollWidth > el.clientWidth+2)
    })""")


def matching_letter(page):
    # Read the visible board as a player does, independently from the deck generator.
    return page.locator(".arc-grid").evaluate("""grid=>{
      const heading=s=>Number(document.querySelector(s).textContent)%10
      const tiles=Array.from(grid.children).map(el=>el.textContent)
      const col=tiles.slice(1,11).indexOf(String(heading('[data-sn-home]')))+1
      const row=tiles.filter((v,i)=>i>0 && i%11===0).indexOf(String(heading('[data-sn-away]')))+1
      return tiles[row*11+col]
    }""")


def check(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 760}, reduced_motion="reduce")
    issues = []
    page.on("pageerror", lambda exc: issues.append(str(exc)))
    page.on("request", lambda req: issues.append("external") if not req.url.startswith(url) else None)
    page.clock.install()
    page.goto(url)
    play = page.locator(".arc-play")
    expect(play).to_have_text("Kick ball")
    layout(page)
    page.get_by_role("slider", name="Kick power").press("ArrowRight")
    for n in range(5):
        play.click()
        expect(play).to_have_text("Play again" if n == 4 else "Next kick")
        if n != 4:
            play.click()
    assert page.evaluate("window.played[0][0]") == "kick"

    page.locator(".arc-tabs [data-arc=rush]").click()
    layout(page)
    play.click()
    route = page.locator(".arc-route-label")
    steps = []
    for n in [1, 2]:
        expect(route).to_contain_text(f"{n} / 2")
        steps.append(route.text_content().split()[-1])
    expect(route).to_have_text("Your turn")
    for step in steps:
        page.keyboard.press("Arrow" + step)
    expect(play).to_have_text("Next route")
    expect(page.locator("[data-score]")).to_have_text("2")

    page.locator(".arc-tabs [data-arc=snap]").click()
    expect(play).to_have_text("Start practice")
    layout(page)
    expect(page.locator("[data-best]")).to_have_text("50")
    for n in range(10):
        play.click()
        correct = matching_letter(page)
        assert correct in list("ABCD")
        if n == 0:
            layout(page)
            page.clock.fast_forward(15000)
            page.locator(".arc-hint-btn").click()
            expect(page.locator(".arc-grid .arc-correct")).to_have_text(correct)
        page.keyboard.press(correct.lower())
        expect(page.locator("[data-score]")).to_have_text(str(10*(n+1)))
    expect(play).to_have_text("Play again")
    expect(page.locator("[data-best]")).to_have_text("50")
    assert page.evaluate("window.played.length") == 1

    page.locator("[data-speed=daily]").click()
    expect(play).to_have_text("Start timed round")
    for n in range(10):
        play.click()
        correct = matching_letter(page)
        index = "ABCD".index(correct)
        expect(page.locator(".arc-hint-btn")).to_be_hidden()
        if n == 0:
            page.clock.fast_forward(13000)
            expect(page.locator(".arc-status")).to_contain_text("Time’s up")
        elif n == 1:
            page.locator(f".arc-square[data-letter='{(index+1)%4}']").click()
            expect(page.locator(".arc-status")).to_contain_text("Missed it")
        elif n % 2:
            page.keyboard.press(str(index+1))
        else:
            page.locator(f"[data-choice='{index}']").click()
        expect(play).to_have_text("Play again" if n == 9 else "Next call")
    expect(page.locator("[data-best]")).to_have_text("80")
    layout(page)
    assert page.evaluate("window.played.slice(1)") == [["snap", 80]]
    play.click()
    page.locator(".arc-tabs [data-arc=kick]").click()
    page.clock.fast_forward(13000)
    expect(play).to_have_text("Kick ball")
    assert page.evaluate("window.played.length") == 2
    page.evaluate("window.leave()")
    assert not issues, issues
    page.close()
    print(f"PASS {width}px field goal, route rush, timed and untimed Score Snap")


if __name__ == "__main__":
    with server() as base, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None)
        for viewport in (320, 390, 860, 1366):
            check(browser, base, viewport)
        browser.close()
