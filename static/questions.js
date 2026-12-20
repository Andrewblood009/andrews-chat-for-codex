import {t} from './locale.js'
import {$,el,button,notice} from './ui.js'

const queue = []
const dialog = $('approval')
export function questionDone(data) {
  let paused=false
  for(const req of queue){
    if(!req.pause || req.params.threadId!==data.threadId || req.params.turnId!==data.turn.id)continue
    req.finished=true
    req.update?.()
    paused=true
  }
  return paused
}
export function approval(request, api, state) {
  const p=request.params
  if(request.method==='item/tool/requestUserInput' && p.isBlocking===false &&
     p.threadId===state.thread?.id && p.turnId && !p.questions.some(q=>q.isSecret)){
    request.pause=true
    api('stop',{id:p.threadId,turn:p.turnId}).catch(e=>{
      if(request.finished)return
      request.pause=false
      notice(e)
      request.update?.()
    })
  }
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
    allow.disabled = sending || (req.pause && !req.finished) || (question && (!fields.length ||
      fields.some(f=>!f.input.value.trim()) || (req.expired && secret)))
    deny.disabled = sending || (req.pause && !req.finished)
  }
  req.update = ()=>{
    hint.textContent = !question?'':req.expired?
      t('Codex hat die Anfrage geschlossen. Du kannst deine Antwort als Entwurf übernehmen.'):
      params.isBlocking?t('Codex wartet auf deine Antwort.'):t('Codex kann während deiner Antwort weiterarbeiten.')
    allow.textContent = !question?t('Erlauben'):req.expired?t('Als Entwurf übernehmen'):t('Antwort senden')
    deny.textContent = !question?t('Ablehnen'):req.expired?t('Schließen'):t('Aufgabe stoppen')
    if(req.pause){
      hint.textContent=req.finished?t('Antwort startet einen neuen Auftrag.'):t('Wird geladen')
      allow.textContent=t('Antwort senden')
      deny.textContent=t('Schließen')
    }
    validate()
  }
  async function respond(ok) {
    if (sending || (ok && allow.disabled)) return
    sending = true
    validate()
    try {
      if(req.pause){
        if(ok){
          const text=fields.map(({q,input})=>q.question+'\n'+input.value).join('\n\n')
          await api('send',{id:params.threadId,text,model:$('model').value,effort:$('effort').value||null})
          notice()
        }
      } else if (question && req.expired) {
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
