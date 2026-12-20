import {t} from './locale.js'
import {$,el,copy} from './ui.js'

const steps = $('steps')
let activeTurn, phase
function paintStatus() {
  const box = $('busy'), detailed = steps.getAttribute('aria-checked')==='true'
  const text = !activeTurn?'Wird geladen':detailed?phase:'Codex arbeitet'
  box.classList.toggle('framed',!!activeTurn && detailed)
  box.classList.toggle('reasoning-now',!!activeTurn && detailed && phase==='Codex denkt')
  if (box.textContent!==t(text)) box.textContent=t(text)
}
export function activity(turn) {
  if (!turn || turn!==activeTurn) phase='Antwort wird vorbereitet'
  activeTurn=turn
  paintStatus()
}
export function progress(event,p) {
  if (!activeTurn || (p.turnId ?? p.turn?.id)!==activeTurn) return
  if (event==='item/completed') phase='Antwort wird vorbereitet'
  else if (event==='item/started' || event.startsWith('item/reasoning/') || event==='item/agentMessage/delta') {
    const type=p.item?.type || event.split('/')[1]
    phase=type==='reasoning'?'Codex denkt':type==='agentMessage'?'Codex schreibt':
      type==='userMessage'?'Antwort wird vorbereitet':'Codex arbeitet'
  } else return
  paintStatus()
}
function showSteps(enabled) {
  const view = $('scroll')
  const follow = view.scrollHeight - view.scrollTop - view.clientHeight < 90
  steps.setAttribute('aria-checked', String(enabled))
  $('messages').classList.toggle('answers-only', !enabled)
  paintStatus()
  if (follow) view.scrollTop = view.scrollHeight
}
showSteps(localStorage.getItem('showSteps') === 'true')
steps.onclick = () => {
  const enabled = steps.getAttribute('aria-checked') !== 'true'
  showSteps(enabled)
  localStorage.setItem('showSteps', String(enabled))
}

function combined(parts) {
  const includeSteps = steps.getAttribute('aria-checked') === 'true'
  const output = []
  for (const part of parts) {
    if (!part.raw?.trim()) continue
    if (part.item.type === 'agentMessage') output.push(part.raw)
    else if (includeSteps) output.push('### '+t(part.title)+'\n\n'+part.raw)
  }
  return output.join('\n\n')
}

const sizes = new ResizeObserver(entries=>{
  for (const {target} of entries) {
    const node = target.closest('article.user')
    if (!node) continue
    const limit = parseFloat(getComputedStyle(target).lineHeight)*7 + 7
    const long = target.scrollHeight > limit + 1
    node.classList.toggle('long',long)
    node.querySelector('.fold').hidden = !long
  }
})

export function userBody(node,bar,body) {
  const previous = node.querySelector('.markdown')
  if (previous) sizes.unobserve(previous)
  const clip = el('div',null,'preview')
  clip.append(body)
  const toggle = el('button',null,'fold')
  toggle.hidden = true
  function update() {
    const open = node.classList.contains('expanded')
    toggle.setAttribute('aria-expanded',String(open))
    toggle.textContent = t(open?'Weniger anzeigen':'Mehr anzeigen')
  }
  function flip() {
    node.classList.toggle('expanded')
    update()
    if (!node.classList.contains('expanded') && node.getBoundingClientRect().top < $('scroll').getBoundingClientRect().top)
      node.scrollIntoView({block:'start'})
  }
  toggle.onclick = flip
  node.onclick = e=>{
    if (!document.body.classList.contains('no-collapse') && node.classList.contains('long') && !e.target.closest('button,a,input,select,textarea')
        && window.getSelection().isCollapsed) flip()
  }
  update()
  node.replaceChildren(bar,clip,toggle)
  sizes.observe(body)
}

export function thinking(node,item,raw) {
  node.classList.add('reasoning-card')
  node.classList.toggle('thinking',!!item.thinking)
  node.classList.toggle('thought-note',!raw.trim())
  if (raw.trim()) return false
  const label = item.thinking ? 'Codex denkt' : 'Denkschritt ohne Zusammenfassung'
  node.replaceChildren(el('span',t(label),'thought-label'))
  return true
}

let current
export function clearAnswers() {
  sizes.disconnect()
  current = null
  $('messages').replaceChildren()
}

function newAnswer() {
  const parts = []
  const container = el('section',null,'answer')
  const bottom = copy(()=>combined(parts),'Gesamte Antwort kopieren')
  bottom.className = 'copy-answer'
  bottom.hidden = true
  container.append(bottom)
  $('messages').append(container)
  return {parts,container,bottom}
}

// Reserve the position on the first event, even if rendering waits for a frame.
export function addPart(item) {
  const node = el('article')
  if (item.type === 'userMessage') {
    current = null
    node.className = 'user'
    $('messages').append(node)
    return {node,item}
  }
  current ||= newAnswer()
  const part = {node,item,answer:current}
  current.parts.push(part)
  current.container.insertBefore(node,current.bottom)
  return part
}

export function updatePart(part,item,raw,title) {
  Object.assign(part,{item,raw,title})
  if (!part.answer) return
  const message = item.type === 'agentMessage'
  part.node.classList.toggle('step', !message && item.type !== 'error')
  part.node.classList.toggle('model-text', message)
  const {bottom,parts} = part.answer
  bottom.hidden = !parts.some(p=>p.raw?.trim())
  bottom.classList.toggle('step', !parts.some(p=>p.item.type==='agentMessage' && p.raw?.trim()))
}
