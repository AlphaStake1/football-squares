"""Exercise the room receipt and static-only host desk without a network server.

All requests are fulfilled from local source or a simulated room generated
in an isolated Node process. Run with python tests/community-quota.browser.py.
"""
import json
import os
import subprocess
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PLAY = ROOT / "public" / "play"
BANK = "football-squares.bank.v2"
ROOM_URL = "http://127.0.0.1/play/"
STATIC_URL = "https://local-only.invalid/play/"
FIXTURE = """
import {randomBytes} from 'node:crypto'
import {operate} from './services/rooms.mjs'
import {MemoryStore} from './services/local-store.mjs'
const key = () => randomBytes(32).toString('hex')
const store = new MemoryStore(), host = key(), guest = key()
const created = await operate(store,{action:'create',title:'Practice room',name:'Cloud',
  secret:host,tier:5,color:'Clay',boost:'Standard',match:0})
const act = (secret,action,more={})=>operate(store,{id:created.id,key:created.key,action,secret,...more})
await act(guest,'join',{invite:created.invite,name:'River'})
const first = await act(host,'read')
const changed = await act(host,'pick',{expectedPicks:[],picks:[10]})
for (const [secret,index] of [[host,10],[guest,11]]) {
  await act(secret,'pick',{expectedPicks:secret===host ? [10] : [],picks:[index],ready:true})
  await act(secret,'cheer',{value:'Great pick!'})
}
await act(host,'lock')
for (let turn=0;turn<4;turn++) await act(host,'advance',{turn})
console.log(JSON.stringify({create:created,first,changed,read:await act(host,'read')}))
"""


def run():
    room = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", FIXTURE], cwd=ROOT,
    ))
    actions, errors, snapshots = [], [], []
    stage = "first"

    def intercept(route):
        nonlocal stage
        req = route.request
        url = urlsplit(req.url)
        if req.method == "POST" and url.path == "/.netlify/functions/rooms":
            action = req.post_data_json.get("action")
            actions.append(action)
            if not req.url.startswith("http://127.0.0.1/"):
                route.abort()
            elif action == "pick":
                snapshots.append(req.post_data_json.get("expectedPicks"))
                stage = "changed"
                route.fulfill(status=409, json={"error": "Your picks changed in another tab."})
            elif action in ("create", "read"):
                route.fulfill(json=room[stage if action == "read" else "create"])
            else:
                route.abort()
            return
        if req.method == "GET" and req.url.startswith((ROOM_URL, STATIC_URL)):
            relative = unquote(url.path.removeprefix("/play/")) or "index.html"
            file = (PLAY / relative).resolve()
            if file.is_relative_to(PLAY) and file.is_file():
                mime = "text/javascript" if file.suffix == ".mjs" else None
                route.fulfill(path=file, content_type=mime)
                return
        route.abort()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None)
        try:
            ctx = browser.new_context(service_workers="block", reduced_motion="reduce",
                                      viewport={"width": 360, "height": 800})
            ctx.route("**/*", intercept)
            page = ctx.new_page()
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.set_default_timeout(6000)

            def button(name):
                return page.locator(f'[data-cm="{name}"]').first

            page.goto(STATIC_URL + "#host")
            expect(button("tab-create")).to_have_text("Calculator")
            expect(button("create")).to_have_count(0)
            expect(button("paste")).to_have_count(0)
            expect(button("tab-rooms")).to_have_count(0)
            button("tab-training").click()
            expect(page.locator(".cm-question")).to_have_count(3)
            button("tab-settings").click()
            page.locator('[data-cm-field="pref-cap"]').select_option("8")
            page.locator('[data-cm-field="pref-tone"]').select_option("zen_mentor")
            button("save-prefs").click()
            button("tab-create").click()
            expect(page.locator('[data-cm-field="cap"]')).to_have_value("8")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            page.locator('#main [data-action="party"]').click()
            expect(page.locator("#modal")).to_contain_text("Game night")
            assert not actions

            page.goto(ROOM_URL + "#host")
            page.evaluate("""key=>{
              const write=Storage.prototype.setItem
              window.full=true
              Storage.prototype.setItem=function(k,v){
                if(window.full && k===key)throw new DOMException("Disk full","QuotaExceededError")
                return write.call(this,k,v)
              }
            }""", BANK)
            page.locator('[data-cm-field="name"]').fill("Cloud")
            button("create").click()
            # A separate tab has already selected 11. Quick pick must refresh
            # this seat without generating or posting replacement squares.
            button("quick").click()
            expect(page.locator('[data-room-square="10"]')).to_have_attribute("aria-pressed", "true")
            expect(page.locator(".cm-body[aria-busy]")).to_have_count(0)
            assert snapshots == [[]]
            stage = "read"
            button("refresh").click()
            expect(page.locator("[data-cm-pending]")).to_contain_text("pending")
            expect(page.locator("#balance")).to_contain_text("5,000")
            assert page.evaluate("key=>localStorage.getItem(key)", BANK) is None
            button("close").click()
            expect(page.locator(".cm-modal")).to_contain_text("bonus is pending")
            button("dismiss").click()
            reads = len(actions)
            page.evaluate("window.full=false")
            button("retry-bonus").click()
            expect(page.locator("[data-cm-pending]")).to_have_count(0)
            expect(page.locator("#balance")).to_contain_text("5,015")
            expect(page.locator(".cm-recap")).to_contain_text("5 Orange per teammate")
            assert len(actions) == reads  # Local retry never re-sends a game action.
            page.reload()
            page.locator('[data-cm^="open-"]').first.click()
            expect(page.locator(".cm-recap")).to_contain_text("The draw verified")
            assert page.evaluate("""key=>{
                const bank=JSON.parse(localStorage.getItem(key))
                return bank.cents===501500 && bank.entries.filter(e=>e.kind==='Huddle bonus').length===1
            }""", BANK)
            assert not errors, errors
            print("PASS static host tools, Game night, stale picks, quota warning, local retry, one durable room award")
        finally:
            browser.close()


if __name__ == "__main__":
    run()
