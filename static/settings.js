import {$} from './ui.js'
import {t,locale} from './locale.js'

const dialog = $('settings')
const tabs = dialog.querySelectorAll('[data-panel]')
function panel(id) {
  tabs.forEach(b=>{
    const active = b.dataset.panel===id
    b.setAttribute('aria-pressed', String(active))
    $(b.dataset.panel).hidden = !active
  })
}
tabs.forEach(b=>b.onclick=()=>panel(b.dataset.panel))
$('settingsOpen').onclick = ()=>{
  $('prefLanguage').value = $('language').value
  $('prefSteps').checked = $('steps').getAttribute('aria-checked')==='true'
  $('insertTemplate').disabled = $('prompt').readOnly
  panel('displayPrefs')
  dialog.showModal()
}
$('settingsClose').onclick = ()=>dialog.close()
$('prefLanguage').onchange = ()=>{
  $('language').value = $('prefLanguage').value
  $('language').dispatchEvent(new Event('change'))
}
$('prefSteps').onchange = ()=>$('steps').click()

let last
export function usageReport(data) {
  last=data
  const output = $('context')
  output.hidden = !$('usage').checked
  const used = last?.last?.totalTokens, capacity = last?.modelContextWindow
  if (capacity>0 && Number.isFinite(used)) {
    output.textContent = t('Kontext')+' ≈ '+Math.round(100*used/capacity)+' %'
    output.title = used.toLocaleString(locale())+' / '+capacity.toLocaleString(locale())
  } else {
    output.textContent = t('Noch kein Tokenbericht')
    output.title = ''
  }
}
function apply() {
  document.body.classList.toggle('no-times',!$('timestamps').checked)
  document.body.classList.toggle('no-collapse',!$('collapse').checked)
  usageReport(last)
}
for (const id of ['timestamps','collapse','usage']) {
  const box = $(id), key = 'settings.'+id
  if (localStorage.getItem(key)!==null) box.checked = localStorage.getItem(key)==='true'
  box.onchange = ()=>{ localStorage.setItem(key,String(box.checked)); apply() }
}
apply()

const list = $('templateList'), title = $('templateTitle'), text = $('templateText')
const templates = JSON.parse(localStorage.getItem('chatTemplates') || '[]')
function select() {
  const item = templates[Number(list.value)]
  title.value = item?.title || ''
  text.value = item?.text || ''
  $('deleteTemplate').disabled = !item
  $('templateStatus').textContent = ''
}
function render(index=-1) {
  list.replaceChildren(new Option(t('Neue Vorlage'),'-1'),
    ...templates.map((item,i)=>new Option(item.title,String(i))))
  list.value = String(index)
  select()
}
list.onchange = select
$('saveTemplate').onclick = ()=>{
  if (!title.value.trim()) return title.focus()
  if (!text.value.trim()) return text.focus()
  const i = list.value==='-1'?templates.length:Number(list.value)
  templates[i] = {title:title.value.trim(),text:text.value}
  localStorage.setItem('chatTemplates',JSON.stringify(templates))
  render(i)
  $('templateStatus').textContent=t('Gespeichert')
}
$('deleteTemplate').onclick = ()=>{
  if (!confirm(t('Vorlage löschen?'))) return
  templates.splice(Number(list.value),1)
  localStorage.setItem('chatTemplates',JSON.stringify(templates))
  render()
}
$('insertTemplate').onclick = ()=>{
  if (!text.value.trim()) return text.focus()
  const input = $('prompt')
  if (input.readOnly) return
  input.setRangeText(text.value,input.selectionStart,input.selectionEnd,'end')
  input.dispatchEvent(new Event('input'))
  dialog.close()
  input.focus()
}
render()
document.addEventListener('languagechange',()=>{
  list.options[0].textContent=t('Neue Vorlage')
  usageReport(last)
})