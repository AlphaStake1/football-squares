"""Run connected game flows with temporary profiles and a synthetic local wallet.

An isolated loopback instance is used by default. Optionally set GAME_BASE to
the trusted preview's /play/ URL. No real accounts or transactions are used.
"""
import json
import os
from contextlib import nullcontext
from pathlib import Path
from runpy import run_path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

server = run_path(str(Path(__file__).with_name("operator_browser.py")))["server"]
BANK = "football-squares.bank.v2"
GAME = "football-squares.board.v1"
CLUB = "football-squares.club.v1"
SEASON = "football-squares.season.2026.v1"


def saved(page, name=GAME):
    return page.evaluate("k=>JSON.parse(localStorage.getItem(k))", name)


def action(page, which):
    page.locator(f'[data-action="{which}"]').first.click()


def sn(page, which):
    page.locator(f'[data-sn="{which}"]').first.click()


def route(page, which):
    page.evaluate("name=>location.hash=name", which)
    expect(page.locator("main")).to_have_attribute("data-view", which)


def fit(page):
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url
    for image in page.locator("img").all():
        assert image.evaluate("el=>!el.complete || el.naturalWidth>0"), image.get_attribute("src")


def require_credit(page, amount):
    page.wait_for_function("([k,n])=>JSON.parse(localStorage.getItem(k))?.cents===n", arg=[BANK, amount])


def week(page, number, tier):
    route(page, "schedule")
    field = page.locator('[data-sn-field="week"]')
    if field.is_visible():
        field.select_option(str(number))
    else:
        sn(page, "week-" + str(number))
    page.locator('[data-sn-field="tier"]').select_option(str(tier))


def first_game(page):
    selector = '[data-sn^="play-"]'
    item = page.locator(selector).first
    chosen = item.get_attribute("data-sn")
    item.click()
    expect(page.locator(".tile")).to_have_count(100)
    return chosen


def wallet_flow(page, base):
    page.add_init_script("""
        window.discoveries = 0; window.attempts = 0;
        const chains = ['solana:localnet'];
        const synthetic = {name:'Fixture', chains, features:{'standard:connect': {
          connect:async()=>{
            if (++window.attempts===1) throw new Error('Declined by test player');
            return {accounts:[{chains,address:'A'.repeat(32)}]};
          }
        }}};
        window.addEventListener('wallet-standard:app-ready',e=>{
          ++window.discoveries;
          e.detail.register(synthetic,synthetic);
        });
    """)
    page.goto(base + "#wallet")
    expect(page.locator("[data-find]")).to_be_visible()
    assert not page.evaluate("window.discoveries || window.attempts")
    for n in range(1, 4):
        page.locator("[data-find]").click()
        expect(page.locator("[data-wallet-choices] button")).to_have_count(1)
        assert page.evaluate("window.attempts") == n - 1
        page.locator("[data-wallet-choices] button").click()
        status = page.locator("[data-wallet-status]")
        if n == 1:
            expect(status).to_contain_text("No account shared")
        else:
            expect(status).to_contain_text("AAAAA…AAAAA")
            assert "A" * 32 not in page.content()
            assert "A" * 32 not in page.evaluate("JSON.stringify(localStorage)")
            page.locator("[data-forget]").click()
    route(page, "board")
    assert "AAAAA…AAAAA" not in page.content()
    fit(page)


def credit_flow(context, page, base):
    second = context.new_page()
    second.goto(base)
    expect(second.locator(".tile")).to_have_count(100)
    week(page, 1, 10)
    fixture = first_game(page)
    action(page, "quick")
    assert len(saved(page)["game"]["picks"]) == 5
    assert saved(page)["config"]["tier"] == 10
    action(page, "lock")
    expect(page.locator("#modal")).to_contain_text("50 practice credits")
    assert not saved(page, BANK)
    action(page, "accept")
    require_credit(page, 495000)
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    action(second, "quick")
    page.reload()
    route(page, "active")
    page.locator('[data-list="credit"]').click()
    expect(page.locator("[data-resume]")).to_have_count(1)
    page.locator("[data-resume]").click()
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    assert saved(page)["config"]["fixture"] == fixture[5:]
    assert len(saved(page)["other"]) == 1
    second.close()
    page.bring_to_front()
    action(page, "auto")
    page.locator(".co-float").click()
    expect(page.locator(".co-modal")).to_be_visible()
    expect(page.locator('[data-action="auto"]')).to_have_text("Auto play")
    page.keyboard.press("Escape")
    assert len(saved(page)["game"]["quarters"]) == 1
    for _ in range(3):
        action(page, "advance")
    expect(page.locator(".summary")).to_be_visible()
    fit(page)
    page.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).entries[0].kind==='Prize'", arg=BANK)
    original = saved(page, BANK)
    club = saved(page, CLUB)
    season = saved(page, SEASON)
    assert len(original["entries"]) == 3
    assert original["cents"] == 495000 + original["entries"][0]["cents"]
    assert club["boards"] == len(season["games"]) == 1
    page.reload()
    expect(page.locator(".summary")).to_be_visible()
    route(page, "verify")
    page.locator("[data-guide=verify]").click()
    expect(page.locator("[data-verification]")).to_contain_text("Verified")
    with page.expect_download() as proof:
        page.locator("[data-guide=proof]").click()
    data = json.loads(proof.value.path().read_text("utf-8"))
    assert len(data["quarters"]) == 4 and len(data["digest"]) == 64
    assert "name" not in data and "picks" not in data and "calls" not in data
    assert data["version"] == 3 and len(data["receipt"]) == 64
    assert "hit" not in json.dumps(data["quarters"]) and len(data["draw"]) == 5
    assert data["draw"] == saved(page)["game"]["draw"]
    week(page, 1, 50)
    sn(page, fixture)
    expect(page.locator("#modal")).to_contain_text("Replay")
    action(page, "accept")
    expect(page.locator('[data-action="tiers"]')).to_have_count(0)
    action(page, "quick")
    action(page, "lock")
    for _ in range(4):
        action(page, "advance")
    expect(page.locator(".summary")).to_be_visible()
    assert saved(page, BANK) == original
    assert saved(page, CLUB)["xp"] == club["xp"]
    assert saved(page, SEASON)["games"] == season["games"]
    assert saved(page)["config"]["replay"]
    assert saved(page)["game"]["draw"] == data["draw"]
    assert [(q["home"], q["away"]) for q in saved(page)["game"]["quarters"]] == [
        (q["home"], q["away"]) for q in data["quarters"]]
    route(page, "active")
    page.locator('[data-list="credit"]').click()
    page.locator("[data-resume]").click()
    expect(page.locator(".summary")).to_be_visible()
    assert saved(page)["config"]["tier"]==10
    assert saved(page)["config"]["digest"]==data["digest"]
    action(page,"receipt")
    expect(page.locator("#modal")).to_contain_text("Practice breakdown")


def keyboard_entry(page, base):
    page.goto(base+"#board")
    week(page, 3, 10)
    first_game(page)
    action(page,"quick")
    picks=saved(page)["game"]["picks"]
    # Simulate only this game's saves failing. No browser data is deleted.
    page.evaluate("""([board,bank])=>{
      const save=Storage.prototype.setItem;
      window.blockWrite=bank;
      Storage.prototype.setItem=function(key,v){
        if(key===window.blockWrite)throw new DOMException('Full','QuotaExceededError');
        return save.call(this,key,v);
      };
    }""",[GAME,BANK])
    action(page,"lock")
    page.locator("#modal [data-action=accept]").press("Enter")
    expect(page.locator("#modalTitle")).to_have_text("Entry paused")
    page.keyboard.press("Escape")
    assert saved(page,BANK) is None
    page.evaluate("k=>window.blockWrite=k",GAME)
    action(page,"lock")
    page.locator("#modal [data-action=accept]").press("Enter")
    expect(page.locator("[data-action=advance]")).to_be_focused()
    require_credit(page,495000)
    assert saved(page)["game"]["phase"]=="picking"
    page.reload()
    advance=page.locator("[data-action=advance]")
    expect(advance).to_be_visible()
    restored=saved(page)
    assert restored["game"]["picks"]==picks and restored["game"]["phase"]=="playing"
    for turn in range(1, 5):
        advance.press("Enter")
        page.wait_for_function("([key,n])=>JSON.parse(localStorage.getItem(key)).game.quarters.length===n",
                               arg=[GAME, turn])
        if turn < 4:
            expect(advance).to_be_focused()
    expect(page.locator(".summary")).to_be_visible()
    finish=page.locator(".ticket [data-action=schedule]")
    expect(finish).to_be_focused()
    assert finish.evaluate("""el=>{
        const nav=document.querySelector('.nav nav');
        const bottom=getComputedStyle(nav).position==='fixed'?nav.getBoundingClientRect().top:innerHeight;
        const r=el.getBoundingClientRect();
        return r.top>=0 && r.bottom<=bottom;
    }""")
    assert [e["kind"] for e in saved(page,BANK)["entries"]]==["Prize","Entry","Starter pack"]


def tier_flow(page, base):
    page.goto(base+"#board")
    week(page, 6, 0)
    first_game(page)
    action(page, "quick")
    before=saved(page)
    action(page, "tiers")
    fit(page)
    expect(page.locator('[data-action="setTier"][data-id="1000"]')).to_be_disabled()
    page.locator('[data-action="setTier"][data-id="20"]').click()
    draft=saved(page)
    assert draft["config"]["tier"] == 20
    for field in ("markers","salt","fixture"):
        assert draft["config"][field] == before["config"][field]
    assert draft["game"] == before["game"]
    assert saved(page,BANK) is None
    route(page, "season")
    sn(page, "format-full")
    sn(page, "review-pass")
    sn(page, "enroll")
    route(page, "board")
    assert saved(page)["game"]["limit"] == 10
    assert saved(page)["game"]["picks"] == before["game"]["picks"]
    action(page, "quick")
    action(page, "tiers")
    expect(page.locator('[data-action="setTier"][data-id="0"]')).to_be_disabled()
    page.locator('[data-action="setTier"][data-id="1000"]').click()
    action(page, "lock")
    page.locator('#modal [data-action="tiers"]').click()
    page.locator('[data-action="setTier"][data-id="5"]').click()
    action(page, "lock")
    action(page, "accept")
    require_credit(page, 495000)
    expect(page.locator('[data-action="tiers"]')).to_have_count(0)
    page.reload()
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    fit(page)


def vip_flow(page, base):
    page.goto(base + "#season")
    sn(page, "format-full")
    sn(page, "review-pass")
    sn(page, "enroll")
    assert saved(page, SEASON)["passes"]["full"]
    route(page,"rewards")
    chart=page.locator(".sn-drawer").filter(has_text="Board tiers and Blue points")
    chart.locator("summary").click()
    expect(chart.locator("tbody tr").first.locator("td").last).to_have_text("487*")
    expect(chart).to_contain_text("Only VIP players in invite rooms")
    fit(page)
    route(page,"season")
    sn(page, "advance")
    fit(page)
    week(page, 17, 1000)
    first_game(page)
    action(page, "quick")
    assert len(saved(page)["game"]["picks"]) == 10
    fit(page)
    action(page, "lock")
    expect(page.locator("#modal")).to_contain_text("Free refill")
    page.locator('#modal [data-go="wallet"]').click()
    page.locator('[data-guide="refill"]').click()
    require_credit(page, 1000000)
    route(page, "board")
    action(page, "lock")
    action(page, "accept")
    require_credit(page, 0)
    page.reload()
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    fit(page)
    for _ in range(4):
        action(page, "advance")
    expect(page.locator(".summary")).to_be_visible()
    fit(page)
    route(page, "privacy")
    with page.expect_download() as progress:
        page.locator("[data-guide=export]").click()
    data = json.loads(progress.value.path().read_text("utf-8"))
    assert data["boards"] == 1 and "name" not in data
    assert "picks" not in data and "seen" not in data
    page.evaluate("localStorage.setItem('another-app','keep')")
    page.locator("[data-guide=erase]").click()
    action(page, "accept")
    page.wait_for_function("k=>!localStorage.getItem(k)", arg=BANK)
    expect(page.locator('main[data-view=privacy]')).to_be_visible()
    assert page.evaluate("localStorage.getItem('another-app')") == "keep"
    assert all(saved(page, k) is None for k in (BANK, CLUB, SEASON))



def ask_duel(page, question, expected):
    page.locator(".co-ask:visible, .co-float:visible").first.click()
    dialog=page.locator(".co-modal")
    expect(dialog).to_be_visible()
    dialog.locator(".co-prompt").filter(has_text=question).click()
    expect(dialog.locator(".co-speech").last).to_contain_text(expected)
    assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth")
    page.keyboard.press("Escape")
    expect(dialog.locator(".co-turn")).to_have_count(0)


def drill_and_duel(page, base):
    page.add_init_script("""
      window.copiedLinks=[];
      Object.defineProperty(navigator,'clipboard',{
        value:{writeText:async s=>window.copiedLinks.push(s)}
      });
    """)
    page.goto(base+"#board")
    action(page,"zoom")
    expect(page.locator(".large-grid .tile")).to_have_count(100)
    # A global reduced-motion transition used to animate the grid tracks
    # for one frame. Check every square without waiting through a resize.
    assert page.locator(".tile").first.bounding_box()["width"]>=44
    sizes=page.locator(".large-grid .tile").evaluate_all("""tiles=>tiles.map(tile=>{
        const rect=tile.getBoundingClientRect();
        return [rect.width,rect.height];
    })""")
    assert len(sizes)==100 and min(min(size) for size in sizes)>=44, sizes[:10]
    assert page.locator(".large-grid .tiles").evaluate("el=>getComputedStyle(el).transitionDuration")=="0s"
    page.locator(".tile").first.focus()
    page.keyboard.press("End")
    page.keyboard.press("Space")
    expect(page.locator(".tile").last).to_be_focused()
    assert saved(page)["game"]["picks"]==[99]
    assert page.locator(".tiles").evaluate("""el=>{
        const r=el.getBoundingClientRect(), last=el.lastElementChild.getBoundingClientRect();
        return last.right<=r.right && last.bottom<=r.bottom+1
    }""")
    page.keyboard.press("Space")
    action(page,"zoom")
    expect(page.locator(".large-grid")).to_have_count(0)
    page.locator('.tile[data-id="9"]').click()
    original=saved(page)
    action(page,"help")
    page.locator('#modal [data-action="learn"]').click()
    for step, (square, green) in enumerate(((43,90),(34,60),(52,30),(65,20))):
        expect(page.locator(".lesson")).to_contain_text(f"{step+1} of 4")
        expect(page.locator("[data-continue]")).to_be_disabled()
        sample = page.locator('[data-sample="31"]')
        page.mouse.move(2, 2)
        expect(sample.locator(".square-number")).to_have_css("opacity", "0")
        sample.hover()
        expect(sample.locator(".square-number")).to_have_css("opacity", "0.5")
        sample.click()
        expect(page.locator(".lesson .miss")).to_have_count(1)
        page.locator("[data-hint]").click()
        expect(page.locator(".mini-grid .hot")).to_have_count(2)
        page.locator(f'[data-sample="{square-1}"]').click()
        expect(page.locator(".lesson [role=status]")).to_contain_text(f"#{square} earns {green}")
        page.locator("[data-continue]").click()
    expect(page.locator("#modal")).not_to_be_visible()
    assert original["game"] == saved(page)["game"]
    assert not saved(page,CLUB) and not saved(page,BANK)
    route(page,"lounge")
    page.locator(".cd-feature [data-action=duels]").click()
    expect(page.locator(".cd-choice")).to_have_count(12)
    page.locator('.cd-choice[data-id="2"]').click()
    expect(page.locator(".cd-panel")).to_contain_text("Monaé")
    assert saved(page)["duel"]["id"]=="monae"
    assert "picks" not in saved(page)["duel"]
    expect(page.locator(".tile .opponent-pin")).to_have_count(0)
    ask_duel(page, "How do crew duels work?", "Lock in to reveal three rival picks")
    action(page,"quick")
    action(page,"lock")
    expect(page.locator(".tile .opponent-pin")).to_have_count(3)
    markers=lambda:page.locator(".tile:has(.opponent-pin)").evaluate_all("els=>els.map(b=>b.dataset.id)")
    spots=markers()
    fit(page)
    page.reload()
    expect(page.locator(".tile .opponent-pin")).to_have_count(3)
    assert markers()==spots
    ask_duel(page, "What does the diamond mean?", "A rust diamond marks a rival pick")
    for i in range(4):
        page.locator(f'[data-action="predict"][data-id="{i%3}"]').click()
        action(page,"advance")
    expect(page.locator(".cd-result")).to_be_visible()
    expect(page.locator(".cd-panel tbody tr")).to_have_count(4)
    ask_duel(page, "Who won the duel?", page.locator(".cd-result").inner_text())
    fit(page)
    stats=saved(page,CLUB)
    entry=stats["history"][0]
    assert sum(stats["crewRecord"]["monae"].values())==1
    assert stats["crewRecord"]["monae"][entry["crew"]["winner"]]==1
    assert not saved(page, BANK)
    action(page,"share")
    expect(page.locator("#link")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#link")).to_have_count(0)
    action(page,"share")
    expect(page.locator("#link")).to_be_visible()
    assert page.evaluate("window.copiedLinks")==[]
    action(page,"copy")
    page.wait_for_function("window.copiedLinks.length===1")
    assert "monae" not in page.evaluate("window.copiedLinks[0]")
    page.reload()
    expect(page.locator(".cd-result")).to_be_visible()
    assert saved(page,CLUB)["crewRecord"]==stats["crewRecord"]
    route(page,"profile")
    expect(page.locator(".club-match")).to_contain_text("Monaé")
    expect(page.locator(".crew-stamps button")).to_have_count(12)
    fit(page)
    route(page,"active")
    expect(page.locator(".gd-game")).to_have_count(2)
    page.locator(".gd-game").filter(has_text="Quick play").locator("[data-resume]").click()
    assert saved(page)["game"]==original["game"]
    expect(page.locator(".cd-panel")).to_have_count(0)


def challenge_flow(page, base):
    page.goto(base + "#board")
    week(page, 1, 10)
    first_game(page)
    initial = saved(page)
    assert initial["config"]["tier"] == 10 and initial["game"]["limit"] == 5
    assert initial["game"]["version"] == 3 and not initial["game"]["draw"]
    route(page, "lounge")
    page.locator('[data-club="play"]').click()
    expect(page.locator(".tile")).to_have_count(100)
    assert saved(page) == initial
    action(page, "quick")
    draft = saved(page)
    assert not draft["game"]["draw"] and not draft["config"]["digest"]

    # An unfixed board and a locked board share the same pick slip.
    route(page, "lounge")
    page.evaluate("Object.defineProperty(navigator, 'clipboard', {value:undefined})")
    page.locator('[data-club="share"]').click()
    link = page.get_by_label("Challenge link", exact=True).input_value()
    slip = json.loads(unquote(urlsplit(link).fragment.split("=", 1)[1]))
    assert slip == {"version": 3, "name": "Rookie", "match": initial["game"]["match"],
                    "picks": draft["game"]["picks"], "limit": 5, "fixture": draft["config"]["fixture"]}
    route(page, "board")
    action(page, "lock")
    action(page, "accept")
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    action(page, "predict")
    before = saved(page)
    assert len(before["game"]["draw"]) == 1 and before["calls"] == ["home"]
    assert len(before["config"]["digest"]) == 64 and not before["config"]["receipt"]
    action(page, "share")
    assert page.locator("#link").input_value() == link
    page.keyboard.press("Escape")
    credits = saved(page, BANK)
    page.goto(link)
    expect(page.locator("#modalTitle")).to_have_text("Friend challenge")
    assert not urlsplit(page.url).fragment
    action(page, "accept")
    expect(page.locator(".ticket")).to_contain_text("Friendly challenge")
    friendly = saved(page)
    assert friendly["config"]["friendly"] and not friendly["config"]["tier"]
    assert not friendly["game"]["draw"] and not friendly["config"]["salt"]
    assert friendly["rival"]["picks"] == draft["game"]["picks"]
    action(page, "quick")
    action(page, "lock")
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    assert saved(page)["game"]["draw"] != before["game"]["draw"]
    for turn in range(1, 5):
        action(page, "advance")
        page.wait_for_function("([key,n])=>JSON.parse(localStorage.getItem(key)).game.quarters.length===n",
                               arg=[GAME, turn])
        page.reload()
        assert len(saved(page)["game"]["draw"]) == turn + 1
    assert saved(page, BANK) == credits
    assert not (saved(page, SEASON) or {}).get("games")
    assert saved(page, CLUB)["boards"] == 1
    route(page, "active")
    page.locator('[data-list="credit"]').click()
    page.locator("[data-resume]").click()
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    assert saved(page)["game"] == before["game"]
    assert saved(page)["config"] == before["config"]
    assert saved(page)["calls"] == ["home"]
    for turn in range(1, 5):
        action(page, "advance")
        page.wait_for_function("([key,n])=>JSON.parse(localStorage.getItem(key)).game.quarters.length===n",
                               arg=[GAME, turn])
    page.wait_for_function("key=>JSON.parse(localStorage.getItem(key)).entries[0].kind==='Prize'", arg=BANK)
    assert len(saved(page, BANK)["entries"]) == 3
    assert saved(page, CLUB)["boards"] == 2 and saved(page)["award"] > 0
    assert [g["id"] for g in saved(page, SEASON)["games"]] == [draft["config"]["fixture"]]
    route(page, "profile")
    expect(page.locator(".club-match")).to_have_count(2)
    fit(page)


def settled_recovery(page, base):
    page.goto(base + "#board")
    for week_number, block_at in [(1, 0), (2, 3)]:
        week(page, week_number, 10)
        fixture = first_game(page)
        action(page, "quick")
        page.evaluate("""key=>{
          const write=Storage.prototype.setItem;
          window.denyBoard=false;
          Storage.prototype.setItem=function(name,v){
            if(window.denyBoard && name===key)throw new DOMException('Full','QuotaExceededError');
            return write.call(this,name,v);
          };
        }""", GAME)
        if not block_at:
            page.evaluate("window.denyBoard=true")
        action(page, "lock")
        action(page, "accept")
        expect(page.locator('[data-action="advance"]')).to_be_visible()
        for turn in range(4):
            if turn == block_at:
                page.evaluate("window.denyBoard=true")
            action(page, "advance")
            if turn < 3:
                expect(page.locator(".log button")).to_have_count(turn + 1)
        expect(page.locator(".summary")).to_be_visible()
        page.wait_for_function("key=>JSON.parse(localStorage.getItem(key)).entries[0].kind==='Prize'", arg=BANK)
        assert len(saved(page)["game"]["quarters"]) == block_at
        journal = saved(page, BANK)
        history = saved(page, CLUB)["history"][0]
        page.reload()
        expect(page.locator(".summary")).to_be_visible()
        recovered = saved(page)
        assert recovered["config"]["fixture"] == fixture[5:]
        assert recovered["game"]["draw"] == history["draw"]
        assert recovered["game"]["picks"] == history["picks"]
        assert recovered["config"]["tier"] == 10
        assert saved(page, BANK) == journal
        assert len(journal["entries"]) == 1 + 2 * week_number
        route(page, "verify")
        page.locator("[data-guide=verify]").click()
        expect(page.locator("[data-verification]")).to_contain_text("Verified")


def lounge_presets(page, base):
    sent = []
    page.on("request", lambda req: sent.append(req.method) if req.method == "POST" else None)
    field = lambda name: page.locator('[data-cm-field="' + name + '"]')
    page.goto(base + "#lounge")
    page.locator('[data-club="private"]').press("Enter")
    expect(field("title")).to_have_value("Private Daily")
    expect(field("match")).to_be_disabled()
    assert field("match").input_value() == str(page.evaluate("Math.floor(Date.now()/86400000)%4"))
    expect(field("calls")).not_to_be_checked()
    fit(page)
    route(page, "lounge")
    page.locator('[data-club="friend"]').click()
    expect(field("title")).to_have_value("Friend Challenge")
    expect(field("count")).to_have_value("2")
    expect(field("count")).to_be_disabled()
    fit(page)
    week(page, 4, 0)
    fixture = first_game(page)
    action(page, "quick")
    action(page, "lock")
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    saved_board = saved(page)
    action(page, "share")
    page.locator('#modal [data-action="friend"]').click()
    expect(field("title")).to_have_value("Friend Challenge")
    expect(field("week")).to_have_value("4")
    expect(field("fixture")).to_have_value(fixture[5:])
    expect(field("calls")).not_to_be_checked()
    assert not sent
    route(page, "board")
    assert saved(page) == saved_board
    fit(page)


def quick_five(page, base):
    page.goto(base + "#board")
    classic = page.locator('[data-action="format"][data-id="3"]')
    five = page.locator('[data-action="format"][data-id="5"]')
    expect(classic).to_have_attribute("aria-pressed", "true")
    page.locator('.tile').first.click()
    marker = saved(page)["config"]["markers"]
    five.press("Enter")
    expect(five).to_be_focused()
    expect(five).to_have_attribute("aria-pressed", "true")
    assert saved(page)["config"]["markers"] == marker
    action(page, "quick")
    expect(classic).to_have_attribute("aria-disabled", "true")
    expect(page.locator(".ticket")).to_contain_text("Remove 2 picks")
    page.reload()
    expect(page.locator('.slot')).to_have_count(5)
    fit(page)
    page.locator("button.slot").last.click()
    expect(page.locator(".ticket")).to_contain_text("Remove 1 pick")
    page.locator("button.slot").last.click()
    three = saved(page)["game"]["picks"]
    classic.click()
    assert saved(page)["game"]["picks"] == three
    assert not saved(page)["game"].get("quickFive")
    five.click()
    action(page,"quick")
    assert not saved(page)["game"]["draw"]
    action(page,"lock")
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    expect(five).to_have_count(0)
    for turn in range(1,5):
        action(page,"advance")
        page.wait_for_function("([key,n])=>JSON.parse(localStorage.getItem(key)).game.quarters.length===n",
                               arg=[GAME,turn])
        if turn == 2:
            page.reload()
            expect(page.locator(".matchmenu")).to_contain_text("Quick Five")
    expect(page.locator(".summary")).to_be_visible()
    fit(page)
    original = saved(page)
    total = saved(page,CLUB)["xp"]
    assert len(original["game"]["picks"]) == 5 and original["award"] > 0
    action(page,"share")
    link = page.locator("#link").input_value()
    slip = json.loads(unquote(urlsplit(link).fragment.split("=",1)[1]))
    assert set(slip) == {"version","limit","name","match","picks"} and slip["limit"] == 5
    page.keyboard.press("Escape")
    route(page,"verify")
    expect(page.locator("main")).to_contain_text("Quick Five")
    page.locator("[data-guide=verify]").click()
    expect(page.locator("[data-verification]")).to_contain_text("Verified")
    route(page,"profile")
    page.locator('[data-club^="replay-"]').first.click()
    expect(page.locator('.slot')).to_have_count(5)
    action(page,"quick")
    action(page,"lock")
    for turn in range(1,5):
        action(page,"advance")
        page.wait_for_function("([key,n])=>JSON.parse(localStorage.getItem(key)).game.quarters.length===n",
                               arg=[GAME,turn])
    expect(page.locator(".summary")).to_be_visible()
    assert saved(page)["game"]["draw"] == original["game"]["draw"]
    assert saved(page,CLUB)["xp"] == total
    page.goto(link)
    expect(page.locator("#modal")).to_contain_text("Quick Five")
    action(page,"accept")
    expect(page.locator(".ticket")).to_contain_text("Challenge from")
    expect(five).to_have_count(0)
    assert not saved(page)["game"]["draw"] and saved(page)["game"]["limit"] == 5
    action(page,"quick")
    action(page,"lock")
    expect(page.locator('[data-action="advance"]')).to_be_visible()
    assert saved(page)["game"]["draw"][0] != original["game"]["draw"][0]
    fit(page)


def main():
    override = os.environ.get("GAME_BASE")
    def timeouts(page, limit):
        page.set_default_timeout(limit)
        if override:
            # Hosted asset loading depends on the connection. Keep local CI
            # and interactive expectations on their original short limits.
            page.set_default_navigation_timeout(30000)

    with (nullcontext(override) if override else server()) as site, sync_playwright() as pw:
        base = site if override else site + "/play/"
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None)
        page = browser.new_page(viewport={"width":360,"height":800}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        timeouts(page, 8000)
        challenge_flow(page, base)
        assert not errors, errors
        print("PASS pick slips, fresh draws, interrupted friend game, weekly receipt and XP isolation")
        page.close()
        page = browser.new_page(viewport={"width":375,"height":800}, reduced_motion="reduce")
        page.on("pageerror", lambda err: errors.append(str(err)))
        timeouts(page, 8000)
        settled_recovery(page, base)
        assert not errors, errors
        print("PASS paid final recovers exactly from a stale draft and an interrupted fourth quarter")
        page.close()
        page = browser.new_page(viewport={"width":320,"height":740}, reduced_motion="reduce")
        page.on("pageerror", lambda err: errors.append(str(err)))
        timeouts(page, 8000)
        lounge_presets(page, base)
        assert not errors, errors
        print("PASS friend and daily room setup is private until the host submits")
        page.close()
        for width in (320, 1280):
            page = browser.new_page(viewport={"width":width,"height":800}, reduced_motion="reduce")
            page.on("pageerror", lambda err: errors.append(str(err)))
            timeouts(page, 8000)
            quick_five(page, base)
            assert not errors, errors
            print(f"PASS {width} Quick Five format, saved draw, friend link and free rematch")
            page.close()
        for width in (1366, 320, 390):
            errors = []
            context = browser.new_context(viewport={"width":width, "height":850}, reduced_motion="reduce")
            context.on("page", lambda p: p.on("pageerror", lambda err: errors.append(str(err))))
            context.on("request", lambda req: errors.append("External request " + urlsplit(req.url).hostname)
                       if req.url.startswith("http") and urlsplit(req.url).netloc != urlsplit(base).netloc else None)
            page = context.new_page()
            timeouts(page, 8000)
            if width == 1366:
                wallet_flow(page, base)
                credit_flow(context, page, base)
                print("PASS account consent, two tabs, credit settlement, replay, coach pause and draw proof")
            else:
                vip_flow(page, base)
                print(f"PASS {width} VIP pass, standings, 10 picks, refill, summary and local erase")
            assert not errors, errors
            context.close()
        page=browser.new_page(viewport={"width":320,"height":568},reduced_motion="reduce")
        timeouts(page, 10000)
        page.on("pageerror",lambda err:errors.append(str(err)))
        keyboard_entry(page,base)
        assert not errors,errors
        print("PASS 320 × 568 keyboard, failed write, locked picks restored and receipt paid once")
        page.close()
        for width in (320,1280):
            page=browser.new_page(viewport={"width":width,"height":786},reduced_motion="reduce")
            timeouts(page, 6000)
            page.on("pageerror",lambda err:errors.append(str(err)))
            tier_flow(page,base)
            print(f"PASS {width} changing tiers preserves picks, draw and artwork, VIP upgrades a draft")
            page.close()
            page=browser.new_page(viewport={"width":width,"height":786},reduced_motion="reduce")
            timeouts(page, 7500)
            page.on("pageerror",lambda err:errors.append(str(err)))
            drill_and_duel(page,base)
            assert not errors,errors
            print(f"PASS {width} practice drill, rival selection, reload, history and share consent")
            page.close()
        browser.close()


if __name__ == "__main__":
    main()
