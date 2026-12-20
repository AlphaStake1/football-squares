"""Run python tests/coach-browser.py with Playwright and Chromium installed.

Uses a private loopback page, synthetic data and only the local play folder.
"""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright

PLAY = Path(__file__).resolve().parents[1] / "public" / "play"
PAGE = b"""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="game.css"><link rel="stylesheet" href="coach.css">
<button id="start">Ask coach</button><div id="root"></div>
<script type="module">
import {mountCoach} from './coach.mjs'
const digits=[0,1,2,3,4,5,6,7,8,9]
window.jumps=[]
window.coach=mountCoach(document.getElementById('root'),{
  getState:()=>({view:'board',game:{phase:'playing',homeDigits:digits,awayDigits:digits,
    picks:[37],quarters:[{home:17,away:13,index:37,hit:true}]}}),
  go:p=>window.jumps.push(p)
})
document.getElementById('start').onclick=()=>window.coach.open()
</script>"""


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == "/":
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(PAGE)
        else:
            super().do_GET()


@contextmanager
def server():
    handler = partial(Handler, directory=str(PLAY))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as http:
        worker = Thread(target=http.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}/"
        finally:
            http.shutdown()
            worker.join()


def check(browser, base, width, height):
    page = browser.new_page(viewport={"width": width, "height": height})
    issues = []
    page.on("pageerror", lambda e: issues.append(str(e)))
    page.on("response", lambda r: issues.append(r.url) if r.status >= 400 else None)
    page.on("request", lambda r: issues.append("external request") if not r.url.startswith(base) else None)
    page.goto(base)
    modal = page.locator(".co-modal")
    page.evaluate("window.coach.notify('first-pick')")
    expect(modal).not_to_be_visible()
    page.locator("#start").click()
    expect(modal).to_be_visible()
    expect(modal.locator(".co-name")).to_have_text("Coach B")
    if height > 420:
        for _ in range(7):
            modal.locator(".co-edition").click()
        modal.locator(".co-enlarge").click()
        expect(modal.locator(".co-artwork")).to_have_attribute("src", "media/crew-b.webp")
        modal.locator(".co-album").get_by_text("Previous", exact=True).click()
        expect(modal.locator(".co-artwork")).to_have_attribute("src", "media/b-red.webp")
        modal.locator(".co-album").get_by_text("Next", exact=True).click()
        page.keyboard.press("Escape")
        expect(modal.locator(".co-enlarge")).to_be_focused()
    page.locator(".co-choose").click()
    expect(page.locator(".co-person")).to_have_count(12)
    expect(page.locator(".co-person .co-print")).to_have_count(12)
    if height > 420:
        page.locator(".co-person").filter(has_text="Max Buzz").click()
        modal.locator(".co-enlarge").click()
        for name in ["buzz", "buzz-1", "buzz-2", "crew-buzz"]:
            modal.locator(".co-album").get_by_text("Next", exact=True).click()
            expect(modal.locator(".co-artwork")).to_have_attribute("src", f"media/{name}.webp")
        modal.locator(".co-album").get_by_text("Back to chat").click()
        page.locator(".co-choose").click()
    page.locator(".co-person").filter(has_text="Ref Flags").click()
    expect(page.locator(".co-speech").last).to_contain_text("#38")
    field = page.locator(".co-field")
    for prompt in ["<img onerror=alert(1)>", "1234 5678 9012 3456", "Try 17-13"]:
        field.fill(prompt)
        field.press("Enter")
    assert modal.locator("img[onerror]").count() == 0
    assert "1234 5678" not in modal.inner_text()
    expect(modal.locator(".co-speech").last).to_contain_text("#38")
    assert modal.evaluate("(el)=>el.scrollWidth<=el.clientWidth")
    assert modal.locator(".co-scroll").evaluate("(el)=>el.scrollWidth<=el.clientWidth")
    assert page.evaluate("window.jumps.length") == 0
    page.keyboard.press("Escape")
    expect(modal).not_to_be_visible()
    expect(page.locator("#start")).to_be_focused()
    expect(modal.locator(".co-turn")).to_have_count(0)
    page.evaluate("window.coach.notify('equip')")
    page.locator("#start").click()
    page.locator(".co-jump").first.click()
    assert page.evaluate("window.jumps") == ["studio"]
    page.evaluate("window.coach.destroy()")
    expect(modal).to_have_count(0)
    assert not issues, issues
    page.close()
    print(f"PASS booth at {width} x {height}")


def check_keyboard_close(browser, base):
    """A browser can close a native dialog without a cancelable Escape."""
    page = browser.new_page(viewport={"width": 320, "height": 568})
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base)
    start = page.locator("#start")
    dialog = page.locator(".co-modal")
    field = dialog.locator(".co-field")
    choose = dialog.locator(".co-choose")
    turns = dialog.locator(".co-turn")
    start.press("Enter")
    field.fill("Try 17-13")
    field.press("Enter")
    field.fill("Unsent draft")
    choose.press("Enter")
    dialog.locator(".co-person").nth(4).focus()
    page.keyboard.press("Escape")
    expect(choose).to_be_focused()
    expect(field).to_have_value("Unsent draft")
    expect(turns).to_have_count(2)

    # Exercise the forced-close path independently of the browser's allowance
    # for intercepting consecutive Escape presses.
    dialog.locator(".co-enlarge").press("Enter")
    dialog.evaluate("""el=>{
        const cancel = new Event('cancel',{cancelable:false})
        el.dispatchEvent(cancel)
        if (!cancel.defaultPrevented && el.open) el.close()
    }""")
    expect(dialog).not_to_be_visible()
    expect(start).to_be_focused()
    expect(turns).to_have_count(0)
    expect(field).to_have_value("")
    expect(dialog.locator(".co-artwork")).to_have_count(0)

    # Direct native closes have no cancel event at all.
    start.press("Enter")
    field.fill("Second draft")
    choose.press("Enter")
    dialog.evaluate("el=>el.close()")
    expect(turns).to_have_count(0)
    expect(field).to_have_value("")
    expect(start).to_be_focused()
    expect(dialog.locator(".co-person")).to_have_count(0)

    # A queued native close must neither leak the old chat nor erase the new one.
    start.press("Enter")
    field.fill("Previous draft")
    dialog.evaluate("""el=>new Promise(resolve=>{
        el.addEventListener('close',()=>resolve(true),{once:true})
        el.close()
        window.coach.open('dali')
    })""")
    expect(dialog).to_be_visible()
    expect(dialog.locator(".co-hero .co-name")).to_have_text("Dali Palette")
    expect(turns).to_have_count(1)
    expect(field).to_have_value("")
    expect(dialog.locator(".co-dismiss")).to_be_focused()
    page.keyboard.press("Escape")
    expect(start).to_be_focused()
    assert not errors, errors
    page.close()
    print("PASS keyboard, forced/native dismissal, clean reopen and focus")


def check_sideline(browser, url):
    """Exercise the same controls and routing that ship with the board."""
    page = browser.new_page()
    page.set_default_timeout(4000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("response",lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.on("request",lambda r: errors.append(r.url) if not r.url.startswith(url) else None)
    for w in [320,760,935]:
        page.set_viewport_size({'width':w,'height':780})
        page.goto(url + 'index.html')
        card=page.locator('.co-advisor')
        modal=page.locator('.co-modal')
        expect(card).to_be_visible()
        expect(page.locator('.nav .co-ask')).to_be_visible()
        expect(card).to_contain_text('Pregame')
        card.locator('button').click()
        expect(modal.locator('.co-name')).to_have_text('Coach Mona\u00e9')
        page.keyboard.press('Escape')
        page.locator('[data-action=quick]').click()
        expect(card).to_contain_text('Max Buzz')
        page.locator('[data-action=lock]').click()
        expect(card).to_contain_text('Kickoff')
        card.locator('button').click()
        expect(modal.locator('.co-who')).to_contain_text('Coach Mona\u00e9 \u2192 Coach B')
        page.keyboard.press('Escape')
        for n in range(4):
            page.locator('[data-action=advance]').click()
            expect(card).to_contain_text(['Q1','Halftime','Q3','Final'][n])
            card.locator('button').click()
            expect(modal.locator('.co-who')).to_contain_text('Coach Mona\u00e9 \u2192 Ref Flags')
            expect(modal.locator('.co-speech')).to_contain_text('Direct square')
            page.keyboard.press('Escape')
            assert card.bounding_box()['height']<=72
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("localStorage.clear()")
        print("PASS",w,"Pregame, first drive, kickoff, all four rulings, scores, handoffs")
    assert not errors,errors
    page.close()


if __name__ == "__main__":
    with server() as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None)
        for w, h in [(320, 568), (390, 844), (720, 360), (1536, 960)]:
            check(browser, url, w, h)
        check_keyboard_close(browser, url)
        check_sideline(browser, url)
        browser.close()
