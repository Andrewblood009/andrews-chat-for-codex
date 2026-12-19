export const $ = id => document.getElementById(id)
export function el(tag, text, cls) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (cls) node.className = cls
  return node
}
export function notice(error) {
  $('notice').textContent = error?.message || error || ''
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
  const b = button(label, async () => {
    await navigator.clipboard.writeText(typeof raw === 'function' ? raw() : raw)
    b.textContent = 'Kopiert'
    setTimeout(() => b.textContent = label, 1500)
  })
  return b
}

let limits = {}
export function quota(value = limits) {
  limits = value
  for (const id of ['primary','secondary']) {
    const w = value[id], box = $(id)
    box.querySelector('b').textContent = w ? w.left + ' % frei' : '–'
    box.querySelector('progress').value = w?.left ?? 0
    const reset = box.querySelector('small')
    if (!w?.reset) { reset.removeAttribute('title'); reset.textContent = 'Kein Reset gemeldet'; continue }
    const date = new Date(w.reset), seconds = Math.max(0, Math.ceil((date-Date.now())/1000))
    const days = Math.floor(seconds/86400)
    const time = [Math.floor(seconds/3600)%24, Math.floor(seconds/60)%60, seconds%60]
      .map(x => String(x).padStart(2,'0')).join(':')
    if (reset.dataset.reset !== w.reset || !reset.querySelector('time')) {
      const day = date.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'})
      const clock = date.toLocaleTimeString('de-DE',{hour12:false})
      const stamp = el('time',day+' · '+clock)
      stamp.dateTime = w.reset
      reset.dataset.reset = w.reset
      reset.title = date.toLocaleString('de-DE')
      reset.replaceChildren(el('span','Reset'),stamp,el('span','Noch'),el('span'))
    }
    reset.lastElementChild.textContent = (days ? days+' T. ' : '') + time
  }
}
setInterval(() => quota(), 1000)

const queue = []
export function approval(request, api) {
  queue.push(request)
  if (queue.length === 1) show(api)
}
function show(api) {
  const {params,method,id} = queue[0], dialog = $('approval')
  dialog.querySelector('pre').textContent = method + '\n' + JSON.stringify(params,null,2)
  const form = dialog.querySelector('div')
  form.replaceChildren()
  const fields = (params.questions || []).map(q => {
    const input = el('input')
    input.type = q.isSecret ? 'password' : 'text'
    input.placeholder = q.question
    form.append(input)
    return [q.id,input]
  })
  const json = el('input')
  if (params.requestedSchema) {
    json.placeholder = 'Antwort als JSON'
    form.append(json)
  }
  async function respond(allow) {
    const answers = Object.fromEntries(fields.map(([k,v]) => [k,{answers:[v.value]}]))
    let content = null
    if (allow && params.requestedSchema) {
      try { content = JSON.parse(json.value) }
      catch { json.placeholder = 'Gültiges JSON erforderlich'; json.value = ''; return }
    }
    dialog.close()
    queue.shift()
    if (queue.length) show(api)
    await api('answer',{key:id,allow,answers,content})
  }
  $('allow').onclick = () => respond(true)
  $('deny').onclick = () => respond(false)
  dialog.oncancel = e => { e.preventDefault(); respond(false) }
  dialog.showModal()
}
