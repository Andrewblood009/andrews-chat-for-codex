import {usageReport} from './settings.js'
import {lang,t} from './locale.js'
import {updates} from './refresh.js'
import {$,notice,approval,resolved} from './ui.js'
import {history,stream} from './chat.js'
import {dictation} from './voice.js'
import {sidebar} from './sidebar.js'

const tab = crypto.randomUUID()
const ws = new WebSocket('ws://'+location.host+'/ws?tab='+tab)
window.addEventListener('pagehide',()=>{
  navigator.sendBeacon('/leave?tab='+tab)
  ws.close(1000)
},{once:true})
const pending = new Map()
const state = {thread:null,run:null,lock:false}
let seq = 0, models = [], branch = null, completed = null
const input = $('prompt')
function api(action,params={}) {
  return new Promise((resolve,reject)=>{
    const id = ++seq
    if (ws.readyState!==WebSocket.OPEN) throw Error(t('Verbindung getrennt'))
    ws.send(JSON.stringify({id,action,params}))
    pending.set(id,{resolve,reject})
  })
}
dictation(state,controls)
const side = sidebar(api,state,open,fresh)
const refresh = updates(api,side,loadModels)
function efforts(preferred) {
  const m = models.find(m=>m.model===$('model').value)
  if (!m) return
  const choices = m.supportedReasoningEfforts.map(e=>e.reasoningEffort)
  $('effort').replaceChildren(...choices.map(e=>new Option(e,e)))
  $('effort').value = choices.includes(preferred)?preferred:m.defaultReasoningEffort
}
$('model').onchange = () => efforts()
function controls() {
  const busy = !!state.run || state.lock || state.voice
  $('mic').disabled = state.lock
  $('cancel').disabled = !!state.voice
  $('send').disabled = state.lock || state.voice || !$('model').value || !input.value.trim()
  $('new').disabled = busy
  $('send').hidden = !!state.run && !input.value.trim()
  $('send').title = state.run ? t('Während der Arbeit antworten (Enter)') : t('Senden (Enter)')
  $('stop').hidden = !state.run
  $('busy').hidden = !state.run && !state.lock
  $('busy').textContent = state.run ? t('Codex arbeitet') : t('Wird geladen')
  $('cwd').readOnly = !!state.thread || busy
  $('branch').hidden = !branch
  input.readOnly = state.lock || !!state.voice
  input.style.height = 'auto'
  input.style.height = input.scrollHeight+'px'
}
function edit(turn,text) {
  if (state.run || state.lock || state.voice) return
  const turns = state.thread.turns
  const index = turns.findIndex(t=>t.id===turn)
  if (index < 0) return notice(t('Bitte den Chat neu öffnen.'))
  branch = {last:turns[index-1]?.id}
  input.value = text
  input.focus()
  controls()
}
$('cancel').onclick = ()=>{ branch=null; input.value=''; controls() }
function display(thread, keep=false) {
  state.thread = thread
  usageReport(null)
  const turns = thread?.turns || []
  state.run = turns.find(t=>t.status==='inProgress')?.id
  if (thread) {
    $('cwd').value = thread.cwd
    if (!keep && models.some(m=>m.model===thread.model)) {
      $('model').value = thread.model
      efforts(thread.reasoningEffort)
    }
  }
  $('title').dataset.fresh = thread?'':'1'
  $('title').textContent = thread?.name || thread?.preview || t('Neuer Chat')
  branch = null
  if (!keep) input.value = ''
  history(turns,edit)
  controls()
  side.render()
  if (innerWidth<=930) document.body.classList.add('closed')
}
function fresh() {
  if (state.run || state.lock || state.voice) return
  display(null)
  $('cwd').focus()
}
async function open(action,params) {
  if (state.run || state.lock || state.voice) return
  state.lock = true
  controls()
  notice()
  try { display(await api(action,params)) }
  finally { state.lock=false; controls() }
}
async function send() {
  if ($('send').disabled) return
  const text = input.value, cwd = $('cwd').value.trim(), model = $('model').value
  const effort = $('effort').value || null
  state.lock=true
  completed=null
  controls()
  notice()
  try {
    if (state.run) {
      await api('steer',{id:state.thread.id,turn:state.run,text})
      input.value=''
      return
    }
    if (branch?.last) display(await api('fork',{id:state.thread.id,last:branch.last}),true)
    else if (!state.thread || branch) display(await api('new',{cwd,model}),true)
    localStorage.cwd = cwd
    const turn = await api('send',{text,model,effort,id:state.thread.id})
    if (completed !== turn) state.run = turn
    input.value=''
    if (!state.thread.name && !state.thread.preview) $('title').textContent = text
  } finally { state.lock=false; controls(); input.focus() }
}
$('new').onclick = fresh
$('send').onclick = send
$('stop').onclick = () => api('stop',{id:state.thread.id,turn:state.run})
input.oninput = controls
input.onkeydown = e=>{
  if (e.key==='Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send() }
}
document.querySelectorAll('.suggest button').forEach((btn,i)=>btn.onclick=()=>{
  if (state.voice) return
  input.value = [t('Erkläre mir Aufbau und Einstiegspunkte dieses Projekts.'),
    t('Prüfe den Code auf Fehler und nenne konkrete Fundstellen.'),
    t('Erstelle einen Testplan für dieses Projekt.')][i]
  controls()
  input.focus()
})
async function ready(cwd) {
  $('status').textContent=t('●  Codex verbunden')
  $('cwd').value = localStorage.cwd || cwd
  side.reload()
  refresh.read()
  await loadModels(); input.focus()
}
let modelVersion = 0
async function loadModels() {
  const version = ++modelVersion
  const result = await api('models')
  if (version !== modelVersion) return
  if (!result.length) throw Error(t('Codex hat keine sichtbaren Modelle gemeldet.'))
  const previous = $('model').value, effort = $('effort').value
  models = result
  $('model').replaceChildren(...models.map(m=>{
    const option = new Option(m.displayName,m.model)
    option.title = m.model + (m.isDefault ? (lang()==='en'?' · Default':' · Standard') : '')
    return option
  }))
  $('model').title = models.length+(lang()==='en'?' models from Codex':' Modelle aus Codex')+' · model/list'
  const keep = models.some(m=>m.model===previous)
  $('model').value = keep ? previous : (models.find(m=>m.isDefault)||models[0]).model
  efforts(keep ? effort : undefined)
  controls()
}
ws.onmessage = ({data:raw})=>{
  const {event,data,id,error,result} = JSON.parse(raw)
  if (id) {
    const task = pending.get(id); pending.delete(id)
    return error ? task.reject(Error(error)) : task.resolve(result)
  }
  if (event==='ready') return ready(data)
  if (event==='fatal') return notice(data)
  if (event==='quota') return refresh.push(data)
  if (event==='resolved') return resolved(data,api)
  if (event==='request') return approval(data,api)
  if (!state.thread || data.threadId!==state.thread.id) return
  if (event==='thread/name/updated' && data.threadName) $('title').textContent = data.threadName
  if (event==='turn/started') {
    state.run = data.turn.id
    if (!state.thread.turns.some(t=>t.id===state.run)) state.thread.turns.push(data.turn)
    controls()
  }
  if (event==='thread/tokenUsage/updated') return usageReport(data.tokenUsage)
  stream(event,data)
  if (event==='turn/completed') {
    if (data.turn.status==='interrupted') notice(t('Antwort abgebrochen.'))
    completed = data.turn.id
    state.run=null; controls()
    refresh.read()
    side.reload()
  }
}
ws.onclose = ()=>{
  $('busy').hidden=true; $('status').textContent = t('Getrennt · Seite neu laden')
  for (const task of pending.values()) task.reject(Error(t('Verbindung getrennt')))
  pending.clear()
  state.run=null; state.lock=false; models=[]; $('model').replaceChildren()
  controls()
}
