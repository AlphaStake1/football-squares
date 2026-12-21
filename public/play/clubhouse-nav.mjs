import { crestIcon, emblems, lockerPin } from './clubhouse-art.mjs'
import { clubCode, clubNames, houseStore, leaders, liveSeat, patchNames, readHouse, readPass, sampleClubs } from './clubhouse-state.mjs'

const title = key => patchNames[emblems.indexOf(key)]
function clubMenu(current,groups,profile,visitor){
  const clubs=groups.flatMap(g=>g.items)
  const row=item=>{
    const {club,subtitle}=item
    const code=club.tag?' · '+clubCode(club,profile,visitor):''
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
  // On phones the list expands in the page. Reveal it above the fixed tabs
  // without moving keyboard focus or resetting an already focused option.
  document.addEventListener('toggle',e=>{
    const menu=e.target
    if(!menu.open || !menu.matches('.ch-door .ch-switch') || !matchMedia('(max-width:760px)').matches)return
    const target=menu.querySelector('[data-house-option]:focus') || menu
    target.scrollIntoView({block:'nearest'})
  },true)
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

export function clubhousePicker(profile=readHouse(),selected=profile.active,visitor=null) {
  const following=profile.following
  const owner=liveSeat(profile,'home')
  const home=owner?readPass(owner.code):profile.club
  const live=profile.live.filter(s=>!s.manager).map(s=>{
    const club=readPass(s.code)
    return {key:s.id,club,subtitle:'Live · '+leaders[club.leader]}
  })
  const examples=sampleClubs.filter(c=>c.tag!==visitor?.tag && !following.some(f=>f.tag===c.tag))
  const entry=c=>({key:c.tag,club:c,subtitle:leaders[c.leader]})
  return clubMenu(visitor?'visit':selected,[
    {label:'Visiting',items:visitor?[{key:'visit',club:visitor,subtitle:visitor.tag?leaders[visitor.leader]:'Shared flag'}]:[]},
    {label:'Live clubs',items:live},
    {label:'Following',items:following.map(c=>({...entry(c),subtitle:'Copy · '+leaders[c.leader]}))},
    {label:'My clubhouse',items:[{key:'home',club:home,subtitle:(owner?'Leader · Live':'My club')+(home.tag?' · '+leaders[home.leader]:'')}]},
    {label:'Explore sample clubs',items:examples.map(entry)},
  ],profile,visitor)
}

export function lockerPins() {
  const {pins,archive}=houseStore.read()
  return `<div class="ch-locker st-subhead">
    <div><h2>Clubhouse pins</h2><p>${pins.length} of 3 designs · ${archive.length} finished flag${archive.length===1?'':'s'} on this device</p>
    ${pins.length?'<div class="ch-keepsakes" role="list" aria-label="Clubhouse pins">'+pins.map(k=>'<span role="listitem">'+lockerPin(k)+title(k)+' pin</span>').join('')+'</div>':''}</div>
    <button type="button" class="st-btn" data-go="clubhouse">${pins.length?'Visit clubhouse':'Make a free patch'}</button>
  </div>`
}
