import {preview as imagePreview} from './composer.js'
import {t,stamp} from './locale.js'
import {progress,thinking,addPart,clearAnswers,updatePart,userBody} from './answers.js'
import {$,el,copy,button} from './ui.js'

const md = window.markdownit({html:false,breaks:true}).disable('image')
const json = value => JSON.stringify(value,null,2)
function code(raw, lang = '') {
  const box = el('figure'), top = el('figcaption',null,'line'), pre = el('pre')
  top.append(el('span',lang || 'Text'),copy(raw))
  const node = el('code',raw)
  if (hljs.getLanguage(lang)) node.innerHTML = hljs.highlight(raw,{language:lang}).value
  else if (!lang && raw.length < 15000) node.innerHTML = hljs.highlightAuto(raw).value
  pre.append(node)
  box.append(top,pre)
  return box
}
function markdown(raw) {
  const body = el('div',null,'markdown')
  body.innerHTML = md.render(raw)
  body.querySelectorAll('pre > code').forEach(node => {
    node.parentNode.replaceWith(code(node.textContent,node.className.replace(/^language-/,'')))
  })
  body.querySelectorAll('a').forEach(a => {
    if (!/^https?:\/\//i.test(a.getAttribute('href'))) a.removeAttribute('href')
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
  })
  return body
}

const types = {reasoning:t('Denkschritte'),commandExecution:'Terminal',fileChange:t('Dateiänderungen'),
  plan:'Plan',agentMessage:'Agent (Codex)',userMessage:t('Du'),diff:t('Änderungen im Turn'),webSearch:t('Websuche'),
  mcpToolCall:'MCP',dynamicToolCall:t('Werkzeug'),error:t('Fehler'),turnPlan:t('Arbeitsschritte')}
const rows = new Map(), dirty = new Map()
export function messageNode(turn,id) {
  return rows.get(turn+'/'+id)?.node
}
let frame
function schedule(turn,item) {
  const key = turn+'/'+item.id
  if (!rows.has(key)) rows.set(key,addPart(item))
  dirty.set(key,{turn,item})
  if (frame) return
  frame = requestAnimationFrame(()=>{
    frame = null
    const scroll = $('scroll'), follow = scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight < 90
    for (const {turn,item} of dirty.values()) draw(turn,item)
    dirty.clear()
    if (follow) scroll.scrollTop = scroll.scrollHeight
  })
}
let edit
export function history(turns, onEdit) {
  dirty.clear()
  rows.clear()
  clearAnswers()
  $('welcome').hidden = !!turns.length
  edit = onEdit
  for (const turn of turns) {
    for (const item of turn.items) {
      const sent = item.startedAtMs ?? item.completedAtMs
      const end = item.type==='agentMessage' && item.phase!=='commentary' && turn.completedAt
      const fallback = end || turn.startedAt
      draw(turn.id,item,{ms:sent ?? (fallback ? fallback*1000 : null),
        kind:sent?'Gesendet':end?'Auftragsende':'Auftragsbeginn'})
    }
    if (turn.error) failure(turn.id,turn.error)
  }
  $('scroll').scrollTop = $('scroll').scrollHeight
}
function describe(i) {
  switch (i.type) {
    case 'userMessage': return i.content.map(c => c.type==='image'?'▧':c.text ?? c.path ?? json(c)).join('\n')
    case 'agentMessage': return i.text || questionText(i)
    case 'plan': case 'error': return i.text || ''
    case 'reasoning': return (i.summary||[]).filter(s=>s?.trim()).join('\n\n')
    case 'commandExecution': return [i.command,i.aggregatedOutput,'Exit-Code: '+(i.exitCode ?? '…')].join('\n')
    case 'fileChange': return (i.changes||[]).map(c=>c.path+'\n'+c.diff).join('\n')+'\n'+(i.output||'')
    case 'diff': return i.diff
    default: return json(i)
  }
}
function questionText(item) {
  return (item.questions || []).map(q=>[q.title,...(q.options || []).map(o=>'- '+o)].join('\n')).join('\n\n')
}
function draw(turn,i, timestamp) {
  $('welcome').hidden = true
  const key = turn+'/'+i.id, user = i.type === 'userMessage'
  let record = rows.get(key)
  if (!record) {
    record = addPart(i)
    rows.set(key,record)
  }
  const {node} = record
  const raw = describe(i), bar = el('div',null,'line'), title = types[i.type] || i.type
  updatePart(record,i,raw,title)
  if (i.type==='reasoning' && thinking(node,i,raw)) return
  bar.append(el('b',t(title)))
  if (user || i.type==='agentMessage') {
    record.when = timestamp ?? record.when ?? {ms:Date.now(),kind:'Empfangen'}
    bar.append(stamp(record.when.ms,record.when.kind))
  }
  if (user) bar.append(button(t('Bearbeiten'),()=>edit(turn,i.content.filter(c=>c.type==='text').map(c=>c.text).join('\n'))))
  if (i.type === 'agentMessage') {
    // Keep an active form (and its focus) across started/completed updates.
    const body = markdown(raw)
    if (i.questions?.length && raw.trim()===questionText(i)) body.classList.add('question-text')
    if (node.firstChild) {
      node.firstChild.replaceWith(bar)
      node.querySelector('.markdown').replaceWith(body)
    } else node.append(bar,body)
    return
  }
  bar.append(copy(raw))
  if (user) return userBody(node,bar,imagePreview(markdown(raw),i.content))
  if (i.type==='error') {
    node.replaceChildren(bar,markdown(raw))
    return
  }
  const block = el('details')
  block.open = node.firstChild?.open ?? false
  let label = t(title)+' · '+(i.status || i.tool || raw.slice(0,80) || '…')
  const preview = el('summary',label)
  if (i.type === 'commandExecution') {
    const command = (i.command || '').trimStart()
    const first = command.split(/\r?\n/,1)[0]
    const line = el('span','$ '+first+(first!==command?' …':''),'command-line')
    preview.className = 'command-preview'
    preview.replaceChildren(line,el('span','Exit '+(i.exitCode ?? '…'),'exit-code'))
  }
  block.append(preview,bar)
  if (i.type === 'commandExecution') {
    block.append(el('small',i.cwd),code(i.command,'powershell'),code(i.aggregatedOutput||'','plaintext'))
  } else if (i.type === 'fileChange') {
    for (const c of i.changes||[]) block.append(el('p',c.path+' · '+c.kind?.type),code(c.diff,'diff'))
    if (i.output) block.append(code(i.output,'plaintext'))
  } else if (['reasoning','plan'].includes(i.type)) block.append(markdown(raw))
  else block.append(code(raw,i.type==='diff'?'diff':'json'))
  node.replaceChildren(block)
}
function failure(turn,e) { draw(turn,{type:'error',id:'error',text:e.message || json(e)}) }

function updateMessage(turn, item, timestamp) {
  const key = turn+'/'+item.id
  const old = dirty.get(key)?.item || rows.get(key)?.item
  dirty.delete(key)
  const text = item.text || old?.text || ''
  draw(turn,{...old,...item,text},timestamp)
}

export function stream(event,p) {
  progress(event,p)
  const scroll = $('scroll'), follow = scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight < 90
  const turn = p.turnId || p.turn?.id
  const timestamp = p.startedAtMs ? {ms:p.startedAtMs,kind:'Gesendet'} : undefined
  if (event === 'error' || p.turn?.error) failure(turn,p.error || p.turn.error)
  if (event === 'turn/diff/updated') draw(turn,{type:'diff',id:'diff',diff:p.diff})
  if (event === 'turn/plan/updated') draw(turn,{...p,type:'turnPlan',id:'plan'})
  if (event === 'turn/completed') {
    for (const [key,record] of rows) {
      if (!key.startsWith(turn+'/') || !record.item.thinking) continue
      record.item.thinking = false
      dirty.delete(key)
      draw(turn,record.item)
    }
    for (const item of p.turn.items || []) {
      if (item.type === 'agentMessage') updateMessage(turn,item)
      if (item.type === 'reasoning' && (!rows.has(turn+'/'+item.id) || item.summary?.some(s=>s?.trim()))) {
        dirty.delete(turn+'/'+item.id)
        draw(turn,item)
      }
    }
  }
  if (p.item?.type === 'agentMessage') {
    updateMessage(turn,p.item,timestamp)
  } else if (p.item) {
    const key = turn+'/'+p.item.id
    const old = dirty.get(key)?.item || rows.get(key)?.item
    dirty.delete(key)
    const item = {...old,...p.item}
    if (item.type==='reasoning') item.thinking = event==='item/started'
    if (old?.summary?.length && !item.summary?.some(s=>s?.trim())) item.summary = old.summary
    if (old?.content?.length && !item.content?.length) item.content = old.content
    if (old?.aggregatedOutput && !item.aggregatedOutput) item.aggregatedOutput = old.aggregatedOutput
    draw(turn,item,timestamp)
  } else if (event.startsWith('item/') && p.itemId) {
    const type = event.split('/')[1]
    const item = dirty.get(turn+'/'+p.itemId)?.item || rows.get(turn+'/'+p.itemId)?.item || {type,id:p.itemId}
    if (p.changes) item.changes = p.changes
    else if (type==='reasoning') {
      item.thinking ??= true
      if (!event.includes('summary')) { schedule(turn,item); return }
      const list = item.summary ||= [], index = p.summaryIndex ?? 0
      list[index] = (list[index]||'')+(p.delta||'')
    } else if (p.delta != null) {
      const k = type==='commandExecution'?'aggregatedOutput':type==='fileChange'?'output':'text'
      item[k] = (item[k]||'')+p.delta
    } else if (p.stdin != null) item.aggregatedOutput = (item.aggregatedOutput||'')+p.stdin
    else (item.events ||= []).push(p)
    schedule(turn,item)
  }
  if (follow) scroll.scrollTop = scroll.scrollHeight
}
