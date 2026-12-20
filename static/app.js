import {client} from './client.js'
import {composer} from './composer.js'
import {workspace} from './workspace.js'
import {activity} from './answers.js'
import {usageReport} from './settings.js'
import {t,modelLabels} from './locale.js'
import {updates} from './refresh.js'
import {$,notice} from './ui.js'
import {questions} from './questions.js'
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
let models = [], branch = null, completed = null
const input = $('prompt')
const api=client(ws,pending)
dictation(state,controls)
const side = sidebar(api,state,open,fresh)
const compose=composer(state,controls,send,api)
const ask=questions(api,state,controls,startTurn)
const work=workspace(api,state,side,compose)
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
  const busy = !!state.run || state.lock || state.voice || state.question
  $('mic').disabled = state.lock
  $('cancel').disabled = !!state.voice
  $('send').disabled = state.question || state.lock || state.voice || !$('model').value || compose.reading() || (!input.value.trim() && !compose.images.length)
  $('new').disabled = busy
  $('send').hidden = !!state.run && !input.value.trim() && !compose.images.length
  $('send').title = state.run && $('queue').checked ? t('Nach Abschluss senden') : state.run ? t('Während der Arbeit antworten (Enter)') : t('Senden (Enter)')
  $('stop').hidden = !state.run || state.question
  $('busy').hidden = state.question || (!state.run && !state.lock)
  activity(state.run)
  $('cwd').readOnly = !!state.thread || busy
  $('branch').hidden = !branch
  input.readOnly = state.lock || !!state.voice
  input.style.height = 'auto'
  input.style.height = input.scrollHeight+'px'
}
function edit(turn,text) {
  if (state.question || state.run || state.lock || state.voice || compose.blocked()) return
  const turns = state.thread.turns
  const index = turns.findIndex(t=>t.id===turn)
  if (index < 0) return notice(t('Bitte den Chat neu öffnen.'))
  state.editing=true
  branch = {last:turns[index-1]?.id}
  input.value = text
  input.focus()
  controls()
}
$('cancel').onclick = ()=>{ branch=null; state.editing=false; compose.load(); controls() }
function display(thread, keep=false) {
  ask.reset()
  if (keep && !state.editing) localStorage.removeItem(compose.key())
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
  state.editing=false
  if (!keep) compose.load()
  history(turns,edit)
  controls()
  side.render()
  if (innerWidth<=930) document.body.classList.add('closed')
}
function fresh() {
  if (state.question || state.run || state.lock || state.voice || compose.blocked()) return
  display(null)
  $('cwd').focus()
}
async function open(action,params) {
  if (state.question || state.run || state.lock || state.voice || compose.blocked()) return
  state.lock = true
  controls()
  notice()
  try { display(await api(action,params)) }
  finally { state.lock=false; controls() }
}
async function startTurn(params) {
  completed=null
  const turn = await api('send',params)
  if (completed !== turn) state.run = turn
}
async function send(other=false,next=null) {
  if (!next && ($('send').disabled || compose.enqueue(input.value,other))) return
  const {text,images,model,effort}=next||{text:input.value,images:compose.images,model:$('model').value,effort:$('effort').value||null}
  const cwd=$('cwd').value.trim(), media=images.length?{images}:{}
  state.lock=true
  controls()
  notice()
  try {
    if (state.run) {
      await api('steer',{id:state.thread.id,turn:state.run,text,...media})
      compose.sent()
      return
    }
    if (branch?.last) display(await api('fork',{id:state.thread.id,last:branch.last}),true)
    else if (!state.thread || branch) display(await api('new',{cwd,model,...($('readOnly').checked?{readOnly:true}:{})}),true)
    localStorage.cwd = cwd
    await startTurn({text,model,effort,id:state.thread.id,...media})
    if (!next) compose.sent()
    if (!state.thread.name && !state.thread.preview) $('title').textContent = text
  } finally { state.lock=false; controls(); input.focus() }
}
$('new').onclick = fresh
$('send').onclick = ()=>send()
$('stop').onclick = () => api('stop',{id:state.thread.id,turn:state.run})
input.oninput = controls
input.onkeydown = e=>{
  if (e.key==='Enter' && (!e.shiftKey || e.ctrlKey) && !e.isComposing) { e.preventDefault(); send(e.ctrlKey&&e.shiftKey) }
}
document.querySelectorAll('.suggest button').forEach((btn,i)=>btn.onclick=()=>{
  if (state.voice) return
  input.value = [t('Erkläre mir Aufbau und Einstiegspunkte dieses Projekts.'),
    t('Prüfe den Code auf Fehler und nenne konkrete Fundstellen.'),
    t('Erstelle einen Testplan für dieses Projekt.')][i]
  compose.save();controls();input.focus()
})
async function ready(cwd) {
  $('status').textContent=t('●  Codex verbunden')
  $('cwd').value = localStorage.cwd || cwd
  compose.load();side.reload(); refresh.read()
  await loadModels(); input.focus(); work.start(open)
}
document.addEventListener('languagechange',()=>modelLabels(models))
let modelVersion = 0
async function loadModels() {
  const version = ++modelVersion
  const result = await api('models')
  if (version !== modelVersion) return
  if (!result.length) throw Error(t('Codex hat keine sichtbaren Modelle gemeldet.'))
  const previous = $('model').value, effort = $('effort').value
  models = result
  $('model').replaceChildren(...models.map(m=>new Option(m.displayName,m.model)))
  modelLabels(models)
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
  if (event==='resolved') return ask.resolved(data)
  if (event==='request') return ask.request(data)
  if (work.event(event,data)) return
  if (!state.thread || data.threadId!==state.thread.id) return
  if (event==='thread/name/updated' && data.threadName) $('title').textContent = data.threadName
  if (event==='turn/started') {
    state.run = data.turn.id
    if (!state.thread.turns.some(t=>t.id===state.run)) state.thread.turns.push(data.turn)
    controls()
  }
  if (event==='thread/tokenUsage/updated') return usageReport(data.tokenUsage)
  stream(event,data)
  if ((event==='item/started' || event==='item/completed') && data.item?.type==='agentMessage') {
    ask.message(data.turnId,data.item)
  }
  if (event==='turn/completed') {
    for (const item of data.turn.items || []) {
      if (item.type==='agentMessage') ask.message(data.turn.id,item,true)
    }
    const paused=ask.finished(data.turn.id)
    if (!paused && data.turn.status==='interrupted') notice(t('Antwort abgebrochen.'))
    completed = data.turn.id
    if (state.run && state.run!==completed) return
    state.run=null; controls()
    compose.finish(paused?null:data.turn.status);refresh.read();side.reload()
  }
}
ws.onclose = ()=>{
  $('status').textContent = t('Getrennt · Seite neu laden')
  for (const task of pending.values()) task.reject(Error(t('Verbindung getrennt')))
  pending.clear()
  state.run=null; state.lock=false; models=[]; $('model').replaceChildren()
  controls()
}
