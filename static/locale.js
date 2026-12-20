import en from './i18n/en.js'
import es from './i18n/es.js'
import pt from './i18n/pt.js'
import fr from './i18n/fr.js'
import id from './i18n/id.js'
import ru from './i18n/ru.js'
import hi from './i18n/hi.js'
import zh from './i18n/zh.js'
import ja from './i18n/ja.js'

const catalogs = {de:{},en,es,fr,pt,zh,ja,hi,id,ru}
const names = {de:'Deutsch',en:'English',es:'Español',fr:'Français',pt:'Português (Brasil)',
  zh:'简体中文',ja:'日本語',hi:'हिन्दी',id:'Bahasa Indonesia',ru:'Русский'}
const regions = {de:'de-DE',en:'en-GB',pt:'pt-BR',zh:'zh-CN'}
const picker = document.getElementById('language')
picker.replaceChildren(...Object.entries(names).map(([code,name])=>new Option(name,code)))
const saved = localStorage.getItem('language')
picker.value = Object.hasOwn(names,saved) ? saved : 'de'
export const lang = ()=>picker.value
export const locale = ()=>regions[lang()] || lang()
export const t = key => Object.hasOwn(catalogs[lang()],key) ? catalogs[lang()][key] : key

let previous = 'de'
const keys = new WeakMap()
function translated(node,attr,value) {
  if (!keys.has(node)) keys.set(node,new Map())
  const cache=keys.get(node), old=cache.get(attr)
  const key=old?.value===value ? old.key : reverse.get(value) ?? value
  const result=t(key)
  cache.set(attr,{key,value:result})
  return result
}
let reverse
function translate(node) {
  for (const attr of ['aria-label','placeholder','title']) {
    const value = node.getAttribute(attr)
    if (value) node.setAttribute(attr,translated(node,attr,value))
  }
  for (const child of node.childNodes) {
    if (child.nodeType!==3) continue
    const text = child.data.trim()
    if (text) child.data = child.data.replace(text,translated(child,'text',text))
  }
}
function apply() {
  reverse=new Map(Object.entries(catalogs[previous]).map(([k,v])=>[v,k]))
  previous=lang()
  document.documentElement.lang = lang()
  document.querySelectorAll('body *:not(#messages *,#threads *,option,#title,#notice,#approval *,#workBody *,#consoleBody *,#workPath,#uploads *,#suggestions *,#queueList *,script)').forEach(translate)
  document.querySelectorAll('#mode option,#filter option:first-child,#threads .row button + button,#threads>small,article .line b,article .line button,.copy-answer,.fold,.thought-label').forEach(translate)
  if (document.getElementById('title').dataset.fresh) translate(document.getElementById('title'))
  for (const summary of document.querySelectorAll('article summary:not(.command-preview)')) {
    const [label,...rest] = summary.textContent.split(' · ')
    const next=translated(summary,'label',label)
    if (next!==label) summary.textContent = [next,...rest].join(' · ')
  }
  document.querySelectorAll('time.message-time').forEach(formatTime)
  document.dispatchEvent(new Event('languagechange'))
}
document.getElementById('title').dataset.fresh='1'
picker.onchange = ()=>{ localStorage.setItem('language',lang()); apply() }
export function modelLabels(models) {
  const select=document.getElementById('model')
  models.forEach((m,i)=>{
    select.options[i].title=m.model+(m.isDefault?' · '+t('Standard'):'')
  })
  select.title=models.length+' '+t('Modelle aus Codex')+' · model/list'
}
function formatTime(node) {
  const d = new Date(node.dateTime)
  const date = d.toLocaleDateString(locale(),{day:'2-digit',month:'2-digit',year:'numeric'})
  const prefix = node.dataset.kind
  node.textContent = (prefix.startsWith('Auftrag')?'≈ ':'')+date+' · '+d.toLocaleTimeString(locale(),{hour12:false})
  node.title = t(prefix)+' · '+d.toLocaleString(locale(),{timeZoneName:'short'})
}
export function stamp(ms,kind) {
  if (!ms) return document.createTextNode('')
  const node = document.createElement('time')
  node.className = 'message-time'
  node.dateTime = new Date(ms).toISOString()
  node.dataset.kind = kind
  formatTime(node)
  return node
}
apply()
