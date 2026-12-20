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
    page.locator('main [data-go="clubhouse"]').first.click()
    expect(page.locator('.fsq-house h1')).to_have_text('Harbor Lights')
    assert page.locator('nav [data-action]').evaluate_all('items=>items.map(b=>b.dataset.action)') == ['board','schedule','locker','lounge','arcade','more']
    scene('new')
    click('ball')
    page.locator('[data-house="add"]').focus()
    page.keyboard.press('Enter')
    expect(page.locator('.ch-step')).to_contain_text('Football pin')
    assert profile()['pins']==['ball']
    click('leader')
    page.locator('[data-house-setting="name"]').select_option(index=1)
    click('tailgate');click('cup');click('pennants')
    scene('studio')
    click('event')
    body=page.locator('[data-house-copy]').input_value()
    assert 'Invitation' in body and '1 of 100' in body
    shared=body.splitlines()[-1]
    assert shared==url+'#clubhouse=v1-1170-2',shared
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
    click('leader')
    page.locator('[data-house-setting="game"]').select_option(index=2)
    click('member')
    scene('score')
    click('answer-2')
    expect(page.locator('.ch-result')).to_contain_text('adding')
    click('answer-0')
    click('bolt');click('add')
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
    assert len(profile()['archive'])==1
    with page.expect_download() as item:
        click('download')
    raw=Path(item.value.path()).read_text(encoding='utf-8')
    assert raw.startswith('<svg') and 'http://www.w3.org/2000/svg' in raw and '<script' not in raw
    click('home')
    assert profile()['club']==own
    page.locator('.fsq-house [data-go="locker"]').click()
    expect(page.locator('.ch-locker')).to_contain_text('3 of 3')
    page.goto(url+'#clubhouse=invalid')
    expect(page.locator('.ch-header')).to_contain_text('This device')
    assert profile()['club']==own
    page.goto(url+'#board')
    expect(page.locator('.tile.picked')).to_have_count(0)
    expect(page.locator('.tile')).to_have_count(100)
    assert not errors, errors
    ctx.close()
    print('PASS clubhouse',width,flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for width in (320,390,768,1300):
            check(browser,url,width,Path(os.environ['CLUB_CAPTURES']) if os.getenv('CLUB_CAPTURES') else None)
        browser.close()
