import { badge, clubFlag, crestIcon, crestNames, decoration, emblems, motif, ornaments, venues } from './clubhouse-art.mjs'
import { randomHex } from './proof.mjs'
import {
  followClub, unfollowClub, leaders, sampleClubs,
  clubhouseKey, clubNames, contribute, eventSheet, freshClub, houseStore, passCode,
  patchNames, programs, readPass, routeSequence, scoreQuestion,
} from './clubhouse-state.mjs'

const title = key => patchNames[emblems.indexOf(key)]
const button = (key,label,pressed,css='') =>
  `<button type="button" class="${css}" data-house="${key}"${pressed===undefined?'':' aria-pressed="'+pressed+'"'}>${label}</button>`
const primary = (key,label) => button(key,label,undefined,'ch-primary')
const head = (label,name) => `<div><div class="ch-brow">${label}</div><h2>${name}</h2></div>`
const choices = (label,html,picker=false) => `<div class="ch-section"><div class="ch-section-label">${label}</div>
  <div class="ch-choices${picker?' ch-picker':''}" aria-label="${label}" role="group">${html}</div></div>`
const select = (key,label,options,index) => `<label class="ch-section"><span class="ch-section-label">${label}</span>
  <select data-house-setting="${key}">${options.map((value,i)=>'<option '+(i===index?'selected':'')+'>'+value+'</option>').join('')}</select></label>`

const clubLabel = c => clubNames[c.name]+(c.tag?' · '+leaders[c.leader]:'')
function clubMenu(current,groups){
  const clubs=groups.flatMap(g=>g.items)
  const row=item=>{
    const {club,subtitle}=item
    let n=4
    if(club.tag){
      while(n<16 && clubs.some(({club:c})=>c.tag && c.tag!==club.tag && c.tag.slice(-n)===club.tag.slice(-n)))n+=2
    }
    const code=club.tag?' · #'+club.tag.slice(-n).toUpperCase():''
    return crestIcon(club.crest??club.name)+'<span class="ch-id"><strong>'+clubNames[club.name]+
      '</strong><small>'+subtitle+code+'</small></span>'
  }
  const chosen=clubs.find(item=>item.key===current)
  return `<details class="ch-switch"><summary data-house-switch data-house-setting="switch" data-current="${current}">
    <span class="ch-switch-label">Choose a clubhouse</span>${row(chosen)}
    <svg viewBox="0 0 16 12" aria-hidden="true" class="ch-chevron"><path d="m2 3 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>
    </summary><div class="ch-options">
    ${groups.filter(g=>g.items.length).map(({label,items})=>`<div role="group" aria-label="${label}">
      <div class="ch-group">${label}</div>
      ${items.map(item=>`<button type="button" data-house-option="${item.key}" ${item.key===current?'aria-current="true"':''}>
      ${row(item)}${item.key===current?'<span aria-hidden="true">✓</span>':''}</button>`).join('')}
    </div>`).join('')}</div></details>`
}

// Native disclosure with real buttons. Tab works with no focus trap.
function menuKeys(e){
  const menu=e.target.closest('.ch-switch')
  if(!menu)return
  const trigger=menu.querySelector('summary')
  if(e.key==='Escape' && menu.open){
    e.preventDefault();menu.open=false;trigger.focus();return
  }
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
  e.preventDefault()
  const options=[...menu.querySelectorAll('[data-house-option]')]
  const i=options.indexOf(e.target)
  const next=e.key==='Home'?0:e.key==='End'?options.length-1:
    e.key==='ArrowDown'?(i+1)%options.length:i<=0?options.length-1:i-1
  menu.open=true
  options[next].focus()
}

export function enableClubMenus(){
  function outside(e){
    for(const menu of document.querySelectorAll('.ch-switch[open]')){
      // WebKit can focus the enclosing main between pointerdown and click.
      // Keep the option visible through that focus change.
      if(e.type==='focusin' && e.target.contains(menu))continue
      if(!menu.contains(e.target))menu.open=false
    }
  }
  document.addEventListener('click',outside)
  document.addEventListener('focusin',outside)
  document.addEventListener('keydown',menuKeys)
}

export function clubhousePicker(profile=houseStore.read(),selected=profile.active,visitor=null) {
  const following=profile.following
  const examples=sampleClubs.filter(c=>c.tag!==visitor?.tag && !following.some(f=>f.tag===c.tag))
  const entry=c=>({key:c.tag,club:c,subtitle:leaders[c.leader]})
  return clubMenu(visitor?'visit':selected,[
    {label:'Visiting',items:visitor?[{key:'visit',club:visitor,subtitle:visitor.tag?leaders[visitor.leader]:'Shared flag'}]:[]},
    {label:'Following',items:following.map(entry)},
    {label:'My clubhouse',items:[{key:'home',club:profile.club,subtitle:'My club'+(profile.club.tag?' · '+leaders[profile.club.leader]:'')}]},
    {label:'Explore sample clubs',items:examples.map(entry)},
  ])
}

export function lockerPins() {
  const {pins,archive}=houseStore.read()
  return `<div class="ch-locker">
    <div><h2>Clubhouse pins</h2><p>${pins.length} of 3 designs · ${archive.length} finished flags on this device</p></div>
    <div class="ch-keepsakes">${pins.map(k=>'<span aria-label="'+title(k)+'" role="img">'+badge(k)+'</span>').join('')}</div>
    <button type="button" class="st-btn" data-go="clubhouse">${pins.length?'Visit clubhouse':'Make a free patch'}</button>
  </div>`
}

function artDownload(club) {
  // This SVG is built entirely from preset shapes with no user text or links.
  const source=clubFlag(club.patches).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="928" height="1120" ')
  const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}))
  const a=document.createElement('a')
  a.href=url; a.download='club-flag.svg'; a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export function mountHouse(root,{pass,toast}) {
  const controller=new AbortController(), opts={signal:controller.signal}
  let state=houseStore.read()
  if (!state.club.tag) {
    // Upgrade an existing home club in place, keeping its original artwork.
    houseStore.write({...state,club:{...state.club,tag:randomHex(8),leader:0,crest:0}})
    state=houseStore.read()
  }
  let visitor=readPass(pass), selected=state.active, club
  let role='member', patch='bolt', step='start', detail='', route=[], message=''
  const mine=()=>!visitor && selected==='home'
  const followed=(save,id)=>save.following.find(c=>c.tag===id)
  const saved=save=>selected==='home'?save.club:followed(save,selected)
  const refresh=()=>{step='start';route=[];detail='';message=''}
  function sync(){
    state=houseStore.read()
    club=visitor || saved(state)
    if(!club){
      selected='home';club=state.club;role='member'
    }
  }
  function write(next){
    houseStore.write(next)
    sync()
  }
  function choose(id) {
    const latest=houseStore.read()
    if(id==='visit')return
    refresh()
    role='member'
    const example=sampleClubs.find(c=>c.tag===id)
    if(example && !followed(latest,id)){
      visitor=example
      sync()
    }else{
      visitor=null
      selected=followed(latest,id)?id:'home'
      if(selected!==id)message='That saved club is no longer available. You’re back in your own club.'
      if(latest.active!==selected)write({...latest,active:selected})
      else sync()
    }
    if(location.hash!=='#clubhouse')history.replaceState(null,'',location.pathname+location.search+'#clubhouse')
  }
  function ready() {
    const latest=houseStore.read()
    if (visitor || passCode(saved(latest))===passCode(club)) {state=latest;return true}
    sync(); refresh(); message='Another tab updated the flag. Review the new version and try again.'
    render(); return false
  }
  function update(values){
    if(!mine() || !ready()) return false
    write({...state,club:{...club,...values}})
    refresh()
    return true
  }
  function follow(replace){
    if(!visitor)return
    const latest=houseStore.read()
    const before=followed(state,visitor.tag)
    const now=followed(latest,visitor.tag)
    // Reconfirm if the saved design changed after opening the question.
    const next=followClub(latest,visitor,replace && passCode(before)===passCode(now))
    if(!next){
      state=latest
      if(now)detail='replace'
      return
    }
    const id=visitor.tag
    write(next)
    choose(id)
    message='Following '+leaders[club.leader]+' on this device.'
  }
  function mission(){
    const n=club.patches.length
    if (step==='saved') return `${head('Pin saved · This device',n===100?'The flag is complete!':'Your patch is on the flag')}
      <div class="ch-post">${badge(patch)}<div class="ch-ticket"><strong>${title(patch)} pin</strong>
      <span class="ch-soft">${state.pins.length} of 3 designs in your locker</span></div></div>
      <p class="ch-soft">${n===100?'A copy is in your local gallery.':'Pass the device for another turn or share the latest flag.'}</p>
      ${n===100 ? primary('download','Save the flag') : primary('repeat','Next turn')}`
    if(n===100) return head('All 100 patches','Your club made it!')+
      '<p class="ch-soft">Save this flag or pass the finished design to a friend.</p>'+primary('download','Save the flag')
    if (club.game===1 && step!=='earned') {
      const seq=routeSequence(n)
      return head('OC Phil · Route Recall','Remember the play')+
        (step==='repeat'?choices('Repeat the symbols in order',emblems.map(k=>button('route-'+k,motif(k)+title(k))).join(''),true)+
        '<p class="ch-soft">'+route.length+' of 3 correct</p>'+button('study','Show the play again'):
        '<p class="ch-soft">Study the three symbols, then repeat them from memory to add a patch.</p><div class="ch-route">'+
        seq.map(k=>'<span>'+motif(k)+title(k)+'</span>').join('')+'</div>'+primary('hide','Hide the play'))
    }
    if (club.game===2 && step!=='earned'){
      const q=scoreQuestion(n)
      return head('Coach B · One Score Away','Who leads next?')+
        `<p class="ch-soft">Home ${q.home} · Away ${q.away}. Away scores ${q.points}.</p>`+
        choices('Choose the new leader',['Home','Tie','Away'].map((t,i)=>button('answer-'+i,t)).join(''))
    }
    return head(club.game?'Challenge complete':'Dali’s studio · Free',n===99?'Finish the club flag':'Add a patch to the flag')+
      '<p class="ch-soft">Choose a design for the next space. Its matching pin goes to your locker. Repeated designs share one pin.</p>'+
      choices('Your patch',emblems.map(k=>button(k,motif(k)+title(k),patch===k)).join(''),true)+primary('add','Add my patch')
  }
  function studio(){
    return head('Club leader · Saved here','Make it yours')+
      select('name','Club name',clubNames,club.name)+
      select('alias','Leader alias',leaders,club.leader)+
      choices('Club crest',crestNames.map((label,i)=>button('crest-'+i,crestIcon(i)+label,club.crest===i,'ch-crest-choice')).join(''))+
      choices('Venue',Object.entries(venues).map(([key,text])=>button(key,text,club.venue===key)).join(''))+
      choices('Decorations',Object.entries(decoration).map(([key,text])=>button(key,text,club.extras.includes(key))).join(''))+
      select('game','Activity',programs,club.game)+
      '<p class="ch-caption">Settings apply to the next turn. Older links keep their original design.</p>'+
      primary('event','Get the event kit')+
      (club.patches.length===100?button('new','Start a new flag'):'')
  }
  function share(){
    // Only the path and the compact public design can leave the device.
    const url=location.origin+location.pathname+'#clubhouse='+passCode(club)
    const isKit=detail==='event'
    return head(isKit?'Club leader':'Club flag',isKit?'Game night kit':'Pass the flag')+
      (isKit?'<p class="ch-soft">Ready-to-copy invitation, activity and recap.</p>':'')+
      '<p class="ch-soft">This link shares the club design, event and flag' +(club.tag?', plus the crest, leader alias and public club code':'')+'. Pass the newest link after each turn. Copies don’t sync.</p>'+
      '<label class="ch-section"><span class="ch-section-label">'+(isKit?'Run sheet & link':'Clubhouse link')+'</span><textarea data-house-copy rows="'+(isKit?'8':'3')+'" readonly>'+ (isKit?eventSheet(club)+'\n':'') +url+'</textarea></label>'+
      primary('copy',isKit?'Copy kit and link':'Copy link')+button('back','Back')
  }
  function archive(){
    return head('Local gallery','Finished flags')+
      '<p class="ch-soft">Your eight most recent completed flags stay in this browser. Select one to download it.</p>'+
      '<div class="ch-gallery">'+state.archive.map((code,i)=>{
        const x=readPass(code)
        return button('flag-'+i,clubFlag(x.patches)+clubLabel(x)+' · #'+(i+1))
      }).join('')+'</div>'+button('back','Back')
  }
  function confirmChange(){
    const label=c=>clubLabel(c)+' · '+crestNames[c.crest]+' · #'+c.tag.slice(-4).toUpperCase()
    if(detail==='forget')return head('Following · This device','Unfollow '+leaders[club.leader]+'?')+
      '<p class="ch-soft">This removes your saved copy of '+label(club)+'. Your pins, completed flags and other clubs stay on this device.</p>'+
      primary('cancel','Keep following')+button('unfollow','Unfollow')
    const prior=followed(state,club.tag)
    return head('Another copy','Which flag do you want to keep?')+
      '<p class="ch-soft">Saved here · '+label(prior)+' · '+prior.patches.length+' patches</p>'+
      '<p class="ch-soft">Shared link · '+label(club)+' · '+club.patches.length+' patches</p>'+
      '<p class="ch-caption">Replacing your saved copy discards its current flag and settings. Separate copies don’t merge.</p>'+
      primary('saved','Open saved copy')+button('replace','Replace with shared copy')+button('cancel','Keep visiting')
  }
  function render(focus){
    const n=club.patches.length
    const tools=mine() && role==='leader'
    const prior=visitor && followed(state,club.tag)
    const canFollow=visitor && club.tag && club.tag!==state.club.tag
    const sample=sampleClubs.some(c=>c.tag===club.tag) && !location.hash.startsWith('#clubhouse=')
    const status=visitor?(sample?'Sample club · Visiting':'Shared copy · temporary'):mine()?'Clubhouse · This device':'Following · This device'
    const text = detail==='gallery' ? archive() : ['forget','replace'].includes(detail) ? confirmChange() : detail ? share() : tools ? studio() : mission()
    const content = `<section class="fsq-house" aria-label="Clubhouse">
      <header class="ch-header">
        <div class="ch-sub"><button class="ch-return" type="button" data-go="lounge">← Lounge</button>
        <span>${status}</span></div>
        ${clubhousePicker(state,selected,visitor)}
        ${mine()?`<div class="ch-roles" role="group" aria-label="Clubhouse tools">
          ${button('member','Member',!tools)}${button('leader','Club leader',tools)}
        </div>`:`<div class="ch-row">
          ${canFollow?primary('follow',prior?(passCode(prior)===passCode(club)?'Open saved copy':'Compare copies'):'Follow '+leaders[club.leader]):''}
          ${visitor?'':button('forget','Unfollow')}
          ${button('home','My own club')}
        </div>`}
      </header>
      <div class="ch-cols">
        <div class="ch-room"><div><div class="ch-brow">${venues[club.venue]} · ${programs[club.game]}</div>
          <h1>${clubNames[club.name]}</h1></div>
          <figure class="ch-scene" aria-label="Club flag and ${decorationNames()}">
            <img class="ch-back" alt="" src="media/club-${club.venue}.svg">
            <div class="ch-flag">${clubFlag(club.patches)}</div>
            ${ornaments(club.extras)}
            <img class="ch-artist" src="media/crew-${['dali','phil','b'][club.game]}.webp" alt="${['Dali Palette','OC Phil','Coach B'][club.game]}">
            ${n===100 ? '<div class="ch-pin">'+badge(club.patches.at(-1))+'</div>' : ''}
          </figure>
          <div><div class="ch-line"><span class="ch-stat">Club flag</span><span class="ch-stat ch-accent">${n} of 100 patches</span></div>
          <div class="ch-meter"><div style="width:${n}%"></div></div></div>
        </div>
        <div class="ch-step">${text}
          <div class="ch-result" role="status" aria-live="polite"></div>
          ${!detail?'<div class="ch-deck">'+button('share','Pass the flag')+'<span class="ch-caption">Free activity · No square or wallet needed</span></div>':''}
          ${!mine()?`<p class="ch-caption">${canFollow?(prior?'Open your saved copy or compare changes from this visit.':'Follow to save this clubhouse on this device.'):visitor?'Pass the updated flag before leaving. Your own club stays the same.':'Your flag is saved on this device.'} Links share separate copies. Updates don’t sync.</p>`:''}
          ${houseStore.temporary()?'<p class="ch-caption">Storage unavailable. Changes last for this tab only.</p>':''}
        </div>
      </div>
      <footer class="ch-upnext"><div><span class="ch-brow">My keepsakes</span><p>${state.pins.length} of 3 pins · ${state.archive.length} finished flags</p></div>
        <div class="ch-row">${state.archive.length?button('gallery','Flag gallery'):''}<button type="button" data-go="locker">Locker →</button></div>
      </footer>
    </section>`
    root.innerHTML=content
    root.querySelector('.ch-result').textContent=message
    if (focus) {
      const control=root.querySelector('[data-house="'+focus+'"],[data-house-setting="'+focus+'"]')
      control?.focus({preventScroll:true})
      if(control && (control.getBoundingClientRect().top<0 || control.getBoundingClientRect().bottom>window.innerHeight-75))
        control.scrollIntoView({block:'center'})
    }
  }
  function decorationNames(){
    return club.extras.map(key=>decoration[key]).join(', ') || 'bare room'
  }
  function turn(key){
    if (key==='hide'){step='repeat';route=[];return 'route-star'}
    if (key==='study'){refresh();return 'hide'}
    if (key.startsWith('route-')) {
      if (routeSequence(club.patches.length)[route.length]!==key.slice(6)) {
        refresh(); message='Take another look at the play and try again.';return 'hide'
      }
      route.push(key.slice(6))
      if (route.length<3) return key
      step='earned'; message='Three for three. Choose a patch.';return patch
    }
    if (key.startsWith('answer-')){
      const q=scoreQuestion(club.patches.length)
      if (+key.at(-1)!==q.answer) { message='Try adding the points to the away score.';return key }
      step='earned';message='Correct. Home '+q.home+' · Away '+q.final+'.';return patch
    }
    if (key==='add' && (club.game===0 || step==='earned') && step!=='saved'){
      if (!ready()) return null
      const result=contribute(state,club,patch,!mine())
      if (!result) return null
      if (visitor) visitor=result.club
      write(mine() || visitor ? result.profile : followClub(result.profile,result.club,true))
      step='saved'
      message=title(patch)+' saved. '+club.patches.length+' of 100 patches.'
      return club.patches.length===100?'download':'repeat'
    }
    if(key==='repeat'){refresh();return [patch,'hide','answer-0'][club.game]}
    return key
  }
  root.addEventListener('change',e=>{
    const key=e.target.dataset.houseSetting
    if(role==='leader' && ['game','name','alias'].includes(key) && update({[key==='alias'?'leader':key]:e.target.selectedIndex}))render(key)
  },opts)
  root.addEventListener('click',async e=>{
    const option=e.target.closest('[data-house-option]')
    if(option){
      if(option.hasAttribute('aria-current')){
        option.closest('details').open=false
        root.querySelector('[data-house-switch]').focus()
        return
      }
      choose(option.dataset.houseOption);render('switch');return
    }
    const btn=e.target.closest('button[data-house]')
    if(!btn)return
    const key=btn.dataset.house
    let focus=key
    message=''
    if (key==='copy'){
      const box=root.querySelector('[data-house-copy]')
      box.select()
      try { await navigator.clipboard.writeText(box.value);toast('Copied. Share only with the people you choose.') }
      catch { toast('Copy the selected text to share it.') }
      return
    }
    if (key==='download' || key.startsWith('flag-')){
      const x=key==='download'?club:readPass(state.archive[+key.slice(5)])
      if(x?.patches.length===100)artDownload(x)
      return
    }
    if(key==='home'){choose('home');focus='switch'}
    else if(key==='follow' || key==='replace'){
      follow(key==='replace' && detail==='replace')
      focus=detail==='replace'?'saved':'switch'
    }
    else if(key==='saved'){choose(club.tag);focus='switch'}
    else if(key==='forget'){detail='forget';focus='cancel'}
    else if(key==='unfollow' && detail==='forget' && !mine() && !visitor){
      if(!ready())return
      write(unfollowClub(state,selected))
      choose('home');message='Club removed from your list.';focus='switch'
    }
    else if(key==='cancel'){focus=detail==='forget'?'forget':'follow';detail=''}
    else if(mine() && (key==='member'||key==='leader')){role=key;refresh()}
    else if(key==='back'){focus=detail; detail=''}
    else if(['gallery','event','share'].includes(key)){detail=key;focus=key==='gallery'?'back':'copy'}
    else if(key.startsWith('crest-')){if(!update({crest:Number(key.slice(6))}))return}
    else if (Object.hasOwn(venues,key)) {if(!update({venue:key}))return}
    else if (Object.hasOwn(decoration,key)) {
      const extras=club.extras.filter(k=>k!==key)
      if(extras.length===club.extras.length)extras.push(key)
      if(!update({extras}))return
    } else if(key==='new' && club.patches.length===100){
      if(!update({patches:freshClub().patches}))return
      role='member';focus='member';message='New flag. Your completed flag stays in the gallery.'
    } else if(emblems.includes(key))patch=key
    else focus=turn(key)
    if(focus)render(focus)
  },opts)
  window.addEventListener('storage',event=>{
    if(event.key!==clubhouseKey && event.key!==null)return
    sync();refresh();message='Your saved clubhouse changed in another tab.';render()
  },opts)
  if(pass && !visitor)choose(pass)
  else sync()
  render()
  return ()=>controller.abort()
}
