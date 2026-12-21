"""Cross-device Clubhouse play using isolated browsers and a loopback-only server."""
import os
from contextlib import ExitStack
from pathlib import Path
from runpy import run_path

from playwright.sync_api import expect, sync_playwright

fixture = run_path(str(Path(__file__).with_name("community.browser.py")))
game_server, player = fixture["game_server"], fixture["player"]
KEY = 'football-squares.clubhouse.v1'
API = '**/.netlify/functions/clubhouses'


def button(page, key):
    return page.locator(f'[data-house="{key}"]')


def click(page, key):
    button(page, key).click()


def profile(page):
    return page.evaluate("k=>JSON.parse(localStorage.getItem(k))", KEY)


def count(page, n):
    expect(page.locator(".ch-stat.ch-accent")).to_have_text(f"{n} of 100 patches", timeout=12000)


def live(page, n=1):
    expect(page.locator("[data-house-status]")).to_have_text(f"Live · Flag {n}", timeout=12000)


def layout(page):
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator('.fsq-house').evaluate("""x=>[...x.querySelectorAll('button,.ch-step,.ch-room,.ch-header,.ch-section,select,.ch-choices')].every(y=>!y.clientWidth || y.scrollWidth<=y.clientWidth+2)""")


def create(page, url, initial=0):
    page.goto(url+'#clubhouse')
    click(page, 'leader')
    if initial:
        page.evaluate("""([k,n])=>{
          const current=JSON.parse(localStorage.getItem(k))
          current.club.patches=Array.from({length:n},(_,i)=>['star','ball','bolt'][i%3])
          localStorage.setItem(k,JSON.stringify(current))
        }""", [KEY, initial])
        page.reload()
        click(page, 'leader')
    click(page, 'open')
    click(page, 'start')
    live(page)
    join=page.locator('[data-house-copy]').input_value()
    assert join.startswith(url+'#join-club=')
    assert profile(page)['live'][0]['manager'] not in join
    click(page,'back')
    click(page,'member')
    count(page,initial)
    return join


def follow(page, join, url):
    page.goto(join)
    expect(button(page,'join')).to_be_visible(timeout=12000)
    assert page.url==url+'#clubhouse'
    click(page,'join')
    live(page)
    expect(button(page,'leader')).to_have_count(0)
    assert all('manager' not in slot for slot in profile(page)['live'])
    layout(page)


def end(page):
    click(page,'leader')
    click(page,'close')
    click(page,'end')
    expect(page.locator('.ch-result')).to_contain_text('Live club closed', timeout=12000)
    assert not any('manager' in s for s in profile(page)['live'])


def shared(host, phone, tablet, url):
    link=create(host,url)
    follow(phone,link,url)
    follow(tablet,link,url)
    click(phone,'ball')
    click(tablet,'star')
    for p in (phone,tablet):
        button(p,'add').evaluate('b=>b.click()')
    for p in (phone,tablet,host):
        count(p,2)
        live(p)
        assert sorted(profile(p)['live'][0]['code'].split('-')[-1])==['0','2']
    assert profile(phone)['pins']==['ball']
    assert profile(tablet)['pins']==['star']
    assert profile(host)['pins']==[]
    # Local confirmations use the persistent region. The observer receives
    # one summary for both contributions without waiting to paint the flag.
    for p, name in ((phone,'Football'),(tablet,'Star')):
        expect(p.locator('.ch-sr[role=status]')).to_contain_text(name+' confirmed')
    expect(host.locator('.ch-sr[role=status]')).to_have_text('2 new patches. 2 of 100 patches.',timeout=12500)
    click(phone,'repeat')
    click(tablet,'repeat')
    click(host,'leader')
    click(host,'tailgate')
    expect(host.locator('.ch-result')).to_have_text('Club updated for everyone.')
    click(host,'crest-3')
    expect(host.locator('.ch-result')).to_have_text('Club updated for everyone.')
    host.locator('[data-house-setting="game"]').select_option(index=1)
    expect(phone.locator('.ch-step')).to_contain_text('Remember the play', timeout=12000)
    expect(phone.locator('.ch-back')).to_have_attribute('src','media/club-tailgate.svg')
    expect(phone.locator('.ch-switch summary .ch-crest')).to_have_accessible_name('Football crest')
    click(host,'event')
    kit=host.locator('[data-house-copy]').input_value()
    assert kit.endswith(link) and 'same invitation' in kit
    assert profile(host)['live'][0]['manager'] not in kit
    click(host,'back')
    # Another player can score without changing a play already being repeated.
    plays=phone.locator('.ch-route span').all_inner_texts()
    assert len(plays)==3
    click(phone,'hide')
    for p in (tablet,phone):
        if p==tablet:
            expect(button(p,'hide')).to_be_visible(timeout=12000)
            click(p,'hide')
        for item in plays:
            click(p,'route-'+{'Star':'star','Bolt':'bolt','Football':'ball'}[item])
        click(p,'add')
        expect(button(p,'repeat')).to_be_visible()
        count(phone,3 if p==tablet else 4)
    phone.reload()
    live(phone)
    count(phone,4)
    count(host,4)
    host.locator('[data-house-setting="game"]').select_option(index=0)
    expect(host.locator('.ch-result')).to_have_text('Club updated for everyone.')
    click(host,'member')
    expect(button(phone,'add')).to_be_visible(timeout=12000)
    for p in (host,phone,tablet):
        layout(p)
    return link


def interrupted(host,phone):
    # The server accepted the turn, but the reply never reached the player.
    dropped=[]
    def interrupt(route):
        if route.request.post_data_json['action']=='patch' and not dropped:
            response=route.fetch()
            assert response.status==200
            dropped.append(True)
            route.abort()
        else:
            route.continue_()
    phone.route(API,interrupt)
    click(phone,'bolt')
    click(phone,'add')
    expect(button(phone,'retry')).to_be_visible(timeout=12000)
    assert dropped and 'bolt' not in profile(phone)['pins']
    count(host,5)
    phone.unroute(API,interrupt)
    phone.reload()
    click(phone,'retry')
    expect(button(phone,'repeat')).to_be_visible()
    assert 'bolt' in profile(phone)['pins']
    count(phone,5)
    count(host,5)
    click(phone,'repeat')
    phone.context.set_offline(True)
    expect(phone.locator('[data-house-status]')).to_contain_text('Reconnecting', timeout=12000)
    expect(phone.locator('.ch-step [data-house-sync]')).to_contain_text('Reconnecting')
    expect(phone.locator('.ch-sr[role=status]')).to_contain_text('Connection lost')
    click(host,'add')
    count(host,6)
    phone.context.set_offline(False)
    count(phone,6)
    expect(phone.locator('.ch-line')).to_contain_text('Latest patch ·')
    live(phone)
    expect(phone.locator('.ch-sr[role=status]')).to_contain_text('restored')

def switch_and_finish(host,second,phone,tablet,url,first):
    second_link=create(second,url,98)
    follow(phone,second_link,url)
    follow(tablet,second_link,url)
    count(phone,98)
    menu=phone.locator('[data-house-switch]')
    menu.click()
    group=phone.locator('.ch-options [aria-label="Live clubs"] button')
    expect(group).to_have_count(2)
    group.last.focus()
    original=group.last.element_handle()
    click(second,'add')
    count(phone,99)
    expect(phone.locator('.ch-line')).to_contain_text('Latest patch · Bolt')
    assert original.evaluate('e=>e===document.activeElement && e.closest("details").open')
    expect(phone.locator('.ch-step h2')).to_have_text('Finish the club flag')
    click(second,'repeat')
    count(tablet,99)
    assert all('Pocket Ace' in group.nth(i).inner_text() for i in range(2))
    assert group.nth(0).inner_text()!=group.nth(1).inner_text()
    group.first.click()
    count(phone,6)
    live(phone)
    menu.click()
    group.last.click()
    live(phone)
    count(phone,99)
    button(second,'star').focus()
    for p in (phone,tablet):
        button(p,'add').evaluate("b=>b.click()")
    for p in (second,phone,tablet):
        count(p,100)
        assert len(profile(p)['archive'])==1
    expect(button(second,'download')).to_be_focused()
    click(second,'leader')
    click(second,'new')
    for p in (second,phone,tablet):
        live(p,2)
        count(p,0)
        assert len(profile(p)['archive'])==1
    click(tablet,'forget')
    expect(tablet.locator('.ch-step')).to_contain_text('crest · #')
    click(tablet,'unfollow')
    assert len(profile(tablet)['live'])==1
    click(phone,'add')
    count(second,1)
    second.goto(url+'#privacy')
    second.locator('[data-guide=erase]').click()
    expect(second.locator('#modal')).to_contain_text('only leader key')
    second.get_by_role('button',name='Cancel',exact=True).click()
    assert any(s.get('manager') for s in profile(second)['live'])
    second.locator('[data-guide=erase]').click()
    second.get_by_role('button',name='Manage my live club').click()
    live(second,2)
    end(second)
    expect(phone.locator('.ch-result')).to_contain_text('closed or expired',timeout=12000)
    assert len(profile(phone)['live'])==1
    phone.goto(url+'#lounge')
    phone.locator('[data-house-switch]').click()
    phone.locator('.ch-options [aria-label="Live clubs"] button').click()
    live(phone)
    count(phone,6)
    end(host)
    expect(phone.locator('.ch-result')).to_contain_text('closed or expired',timeout=12000)
    phone.goto(first)
    expect(phone.locator('.ch-result')).to_contain_text('invalid, closed or expired')
    assert profile(phone)['live']==[]
    assert profile(phone)['pins'] and len(profile(phone)['archive'])==1


def delivery_scope(host,phone,url):
    # Entering a room is the only reason to load its view or sync service.
    events=[]
    def inspect(req):
        path=req.url.split('?')[0]
        if path.endswith(('/clubhouse.mjs','/live-club.mjs','/functions/clubhouses')):
            events.append((req.method,path.rsplit('/',1)[-1]))
    phone.on('request',inspect)
    phone.goto(url+'#board',wait_until='networkidle')
    expect(phone.locator('.tiles .tile')).to_have_count(100)
    assert events==[]
    link=create(host,url,2)
    follow(phone,link,url)
    assert ('GET','live-club.mjs') in events and ('POST','clubhouses') in events
    phone.goto(url+'#board')
    expect(phone.locator('.tiles .tile')).to_have_count(100)
    events.clear()
    click(host,'add')
    count(host,3)
    # Wait longer than a foreground sync. Off-screen club traffic must stop.
    phone.wait_for_timeout(1850)
    assert events==[]
    phone.goto(url+'#clubhouse')
    count(phone,3)
    live(phone)
    # Visiting a guest link in the leader's own browser must keep control.
    host.goto(link)
    live(host)
    expect(button(host,'leader')).to_be_visible()
    end(host)
    expect(phone.locator('.ch-result')).to_contain_text('closed or expired',timeout=12000)


def run(pw,url,engines):
    errors=[]
    with ExitStack() as stack:
        browsers={}
        for name in dict.fromkeys(engines):
            path=os.environ.get('CHROMIUM_PATH') if name=='chromium' else None
            browsers[name]=getattr(pw,name).launch(executable_path=path or None)
            stack.callback(browsers[name].close)
        a,b=[browsers[name] for name in engines]
        host,second=player(a,1280,errors),player(a,980,errors)
        phone,tablet=player(b,320,errors),player(b,768,errors)
        first=shared(host,phone,tablet,url)
        interrupted(host,phone)
        switch_and_finish(host,second,phone,tablet,url,first)
        delivery_scope(player(a,1280,errors),player(b,390,errors),url)
        assert not errors,errors
        print('PASS','/'.join(engines),'two live leaders, concurrent turns, isolated pins, retry, reconnect, final spot, next flag, closure and no background board traffic')


if __name__=='__main__':
    with game_server() as address, sync_playwright() as playwright:
        run(playwright,address,os.getenv('ROOM_ENGINES','chromium,chromium').split(','))
