"""Offline interaction checks for the support and fantasy pages.

Run python tests/support-browser.py with Python Playwright and Chromium.
CHROMIUM_PATH can select an installed browser. Clipboard is a local test stub.
"""
from contextlib import contextmanager
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from xml.etree import ElementTree
from playwright.sync_api import expect, sync_playwright

PLAY = Path(__file__).resolve().parents[1] / "public" / "play"
PAGE = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="fonts.css"><link rel="stylesheet" href="game.css">
<link rel="stylesheet" href="support.css">
<main class="wrap" id="main"></main>
<script type="module">
import {mountSupport} from './support.mjs'
window.outputs=[]
Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}})
window.mount=(view='support')=>{
  window.leave?.()
  window.leave=mountSupport(document.getElementById('main'),{
     view,go:(key)=>window.outputs.push(key),ask:(key,...other)=>window.outputs.push(key),toast:()=>{}
  })
}
window.mount()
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
    bad = page.locator(".sp-shell :is(input,button,select,textarea,summary)").evaluate_all("""items=>
      items.filter(el=>{
        const r=el.getBoundingClientRect()
        return r.width && (r.left < -1 || r.right > innerWidth + 1)
      }).map(el=>el.outerHTML.slice(0,90))""")
    assert not bad, bad


def download(page, selector, ext):
    with page.expect_download() as pending:
        page.locator(selector).first.click()
    file = pending.value
    assert file.suggested_filename.endswith(ext)
    data = file.path().read_bytes().decode("utf-8")
    file.delete()
    return data


def check(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 760}, accept_downloads=True)
    page.clock.set_fixed_time(datetime(2026, 12, 14, 17, 0, tzinfo=timezone.utc))
    issues = []
    page.on("pageerror", lambda e: issues.append(str(e)))
    page.on("request", lambda r: issues.append("unexpected network") if r.method != "GET" or not r.url.startswith((base, "blob:")) else None)
    page.goto(base)
    layout(page)
    page.locator("[data-sp=faq]").first.click()
    assert page.evaluate("window.outputs") == ["coach101"]
    page.locator(".sp-tabs [data-val=draft]").click()
    expect(page.locator("[data-sp-type] option")).to_have_count(10)
    notes = page.locator("[data-sp-text]")
    layout(page)
    page.locator("[data-sp=download]").click()
    expect(page.locator("[data-sp-result]")).to_contain_text("Add your own notes")
    notes.fill("user@example.invalid")
    page.locator("[data-sp=copy]").click()
    expect(page.locator("[data-sp-result]")).to_contain_text("Remove contact details")
    assert page.evaluate("window.copied") is None
    message = "Try a clearer board legend <em>Q3</em>"
    notes.fill(message)
    page.locator("[data-sp=reset]").click()
    expect(notes).not_to_have_value(message)
    page.locator("[data-sp=reset]").click()
    expect(notes).to_have_value(message)
    for kind in ["feedback", "credit", "host", "conduct", "business", "media", "submission", "leader", "newsletter"]:
        page.locator("[data-sp-type]").select_option(kind)
        assert message not in notes.input_value()
        if kind == "feedback":
            page.locator("[data-sp=sample]").click()
            expect(page.locator("[data-sp-result]")).to_contain_text("Clarity")
        layout(page)
    page.locator("[data-sp-type]").select_option("support")
    expect(notes).to_have_value(message)
    page.locator("[data-sp=copy]").click()
    assert page.evaluate("window.copied") == message
    assert download(page, "[data-sp=download]", "draft.txt").strip() == message
    assert page.locator(".sp-shell em").count() == 0
    page.locator(".sp-tabs [data-val=news]").click()
    layout(page)
    expect(page.locator(".sp-events li")).to_have_count(6)
    feed = ElementTree.fromstring(download(page, "[data-sp=rss]", ".xml"))
    assert len(feed.findall("./channel/item")) == 7
    assert "2026-12-14" in download(page, "[data-sp=bulletin]", ".txt")
    assert download(page, "[data-sp=calendar]", ".ics").count("BEGIN:VEVENT") == 6
    assert download(page, "[data-sp=one]", ".ics").count("BEGIN:VEVENT") == 1
    page.locator("[data-sp-team]").select_option("PIT")
    page.locator("[data-sp=refresh]").click()
    assert all("PIT" in line for line in page.locator(".sp-events li").all_inner_texts())
    assert page.evaluate("localStorage.length + sessionStorage.length") == 0

    page.evaluate("window.mount('fantasy')")
    layout(page)
    page.locator("[data-sp-check]").first.check()
    page.locator(".sp-tabs [data-val=score]").click()
    layout(page)
    expect(page.locator("[data-sp-leader]")).to_contain_text("Player A")
    page.locator("[name=sp-rate][value='1']").check()
    expect(page.locator("[data-sp-leader]")).to_contain_text("Player B")
    yards = page.get_by_role("spinbutton", name="Player A Yards")
    yards.fill("5000")
    expect(page.locator("[data-sp-leader]")).to_contain_text("Use whole numbers")
    page.locator("[data-sp=examples]").click()
    expect(page.locator("[data-sp-leader]")).to_contain_text("Player A")
    page.locator(".sp-tabs [data-val=learn]").click()
    expect(page.locator("[data-sp-check]").first).to_be_checked()
    page.locator(".sp-tabs [data-val=platforms]").click()
    layout(page)
    expect(page.locator('.sp-shelf a[target="_blank"][rel~="noreferrer"][rel~="noopener"][href^="https:"]')).to_have_count(6)
    page.evaluate("window.mount()")
    page.locator(".sp-tabs [data-val=draft]").click()
    expect(notes).not_to_have_value(message)
    page.evaluate("window.leave()")
    assert not issues, issues
    page.close()
    print(f"PASS {width}px guides, drafts, newsletter, RSS, calendar, fantasy examples and safe links")


if __name__ == "__main__":
    with server() as source, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None)
        for w in (320, 390, 810, 1366):
            check(browser, source, w)
        browser.close()
