import { clubFlag, crestIcon, crestNames, decoration, emblems, lockerPin, motif, ornaments, patchSymbol, venues } from './clubhouse-art.mjs'
import { enamelPin } from './clubhouse-enamel.mjs'
import { clubhousePicker } from './clubhouse-nav.mjs'
import { acceptSeat, forgetSeat, invitation, readInvite, requestClub, watchClub } from './live-club.mjs'
export { clubhousePicker }
import { randomHex } from './proof.mjs'
import {
  clubCode, readHouse, followClub, unfollowClub, leaders, sampleClubs,
  clubhouseKey, clubNames, contribute, eventSheet, freshClub, houseStore, passCode,
  patchNames, programs, readPass, routeSequence, scoreQuestion, liveSeat,
} from './clubhouse-state.mjs'

const title = key => patchNames[emblems.indexOf(key)]
const flagPreview = patches => clubFlag(patches,{preview:true})
const button = (key,label,pressed,css='') =>
  `<button type="button" class="${css}" data-house="${key}"${pressed===undefined?'':' aria-pressed="'+pressed+'"'}>${label}</button>`
const primary = (key,label) => button(key,label,undefined,'ch-primary')
const head = (label,name) => `<div><div class="ch-brow">${label}</div><h2>${name}</h2></div>`
const choices = (label,html,picker=false) => `<div class="ch-section"><div class="ch-section-label">${label}</div>
  <div class="ch-choices${picker?' ch-picker':''}" aria-label="${label}" role="group">${html}</div></div>`
const select = (key,label,options,index) => `<label class="ch-section"><span class="ch-section-label">${label}</span>
  <select data-house-setting="${key}">${options.map((value,i)=>'<option '+(i===index?'selected':'')+'>'+value+'</option>').join('')}</select></label>`

const clubLabel = c => clubNames[c.name]+(c.tag?' · '+leaders[c.leader]:'')
function artDownload(club) {
  // This SVG is built entirely from preset shapes with no user text or links.
  const source=clubFlag(club.patches).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="928" height="1120" ')
  const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}))
  const a=document.createElement('a')
  a.href=url; a.download='club-flag.svg'; a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export function mountHouse(main,{pass,toast,liveEnabled=false}) {
  // Keep the announcement node mounted across screen updates and retries.
  const root=document.createElement('div'), announcement=document.createElement('div')
  announcement.className='ch-sr'
  announcement.setAttribute('role','status')
  announcement.setAttribute('aria-atomic','true')
  main.replaceChildren(root,announcement)
  const controller=new AbortController(), opts={signal:controller.signal}
  let state=readHouse()
  let visitor=readPass(pass), selected=state.active, club, seat, turnAt
  let role='member', patch='bolt', step='start', detail='', route=[], message=''
  let status='', disconnected=null, working=false, incoming=null, pending=null
  const mine=()=>!visitor && selected==='home'
  const followed=(save,id)=>save.following.find(c=>c.tag===id)
  const saved=save=>selected==='home'?save.club:followed(save,selected)
  const refresh=()=>{step='start';turnAt=undefined;route=[];detail='';message=''}
  const watch=watchClub({getSeat:()=>seat,onUpdate:receive,onStatus:connection,signal:controller.signal})

  // Keep one polite output across panel replacements. Give focus changes and
  // clearing a repeated result a separate update from the new text.
  let noticeTimer, remoteTimer, remoteCount=0
  function announce(text){
    clearTimeout(noticeTimer)
    announcement.textContent=''
    noticeTimer=text?setTimeout(()=>{
      announcement.textContent=text
      noticeTimer=null
    },60):null
  }
  function clearRemote(){
    clearTimeout(remoteTimer)
    remoteTimer=null
    remoteCount=0
  }
  function queueRemote(count){
    if(count<=0)return
    remoteCount+=count
    if(!remoteTimer)remoteTimer=setTimeout(reportRemote,10000)
  }
  function reportRemote(){
    // Never replace an in-flight save or a pending connection notice.
    if(working || noticeTimer){
      remoteTimer=setTimeout(reportRemote,1000)
      return
    }
    const total=remoteCount
    clearRemote()
    const n=club.patches.length
    announce(total+' new patch'+(total===1?'':'es')+'. '+(n===100?'The flag is complete.':n+' of 100 patches.'))
  }
  controller.signal.addEventListener('abort',()=>{clearTimeout(noticeTimer);clearRemote()},{once:true})

  function sync(){
    state=houseStore.read()
    const previous=seat
    seat=visitor?null:liveSeat(state,selected)
    if(previous?.id!==seat?.id || previous?.round!==seat?.round)clearRemote()
    club=visitor || (seat?readPass(seat.code):saved(state))
    if(!club){
      selected='home'
      seat=liveSeat(state,selected)
      club=seat?readPass(seat.code):state.club
      role='member'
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
    incoming=null
    role='member'
    const example=sampleClubs.find(c=>c.tag===id)
    if(example && !followed(latest,id)){
      visitor=example
      sync()
    }else{
      visitor=null
      selected=followed(latest,id)||liveSeat(latest,id)?id:'home'
      if(selected!==id)message='That saved club is no longer available. You’re back in your own club.'
      if(latest.active!==selected)write({...latest,active:selected})
      else sync()
    }
    if(location.hash!=='#clubhouse')history.replaceState(null,'',location.pathname+location.search+'#clubhouse')
    observe()
  }
  function ready() {
    const latest=houseStore.read()
    if (visitor || (!liveSeat(latest,selected) && passCode(saved(latest))===passCode(club))) {state=latest;return true}
    sync(); refresh(); observe(); message='Another tab updated the flag. Review the new version and try again.'
    render(); return false
  }
  function update(values){
    if(!mine())return false
    if(seat){
      if(Object.hasOwn(values,'patches'))send('next',{round:seat.round},'member')
      else send('style',{styleRev:seat.styleRev,code:passCode({...club,...values})},
        document.activeElement?.dataset.houseSetting || document.activeElement?.dataset.house)
      return false
    }
    if(!ready())return false
    write({...state,club:{...club,...values}})
    refresh()
    return true
  }

  // An uncertain response can be retried in this tab, even after a reload.
  // Only the operation and preset choices are recorded, never a credential.
  const turnKey=id=>'football-squares.club-turn.'+id
  function remember(id,turn){
    pending=turn?{...turn,room:id}:null
    try{
      if(turn)sessionStorage.setItem(turnKey(id),JSON.stringify(turn))
      else sessionStorage.removeItem(turnKey(id))
    }catch{ /* The retry still works while the page is open. */ }
  }
  function observe(confirmed=false){
    status=''
    if(disconnected!==seat?.id){
      disconnected=null
      announce('')
    }
    if(!seat || pending?.room!==seat.id)pending=null
    if(seat){
      try{
        const turn=JSON.parse(sessionStorage.getItem(turnKey(seat.id)))
        if(turn && typeof turn.op==='string' && /^[0-9a-f]{32}$/.test(turn.op) && emblems.includes(turn.emblem))
          pending={op:turn.op,round:turn.round,emblem:turn.emblem,activityRev:turn.activityRev,position:turn.position,answer:turn.answer,room:seat.id}
      }catch{ /* Nothing to resume. */ }
    }
    watch.select(liveEnabled && seat?.id,confirmed)
  }
  function connection(next,old){
    if(next==='closed'){
      if(old?.id!==seat?.id)return
      remember(old.id,null)
      write(forgetSeat(houseStore.read(),old.id))
      choose('home')
      message='That live club closed or expired. You’re back in your own club. Your saved pins are still here.'
      render('switch')
      return
    }
    if(next==='retry' && disconnected!==seat.id){
      disconnected=seat.id
      announce('Connection lost. Reconnecting to the live club.')
    }else if(next==='live' && disconnected===seat.id){
      disconnected=null
      announce('Live club connection restored.')
    }
    if(status===next)return
    status=next
    const indicator=root.querySelector('[data-house-status]')
    if(indicator){
      indicator.dataset.houseStatus=status
      indicator.textContent=connectionText()
    }
    const nearby=root.querySelector('[data-house-sync]')
    if(nearby)nearby.textContent=connectionText()
  }
  function connectionText(){
    if(!liveEnabled)return 'Offline copy'
    if(status==='live')return 'Live · Flag '+seat.round
    return status==='retry'?'Reconnecting · last saved flag':'Connecting…'
  }
  function receive(result,old){
    const next=acceptSeat(houseStore.read(),result)
    if(!next || old.id!==seat?.id)return
    write(next)
    changed(old)
  }
  function flagLabel(){
    if(club.patches.length)return 'Latest patch · '+title(club.patches.at(-1))
    return seat?'Shared flag':'Club flag'
  }
  function changed(old){
    if(seat && old?.id===seat.id && old.round===seat.round && !pending)
      queueRemote(club.patches.length-readPass(old.code).patches.length)
    if(!seat || old?.id!==seat.id){
      refresh();observe();role='member'
    }else if(old.round!==seat.round || old.activityRev!==seat.activityRev){
      refresh()
      message=old.round!==seat.round?'A new flag is open.':'The leader changed the activity.'
      announce(message)
    }else if(old.styleRev===seat.styleRev && club.patches.length<100 && (!detail || detail==='share')){
      // Preserve the in-progress challenge, pointer target, open picker and
      // keyboard focus while another player fills a spot.
      const n=club.patches.length
      root.querySelector('.ch-flag').innerHTML=flagPreview(club.patches)
      root.querySelector('.ch-line .ch-stat').textContent=flagLabel()
      root.querySelector('.ch-stat.ch-accent').textContent=n+' of 100 patches'
      root.querySelector('.ch-meter div').style.width=n+'%'
      if(n===99 && root.querySelector('[data-house="add"]'))
        root.querySelector('.ch-step h2').textContent='Finish the club flag'
      return
    }
    render(null,true)
  }
  function lock(value){
    working=value
    root.setAttribute('aria-busy',String(value))
    for(const el of root.querySelectorAll('[data-house], [data-house-option], select'))el.disabled=value
  }
  async function send(action,fields={},focus){
    if(working || (action!=='start' && !seat))return
    if(!liveEnabled){
      message='Reopen the invitation on the original site to update this flag.'
      render()
      return
    }
    const target=seat
    watch.pause()
    lock(true)
    if(action==='patch')remember(target.id,fields)
    const progress=action==='patch'?'Adding your patch…':'Saving…'
    root.querySelector('.ch-result').textContent=progress
    announce(progress)
    let confirmed=false
    try{
      const response=await requestClub(action,target,fields,controller.signal)
      if(controller.signal.aborted)return
      confirmed=true
      if(action==='end'){
        remember(target.id,null)
        write(forgetSeat(houseStore.read(),target.id))
        role='member';refresh()
        message='Live club closed. A local copy stays in your clubhouse.'
      }else{
        const next=acceptSeat(houseStore.read(),response,action==='start')
        if(!next)throw new Error('This club changed in another tab. Reopen it to continue.')
        if(action==='patch')remember(target.id,null)
        write(next)
        refresh()
        if(action==='start'){
          detail='share'
          message='Your live club is open. Share this invitation with your group.'
        }else if(action==='patch'){
          const result=response.receipt
          patch=result.emblem
          if(result.round===seat.round)step='saved'
          message=title(patch)+' confirmed · Patch '+result.number+' of 100 on flag '+result.round+'.'
          focus=club.patches.length===100?'download':step==='saved'?'repeat':'switch'
        }else if(action==='next'){
          role='member'
          message='New flag. The last one is in your gallery.'
        }else message='Club updated for everyone.'
      }
    }catch(error){
      if(controller.signal.aborted)return
      if(error.status===404 && target)return connection('closed',target)
      if(action==='patch' && [400,403,409].includes(error.status)){
        remember(target.id,null)
        refresh()
      }
      message=error.message
      if(action==='patch' && pending)focus='retry'
      else if(error.status===409)focus='switch'
    }finally{
      if(!controller.signal.aborted){
        lock(false)
        observe(confirmed)
        render(focus)
      }
    }
  }
  function enter(){
    const next=acceptSeat(houseStore.read(),incoming,true)
    if(!next){
      toast('Unable to save that invitation. Ask the leader for a new one.')
      return
    }
    houseStore.write(next)
    choose(next.active)
    observe(true)
    message='You’re in the live club. Every confirmed patch goes on the same flag.'
    render('switch')
  }
  async function visit(fragment){
    watch.pause()
    const credentials=readInvite(fragment)
    root.innerHTML='<p role="status">Checking the live invitation…</p>'
    try{
      if(!liveEnabled || !credentials)throw new Error('Open the complete live invitation on the original site.')
      incoming=await requestClub('sync',credentials,{},controller.signal)
      if(controller.signal.aborted)return
      if(houseStore.read().live.some(item=>item.id===credentials.id && item.key===credentials.key))return enter()
      visitor=readPass(incoming.seat.code)
      sync()
      detail='join'
      render('join')
    }catch(error){
      if(controller.signal.aborted)return
      choose('home')
      message=error.message
      render()
    }
  }
  const closes=entry=>new Date(entry.expires).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
  function liveAction(){
    if(detail==='join')return head('Live invitation','Join '+clubNames[club.name]+'?')+
      '<p class="ch-soft">'+leaders[club.leader]+' · '+crestNames[club.crest]+' crest · '+clubCode(club,state,visitor)+
      '</p><p class="ch-soft">Follow on this browser and add to one shared flag. Open this same invitation on another device to join there. Pins stay on each device.</p>'+
      '<p class="ch-caption">Anyone with the invitation can participate until '+closes(incoming.seat)+' or until the leader closes the club.</p>'+
      primary('join','Follow &amp; enter')+button('home','My own club')
    if(detail==='open')return head('Free · Seven days','Share one live flag')+
      '<p class="ch-soft">Start with your current room and '+club.patches.length+' patches. Anyone with your invitation can see the room and add patches from their own device.</p>'+
      '<p class="ch-soft">Only this browser can change settings or end the session. Keep its site data. The shared service saves preset club details, flag designs and turn receipts for this activity.</p>'+
      '<p class="ch-caption">Older flag links stay separate. Send your group the new invitation once. You can close the room early.</p>'+
      primary('start','Start live clubhouse')+button('cancel','Keep it on this device')
    return head('Club leader','Close the live club?')+
      '<p class="ch-soft">This ends access for everyone using this invitation. Your last saved design stays on this device. Pins and saved flags stay in each person’s locker.</p>'+
      primary('cancel','Stay live')+button('end','Close for everyone')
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
    if(pending && seat)return head('Awaiting confirmation','Check your '+title(pending.emblem).toLowerCase()+' patch')+
      '<p class="ch-soft">We lost the reply. Retry the same turn to confirm its place without adding it twice.</p>'+primary('retry','Check this patch')
    if (step==='saved') return `<div class="ch-turn">${head('Pin saved · This device',n===100?'The flag is complete!':'Your patch is on the flag')}
      <div class="ch-post">${enamelPin(patch)}<div class="ch-ticket"><strong>${title(patch)} pin</strong>
      <span class="ch-soft">${state.pins.length} of 3 designs in your locker</span></div></div>
      ${n===100 ? primary('download','Save the flag') : primary('repeat','Next turn')}</div>`
    if(n===100) return head('All 100 patches','Your club made it!')+
      '<p class="ch-soft">Save this flag or pass the finished design to a friend.</p>'+primary('download','Save the flag')
    turnAt??=n
    if (club.game===1 && step!=='earned') {
      const seq=routeSequence(turnAt)
      return head('OC Phil · Route Recall','Remember the play')+
        (step==='repeat'?choices('Repeat the symbols in order',emblems.map(k=>button('route-'+k,motif(k)+title(k))).join(''),true)+
        '<p class="ch-soft">'+route.length+' of 3 correct</p>'+button('study','Show the play again'):
        '<p class="ch-soft">Study the three symbols, then repeat them from memory to add a patch.</p><div class="ch-route">'+
        seq.map(k=>'<span>'+motif(k)+title(k)+'</span>').join('')+'</div>'+primary('hide','Hide the play'))
    }
    if (club.game===2 && step!=='earned'){
      const q=scoreQuestion(turnAt)
      return head('Coach B · One Score Away','Who leads next?')+
        `<p class="ch-soft">Home ${q.home} · Away ${q.away}. Away scores ${q.points}.</p>`+
        choices('Choose the new leader',['Home','Tie','Away'].map((t,i)=>button('answer-'+i,t)).join(''))
    }
    return '<div class="ch-turn">'+head(club.game?'Challenge complete':'Dali’s studio · Free',n===99?'Finish the club flag':'Add a patch to the flag')+
      choices('Your patch',emblems.map(k=>button(k,patchSymbol(k)+title(k),patch===k)).join(''),true)+
      primary('add','Add my patch')+'</div>'
  }
  function studio(){
    return head(seat?'Club leader · Shared':'Club leader · Saved here','Make it yours')+
      (liveEnabled && !seat?button('open','Go live with your group'):'')+
      select('name','Club name',clubNames,club.name)+
      select('alias','Leader alias',leaders,club.leader)+
      choices('Club crest',crestNames.map((label,i)=>button('crest-'+i,crestIcon(i)+label,club.crest===i,'ch-crest-choice')).join(''))+
      choices('Venue',Object.entries(venues).map(([key,text])=>button(key,text,club.venue===key)).join(''))+
      choices('Decorations',Object.entries(decoration).map(([key,text])=>button(key,text,club.extras.includes(key))).join(''))+
      select('game','Activity',programs,club.game)+
      '<p class="ch-caption">'+(seat?'Everyone in this live room sees your changes. Changing the activity resets unfinished challenges.':'Settings apply to the next turn. Older links keep their original design.')+'</p>'+
      primary('event','Get the event kit')+
      (club.patches.length===100?button('new','Start a new flag'):'')+
      (seat?button('close','Close live club'):'')
  }
  function share(){
    const url=seat?invitation(seat):location.origin+location.pathname+'#clubhouse='+passCode(club)
    const isKit=detail==='event'
    const tip=seat?'Anyone with this invitation can view the room and add to the same flag. Share it privately. Leader controls stay on the original browser.':
      'This link shares the club design, event and flag'+(club.tag?', plus the crest, leader alias and public club code':'')+'. Pass the newest link after each turn. Copies don’t sync.'
    return head(isKit?'Club leader':seat?'One shared flag':'Club flag',isKit?'Game night kit':seat?'Invite your group':'Pass the flag')+
      (isKit?'<p class="ch-soft">Ready-to-copy invitation, activity and recap.</p>':'')+
      '<p class="ch-soft">'+tip+'</p>'+
      '<label class="ch-section"><span class="ch-section-label">'+(isKit?'Run sheet & link':seat?'Live invitation':'Clubhouse link')+'</span><textarea data-house-copy rows="'+(isKit?'8':'3')+'" readonly>'+ (isKit?eventSheet(club,!!seat,state)+'\n':'') +url+'</textarea></label>'+
      primary('copy',isKit?'Copy kit and link':seat?'Copy invitation':'Copy link')+button('back','Back')
  }
  function archive(){
    return head('Local gallery','Finished flags')+
      '<p class="ch-soft">Your eight most recent completed flags stay in this browser. Select one to download it.</p>'+
      '<div class="ch-gallery">'+state.archive.map((code,i)=>{
        const x=readPass(code)
        return button('flag-'+i,flagPreview(x.patches)+clubLabel(x)+' · #'+(i+1))
      }).join('')+'</div>'+button('back','Back')
  }
  function confirmChange(){
    const label=c=>clubLabel(c)+' · '+crestNames[c.crest]+' crest · '+clubCode(c,state,visitor)
    if(detail==='forget')return head('Following · This device','Unfollow '+leaders[club.leader]+'?')+
      '<p class="ch-soft">'+(seat?'This removes the live invitation for '+label(club)+' from your list. You can return with the same link while the club is open.':'This removes your saved copy of '+label(club)+'.')+' Your pins, completed flags and other clubs stay on this device.</p>'+
      primary('cancel','Keep following')+button('unfollow','Unfollow')
    const prior=followed(state,club.tag)
    return head('Another copy','Which flag do you want to keep?')+
      '<p class="ch-soft">Saved here · '+label(prior)+' · '+prior.patches.length+' patches</p>'+
      '<p class="ch-soft">Shared link · '+label(club)+' · '+club.patches.length+' patches</p>'+
      '<p class="ch-caption">Replacing your saved copy discards its current flag and settings. Separate copies don’t merge.</p>'+
      primary('saved','Open saved copy')+button('replace','Replace with shared copy')+button('cancel','Keep visiting')
  }
  function render(focus,background=false){
    const menu=root.querySelector('.ch-switch')
    const wasOpen=background && menu?.open
    const scroll=wasOpen?menu.querySelector('.ch-options').scrollTop:0
    const active=background && root.contains(document.activeElement)?document.activeElement:null
    const pos=active?.matches('textarea')?[active.selectionStart,active.selectionEnd]:null
    const n=club.patches.length
    const tools=mine() && role==='leader'
    const patchTurn=!tools && !detail && !pending && (step==='saved' || (n<100 && (club.game===0 || step==='earned')))
    const prior=visitor && followed(state,club.tag)
    const canFollow=!incoming && visitor && club.tag && club.tag!==state.club.tag
    const sample=sampleClubs.some(c=>c.tag===club.tag) && !location.hash.startsWith('#clubhouse=')
    const context=seat?'<span data-house-status="'+status+'">'+connectionText()+'</span>':incoming?'Live invitation':visitor?(sample?'Sample club · Visiting':'Shared copy · temporary'):mine()?'Clubhouse · This device':'Following · This device'
    const text = ['join','open','close'].includes(detail)?liveAction():detail==='gallery' ? archive() : ['forget','replace'].includes(detail) ? confirmChange() : detail ? share() : tools ? studio() : mission()
    const content = `<section class="fsq-house" aria-label="Clubhouse">
      <header class="ch-header">
        <div class="ch-sub"><button class="ch-return" type="button" data-go="lounge">← Lounge</button>
        <span>${context}</span></div>
        ${clubhousePicker(state,selected,visitor)}
        ${incoming?'':mine()?`<div class="ch-roles" role="group" aria-label="Clubhouse tools">
          ${button('member','Member',!tools)}${button('leader','Club leader',tools)}
        </div>`:`<div class="ch-row">
          ${canFollow?primary('follow',prior?(passCode(prior)===passCode(club)?'Open saved copy':'Compare copies'):'Follow '+leaders[club.leader]):''}
          ${visitor?'':button('forget','Unfollow')}
          ${button('home','My own club')}
        </div>`}
      </header>
      <div class="ch-cols">
        <div class="ch-room"><div class="ch-title"><div class="ch-brow">${venues[club.venue]} · ${programs[club.game]}</div>
          <h1>${clubNames[club.name]}</h1></div>
          <figure class="ch-scene" aria-label="Club flag and ${decorationNames()}">
            <img class="ch-back" alt="" src="media/club-${club.venue}.svg">
            <div class="ch-flag">${flagPreview(club.patches)}</div>
            ${ornaments(club.extras)}
            <img class="ch-artist" src="media/crew-${['dali','phil','b'][club.game]}.webp" alt="${['Dali Palette','OC Phil','Coach B'][club.game]}">
            ${n===100 ? '<div class="ch-pin">'+lockerPin(club.patches.at(-1))+'</div>' : ''}
          </figure>
          <div><div class="ch-line"><span class="ch-stat">${flagLabel()}</span><span class="ch-stat ch-accent">${n} of 100 patches</span></div>
          <div class="ch-meter"><div style="width:${n}%"></div></div></div>
        </div>
        <div class="ch-step">${text}
          <div class="ch-feedback">
            ${seat && !tools && !detail?'<span data-house-sync>'+connectionText()+'</span>':''}
            <div class="ch-result"></div>
            ${patchTurn?'<p class="ch-soft ch-tip">Collect one pin per design in your locker. You can use a design again.</p>':''}
          </div>
          ${!detail?'<div class="ch-deck">'+(mine() && liveEnabled && !seat && !tools?button('open','Go live with your group'):'')+
            button('share',seat?'Invite to this flag':'Pass the flag')+
            '<span class="ch-caption">'+(seat?'Live until '+closes(seat)+' · Pins stay on this device.':'Free activity · No square or wallet needed')+'</span></div>':''}
          ${!mine() && !seat && !incoming?`<p class="ch-caption">${canFollow?(prior?'Open your saved copy or compare changes from this visit.':'Follow to save this clubhouse on this device.'):visitor?'Pass the updated flag before leaving. Your own club stays the same.':'Your flag is saved on this device.'} Copies update independently.${liveEnabled?' Ask the leader for a live invitation to share one flag.':''}</p>`:''}
          ${houseStore.temporary()?'<p class="ch-caption">Storage unavailable. Changes last for this tab only.</p>':''}
        </div>
      </div>
      <footer class="ch-upnext"><div><span class="ch-brow">My keepsakes</span><p>${state.pins.length} of 3 pins · ${state.archive.length} finished flag${state.archive.length===1?'':'s'}</p></div>
        <div class="ch-row">${state.archive.length?button('gallery','Flag gallery'):''}<button type="button" data-go="locker">Locker →</button></div>
      </footer>
    </section>`
    root.innerHTML=content
    root.querySelector('.ch-result').textContent=message
    if(working)lock(true)
    if(wasOpen){
      root.querySelector('.ch-switch').open=true
      root.querySelector('.ch-options').scrollTop=scroll
    }
    if(active){
      const id=active.dataset
      const same=[...root.querySelectorAll('button,summary,textarea,select')].find(el=>
        ['house','houseOption','houseSetting','houseCopy','go'].some(k=>id[k]!==undefined&&id[k]===el.dataset[k]))
      if(!same && n===100 && active.closest('.ch-step'))focus='download'
      same?.focus({preventScroll:true})
      if(pos)same?.setSelectionRange(...pos)
    }
    if (focus) {
      const control=root.querySelector('[data-house="'+focus+'"],[data-house-setting="'+focus+'"]')
      control?.focus({preventScroll:true})
      if(control && (control.getBoundingClientRect().top<0 || control.getBoundingClientRect().bottom>window.innerHeight-75))
        control.scrollIntoView({block:'center'})
    }
    if(!background && message)announce(message)
  }
  function decorationNames(){
    return club.extras.map(key=>decoration[key]).join(', ') || 'bare room'
  }
  function turn(key){
    if (key==='hide'){step='repeat';route=[];return 'route-star'}
    if (key==='study'){refresh();return 'hide'}
    if (key.startsWith('route-')) {
      if (routeSequence(turnAt)[route.length]!==key.slice(6)) {
        refresh(); message='Take another look at the play and try again.';return 'hide'
      }
      route.push(key.slice(6))
      if (route.length<3) return key
      step='earned'; message='Three for three. Choose a patch.';return patch
    }
    if (key.startsWith('answer-')){
      const q=scoreQuestion(turnAt)
      if (+key.at(-1)!==q.answer) { message='Try adding the points to the away score.';return key }
      step='earned';message='Correct. Home '+q.home+' · Away '+q.final+'.';return patch
    }
    if (key==='add' && (club.game===0 || step==='earned') && step!=='saved'){
      if(seat){
        const answer=club.game===1?route.join('-'):club.game===2?scoreQuestion(turnAt).answer:undefined
        send('patch',{op:randomHex(16),round:seat.round,activityRev:seat.activityRev,emblem:patch,position:turnAt,answer})
        return null
      }
      if (!ready()) return null
      const result=contribute(state,club,patch,!mine())
      if (!result) return null
      if (visitor) visitor=result.club
      write(mine() || visitor ? result.profile : followClub(result.profile,result.club,true))
      step='saved'
      message=title(patch)+' pin saved. '+(club.patches.length===100?'The flag is complete.':club.patches.length+' of 100 patches.')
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
    if(working)return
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
    if(key==='join' && incoming)return enter()
    if(key==='start' && detail==='open' && mine() && !seat){
      if(ready())send('start',{code:passCode(club)},'copy')
      return
    }
    if(key==='end' && detail==='close' && mine() && seat)return send('end',{},'switch')
    if(key==='retry' && pending && seat)return send('patch',pending)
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
    else if(key==='open' && mine() && !seat){detail='open';focus='start'}
    else if(key==='close' && mine() && seat){detail='close';focus='cancel'}
    else if(key==='follow' || key==='replace'){
      follow(key==='replace' && detail==='replace')
      focus=detail==='replace'?'saved':'switch'
    }
    else if(key==='saved'){choose(club.tag);focus='switch'}
    else if(key==='forget'){detail='forget';focus='cancel'}
    else if(key==='unfollow' && detail==='forget' && !mine() && !visitor){
      if(!seat && !ready())return
      if(seat)remember(seat.id,null)
      write(unfollowClub(houseStore.read(),selected))
      choose('home');message='Club removed from your list.';focus='switch'
    }
    else if(key==='cancel'){focus=detail==='replace'?'follow':detail;detail=''}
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
    const old=seat
    sync()
    if(seat && old?.id===seat.id){
      if(old.rev!==seat.rev)changed(old)
      else if(!working)render(null,true)
      return
    }
    if(incoming)return
    refresh();observe();message='Your saved clubhouse changed in another tab.';render()
  },opts)
  if(pass && typeof pass==='object' && 'join' in pass)visit(pass.join)
  else{
    if(pass && !visitor)choose(pass)
    else{sync();observe()}
    render()
  }
  return ()=>{controller.abort();root.removeAttribute('aria-busy')}
}
