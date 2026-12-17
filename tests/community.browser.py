"""Private season-to-room journey. Run python tests/community.browser.py.

Uses isolated browser contexts and an ephemeral, loopback-only room server.
Set ROOM_ENGINES=firefox,webkit to test a Firefox host with a WebKit guest.
The invite clipboard is in memory. No public site is contacted.
"""

import os
from contextlib import contextmanager, ExitStack
from pathlib import Path
from subprocess import PIPE, Popen

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SERVER = """
import { makeServer } from './tools/local.mjs';
const server = makeServer();
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
"""
BANK = "football-squares.bank.v2"


@contextmanager
def game_server():
    proc = Popen(
        ["node", "--input-type=module", "-e", SERVER],
        cwd=ROOT, stdout=PIPE, text=True,
    )
    try:
        port = int(proc.stdout.readline().strip())
        yield f"http://127.0.0.1:{port}/play/"
    finally:
        proc.terminate()
        proc.wait(timeout=10)
        proc.stdout.close()


def player(browser, width, errors):
    ctx = browser.new_context(
        viewport={"width": width, "height": 860},
        reduced_motion="reduce", service_workers="block",
    )
    page = ctx.new_page()
    page.set_default_timeout(7000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
        Object.defineProperty(navigator, 'clipboard', {
          value: {writeText: async text => { window.lastCopy = text }}
        })
    """)
    return page


def layout(page):
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(page.locator(".cm-feedback")).not_to_be_visible()


def final_layout(page, width):
    page.set_viewport_size({"width": width, "height": 800})
    page.evaluate("""async () => {
        scrollTo(0,0)
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    }""")
    layout(page)
    score = page.locator(".cm-score").bounding_box()
    grid = page.locator(".cm-grid").bounding_box()
    recap = page.locator(".cm-recap").bounding_box()
    assert score["y"] < 300 and grid["y"] < 430
    assert 0 <= grid["y"] - score["y"] - score["height"] < 20
    if width > 900:
        assert recap["x"] >= grid["x"] + grid["width"]
        assert page.locator('[data-room-square="99"]').bounding_box()["y"] < 800
    else:
        assert recap["y"] >= grid["y"] + grid["height"]
    for anchor in ("final", "standings", "grid", "score"):
        act(page, "jump-" + anchor)
        heading = page.locator(f'[data-cm-heading="{anchor}"]')
        expect(heading).to_be_focused()
        y = heading.bounding_box()["y"]
        assert 0 <= y < 730, (width, anchor, y)
        if width < 900:
            nav = page.locator(".cm-jumps").bounding_box()
            assert y >= nav["y"] + nav["height"] - 1, (width, anchor, y)
        assert page.url.endswith("#room")


def act(page, key):
    page.locator(f'[data-cm="{key}"]').first.click()
    expect(page.locator('.cm-body[aria-busy]')).to_have_count(0)


def key_act(page, key):
    # Pointer activation need not focus a button in WebKit. Exercise actual
    # keyboard navigation when verifying the focus after a phase change.
    page.locator(f'[data-cm="{key}"]').first.press("Enter")
    expect(page.locator('.cm-body[aria-busy]')).to_have_count(0)


def select(page, name, value):
    page.locator(f'[data-cm-field="{name}"]').select_option(str(value))


def nickname(page, name):
    page.locator('[data-cm-field="name"]').fill(name)


def copy_link(page):
    page.evaluate("window.lastCopy = ''")
    act(page, "invite")
    act(page, "copy")
    expect(page.locator('[data-cm-feedback]')).to_contain_text("Copied")
    act(page, "dismiss")
    return page.evaluate("window.lastCopy")


def check_bonus(page, rooms=1):
    assert page.evaluate("key => JSON.parse(localStorage.getItem(key))?.cents", BANK) == 500000 + rooms * 1500
    groups=page.evaluate("""()=>JSON.parse(localStorage.getItem('football-squares.season.2026.v1')).games.filter(g=>g.group)""")
    assert len(groups)==rooms and all(g["orange"]==5 for g in groups)
    club=page.evaluate("""()=>JSON.parse(localStorage.getItem('football-squares.club.v1'))""")
    assert club["boards"]==rooms and club["xp"]>=25*rooms
    assert not club["history"], "A room cannot be replayed or shared through solo history"
    assert page.evaluate(
        """key => JSON.parse(localStorage.getItem(key)).entries
           .filter(e => e.kind === 'Huddle bonus').length""", BANK
    ) == rooms


def season(host, url):
    host.goto(url + "#schedule")
    host.locator('.sn-weeks [data-sn="week-1"]').click()
    expect(host.locator(".sn-ticket")).to_have_count(3)
    host.locator('[data-sn="favorite"]').click()
    host.locator('[data-sn-field="favorite"]').select_option("DAL")
    host.locator('[data-sn="save-favorite"]').click()
    host.locator('[data-sn="quick"]').click()
    layout(host)
    host.goto(url + "#season")
    host.locator('[data-sn="format-full"]').click()
    host.locator('[data-sn="conf-3"]').click()
    host.locator('[data-sn-field="joined"]').select_option("10")
    host.locator('[data-sn="review-pass"]').click()
    host.locator('[data-sn="enroll"]').click()
    host.locator('[data-sn-field="advance"]').select_option("22")
    host.locator('[data-sn="advance"]').click()
    host.locator(".sn-game-line").first.click()
    expect(host.locator(".sn-dial")).to_contain_text("Green")
    host.keyboard.press("Escape")
    layout(host)


def play(host, guest, url):
    posted = []
    tone_in_payload = []
    expected_picks = []

    def inspect_payload(req):
        if req.method == "POST" and req.url.endswith("/.netlify/functions/rooms"):
            payload = req.post_data_json
            tone_in_payload.append("tone" in payload or "hype_master" in req.post_data or "zen_mentor" in req.post_data)
            if payload["action"] == "announce":
                posted.append(payload["value"])
            if payload["action"] == "pick":
                expected_picks.append(payload.get("expectedPicks"))

    host.on("request", inspect_payload)
    host.goto(url + "#host")
    act(host, "tab-settings")
    select(host, "pref-tone", "off")
    expect(host.locator("[data-cm-tip]")).to_contain_text("tips are off")
    select(host, "pref-tone", "zen_mentor")
    select(host, "coach-example", "half")
    expect(host.locator("[data-cm-tip]")).to_contain_text("Pause at halftime")
    act(host, "save-prefs")
    act(host, "tab-create")
    nickname(host, "Trail")
    select(host, "week", 2)
    select(host, "tier", 1000)
    select(host, "cap", 10)
    layout(host)
    act(host, "create")
    expect(host.locator(".cm-room")).to_be_visible()
    host.locator('[data-cm-drawer="coach"] summary').click()
    expect(host.locator('[data-cm-field="room-tone"]')).to_have_value("zen_mentor")
    select(host, "room-tone", "hype_master")
    expect(host.locator("[data-cm-tip]")).to_contain_text("rally the crew")
    act(host, "use-notice")
    expect(host.locator('[data-cm-field="notice"]')).to_have_value("Check the rules")
    expect(host.locator(".cm-banner")).to_contain_text("Pick your squares")
    assert not posted
    act(host, "announce")
    assert posted == ["Check the rules"]
    link = copy_link(host)
    assert link.startswith(url + "#room=")
    guest.goto(link)
    expect(guest.locator('[data-cm="join"]')).to_be_visible()
    assert guest.url == url + "#room"
    expect(guest.locator(".cm-body")).to_contain_text("10,000")
    layout(guest)
    nickname(guest, "Scout")
    act(guest, "join")
    expect(guest.locator(".cm-room")).to_be_visible()
    expect(guest.locator("[data-cm-tip]")).to_have_count(0)
    expect(guest.locator(".cm-banner")).to_contain_text("Check the rules")
    for page in (host, guest):
        assert not page.evaluate("t => JSON.stringify(localStorage).includes(t)", link.split(".")[-1])
        expect(page.locator("[data-room-square]")).to_have_count(100)

    act(host, "refresh")
    expect(host.locator(".cm-roster")).to_contain_text("Scout")
    expect(host.locator("[data-cm-tip]")).to_contain_text("First picks")
    select(host, "notice", "Ready up")
    act(host, "announce")
    act(guest, "refresh")
    expect(guest.locator(".cm-banner")).to_contain_text("Ready up")

    guest.locator('[data-action="zoom"]').click()
    expect(guest.locator('.large-grid .tile')).to_have_count(100)
    guest.mouse.move(2, 2)
    room_number = guest.locator('[data-room-square="1"] .square-number')
    expect(room_number).to_have_text("02")
    expect(room_number).to_have_css("opacity", "0")
    guest.locator('[data-room-square="1"]').hover()
    expect(room_number).to_have_css("opacity", "0.5")
    expect(guest.locator('[data-room-square="0"] .square-number')).to_have_css("opacity", "0")
    guest.mouse.move(2, 2)
    expect(room_number).to_have_css("opacity", "0")
    guest.locator('[data-room-square="0"]').focus()
    guest.keyboard.press("ArrowRight")
    expect(guest.locator('[data-room-square="1"]')).to_be_focused()
    guest.keyboard.press("Space")
    expect(guest.locator('[data-room-square="1"]')).to_have_attribute("aria-pressed", "true")
    expect(guest.locator('[data-room-square="1"]')).to_be_focused()
    expect(guest.locator('.large-grid .tile')).to_have_count(100)
    guest.locator('[data-action="zoom"]').click()
    expect(guest.locator('.large-grid')).to_have_count(0)
    act(guest, "quick")
    expect(guest.locator(".cm-controls h2")).to_contain_text("5/5")
    act(guest, "jump-cheer")
    expect(guest.locator('[data-cm-heading="cheer"]')).to_be_focused()
    act(guest, "cheer-0")
    act(guest, "jump-score")
    guest.locator('[data-cm="ready"]').focus()
    guest.keyboard.press("Enter")
    expect(guest.locator('[data-cm="unready"]')).to_be_focused()
    guest.keyboard.press("Enter")
    expect(guest.locator('[data-cm="ready"]')).to_be_focused()
    guest.keyboard.press("Enter")
    expect(guest.locator('[data-cm="unready"]')).to_be_focused()
    act(host, "refresh")
    expect(host.locator(".cm-roster")).to_contain_text("Great pick!")
    act(host, "jump-host")
    expect(host.locator('[data-cm-heading="host"]')).to_be_focused()
    act(host, "jump-score")
    act(host, "quick")
    expect(host.locator(".cm-controls h2")).to_contain_text("10/10")
    act(host, "cheer-1")
    act(host, "ready")
    key_act(host, "lock")
    key_act(host, "confirm")
    expect(host.locator('[data-cm="advance"]')).to_be_focused()
    expect(host.locator(".cm-ranks")).to_contain_text("Ranks appear after the first quarter")
    expect(host.locator(".cm-ranks thead")).not_to_contain_text("Prize")
    expect(host.locator(".cm-ranks tbody tr")).to_have_count(2)
    for _ in range(4):
        key_act(host, "advance")
    expect(host.locator(".cm-recap h2")).to_be_focused()
    expect(host.locator(".cm-status")).to_contain_text("Final")
    expect(host.locator("[data-cm-tip]")).to_contain_text("Game in the books")
    assert posted == ["Check the rules", "Ready up"]
    assert expected_picks[0] == [] and len(expected_picks[-1]) == 10
    assert tone_in_payload and not any(tone_in_payload)
    host.remove_listener("request", inspect_payload)
    act(guest, "refresh")
    for page in (host, guest):
        expect(page.locator(".cm-recap")).to_be_visible()
        expect(page.locator(".cm-ranks thead")).to_contain_text("Prize")
        expect(page.locator(".cm-ranks .cm-mine")).to_contain_text("You")
        page.locator('[data-cm-drawer="periods"] summary').click()
        expect(page.locator(".cm-statement")).to_contain_text("Q4")
        page.locator('[data-cm-drawer="periods"] summary').click()
        act(page, "proof")
        expect(page.locator(".cm-modal")).to_contain_text("Draw verified")
        act(page, "dismiss")
        check_bonus(page)
        layout(page)

    for width in (1280, 980, 1250):
        final_layout(host, width)
    for width in (768, 390, 320, 360):
        final_layout(guest, width)

    guest.reload()
    guest.locator('[data-cm^="open-"]').first.click()
    expect(guest.locator(".cm-recap")).to_be_visible()
    check_bonus(guest)
    act(host, "close")
    act(host, "confirm")
    act(guest, "refresh")
    expect(guest.locator(".cm-body")).to_contain_text("Room unavailable")
    act(host, "tab-analytics")
    expect(host.locator(".cm-stats")).to_contain_text("Boards finished1")
    act(host, "tab-training")
    for i, correct in enumerate([1, 0, 1]):
        host.locator(f'[data-cm-field="quiz-{i}"]').nth(correct).check()
    act(host, "grade")
    expect(host.locator(".cm-earned")).to_be_visible()


def switch_after_final(host, guest):
    # The guest stays mounted after the first room closes. Pasting a new
    # invitation must verify the second draw and transfer its own bonus.
    act(host, "tab-create")
    nickname(host, "Trail")
    act(host, "create")
    link = copy_link(host)
    act(guest, "paste")
    guest.locator("[data-cm-invite]").fill(link)
    act(guest, "preview")
    nickname(guest, "Scout")
    act(guest, "join")
    expect(guest.locator('[data-room-square="0"]')).to_have_attribute("tabindex", "0")
    for page in (guest, host):
        act(page, "refresh")
        act(page, "quick")
        act(page, "cheer-0")
        act(page, "ready")
    act(host, "lock")
    act(host, "confirm")
    for _ in range(4):
        act(host, "advance")
    act(guest, "refresh")
    for page in (guest, host):
        expect(page.locator(".cm-recap")).to_contain_text("The draw verified")
        check_bonus(page, 2)
    act(guest, "leave")
    act(guest, "confirm")
    act(host, "close")
    act(host, "confirm")
    act(host, "tab-analytics")
    expect(host.locator(".cm-stats")).to_contain_text("Boards finished2")


def reserved_seats(host, guest, late, url):
    act(host, "tab-create")
    nickname(host, "Trail")
    select(host, "cap", 10)
    act(host, "create")
    link = copy_link(host)
    guest.goto(link)
    nickname(guest, "Scout")
    act(guest, "join")
    # Renewed invitations work even when a removed guest was away and the
    # original seat is still present in the browser.
    guest.goto(url + "#host")
    act(host, "refresh")
    act(host, "remove-1")
    act(host, "confirm")
    link = copy_link(host)
    guest.goto(link)
    nickname(guest, "Scout")
    act(guest, "join")
    late.goto(link)
    nickname(late, "Scout")
    act(late, "join")
    expect(late.locator(".cm-feedback")).to_contain_text("nickname is taken")
    expect(late.locator('[data-cm-field="name"]')).to_be_focused()
    nickname(late, "River")
    # Build a legitimate full board on the ephemeral server without running
    # eleven additional browsers. 97 picked and three still choosing.
    host.evaluate("""async link => {
      const {parseInvite,requestRoom} = await import('./community-data.mjs')
      const {randomHex} = await import('./proof.mjs')
      const {id,key,invite} = parseInvite(new URL(link).hash)
      const signal = new AbortController().signal
      for (let n=0; n<11; n++) {
        const seat = {id,key,secret:randomHex(32)}
        await requestRoom({...seat,action:'join',name:'Player '+n,invite,vip:true},signal)
        if (n===10) break
        const picks = Array.from({length:n===9 ? 7 : 10},(_,i)=>n*10+i)
        await requestRoom({...seat,action:'pick',expectedPicks:[],picks,ready:true},signal)
      }
    }""", link)
    # This guest already had the invitation open when the last seat filled.
    act(late, "join")
    expect(late.locator(".cm-body")).to_contain_text("Room full")
    act(late, "retry")
    expect(late.locator(".cm-body")).to_contain_text("Room full")
    expect(late.locator('[data-cm="join"]')).to_have_count(0)
    for page in (host, guest):
        act(page, "refresh")
        key_act(page, "quick")
        expect(page.locator(".cm-controls h2")).to_contain_text("1/1")
        expect(page.locator('[data-cm="quick"]')).to_be_disabled()
        expect(page.locator('[data-cm="ready"]')).to_be_focused()
        layout(page)
    act(guest, "leave")
    act(guest, "confirm")
    act(late, "retry")
    expect(late.locator(".cm-body")).to_contain_text("1 seat open")
    nickname(late, "River")
    act(late, "join")
    act(late, "quick")
    expect(late.locator(".cm-controls h2")).to_contain_text("1/1")
    act(host, "close")
    act(host, "confirm")


def lineup_review(host, guest, url):
    pick_revisions, locks = [], []

    def observe(request):
        if request.method == "POST" and request.url.endswith("/.netlify/functions/rooms"):
            payload = request.post_data_json
            if payload["action"] == "pick":
                pick_revisions.append(payload.get("expectedPickRevision"))
            if payload["action"] == "lock":
                locks.append(payload.get("expectedLineupRevision"))

    host.on("request", observe)
    host.goto(url + "#host")
    act(host, "mode-friend")
    nickname(host, "Trail")
    act(host, "create")
    link = copy_link(host)
    host.locator('[data-room-square="8"]').click()
    expect(host.locator(".cm-controls h2")).to_contain_text("1/5")
    # Keep the first tab at its original revision while the other tab
    # changes Ready twice, returning to the same square and editing state.
    act(host, "info-host")
    other = host.context.new_page()
    try:
        other.goto(url + "#room")
        other.locator('[data-cm^="open-"]').first.click()
        act(other, "ready")
        act(other, "unready")
    finally:
        other.close()
    host.keyboard.press("Escape")
    act(host, "quick")
    expect(host.locator(".cm-controls h2")).to_contain_text("1/5")
    assert pick_revisions == [0, 1], "Stale Quick pick must not automatically post new squares"
    act(host, "ready")
    assert pick_revisions[-1] == 3

    def join_as(name):
        guest.goto(link)
        # The host desk shown after leaving also has a nickname field. Wait
        # for the fresh invitation before editing the replacement guest.
        expect(guest.locator('[data-cm="join"]')).to_be_visible()
        nickname(guest, name)
        expect(guest.locator('[data-cm-field="name"]')).to_have_value(name)
        act(guest, "join")
        guest.locator('[data-room-square="2"]').click()
        expect(guest.locator(".cm-controls h2")).to_contain_text("1/5")
        act(guest, "ready")

    join_as("Scout")
    act(host, "refresh")
    expect(host.locator('[data-cm="lock"]')).to_be_enabled()
    act(host, "lock")
    expect(host.locator(".cm-lock-list")).to_contain_text("Scout")
    act(guest, "leave")
    act(guest, "confirm")
    join_as("Ridge")
    act(host, "confirm")
    expect(host.locator(".cm-review")).to_contain_text("Review the players")
    expect(host.locator(".cm-roster")).to_contain_text("Ridge")
    expect(host.locator('[data-cm="advance"]')).to_have_count(0)
    host.locator('.cm-review [data-cm="jump-standings"]').click()
    expect(host.locator('[data-cm-heading="standings"]')).to_be_focused()
    act(host, "lock")
    expect(host.locator(".cm-lock-list")).to_contain_text("Ridge")
    expect(host.locator(".cm-lock-list")).not_to_contain_text("Scout")
    # Cheering changes room activity without changing the lineup.
    act(guest, "cheer-1")
    act(host, "confirm")
    expect(host.locator('[data-cm="advance"]')).to_be_enabled()
    assert len(locks) == 2 and 0 < locks[0] < locks[1]
    layout(host)
    host.remove_listener("request", observe)
    act(host, "close")
    act(host, "confirm")


def sealed_calls(host, guest, url):
    requests = []

    def observe(request):
        if request.method == "POST" and request.url.endswith("/.netlify/functions/rooms"):
            payload = request.post_data_json
            requests.append((payload["action"], payload.get("turn"), payload.get("value")))

    host.on("request", observe)
    host.goto(url + "#host")
    expect(host.locator('[data-cm-field="calls"]')).not_to_be_checked()
    # Exercise direct entry from the game shell without requiring a specific
    # navigation label. A preset is only a draft and must not send a request.
    fields = host.evaluate("""async () => {
      const {mountCommunity} = await import('./community.mjs')
      const {teams} = await import('./board.mjs')
      const fixture = (await import('./season-fixtures.mjs')).fixturesForWeek(4)[0]
      return [{kind:'daily',match:0,fixture:''},{kind:'friend',match:1,fixture:fixture.id}].map(preset=>{
        const root = document.createElement('div')
        const cleanup = mountCommunity(root,{view:'host',teams,enabled:true,preset})
        const field = name => root.querySelector('[data-cm-field="'+name+'"]')
        const values = [field('title').value,field('week').value,
          field('fixture')?.value===fixture.id ? 'fixture' : field('match').value,
          field('calls').checked,field('count').value]
        cleanup()
        return values
      })
    }""")
    assert fields == [["Private Daily", "0", "0", False, "4"],
                      ["Friend Challenge", "4", "fixture", False, "2"]]
    assert not requests
    key_act(host, "mode-friend")
    expect(host.locator('[data-cm-field="title"]')).to_have_value("Friend Challenge")
    expect(host.locator('[data-cm-field="count"]')).to_be_disabled()
    expect(host.locator('[data-cm-field="boost"] option')).to_have_count(2)
    host.locator('[data-cm-field="calls"]').press("Space")
    expect(host.locator('[data-cm-field="calls"]')).to_be_checked()
    expect(host.locator('[data-cm-field="calls"]')).to_be_focused()
    expect(host.locator(".cm-agreement")).to_contain_text("Q4 includes overtime")
    nickname(host, "Trail")
    act(host, "create")
    link = copy_link(host)
    guest.goto(link)
    expect(guest.locator(".cm-body")).to_contain_text("1 seat open")
    expect(guest.locator('[data-cm="join"]')).to_be_disabled()
    act(guest, "info-calls")
    expect(guest.locator(".cm-modal")).to_contain_text("A scoreless quarter counts as a tie")
    guest.keyboard.press("Escape")
    nickname(guest, "Scout")
    guest.locator('[data-cm-field="acceptCalls"]').press("Space")
    expect(guest.locator('[data-cm="join"]')).to_be_enabled()
    act(guest, "join")
    for page in (host, guest):
        act(page, "refresh")
        expect(page.locator('[data-cm="invite"]')).to_have_count(0)
        expect(page.locator('[data-cm="call-home"]')).to_have_count(0)
        act(page, "quick")
        act(page, "cheer-0")
        act(page, "ready")
        layout(page)
    act(host, "refresh")
    expect(host.locator('[data-cm="lock"]')).to_be_enabled()
    key_act(host, "lock")
    key_act(host, "confirm")
    expect(host.locator('[data-cm="call-home"]')).to_be_focused()
    for turn, choice in enumerate(["home", "tie", "away", "pass"]):
        act(guest, "refresh")
        for page in (host, guest):
            expect(page.locator("#cm-call-title")).to_contain_text(f"Q{turn + 1}")
            expect(page.locator('[data-cm="seal"]')).to_be_disabled()
            expect(page.locator(".cm-history thead th")).to_have_count(turn + 1 if turn else 0)
            if turn == 3:
                expect(page.locator(".cm-decide")).to_contain_text("overtime")
            layout(page)
        # A host may seal first or last. An unsubmitted choice must survive
        # other players' updates without becoming an automatic response.
        key_act(guest, "call-pass")
        if turn == 2:
            key_act(guest, "seal")
            act(host, "refresh")
            expect(host.locator(".cm-decide")).to_contain_text("1 of 2 sealed")
        key_act(host, "call-" + choice)
        expect(host.locator(f'[data-cm="call-{choice}"]')).to_have_attribute("aria-pressed", "true")
        key_act(host, "seal")
        expect(host.locator(".cm-options")).to_have_count(0)
        if turn == 2:
            expect(host.locator('[data-cm="advance"]')).to_be_focused()
        else:
            expect(host.locator('[data-cm-heading="calls"]')).to_be_focused()
            expect(host.locator('[data-cm="advance"]')).to_be_disabled()
            act(guest, "refresh")
            expect(guest.locator(".cm-decide")).to_contain_text("1 of 2 sealed")
            expect(guest.locator(".cm-ranks")).to_contain_text(f"Q{turn + 1} sealed")
            expect(guest.locator('[data-cm="call-pass"]')).to_have_attribute("aria-pressed", "true")
            key_act(guest, "seal")
        expect(guest.locator("#cm-call-title")).to_contain_text("Pass")
        if turn == 0:
            guest.reload()
            guest.locator('[data-cm^="open-"]').first.click()
            expect(guest.locator("#cm-call-title")).to_contain_text("Pass")
            expect(guest.locator('[data-cm="seal"]')).to_have_count(0)
            expect(guest.locator(".cm-history")).to_have_count(0)
        act(host, "refresh")
        expect(host.locator(".cm-decide")).to_contain_text("2 of 2 sealed")
        expect(host.locator('[data-cm="advance"]')).to_be_enabled()
        key_act(host, "advance")
        if turn < 3:
            expect(host.locator('[data-cm="call-home"]')).to_be_focused()
            expect(host.locator(".cm-last-call")).to_contain_text(f"Q{turn + 1}")
        else:
            expect(host.locator(".cm-recap h2")).to_be_focused()
    act(guest, "refresh")
    assert [req for req in requests if req[0] == "call"] == [
        ("call", i, value) for i, value in enumerate(["home", "tie", "away", "pass"])
    ]
    for page, width in ((host, 1250), (guest, 320)):
        expect(page.locator(".cm-ranks")).to_contain_text("Correct calls break ties")
        expect(page.locator(".cm-recap")).to_contain_text("The draw verified")
        page.locator(".cm-history summary").click()
        expect(page.locator(".cm-history thead th")).to_have_count(5)
        expect(page.locator(".cm-history tbody tr").nth(1)).to_contain_text("Home")
        expect(page.locator(".cm-history tbody tr").nth(2)).to_contain_text("Pass")
        final_layout(page, width)
        assert page.locator(".cm-history table").evaluate("t => t.scrollWidth <= t.parentElement.clientWidth + 1")
        assert not page.evaluate("""() => Object.values(localStorage).some(s =>
          s.includes('callState') || s.includes('ballots') || s.includes('acceptCalls'))""")
        check_bonus(page)
    host.remove_listener("request", observe)
    act(host, "close")
    act(host, "confirm")


if __name__ == "__main__":
    with game_server() as address, sync_playwright() as pw:
        host_engine, guest_engine = os.environ.get("ROOM_ENGINES", "chromium,chromium").split(",")
        engines = {"chromium": pw.chromium, "firefox": pw.firefox, "webkit": pw.webkit}
        errors = []
        with ExitStack() as stack:
            browsers = {}
            for name in dict.fromkeys((host_engine, guest_engine)):
                path = os.environ.get("CHROMIUM_PATH") if name == "chromium" else None
                browsers[name] = engines[name].launch(executable_path=path or None)
                stack.callback(browsers[name].close)
            browser = browsers[host_engine]
            host = player(browser, 1250, errors)
            guest = player(browsers[guest_engine], 360, errors)
            season(host, address)
            play(host, guest, address)
            switch_after_final(host, guest)
            reserved_seats(host, guest, player(browser, 390, errors), address)
            lineup_review(player(browser, 1250, errors), player(browsers[guest_engine], 360, errors), address)
            sealed_calls(player(browser, 1250, errors), player(browsers[guest_engine], 320, errors), address)
            assert not errors, errors
            print(f"PASS {host_engine}/{guest_engine} season, room jumps and standings at seven widths, keyboard focus, verified draws, bonuses, reserved seats, stale edits, lock review, presets and sealed calls")
