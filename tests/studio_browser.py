"""Functional checks for the marker studio and locker.

Run with Python Playwright, optionally setting CHROMIUM_PATH. An isolated origin
serves only the checked-in game files and the small mount fixture below.
"""

import base64
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "public" / "play"
BASE = "http://localhost:41999/"
KEY = "football-squares.studio.v1"
HTML = """<!doctype html>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="game.css">
<link rel="stylesheet" href="fonts.css">
<link rel="stylesheet" href="studio.css">
<style>body {background:#f6f1e7;color:#202442} main {width:min(94%,1160px);margin:22px auto}</style>
<main></main><aside role="status"></aside>
<script type="module" src="studio-check.mjs"></script>"""
MODULE = """
import * as studio from './studio.mjs'
let cleanup
window.studio = studio
window.mount = (view='studio', extra={}) => {
  cleanup?.()
  cleanup = studio.mountStudio(document.querySelector('main'), {
    view, club:{name:'Rookie',level:1,boards:0,hits:0,xp:0}, team:{abbr:'CHI',city:'Chicago',name:'Bears'},
    toast: t => document.querySelector('aside').textContent = t,
    go: v => ['locker','studio'].includes(v) ? mount(v) : window.destination = v,
    ask: (...args) => window.question = args,
    ...extra
  })
}
mount()
"""


def route(request):
    parts = urlsplit(request.request.url)
    assert parts.netloc == "localhost:41999", f"Unexpected request: {parts.netloc}"
    if parts.path == "/":
        request.fulfill(body=HTML, content_type="text/html")
    elif parts.path == "/studio-check.mjs":
        request.fulfill(body=MODULE, content_type="text/javascript")
    elif parts.path == "/favicon.ico":
        request.fulfill(status=204)
    else:
        file = (ROOT / parts.path.lstrip("/")).resolve()
        assert file.is_relative_to(ROOT) and file.is_file(), file
        if file.suffix == ".mjs":
            request.fulfill(path=file, content_type="text/javascript")
        else:
            request.fulfill(path=file)


def setup(page):
    page.route("**/*", route)
    page.goto(BASE)
    page.wait_for_selector(".st-album", timeout=5000)
    page.evaluate("document.fonts.ready")
    page.set_default_timeout(3600)


def act(page, cmd):
    page.locator(f'[data-st="{cmd}"]').first.click()


def make(page, cmd, value=""):
    selector = f'[data-make="{cmd}"]'
    if value:
        selector += f'[data-value="{value}"]'
    page.locator(selector).first.click()


def field(page, key):
    return page.locator(f'[data-key="{key}"]')


def state(page):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY)


def layout(page, name):
    page.evaluate("document.fonts.ready")
    problems = page.evaluate("""() => {
      const container = document.querySelector('.st-root').getBoundingClientRect()
      const errors = []
      if (document.documentElement.scrollWidth > innerWidth) errors.push('page wider than viewport')
      for (const item of document.querySelectorAll('.st-root :is(button,select,textarea,input:not([type="file"]))')) {
        const rect = item.getBoundingClientRect()
        if (!rect.width || !rect.height) continue
        if (!item.closest('dialog') && (rect.left < container.left - 14 || rect.right > container.right + 14))
          errors.push(item.outerHTML.slice(0, 75))
        if (rect.left < -1 || rect.right > innerWidth + 1) errors.push(item.outerHTML.slice(0, 75))
      }
      return errors
    }""")
    assert not problems, (name, problems)


def collection_checks(page):
    layout(page, "studio")
    assert page.evaluate("studio.getEquipped()") == "home-helmet-1"
    expect(page.locator(".st-grid .st-card")).to_have_count(5)
    act(page, "guide")
    page.locator("[data-motion-setting]").uncheck()
    page.keyboard.press("Escape")
    expect(page.locator(".st-modal")).not_to_be_visible()
    assert not state(page)["motion"]
    act(page, "guide")
    page.locator("[data-motion-setting]").check()
    act(page, "ask")
    assert page.evaluate("question[0]") == "dali"
    act(page, "gallery")
    layout(page, "gallery")
    expect(page.locator(".st-card")).to_have_count(18)
    act(page, "more")
    expect(page.locator(".st-card")).to_have_count(36)
    page.locator("[data-filter=search]").fill("zzzzzzz")
    expect(page.locator(".st-empty")).to_be_visible()
    act(page, "clear")
    page.locator("[data-filter=category]").select_option(label="Gridiron Helmets")
    helmets = page.evaluate("""async () => {
        const {cards} = await import('./studio-store.mjs')
        return cards.filter(c => c.category === 'Gridiron Helmets').length
    }""")
    assert helmets >= 8
    expect(page.locator(".st-card")).to_have_count(min(18, helmets))
    expect(page.locator(".st-total")).to_have_text(str(helmets))
    page.locator("[data-filter=status]").select_option("locked")
    page.locator(".st-card").first.click()
    expect(page.locator(".st-modal")).to_contain_text("Unlock at")
    expect(page.locator("[data-st=claim]")).to_have_count(0)
    act(page, "zoom")
    expect(page.locator(".st-enlarged img")).to_be_visible()
    act(page, "back")
    page.keyboard.press("Escape")
    page.locator("[data-filter=status]").select_option("open")
    page.locator(".st-card").first.click()
    act(page, "claim")
    act(page, "equip")
    equipped = state(page)["equipped"]
    assert equipped != "home-helmet-1"
    page.reload()
    page.wait_for_selector(".st-card")
    assert page.evaluate("studio.getEquipped()") == equipped
    page.evaluate("mount('studio',{select: id => window.selected = id})")
    page.locator('.st-card[data-card="home-helmet-1"]').first.click()
    act(page, "select")
    assert page.evaluate("selected") == "home-helmet-1"
    assert page.evaluate("studio.getEquipped()") == equipped
    page.evaluate("mount()")


def creation_checks(page):
    act(page, "create")
    make(page, "pen", "3")
    field(page, "name").fill("Ace")
    field(page, "title").fill("<b>Ace</b>")
    make(page, "save")
    expect(page.locator("#st-modal-title")).to_have_text("<b>Ace</b>")
    expect(page.locator("#st-modal-title b")).to_have_count(0)
    act(page, "equip")
    private = page.evaluate("studio.getEquipped()")
    assert private.startswith("made-")
    assert not page.evaluate("studio.publicMarker(studio.getEquipped())")
    act(page, "create")
    make(page, "type", "color")
    make(page, "swatch", "3")
    with page.expect_download() as event:
        make(page, "download")
    assert event.value.suggested_filename == "football-squares-marker.png"
    make(page, "save")
    act(page, "feature")
    page.locator("[data-st=replace]").first.click()
    assert state(page)["custom"][0]["id"] in state(page)["featured"]
    act(page, "create")
    make(page, "type", "drawing")
    make(page, "save")
    expect(page.locator(".st-feedback")).to_contain_text("Draw")
    drawing = page.locator(".st-draw")
    drawing.focus()
    page.keyboard.press("Space")
    for _ in range(4):
        page.keyboard.press("ArrowRight")
    page.keyboard.press("Space")
    make(page, "undo")
    make(page, "redo")
    make(page, "clear")
    rect = drawing.bounding_box()
    page.mouse.move(rect["x"] + 19, rect["y"] + 21)
    page.mouse.down()
    page.mouse.move(rect["x"] + 125, rect["y"] + 173, steps=10)
    page.mouse.up()
    assert drawing.evaluate("c => c.getContext('2d').getImageData(50, 53, 1, 1).data[0]") < 230
    image = drawing.screenshot()
    field(page, "file").set_input_files({"name": "hidden-name.png", "mimeType": "image/png", "buffer": b"bad data"})
    expect(page.locator(".st-feedback")).to_contain_text("PNG")
    field(page, "file").set_input_files({"name": "hidden-name.png", "mimeType": "image/png", "buffer": image})
    expect(field(page, "cover")).to_be_visible()
    field(page, "cover").check()
    make(page, "save")
    act(page, "close")
    assert "hidden-name" not in str(state(page))
    act(page, "create")
    make(page, "type", "house")
    expect(page.locator("[data-filter=kind]")).to_have_value("house")
    act(page, "create")
    make(page, "type", "prompt")
    field(page, "prompt").fill("silver owl with stripes")
    expect(field(page, "subject")).to_have_value("3")
    expect(field(page, "style")).to_have_value("2")
    page.get_by_text("Recipes & drafts", exact=True).click()
    make(page, "draft")
    make(page, "surprise")
    make(page, "restore")
    expect(field(page, "prompt")).to_have_value("silver owl with stripes")
    make(page, "discard")
    page.get_by_text("Make an image in your AI app", exact=True).click()
    make(page, "ref", "0")
    assert "Varsity" in field(page, "brief").input_value()
    field(page, "group").select_option("Character")
    field(page, "guide-Role").select_option("Coach")
    assert "Coach" in field(page, "brief").input_value()
    assert "silver owl" not in field(page, "brief").input_value()
    make(page, "save")
    act(page, "close")
    act(page, "create")
    make(page, "type", "animated")
    field(page, "effect").select_option("halo")
    make(page, "save")
    expect(page.locator(".st-detail-image .st-fx-halo")).to_be_visible()
    act(page, "close")
    assert {item["kind"] for item in state(page)["custom"]} == {"signature", "color", "drawing", "prompt", "animated"}
    page.reload()
    page.wait_for_selector(".st-card")
    assert page.evaluate("studio.getEquipped()") == private
    page.locator(f'.st-card[data-card="{private}"]').click()
    act(page, "delete")
    act(page, "remove")
    assert not page.evaluate("studio.getEquipped()").startswith("made-")


def route_checks(page):
    for start in ["signature", "color", "drawing", "prompt", "animated", "gallery", "house"]:
        page.evaluate("start => mount('studio', {start})", start)
        if start in ["gallery", "house"]:
            expect(page.locator(".st-tabs [data-st=gallery]")).to_have_attribute("aria-pressed", "true")
        else:
            expect(page.locator(f'.st-tools [data-value="{start}"]')).to_have_attribute("aria-pressed", "true")
    page.evaluate("mount('studio',{start:'onboarding'})")
    field(page, "first").fill("Sample")
    field(page, "initial").fill("A")
    field(page, "morepens").select_option("11")
    with page.expect_download() as result:
        make(page, "svg")
    assert "Sample A." in result.value.path().read_text(encoding="utf-8")
    make(page, "save")
    assert page.evaluate("studio.hasSignature()")
    assert page.evaluate("studio.getEquipped().startsWith('made-')")
    act(page, "close")
    page.evaluate("mount('studio',{start:'prompt'})")
    page.get_by_text("Recipes & drafts", exact=True).click()
    for i in range(8):
        field(page, "classic").select_option(str(i))
        assert field(page, "prompt").input_value()
    field(page, "slot").select_option("4")
    make(page, "draft")
    make(page, "surprise")
    make(page, "restore")
    expect(field(page, "subject")).to_have_value("15")
    make(page, "discard")
    make(page, "palette")
    expect(page.locator("[data-suggestion]")).to_contain_text("Dali picked")
    page.locator(".st-practice summary").click()
    field(page, "target").select_option("70")
    make(page, "clock")
    expect(page.locator("[data-make=clock]")).to_have_text("Pause clock")
    for i in range(4):
        make(page, "down", str(i))
        expect(field(page, "style")).to_have_value(str(i))
    expect(page.locator("[data-tries]")).to_contain_text(" / 70")
    expect(page.locator("[data-key=print-Finish]")).to_have_value("Holo sheen")
    make(page, "clock")
    expect(page.locator("[data-make=clock]")).to_have_text("Resume clock")
    page.evaluate("mount('studio',{start:'animated', vip:true})")
    page.locator(".st-practice summary").click()
    make(page, "down", "2")
    expect(field(page, "effect")).to_have_value("halo")
    field(page, "effect").select_option("holo")
    expect(page.locator(".st-editor-art .st-fx-holo")).to_be_visible()
    page.evaluate("mount('studio',{club:{name:'Test',level:1,xp:25,boards:1,hits:1}})")
    act(page, "prizes")
    page.locator(".st-grid .st-card").first.click()
    act(page, "prize")
    expect(page.locator(".st-detail")).to_contain_text("Won with a quarter prize pick")
    act(page, "close")
    assert len(state(page)["prizes"]) == 1
    page.evaluate("mount()")


def device_font_checks(owner):
    """Intercept all FontFace construction before loading the editor.

    Native font loads in this fixture use only a bundled in-memory buffer.
    No real local() request or device-font enumeration is performed.
    """
    # A phone and a desktop start with independent font sets and download
    # histories. The two sets of eight exports in one page could trigger
    # Chromium's burst limit on a fast runner.
    for width in (320, 1280):
        page = owner.context.browser.new_page(viewport={"width": width, "height": 845})
        try:
            check_device_fonts(page, width)
        finally:
            page.close()


def check_device_fonts(page, width):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    fixture = base64.b64encode((ROOT / "fonts" / "caveat.woff2").read_bytes()).decode()
    page.add_init_script("""(() => {
      const Native = window.FontFace
      const bytes = Uint8Array.from(atob("FONT_BYTES"), c => c.charCodeAt(0))
      window.calls = []
      window.FontFace = class {
        constructor(name, source) {
          calls.push([name, source])
          this.name = name
        }
        async load() {
          if (this.name === 'Warm Script') await new Promise(resolve => window.release = resolve)
          else if (this.name !== 'Madelyn') throw Error('Mock unavailable')
          window.loaded = await new Native(this.name, bytes).load()
          return loaded
        }
      }
    })()""".replace("FONT_BYTES", fixture))
    setup(page)

    def exported(kind):
        with page.expect_download() as item:
            make(page, kind)
        file = item.value
        expected = "signature.svg" if kind == "svg" else "marker.png"
        assert file.suggested_filename == "football-squares-" + expected, (width, kind)
        return file.path().read_bytes()

    def image():
        url = page.locator(".st-editor-art canvas").evaluate("c => c.toDataURL('image/png')")
        return base64.b64decode(url.split(",", 1)[1])

    page.evaluate("calls.length = 0; mount('studio', {start:'onboarding'})")
    field(page, "first").fill("TestPlayer")
    page.locator(".st-fonts summary").click()
    select = field(page, "devicefont")
    status = page.locator("[data-font-status]")
    expect(select.locator("option")).to_have_count(13)
    select.select_option("Black Jack")
    layout(page, "device font prompt")
    page.evaluate("document.querySelector('[data-make=font-apply]').click()")
    assert page.evaluate("calls") == []
    before = image()
    original = exported("svg")
    assert b'font-family="Patrick Hand, cursive"' in original
    make(page, "font-apply")
    expect(status).to_contain_text("Black Jack is unavailable")
    expect(status).to_contain_text("still uses Patrick Hand")
    assert image() == before and exported("svg") == original
    select.select_option("Madelyn")
    assert page.evaluate("calls") == [["Black Jack", 'local("Black Jack")']]
    if width > 1000:
        page.locator("[data-make=font-apply]").press("Enter")
    else:
        make(page, "font-apply")
    expect(status).to_contain_text("Using Madelyn")
    assert page.evaluate("calls[1]") == ["Madelyn", 'local("Madelyn")']
    chosen = image()
    assert chosen != before and exported("download") == chosen
    svg = exported("svg")
    assert b'font-family="Madelyn, cursive"' in svg
    select.select_option("Arizona")
    make(page, "font-apply")
    expect(status).to_contain_text("still uses Madelyn")
    assert image() == chosen and exported("svg") == svg
    make(page, "colors")
    make(page, "swatch", "2")
    expect(page.locator("[data-font-label]")).to_contain_text("Madelyn")
    assert b'font-family="Madelyn, cursive"' in exported("svg")
    assert exported("download") == image()
    assert page.evaluate("calls.length") == 3
    page.locator(".st-fonts summary").click()
    make(page, "font-clear")
    assert not page.evaluate("document.fonts.has(loaded)")
    assert b'font-family="Patrick Hand, cursive"' in exported("svg")
    select.select_option("Warm Script")
    make(page, "font-apply")
    make(page, "type", "drawing")
    page.evaluate("release()")
    make(page, "type", "signature")
    page.evaluate("document.fonts.ready")
    assert not page.evaluate("document.fonts.has(loaded)")
    page.locator(".st-fonts summary").click()
    select.select_option("Madelyn")
    make(page, "font-apply")
    expect(status).to_contain_text("Using Madelyn")
    make(page, "save")
    expect(page.locator(".st-detail")).to_be_visible()
    assert not page.evaluate("document.fonts.has(loaded)")
    assert "Madelyn" not in str(state(page))
    assert page.evaluate("calls.length") == 5
    assert not errors, errors


def clip_checks(page):
    # Use an original color swatch loop, never a camera or microphone.
    page.evaluate("""async () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 80
        const stream = canvas.captureStream(10)
        const ctx = canvas.getContext('2d')
        const recorder = new MediaRecorder(stream, {mimeType:'video/webm;codecs=vp8'})
        const data = new Promise(resolve => { recorder.ondataavailable = e => resolve(e.data) })
        recorder.start()
        for (let i = 0; i < 10; i++) {
            ctx.fillStyle = i % 2 ? '#c14344' : '#5545b8'
            ctx.fillRect(0, 0, 80, 80)
            await new Promise(resolve => setTimeout(resolve, 100))
        }
        recorder.stop()
        const blob = await data
        stream.getTracks().forEach(track => track.stop())
        window.clip = new File([blob], 'private-clip.webm', {type:'video/webm'})
    }""")
    act(page, "create")
    make(page, "type", "animated")
    make(page, "source", "upload")
    page.evaluate("""() => {
        const list = new DataTransfer()
        list.items.add(clip)
        const input = document.querySelector('input[type=file]')
        input.files = list.files
        input.dispatchEvent(new Event('change', {bubbles:true}))
    }""")
    expect(page.locator(".st-editor-art .st-strip")).to_be_visible()
    make(page, "save")
    strip = page.locator(".st-detail .st-strip")
    expect(strip).to_be_visible()
    assert strip.evaluate("el => el.naturalWidth / el.naturalHeight") == 8
    page.emulate_media(reduced_motion="reduce")
    expect(strip).to_have_css("animation-name", "none")
    page.emulate_media(reduced_motion="no-preference")
    act(page, "close")
    saved = str(state(page))
    for private in ["private-clip", "video/webm", "blob:"]:
        assert private not in saved


def locker_checks(page):
    act(page, "locker")
    layout(page, "locker")
    act(page, "styles")
    expect(page.locator(".st-tier")).to_have_count(5)
    expect(page.locator(".st-tier [data-st=style]")).to_have_count(1)
    act(page, "close")
    act(page, "pick-feature")
    page.locator("[data-feature]:checked").first.uncheck()
    act(page, "save-shelf")
    assert len(state(page)["featured"]) == 2
    page.evaluate("""mount('locker',{club:{name:'Test Player',level:15,xp:1400,boards:17,hits:4}})""")
    expect(page.locator(".st-stage-4")).to_be_visible()
    act(page, "edit")
    page.locator("[data-jersey]").fill("ab")
    act(page, "save-settings")
    expect(page.locator("[data-status]")).to_contain_text("00 and 99")
    page.locator("[data-jersey]").fill("9")
    page.locator("[data-jersey-color]").select_option(label="Brick")
    act(page, "save-settings")
    expect(page.locator(".st-kit strong")).to_have_text("09")
    act(page, "styles")
    page.locator('[data-st=style][data-tier="3"]').click()
    expect(page.locator(".st-stage-3")).to_be_visible()
    act(page, "share")
    link = page.locator("[data-url]").input_value()
    assert "#locker=" in link
    for token in ["made-", "Test", "Player", "Ace", "data:image", "private"]:
        assert token not in link, link
    act(page, "close")
    page.evaluate("url => {location.hash = new URL(url).hash; mount('locker')}", link)
    expect(page.locator(".st-visitor")).to_be_visible()
    act(page, "bookmark")
    assert len(state(page)["bookmarks"]) == 1
    act(page, "leave")
    expect(page.locator(".st-visitor")).to_have_count(0)
    act(page, "discover")
    act(page, "visit")
    assert state(page)["bookmarks"][0]["views"] == 1
    act(page, "bookmark")
    assert not state(page)["bookmarks"]
    act(page, "leave")
    page.evaluate("location.hash = '#locker=bad'; mount('locker')")
    expect(page.locator(".st-warning")).to_contain_text("incomplete")
    page.evaluate("location.hash = ''; mount()")


def quota_checks(page):
    before = state(page)
    act(page, "create")
    page.evaluate("""() => {
        window.originalSet = Storage.prototype.setItem
        Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
    }""")
    make(page, "save")
    expect(page.locator(".st-feedback")).to_contain_text("Storage is full")
    assert state(page) == before
    page.evaluate("() => { Storage.prototype.setItem = originalSet }")


def responsive_checks(page):
    for width in [316, 390, 640, 780, 1024, 1366]:
        page.set_viewport_size({"width": width, "height": 840})
        page.evaluate("mount()")
        layout(page, "album")
        act(page, "gallery")
        layout(page, "gallery")
        page.locator(".st-card").first.click()
        layout(page, "detail")
        act(page, "close")
        act(page, "create")
        for kind in ["signature", "color", "drawing", "prompt", "animated"]:
            make(page, "type", kind)
            if kind in ("prompt", "animated"):
                if not page.locator(".st-practice").evaluate("el => el.open"):
                    page.locator(".st-practice summary").click()
            layout(page, kind)
        act(page, "locker")
        layout(page, "locker")
        act(page, "share")
        layout(page, "share")
        act(page, "close")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 1240, "height": 865})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        setup(page)
        for check in [collection_checks, creation_checks, route_checks, clip_checks, locker_checks, quota_checks, responsive_checks, device_font_checks]:
            check(page)
            assert not errors, errors
            print(check.__name__, "passed")
        browser.close()


if __name__ == "__main__":
    main()
