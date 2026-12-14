import { coachRoster, guideFor, coachCue, coachReply } from './coach-playbook.mjs'
import { prints } from './coach-prints.mjs'
export { coachRoster } from './coach-playbook.mjs'
export { coachCard } from './coach-advisor.mjs'

const drawings = {
  arrow:'M4 12h16m-7-7 7 7-7 7',
  back:'M20 12H4m7-7-7 7 7 7',
  close:'M5 5l14 14M5 19 19 5',
  book:'M3 5c4-2 6-2 9 0 3-2 5-2 9 0v15c-4-2-6-2-9 0-3-2-5-2-9 0zm9 0v15',
  send:'m3 4 18 8-18 8 3-8zm3 8h15',
  people:'M3 20c0-3 2-5 6-5s6 2 6 5M9 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8m7 1a3.5 3.5 0 0 1 0 7m1 3c3 0 4 2 4 5',
  stack:'M3 8h14v13H3zM7 4h14v13M6 18l3-3 2 2 2-2 1 1',
  talk:'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9l-6 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9h10M7 12.5h6',
  monae:'M3 13a9 9 0 1 1 18 0v2H11l2 5H6zM14 18h7m-5-3v6h5v-6M7 13h1',
  vicky:'M4 7h16l2 2v6l-2 2H4l-2-2V9zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M5 12h1m12 0h1',
  dave:'M4 4v16h16M8 16v-3m5 3V9m5 7V5',
  patch:'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z',
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('class','co-icon')
  const path = document.createElementNS(ns,'path')
  path.setAttribute('d',drawings[name])
  svg.append(path)
  return svg
}

function element(tag,style,value) {
  const node = document.createElement(tag)
  node.className = style
  if (value !== undefined) node.textContent = value
  return node
}

function button(style,caption,action,accessibleName) {
  const node = element('button',style,caption)
  node.type = 'button'
  if (accessibleName) {
    node.setAttribute('aria-label',accessibleName)
    node.title = accessibleName
  }
  node.addEventListener('click',action)
  return node
}

function portrait(guide,index=0) {
  const box = element('span','co-picture co-person-'+guide.id)
  box.setAttribute('aria-hidden','true')
  const badge = () => {
    const glyph = icon(drawings[guide.id] ? guide.id : 'book')
    box.replaceChildren(glyph,element('b','co-monogram',guide.initials))
  }
  if (guide.avatar) {
    const img = element('img','co-print')
    img.alt = ''
    const print = prints[guide.id]?.[index]
    img.addEventListener('error',badge,{once:true})
    img.src = print ? `media/${print}.webp` : guide.avatar
    box.append(img)
  } else badge()
  return box
}

// One ephemeral conversation per opening. This component never writes to the
// board or sends messages. Page buttons are the only path to the host router.
export function mountCoach(root,{getState,go,ask}) {
  const headerAsk = document.querySelector('.nav .co-ask')
  headerAsk?.setAttribute('aria-haspopup','dialog')
  const floating = button('co-float',undefined,()=>ask ? ask() : open())
  floating.setAttribute('aria-haspopup','dialog')
  const dialog = element('dialog','co-modal')
  dialog.setAttribute('aria-label','Ask the coaching staff')
  const panel = element('div','co-panel')
  const bar = element('div','co-bar')
  const brand = element('strong','co-brand','The huddle')
  brand.prepend(icon('talk'))
  const choose = button('co-choose',undefined,()=>inAlbum ? showAlbum(false) : showRoster(!inRoster))
  const dismiss = button('co-dismiss',undefined,()=>close(),'Close guide')
  dismiss.append(icon('close'))
  bar.append(brand,choose,dismiss)

  const hero = element('div','co-hero')
  const album = element('section','co-album')
  album.hidden = true
  album.setAttribute('aria-label','Guide portrait')
  const messages = element('div','co-thread')
  messages.setAttribute('role','log')
  messages.setAttribute('aria-label','Conversation')
  messages.setAttribute('aria-live','polite')
  const list = element('div','co-directory')
  const scroll = element('div','co-scroll')
  scroll.tabIndex = 0
  const follow = element('div','co-follow')
  follow.setAttribute('role','group')
  follow.setAttribute('aria-label','Follow-up questions')
  scroll.append(messages,follow,list)
  const form = element('form','co-compose')
  form.autocomplete = 'off'
  const row = element('div','co-entry')
  const field = element('input','co-field')
  field.type = 'text'
  field.setAttribute('aria-label','Ask about the game')
  field.placeholder = 'Ask a question or try 17–13'
  field.maxLength = 240
  field.enterKeyHint = 'send'
  field.autocomplete = 'off'
  const send = element('button','co-send')
  send.type = 'submit'
  send.append(icon('send'))
  send.setAttribute('aria-label','Ask')
  const note = element('small','co-note','On-device guide • Chat clears on close. Keep personal details out.')
  row.append(field,send)
  form.append(row,note)
  panel.append(bar,hero,scroll,album,form)
  dialog.append(panel)
  root.replaceChildren(floating,dialog)

  let current, pending, inRoster = false, inAlbum = false, opener, removed = false
  const editions = new Map()
  function refreshButton() {
    const cue = coachCue(pending)
    const guide = guideFor(cue?.id)
    const label = cue ? cue.label : 'Ask a coach'
    floating.replaceChildren(portrait(guide),element('span','co-float-caption',label))
    const description = cue ? `Ask ${guide.name} • ${label}` : label
    floating.setAttribute('aria-label',description)
    if (headerAsk) {
      headerAsk.setAttribute('aria-label',description)
      headerAsk.title = description
      headerAsk.classList.toggle('co-cue',!!cue)
    }
    floating.classList.toggle('co-cue',!!cue)
  }

  function drawHeader(guide) {
    const info = element('div','co-identity')
    info.append(element('h2','co-name',guide.name),element('span','co-role',guide.role))
    const edition = editions.get(guide.id) || 0
    const view = button('co-enlarge',undefined,()=>showAlbum(true),`View ${guide.name} artwork`)
    view.append(portrait(guide,edition))
    hero.replaceChildren(view,info)
    const total = prints[guide.id]?.length || 1
    if (total > 1) {
      const next = button('co-edition',`${edition+1}/${total}`,()=>{
        editions.set(guide.id,(edition+1)%total)
        drawHeader(guide)
        hero.querySelector('.co-edition').focus({preventScroll:true})
      },`Show next ${guide.name} portrait, ${edition+1} of ${total}`)
      next.prepend(icon('stack'))
      hero.append(next)
    }
  }

  function showAlbum(active) {
    inAlbum = active
    album.hidden = !active
    scroll.hidden = hero.hidden = form.hidden = active
    album.replaceChildren()
    const guide = current?.guide
    if (!active || !guide) {
      showRoster(false)
      hero.querySelector('.co-enlarge')?.focus({preventScroll:true})
      return
    }
    choose.replaceChildren(icon('back'),document.createTextNode('Back'))
    choose.setAttribute('aria-label','Back to conversation')
    const picture = element('img','co-artwork')
    const name = element('h2','co-name',guide.name)
    const caption = element('p','co-art-caption')
    caption.setAttribute('aria-live','polite')
    const variants = prints[guide.id] || [guide.id]
    const showPrint = index => {
      editions.set(guide.id,index)
      picture.src = `media/${variants[index]}.webp`
      picture.alt = `${guide.name} portrait ${index+1} of ${variants.length}`
      caption.textContent = guide.role + (variants.length>1 ? ` • ${index+1} / ${variants.length}` : '')
      drawHeader(guide)
    }
    const controls = element('div','co-jumps')
    if (variants.length>1) {
      const step = change=>showPrint(((editions.get(guide.id)||0)+change+variants.length)%variants.length)
      controls.append(button('co-jump','Previous',()=>step(-1)),button('co-jump','Next',()=>step(1)))
    }
    controls.append(button('co-jump','Back to chat',()=>showAlbum(false)))
    showPrint(editions.get(guide.id)||0)
    album.append(name,caption,picture,controls)
    album.scrollTop = 0
    controls.firstElementChild.focus({preventScroll:true})
  }

  function showRoster(active) {
    inRoster = active
    list.hidden = !active
    hero.hidden = messages.hidden = follow.hidden = form.hidden = active
    choose.replaceChildren(icon(active ? 'back' : 'people'),document.createTextNode(active ? 'Back' : 'Crew'))
    choose.setAttribute('aria-expanded',String(active))
    choose.setAttribute('aria-label',active ? 'Back to conversation' : 'Choose a guide')
    if (active) {
      list.replaceChildren(element('h2','co-team','Who can help?'))
      for (const guide of coachRoster) {
        const pick = button('co-person',undefined,()=>{
          showRoster(false)
          reply(guide.id)
          choose.focus({preventScroll:true})
        })
        const description = element('span','co-person-info')
        description.append(element('strong','co-person-name',guide.name),element('span','co-role',guide.role))
        pick.append(portrait(guide,editions.get(guide.id)),description,icon('arrow'))
        if (guide.id === current?.guide.id) pick.setAttribute('aria-current','true')
        list.append(pick)
      }
      scroll.scrollTop = 0
    } else {
      list.replaceChildren()
      showLastTurn()
    }
  }
  function showLastTurn() {
    const last = messages.lastElementChild
    scroll.scrollTop = last ? Math.max(0,last.offsetTop-8) : 0
  }

  function reply(id,question,event) {
    const state = getState() || {}
    const answer = coachReply({state,id,question,event,lastTopic:current?.topic})
    current = answer
    drawHeader(answer.guide)
    const turn = element('div','co-turn')
    if (answer.question) turn.append(element('p','co-question',answer.question))
    const from = answer.handoff ? `${answer.handoff} → ${answer.guide.name}` : answer.guide.name
    const who = element('strong','co-who',from)
    const bubble = element('div','co-response')
    bubble.append(who,element('p','co-speech',answer.body))
    turn.append(bubble)
    const links = element('div','co-jumps')
    for (const {view,label} of answer.actions) {
      const jump = button('co-jump',label,()=>{
        close()
        if (getState()?.view !== view) go(view)
      })
      jump.append(icon('arrow'))
      links.append(jump)
    }
    turn.append(links)
    const priorLinks = messages.lastElementChild?.querySelector('.co-jumps')
    if (priorLinks) priorLinks.remove()
    messages.append(turn)
    while (messages.childElementCount > 12) messages.firstElementChild.remove()
    follow.replaceChildren(element('span','co-more','Ask next'))
    for (const question of answer.questions) {
      follow.append(button('co-prompt',question,()=>{
        reply(current.guide.id,question)
        scroll.focus({preventScroll:true})
      }))
    }
    showLastTurn()
  }

  function open(personaId,question) {
    if (removed) return
    if (!dialog.open) {
      // A native close queues its event. A rapid reopen must already be clean.
      if (current) clearConversation(false)
      opener = document.activeElement
      dialog.showModal()
      dismiss.focus({preventScroll:true})
    }
    if (inAlbum) showAlbum(false)
    showRoster(false)
    reply(personaId,question,personaId || question ? null : pending)
    pending = null
    refreshButton()
  }

  function clearConversation(restoreFocus) {
    const target = opener
    opener = undefined
    current = undefined
    inAlbum = inRoster = false
    album.hidden = list.hidden = true
    scroll.hidden = hero.hidden = messages.hidden = follow.hidden = form.hidden = false
    album.replaceChildren()
    field.value = ''
    messages.replaceChildren()
    follow.replaceChildren()
    hero.replaceChildren()
    list.replaceChildren()
    if (restoreFocus && target?.isConnected && (document.activeElement === document.body ||
        dialog.contains(document.activeElement))) target.focus({preventScroll:true})
  }
  function close() {
    if (pending) {
      pending = null
      refreshButton()
    }
    if (dialog.open) dialog.close()
    if (current) clearConversation(true)
  }
  function notify(event) {
    if (removed || !coachCue(event)) return
    pending = event
    refreshButton()
  }
  function destroy() {
    close()
    removed = true
    root.replaceChildren()
  }

  form.addEventListener('submit',event=>{
    event.preventDefault()
    const prompt = field.value.trim()
    field.value = ''
    if (prompt) reply(current?.guide.id,prompt)
    field.focus({preventScroll:true})
  })
  dialog.addEventListener('cancel',event=>{
    // Repeated Escape or a platform dismissal may force the whole dialog closed.
    if (!event.cancelable) return close()
    event.preventDefault()
    if (inAlbum) showAlbum(false)
    else if (inRoster) {
      showRoster(false)
      choose.focus({preventScroll:true})
    }
    else close()
  })
  dialog.addEventListener('close',()=>{
    if (!dialog.open && current) clearConversation(true)
  })
  dialog.addEventListener('click',event=>{
    if (event.target === dialog) close()
  })
  refreshButton()
  return {open,notify,close,destroy}
}
