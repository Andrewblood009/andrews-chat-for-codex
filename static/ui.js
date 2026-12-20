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
    box.querySelector('b').textContent = w ? w.left + (lang()==='de'?' ':'') + t('% frei') : '–'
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
      reset.replaceChildren(el('span',t('Reset')),stamp,el('span',t('Noch')),el('span'))
    }
    reset.lastElementChild.textContent = (days ? days+' '+t('T.')+' ' : '') + time
  }
}
setInterval(() => quota(), 1000)
document.addEventListener('languagechange',()=>quota())
