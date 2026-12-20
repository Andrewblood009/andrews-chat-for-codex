import {t} from './locale.js'
import {$,el,button} from './ui.js'

export function sidebar(api, state, open, fresh) {
  let rows = [], version = 0
  const bus=new BroadcastChannel('andrewschat-activity')
  const badges=new Map()
  const badge=r=>badges.get(r.id) ?? (r.status?.type==='active'?'running':'')
  function mark(id,running,broadcast=true){
    badges.set(id,running?'running':(document.hidden || state.thread?.id!==id?'unread':''))
    if(broadcast)bus.postMessage({id,running})
    render()
  }
  bus.onmessage=({data})=>{mark(data.id,data.running,false);if(!rows.some(r=>r.id===data.id))reload()}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()})
  const collapsed = new Set()
  const pins = new Set(JSON.parse(localStorage.getItem('pinnedChats') || '[]'))
  async function reload() {
    const id = ++version
    const arrow = $('reload')
    arrow.disabled = true
    arrow.setAttribute('aria-busy','true')
    const visible = new Promise(done=>setTimeout(done,650))
    try {
      await loadRows(id)
    } finally {
      await visible
      if (id === version) {
        arrow.disabled = false
        arrow.setAttribute('aria-busy','false')
      }
    }
  }
  async function loadRows(id) {
    const result = await api('list',{archived:$('archive').checked})
    if (version !== id) return
    rows = result
    const paths = [...new Set(rows.map(r=>r.cwd))].sort()
    const filter = $('filter'), previous = filter.value
    filter.replaceChildren(new Option(t('Alle Projekte'),''),...paths.map(p=>new Option(p,p)))
    if (paths.includes(previous)) filter.value = previous
    $('folders').replaceChildren(...paths.map(p=>new Option(p,p)))
    render()
  }
  function render() {
    const nav = $('threads'), groups = new Map(), query = $('search').value.toLowerCase()
    if(!document.hidden && badges.get(state.thread?.id)==='unread')badges.delete(state.thread.id)
    nav.replaceChildren()
    for (const r of [...rows].sort((a,b)=>Number(pins.has(b.id))-Number(pins.has(a.id)))) {
      if ($('filter').value && $('filter').value !== r.cwd) continue
      const title = r.name || r.preview || t('Neuer Chat')
      if (!(title+' '+r.preview+' '+r.cwd).toLowerCase().includes(query)) continue
      if (!groups.has(r.cwd)) {
        const group = el('details')
        group.open = !collapsed.has(r.cwd) || !!query
        const summary = el('summary',r.cwd.split(/[\\/]/).pop() || r.cwd)
        summary.title = r.cwd
        group.append(summary)
        group.ontoggle = () => group.open ? collapsed.delete(r.cwd) : collapsed.add(r.cwd)
        groups.set(r.cwd,group)
        nav.append(group)
      }
      const row = el('div',null,'row'+(state.thread?.id===r.id?' selected':''))
      if(badge(r))row.classList.add(badge(r))
      row.classList.toggle('pinned',pins.has(r.id))
      const chat = button(title,()=> $('archive').checked ? menu(r) : open('resume',{id:r.id}))
      chat.title = title+' · '+r.cwd
      const more = button('•••',()=>menu(r))
      more.title = t('Chat bearbeiten')
      row.append(chat,more)
      groups.get(r.cwd).append(row)
    }
    if (!groups.size) nav.append(el('small',t('Keine Chats gefunden')))
  }
  function menu(r) {
    if (state.question || state.run || state.lock || state.voice) return
    const archived = $('archive').checked, id = r.id
    $('name').value = r.name || r.preview || ''
    $('pin').hidden = archived
    $('pin').textContent = t(pins.has(id)?'Lösen':'Anheften')
    $('pin').onclick = ()=>{
      if (pins.has(id)) pins.delete(id)
      else pins.add(id)
      localStorage.setItem('pinnedChats',JSON.stringify([...pins]))
      $('actions').close()
      render()
    }
    $('move').textContent = archived ? t('Wiederherstellen') : t('Archivieren')
    $('fork').hidden = $('rename').hidden = $('name').disabled = archived
    $('dismiss').onclick = () => $('actions').close()
    $('fork').onclick = async () => {
      $('actions').close()
      await open('fork',{id})
      await reload()
    }
    $('rename').onclick = async () => {
      const name = $('name').value.trim()
      if (!name) return
      $('actions').close()
      await api('rename',{id,name})
      if (id === state.thread?.id) $('title').textContent = name
      await reload()
    }
    $('move').onclick = async () => {
      $('actions').close()
      await api(archived?'restore':'archive',{id})
      if (id === state.thread?.id) fresh()
      await reload()
    }
    $('actions').showModal()
  }
  $('archive').onchange = $('reload').onclick = reload
  $('filter').onchange = $('search').oninput = render
  $('toggle').onclick = () => document.body.classList.toggle('closed')
  if (innerWidth<=930) {
    document.body.classList.add('closed')
    document.querySelector('main').addEventListener('click',e=>{
      if (e.target!==$('toggle')) document.body.classList.add('closed')
    })
  }
  return {reload,render,mark,badge,rows:()=> $('archive').checked?[]:rows}
}
