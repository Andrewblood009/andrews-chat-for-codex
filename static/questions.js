import {t} from './locale.js'
import {$,el,button} from './ui.js'
import {addPart} from './answers.js'
import {messageNode} from './chat.js'

const inputMethod = 'item/tool/requestUserInput'

export function questions(api,state,controls,startTurn) {
  const queue = [], seen = new Set()
  state.question = false

  function update() {
    state.question = queue.some(req=>req.method===inputMethod)
    controls()
    if (!queue.length || queue[0].view) return
    const req = queue[0]
    req.view = req.method===inputMethod ? showQuestion(req,api,startTurn,next) : showApproval(req,api,next)
  }
  function next(req) {
    if (queue[0]!==req) return
    queue.shift()
    req.view.close()
    update()
  }
  function request(req) {
    const p = req.params
    if (req.method===inputMethod) {
      if (p.threadId!==state.thread?.id || !p.turnId) return
      req.secret = p.questions.some(q=>q.isSecret)
      req.pause = p.isBlocking===false && !req.secret
      if (req.pause && !req.finished) {
        // The async tool returns immediately. Interrupt before waiting for a click.
        req.interrupt = async ()=>{
          req.failure = null
          req.view?.refresh()
          try {
            await api('stop',{id:p.threadId,turn:p.turnId})
          } catch(e) {
            if (req.finished) return
            req.failure = e.message
            req.view?.refresh()
          }
        }
        req.interrupt()
      }
    }
    queue.push(req)
    update()
  }
  function message(turnId,item,finished=false) {
    if (!item.questions?.length || !turnId || (state.run && state.run!==turnId)) return
    const key = turnId+'/'+item.id
    if (seen.has(key)) return
    seen.add(key)
    const fields = item.questions.map(q=>({question:q.title,options:q.options?.map(label=>({label}))}))
    // Several async messages can arrive before the interrupt takes effect.
    const active = queue.find(r=>r.host && r.params.turnId===turnId)
    if (active) {
      active.params.questions.push(...fields)
      active.view?.add(fields)
      return
    }
    request({method:inputMethod,host:messageNode(turnId,item.id),finished,
      params:{threadId:state.thread.id,turnId,isBlocking:false,questions:fields}})
  }
  function finished(turnId) {
    let waiting=false
    for (const req of queue) {
      if (req.method!==inputMethod || req.params.turnId!==turnId) continue
      req.finished=true
      req.failure=null
      req.expired=true
      req.view?.refresh()
      waiting=true
    }
    return waiting
  }
  function resolved(id) {
    const pos = queue.findIndex(q=>q.id===id)
    if (pos<0) return
    const req = queue[pos]
    if (req.method===inputMethod) {
      req.expired=true
      req.view?.refresh()
    } else if (pos) queue.splice(pos,1)
    else next(req)
  }
  document.addEventListener('languagechange',()=>queue[0]?.view?.refresh())
  return {request,message,finished,resolved,reset:()=>seen.clear()}
}

function showQuestion(req,api,startTurn,next) {
  const {params,secret,pause} = req
  const card = el('section',null,'question-card')
  const heading = el('strong'), hint = el('small'), error = el('output')
  const send = button('',()=>respond(true)), cancel = button('',()=>respond(false))
  const actions = el('div',null,'question-actions')
  const form = el('div'), fields = []
  let sending = false
  card.setAttribute('role','group')
  hint.setAttribute('role','status')
  send.className = 'reply'
  actions.append(cancel,send)
  card.append(heading,hint,form,error,actions)

  function add(questions) {
    for (const q of questions) {
      const box = el('fieldset'), input = el('input')
      if (q.header) box.append(el('legend',q.header))
      box.append(el('p',q.question))
      input.type = q.isSecret?'password':'text'
      input.autocomplete = 'off'
      input.setAttribute('aria-label',q.question)
      const field = {q,input,box,value:''}
      const choices = []
      function select(active) {
        field.value = active ? active.dataset.value : input.value
        for (const b of choices) b.setAttribute('aria-pressed',String(b===active))
        validate()
      }
      for (const opt of q.options || []) {
        const choice = button(opt.label,()=>{
          input.value = ''
          select(choice.getAttribute('aria-pressed')==='true'?null:choice)
        })
        choice.dataset.value = opt.label
        choice.className = 'choice'
        choice.setAttribute('aria-pressed','false')
        if (opt.description) choice.append(el('small',opt.description))
        choices.push(choice)
        box.append(choice)
      }
      input.oninput = ()=>select(null)
      box.append(input)
      form.append(box)
      fields.push(field)
    }
    refresh()
  }
  function validate() {
    const stopping = pause && !req.finished
    send.disabled = sending || stopping || !fields.length || fields.some(f=>!f.value.trim()) ||
      (secret && req.expired)
    cancel.disabled = sending || (stopping && !req.failure)
    for (const f of fields) f.box.disabled = sending
  }
  function refresh() {
    heading.textContent = t('Codex fragt nach')
    card.setAttribute('aria-label',heading.textContent)
    for (const f of fields) f.input.placeholder = t('Eigene Antwort …')
    hint.textContent = t('Codex wartet auf deine Antwort.')
    send.textContent = t('Antwort senden')
    cancel.textContent = t('Aufgabe stoppen')
    if (pause) {
      if (req.finished) cancel.textContent = t('Schließen')
      else hint.textContent = req.failure ? t('Codex kann während deiner Antwort weiterarbeiten.') : t('Wird geladen')
      error.textContent = req.failure || ''
    } else if (req.expired) {
      hint.textContent = secret ? t('Codex hat diese Anfrage bereits geschlossen.') :
        t('Codex hat die Anfrage geschlossen. Du kannst deine Antwort als Entwurf übernehmen.')
      send.textContent = t('Als Entwurf übernehmen')
      cancel.textContent = t('Schließen')
    } else if (params.isBlocking===false) hint.textContent = t('Codex kann während deiner Antwort weiterarbeiten.')
    validate()
  }

  async function respond(ok) {
    if (sending || (ok?send:cancel).disabled) return
    if (req.failure) return req.interrupt()
    sending = true
    validate()
    try {
      const text = ()=>fields.map(({q,value})=>q.question+'\n'+value).join('\n\n')
      if (pause) {
        if (ok) await startTurn({id:params.threadId,text:text(),model:$('model').value,effort:$('effort').value||null})
      } else if (req.expired) {
        if (ok && !secret) {
          const prompt = $('prompt')
          prompt.value = [prompt.value,text()].filter(Boolean).join('\n\n')
          prompt.dispatchEvent(new Event('input'))
        }
      } else if (!ok) {
        await api('stop',{id:params.threadId,turn:params.turnId})
      } else {
        const answers = Object.fromEntries(fields.map(({q,value})=>[q.id,{answers:[value]}]))
        await api('answer',{key:req.id,allow:true,answers})
        if (!secret) {
          card.replaceChildren(...fields.map(({q,value})=>{
            const row = el('p',q.question)
            row.append(el('strong',t('Du')+' · '+value))
            return row
          }))
          card.className='question-summary'
        }
      }
      next(req)
    } catch (e) {
      sending = false
      error.textContent = e.message
      validate()
    }
  }
  add(params.questions)
  const host = req.host || addPart({type:'question'}).node
  host.append(card)
  card.scrollIntoView({block:'nearest'})
  return {refresh,add,close(){
    if (card.classList.contains('question-summary')) return
    if (req.host) card.remove()
    else host.remove()
  }}
}

function showApproval(req,api,next) {
  const dialog = $('approval'), {params,method,id} = req
  const form = dialog.querySelector('div'), error = el('output'), json = el('input')
  const allow = $('allow'), deny = $('deny')
  dialog.querySelector('h3').textContent = t('Codex benötigt deine Entscheidung')
  dialog.querySelector('pre').textContent = method+'\n'+JSON.stringify(params,null,2)
  form.replaceChildren()
  if (params.requestedSchema) {
    json.placeholder = t('Antwort als JSON')
    form.append(json)
  }
  form.append(error)
  async function respond(ok) {
    allow.disabled = deny.disabled = true
    try {
      const content = ok && params.requestedSchema ? JSON.parse(json.value) : null
      await api('answer',{key:id,allow:ok,content})
      next(req)
    } catch (e) {
      error.textContent = e.message
      allow.disabled = deny.disabled = false
    }
  }
  allow.disabled = deny.disabled = false
  allow.textContent = t('Erlauben')
  deny.textContent = t('Ablehnen')
  allow.onclick = ()=>respond(true)
  deny.onclick = ()=>respond(false)
  dialog.oncancel = e=>e.preventDefault()
  dialog.showModal()
  return {close:()=>dialog.close()}
}
