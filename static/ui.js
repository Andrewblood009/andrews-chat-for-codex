import {lang,locale,t} from './locale.js'
export const $ = id => document.getElementById(id)
export function el(tag, text, cls) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (cls) node.className = cls
  return node
}
export function notice(error) {
  $('notice').textContent = t(error?.message || error || '')
  $('notice').hidden = !error
}
$('notice').onclick = () => notice()
window.onunhandledrejection = e => notice(e.reason)

export function button(text, click) {
  const b = el('button', text)
  b.onclick = click
  return b
}
export function copy(raw, label='Kopieren') {
  const b = button(t(label), async () => {
    await navigator.clipboard.writeText(typeof raw === 'function' ? raw() : raw)
    b.textContent = t('Kopiert')
    setTimeout(() => b.textContent = t(label), 1500)
  })
  return b
}

let limits = {}
export function quota(value = limits) {
  limits = value
  for (const id of ['primary','secondary']) {
    const w = value[id], box = $(id)
    box.querySelector('b').textContent = w ? w.left + (lang()==='en'?'% left':' % frei') : '–'
    box.querySelector('progress').value = w?.left ?? 0
    const reset = box.querySelector('small')
    if (!w?.reset) { reset.removeAttribute('title'); reset.textContent = t('Kein Reset gemeldet'); continue }
    const date = new Date(w.reset), seconds = Math.max(0, Math.ceil((date-Date.now())/1000))
    const days = Math.floor(seconds/86400)
    const time = [Math.floor(seconds/3600)%24, Math.floor(seconds/60)%60, seconds%60]
      .map(x => String(x).padStart(2,'0')).join(':')
    if (reset.dataset.reset !== w.reset+lang() || !reset.querySelector('time')) {
      const day = date.toLocaleDateString(locale(),{day:'2-digit',month:'2-digit'})
      const clock = date.toLocaleTimeString(locale(),{hour12:false})
      const stamp = el('time',day+' · '+clock)
      stamp.dateTime = w.reset
      reset.dataset.reset = w.reset+lang()
      reset.title = date.toLocaleString(locale())
      reset.replaceChildren(el('span','Reset'),stamp,el('span',t('Noch')),el('span'))
    }
    reset.lastElementChild.textContent = (days ? days+(lang()==='en'?' d ':' T. ') : '') + time
  }
}
setInterval(() => quota(), 1000)
document.addEventListener('languagechange',()=>quota())

const queue = []
const dialog = $('approval')
export function approval(request, api) {
  queue.push(request)
  if (queue.length === 1) show(api)
}
function next(api) {
  dialog.close()
  queue.shift()
  if (queue.length) show(api)
}
export function resolved(id,api) {
  const pos = queue.findIndex(q=>q.id===id)
  if (pos<0) return
  const req = queue[pos]
  if (req.method==='item/tool/requestUserInput') {
    req.expired = true
    if (!pos) req.update()
  } else if (pos) queue.splice(pos,1)
  else next(api)
}
function show(api) {
  const req = queue[0], {params,method,id} = req
  const question = method==='item/tool/requestUserInput'
  const form = dialog.querySelector('div'), pre = dialog.querySelector('pre')
  const allow = $('allow'), deny = $('deny'), error = el('output')
  dialog.querySelector('h3').textContent = question?t('Codex fragt nach'):t('Codex benötigt deine Entscheidung')
  pre.hidden = question
  pre.textContent = question?'':method+'\n'+JSON.stringify(params,null,2)
  form.replaceChildren()
  const hint = el('small')
  form.append(hint)
  const fields = (params.questions || []).map(q=>{
    const box = el('fieldset'), input = el('input')
    box.append(el('legend',q.header),el('p',q.question))
    input.type = q.isSecret?'password':'text'
    input.placeholder = t('Eigene Antwort …')
    input.autocomplete = 'off'
    input.setAttribute('aria-label',q.question)
    const buttons = []
    function select(active) {
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===active)))
    }
    for (const opt of q.options || []) {
      const choice = button(opt.label,()=>{
        input.value = opt.label
        select(choice)
        validate()
      })
      choice.className = 'choice'
      choice.setAttribute('aria-pressed','false')
      choice.append(el('small',opt.description))
      buttons.push(choice)
      box.append(choice)
    }
    input.oninput = ()=>{ select(null); validate() }
    box.append(input)
    form.append(box)
    return {q,input}
  })
  const json = el('input')
  if (params.requestedSchema) {
    json.placeholder = t('Antwort als JSON')
    form.append(json)
  }
  form.append(error)
  const secret = fields.some(f=>f.q.isSecret)
  let sending = false
  function validate() {
    allow.disabled = sending || (question && (!fields.length ||
      fields.some(f=>!f.input.value.trim()) || (req.expired && secret)))
    deny.disabled = sending
  }
  req.update = ()=>{
    hint.textContent = !question?'':req.expired?
      t('Codex hat die Anfrage geschlossen. Du kannst deine Antwort als Entwurf übernehmen.'):
      params.isBlocking?t('Codex wartet auf deine Antwort.'):t('Codex kann während deiner Antwort weiterarbeiten.')
    allow.textContent = !question?t('Erlauben'):req.expired?t('Als Entwurf übernehmen'):t('Antwort senden')
    deny.textContent = !question?t('Ablehnen'):req.expired?t('Schließen'):t('Aufgabe stoppen')
    validate()
  }
  async function respond(ok) {
    if (sending) return
    sending = true
    validate()
    try {
      if (question && req.expired) {
        if (ok && !secret) {
          const text = fields.map(({q,input})=>q.question+'\n'+input.value).join('\n\n')
          const prompt = $('prompt')
          prompt.value = [prompt.value,text].filter(Boolean).join('\n\n')
          prompt.dispatchEvent(new Event('input'))
        }
      } else if (question && !ok) {
        await api('stop',{id:params.threadId,turn:params.turnId})
      } else {
        const answers = Object.fromEntries(fields.map(({q,input})=>[q.id,{answers:[input.value]}]))
        const content = ok && params.requestedSchema ? JSON.parse(json.value) : null
        await api('answer',{key:id,allow:ok,answers,content})
      }
      if (queue[0]===req) next(api)
    } catch (e) {
      sending = false
      error.textContent = e.message
      if (queue[0]===req) validate()
    }
  }
  allow.onclick = ()=>respond(true)
  deny.onclick = ()=>respond(false)
  dialog.oncancel = e=>e.preventDefault()
  req.update()
  dialog.showModal()
  if (question) fields[0]?.input.focus()
}
