import {t} from './locale.js'
import {$,el,copy} from './ui.js'

const steps = $('steps')
function showSteps(enabled) {
  const view = $('scroll')
  const follow = view.scrollHeight - view.scrollTop - view.clientHeight < 90
  steps.setAttribute('aria-checked', String(enabled))
  $('messages').classList.toggle('answers-only', !enabled)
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

let current
export function clearAnswers() {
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
