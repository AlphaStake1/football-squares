"""An art-only visit, local challenges, guest flag copies and a return to the board."""
import os
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect, sync_playwright

fixture = run_path(str(Path(__file__).with_name("browser.py")))
server, layout = fixture["server"], fixture["layout"]
KEY = 'football-squares.clubhouse.v1'

def check(browser, url, width, captures=None):
    ctx=browser.new_context(viewport={'width':width,'height':850}, has_touch=width<450)
    page=ctx.new_page()
    page.set_default_timeout(4500)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('request',lambda req: errors.append(req.url.split('?')[0]) if req.url.startswith('http') and not req.url.startswith(url) else None)
    page.on('response',lambda res:errors.append(str(res.status)+' '+res.url) if res.status>=400 else None)

    def click(key):
        page.locator(f'[data-house="{key}"]').click()
    def scene(name):
        page.evaluate('document.fonts.ready')
        layout(page,name)
        problem=page.locator('.fsq-house').evaluate("""x=>[...x.querySelectorAll('button,.ch-step,.ch-room,.ch-header,.ch-section,select,.ch-choices')].filter(y=>y.clientWidth>0&&y.scrollWidth>y.clientWidth+2).map(y=>y.innerText)""")
        assert not problem,(name,problem)
        if captures:
            page.locator('.fsq-house').screenshot(path=str(captures/f'club-{width}-{name}.png'))
    def profile():
        return page.evaluate("k=>JSON.parse(localStorage.getItem(k))",KEY)

    page.goto(url+'#lounge')
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.endsWith('/clubhouse-enamel.mjs'))")
    trigger=page.locator('[data-house-switch]')
    expect(trigger).to_contain_text('Pocket Ace · #')
    home_tag=profile()['club']['tag']
    if width<450:
        trigger.tap()
        page.wait_for_function("""() => {
          const list=document.querySelector('.ch-options').getBoundingClientRect()
          return list.height>0 && list.bottom<=document.querySelector('nav').getBoundingClientRect().top
        }""")
        page.keyboard.press('Escape')
        expect(trigger).to_be_focused()
    page.locator('main [data-go="clubhouse"]').first.click()
    expect(page.locator('.fsq-house h1')).to_have_text('Harbor Lights')
    assert profile()['club']['tag']==home_tag
    assert page.locator('nav [data-action]').evaluate_all('items=>items.map(b=>b.dataset.action)') == ['board','schedule','locker','lounge','arcade','more']
    scene('new')
    page.evaluate('document.fonts.ready')
    if width<450:
        assert page.locator('[data-house=add]').evaluate("el=>el.getBoundingClientRect().bottom+scrollY<=document.querySelector('nav').getBoundingClientRect().top")
        assert page.locator('.fsq-house button:visible, .nav button:visible, .foot button').evaluate_all(
            "els=>els.every(el=>el.offsetWidth>=44 && el.offsetHeight>=44)")
    click('ball')
    expect(page.locator('[data-house=ball]')).to_have_accessible_name('Football')
    picker_marks = page.locator('.ch-turn .ch-picker svg path').evaluate_all("paths=>paths.map(p=>p.getAttribute('d'))")
    assert len(set(picker_marks))==3
    def saved_pin(name):
        expect(page.locator('.ch-post strong')).to_have_text(name+' pin')
        expect(page.locator('.ch-post > svg')).to_have_attribute('aria-hidden','true')
        assert page.locator('.ch-post > svg').bounding_box()['width']==70
        assert page.locator('.ch-post #pinWell stop').evaluate_all(
            "stops=>stops.map(s=>s.getAttribute('stop-color'))")==['#213B63','#13243E','#0B1628']
    footer=page.locator('.ch-upnext')
    top=footer.evaluate('e=>e.getBoundingClientRect().top+scrollY')
    page.locator('[data-house="add"]').focus()
    page.keyboard.press('Enter')
    expect(page.locator('.ch-step')).to_contain_text('Football pin')
    saved_pin('Football')
    expect(page.locator('.ch-sr[role=status]')).to_have_text('Football pin saved. 1 of 100 patches.')
    expect(page.locator('.ch-line')).to_contain_text('Latest patch · Football')
    assert abs(footer.evaluate('e=>e.getBoundingClientRect().top+scrollY')-top)<1
    expect(page.locator('[data-house="repeat"]')).to_be_focused()
    assert profile()['pins']==['ball']
    click('leader')
    page.locator('[data-house-setting="name"]').select_option(index=1)
    click('tailgate');click('cup');click('pennants')
    scene('studio')
    click('event')
    body=page.locator('[data-house-copy]').input_value()
    assert 'Invitation' in body and '1 of 100' in body
    shared=body.splitlines()[-1]
    assert shared==url+'#clubhouse=v2-'+profile()['club']['tag']+'-001170-2',shared
    click('back');click('film-room')
    page.locator('[data-house-setting="game"]').select_option(index=1)
    click('member')
    scene('route')
    sequence=page.locator('.ch-route span').all_inner_texts()
    assert len(sequence)==3
    symbols={'Star':'star','Bolt':'bolt','Football':'ball'}
    click('hide')
    click('route-'+('bolt' if sequence[0].strip()=='Star' else 'star'))
    expect(page.locator('.ch-result')).to_contain_text('another look')
    click('hide')
    for s in sequence: click('route-'+symbols[s.strip()])
    click('star');click('add')
    saved_pin('Star')
    click('leader')
    page.locator('[data-house-setting="game"]').select_option(index=2)
    click('member')
    scene('score')
    click('answer-2')
    expect(page.locator('.ch-result')).to_contain_text('adding')
    click('answer-0')
    click('bolt');click('add')
    saved_pin('Bolt')
    assert len(profile()['pins'])==3
    page.reload()
    expect(page.locator('#main .ch-stat.ch-accent, main .ch-stat.ch-accent').first).to_contain_text('3 of 100')
    own=profile()['club']
    page.goto(shared)
    expect(page.locator('.ch-header')).to_contain_text('Shared copy')
    click('star');click('add')
    assert profile()['club']==own
    click('share')
    assert page.locator('[data-house-copy]').input_value()==shared+'0'
    page.goto(shared+'1'*98)
    click('add')
    expect(page.locator('.ch-step')).to_contain_text('complete')
    expect(page.locator('.ch-pin svg > circle:last-of-type')).to_have_attribute('fill','#13243E')
    expect(page.locator('.ch-pin svg g path')).to_have_attribute('d',picker_marks[1])
    assert len(profile()['archive'])==1
    with page.expect_download() as item:
        click('download')
    raw=Path(item.value.path()).read_text(encoding='utf-8')
    assert raw.startswith('<svg') and 'http://www.w3.org/2000/svg' in raw and '<script' not in raw
    click('home')
    assert profile()['club']==own
    page.locator('.fsq-house [data-go="locker"]').click()
    expect(page.locator('.ch-locker')).to_contain_text('3 of 3')
    expect(page.locator('.ch-keepsakes span')).to_have_text(['Star pin','Bolt pin','Football pin'])
    expect(page.locator('.ch-keepsakes [role=listitem]')).to_have_count(3)
    assert page.locator('.ch-keepsakes svg g path').evaluate_all(
        "paths=>paths.map(p=>p.getAttribute('d'))")==picker_marks
    assert page.locator('.ch-keepsakes svg').evaluate_all(
        "pins=>pins.every(p=>p.getBoundingClientRect().width===44 && p.querySelector('circle:last-of-type').getAttribute('fill')==='#13243E')")
    page.goto(url+'#clubhouse=invalid')
    expect(page.locator('.ch-header')).to_contain_text('This device')
    assert profile()['club']==own
    # Explore from the Lounge, then follow a second leader without leaving the first.
    north,blue='0000000000000001','0000000000000002'
    picker=page.locator('[data-house-switch]')
    def choose(tag):
        item=page.locator(f'[data-house-option="{tag}"]')
        if width<450:
            picker.tap()
            item.tap()
        else:
            picker.click()
            item.click()
    followed=page.locator('.ch-options [aria-label="Following"] button')
    page.goto(url+'#lounge')
    choose(north)
    expect(page.locator('.fsq-house h1')).to_have_text('Ridge Runners')
    expect(page.locator('.ch-header')).to_contain_text('Northstar')
    expect(page.locator('[data-house="leader"]')).to_have_count(0)
    click('follow')
    expect(followed).to_have_count(1)
    choose(blue)
    expect(page.locator('.fsq-house h1')).to_have_text('Sunday Social')
    click('follow')
    expect(followed).to_contain_text(['Northstar','Bluebird'])
    expect(followed.locator('.ch-crest')).to_have_count(2)
    expect(picker.get_by_role('img')).to_have_accessible_name('Bluebird crest')
    picker.focus()
    page.keyboard.press('ArrowDown')
    expect(followed.first).to_be_focused()
    expect(followed.first.get_by_role('img')).to_have_accessible_name('Summit crest')
    scene('menu')
    page.keyboard.press('Escape')
    expect(picker).to_be_focused()
    scene('following')
    click('add')
    expect(page.locator('.ch-stat.ch-accent')).to_contain_text('100 of 100')
    assert profile()['club']==own
    page.reload()
    expect(picker).to_have_attribute('data-current',blue)
    expect(page.locator('.ch-stat.ch-accent')).to_contain_text('100 of 100')
    choose(north)
    expect(page.locator('.ch-stat.ch-accent')).to_contain_text('32 of 100')
    click('hide')
    choose(blue)
    expect(page.locator('.ch-stat.ch-accent')).to_contain_text('100 of 100')
    page.locator('[data-go="lounge"].ch-return').click()
    expect(picker).to_have_attribute('data-current',blue)
    choose(north)
    expect(page.locator('[data-house="hide"]')).to_be_visible()
    assert profile()['active']==north
    click('forget');click('cancel')
    expect(followed).to_have_count(2)
    click('forget');click('unfollow')
    expect(picker).to_have_attribute('data-current','home')
    expect(followed).to_have_count(1)
    assert profile()['club']==own and len(profile()['archive'])==2 and len(profile()['pins'])==3
    # A different session sends two conflicting designs. Never silently replace a saved copy.
    external=url+'#clubhouse=v2-7777777777777777-435010-00'
    page.goto(external)
    click('follow')
    expect(followed).to_have_count(2)
    click('star');click('add')
    page.goto(external+'1')
    click('follow')
    expect(page.locator('.ch-step')).to_contain_text('Which flag')
    scene('compare')
    click('saved')
    assert profile()['following'][1]['patches']==['star']*3
    page.goto(external+'1')
    click('follow');click('replace')
    assert profile()['following'][1]['patches']==['star','star','bolt']
    assert profile()['club']==own
    assert page.url==url+'#clubhouse'
    expect(followed).to_have_count(2)
    expect(page.locator('[data-house="leader"]')).to_have_count(0)
    page.goto(url+'#clubhouse=v1-1170-2')
    expect(page.locator('[data-house="follow"]')).to_have_count(0)
    click('home')
    click('leader')
    page.locator('[data-house-setting="alias"]').select_option(index=6)
    click('crest-5')
    expect(picker.get_by_role('img')).to_have_accessible_name('Comet crest')
    click('event')
    assert "Club leader · Red Zone · Comet crest" in page.locator('[data-house-copy]').input_value()
    assert profile()['club']['tag']==own['tag']
    # Identically named clubs stay distinct. Even a colliding short code expands.
    page.goto(url+'#clubhouse=v2-3333333333337777-405010-0')
    click('follow')
    picker.click()
    expect(followed).to_have_count(3)
    expect(followed.nth(1)).to_contain_text('Sunday Pilot · #777777')
    expect(followed.nth(2)).to_contain_text('Sunday Pilot · #337777')
    expect(followed.nth(1).get_by_role('img')).to_have_accessible_name('Football crest')
    expect(followed.nth(2).get_by_role('img')).to_have_accessible_name('Beacon crest')
    scene('twins')
    page.keyboard.press('Escape')
    choose('7777777777777777')
    expect(page.locator('.ch-stat.ch-accent')).to_contain_text('3 of 100')
    choose('3333333333337777')
    expect(page.locator('.ch-stat.ch-accent')).to_contain_text('1 of 100')
    click('forget')
    expect(page.locator('.ch-step')).to_contain_text('#337777')
    click('cancel')
    if width==390:
        lounge=ctx.new_page()
        lounge.goto(url+'#lounge')
        other=lounge.locator('[data-house-switch]')
        expect(other).to_have_attribute('data-current','3333333333337777')
        other.tap()
        expect(lounge.locator('[data-house-option]')).to_have_count(5)
        lounge.wait_for_function("""()=>document.querySelector('.ch-options').getBoundingClientRect().bottom
                                      <=document.querySelector('nav').getBoundingClientRect().top""")
        lounge.keyboard.press('End')
        expect(lounge.locator('[data-house-option]').last).to_be_focused()
        lounge.keyboard.press('Escape')
        expect(other).to_be_focused()
        choose(blue)
        expect(other).to_have_attribute('data-current',blue)
        lounge.close()
    page.goto(url+'#board')
    expect(page.locator('.tile.picked')).to_have_count(0)
    expect(page.locator('.tile')).to_have_count(100)
    assert not errors, errors
    ctx.close()
    if width==390:
        guest=browser.new_context(viewport={'width':width,'height':800})
        guest.add_init_script("""const orig=Storage.prototype.setItem;
           Storage.prototype.setItem=function(k,v){
             if(k==='football-squares.clubhouse.v1')throw new Error('Storage disabled')
             return orig.call(this,k,v)
           }""")
        visit=guest.new_page()
        visit.goto(url+'#lounge')
        temporary=visit.locator('[data-house-switch] small').inner_text()
        assert 'Pocket Ace · #' in temporary
        visit.goto(url+'#clubhouse')
        expect(visit.locator('[data-house-switch] small')).to_have_text(temporary)
        visit.goto(shared)
        expect(visit.locator('.ch-step')).to_contain_text('Storage unavailable')
        visit.locator('[data-house=follow]').click()
        expect(visit.locator('[data-house-switch]')).to_have_attribute('data-current',own['tag'])
        visit.locator('[data-house=home]').click()
        visit.locator('[data-house-switch]').click()
        expect(visit.locator('[data-house-option="'+own['tag']+'"]')).to_be_visible()
        assert visit.evaluate('key=>localStorage.getItem(key)',KEY) is None
        guest.close()
    print('PASS clubhouse',width,flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for width in (320,390,768,1300):
            check(browser,url,width,Path(os.environ['CLUB_CAPTURES']) if os.getenv('CLUB_CAPTURES') else None)
        browser.close()
