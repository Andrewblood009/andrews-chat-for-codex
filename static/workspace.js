import {$,el,button,copy,notice} from './ui.js'
import {t} from './locale.js'
import {line,field,files,git,github,terminals} from './tools.js'

export function workspace(api,state,side,compose){
  const dialog=$('workspace'), error=$('toolsError'), input=$('prompt')
  const cwd=()=>$('cwd').value.trim()
  const run=async(op,arg='',extra={})=>{
    error.textContent=''
    try{return await api('workspace',{op,cwd:cwd(),arg,...extra})}
    catch(e){error.textContent=e.message;throw e}
  }
  const output=terminals(run)
  const projects=JSON.parse(localStorage.projects||'[]')
  const insert=text=>{
    if(input.readOnly)return
    dialog.close()
    input.setRangeText(text+' ',input.selectionStart,input.selectionEnd,'end')
    input.dispatchEvent(new Event('input'));input.focus()
  }
  function home(body){
    const group=field(t('Gruppe'))
    group.value=projects.find(x=>x.path===cwd())?.group||''
    const save=()=>{
      localStorage.projects=JSON.stringify(projects)
      body.replaceChildren();home(body)
    }
    const add=button('★ '+t('Speichern'),()=>{
      if(!cwd())return
      const project=projects.find(x=>x.path===cwd())
      if(project)project.group=group.value
      else projects.push({path:cwd(),group:group.value})
      save()
    })
    body.append(line(button('Explorer',()=>run('explorer')),button('+ '+t('Neuer Tab'),()=>launch(cwd())),group,add))
    for(const p of [...projects].sort((a,b)=>a.group.localeCompare(b.group))){
      body.append(line(el('small',p.group),button(p.path,()=>launch(p.path)),button('×',()=>{
        projects.splice(projects.indexOf(p),1);save()
      })))
    }
    body.append(el('h3',t('Verlauf')))
    for(const r of side.rows().slice(0,12)){
      body.append(line(button((side.badge(r)?'● ':'')+(r.name||r.preview||r.id).slice(0,85),()=>launch(r.cwd,r.id)),
        el('small',r.cwd),copy(r.id)))
    }
  }
  const debug=[]
  function diagnostics(body){
    const log=el('pre',debug.join('\n'))
    body.append(line(copy(log.textContent),button(t('Löschen'),()=>{debug.length=0;log.textContent=''})),log)
  }
  function launch(path,id=''){
    const url=new URL('/',location.href)
    const token='launch.'+crypto.randomUUID()
    localStorage[token]=JSON.stringify({path,id})
    setTimeout(()=>localStorage.removeItem(token),30000)
    url.hash=token
    window.open(url,'_blank','noopener')
  }
  const panels={Projekte:home,Dateien:files,Git:git,GitHub:github,Terminal:null,Debug:diagnostics}
  let active='Projekte'
  function show(name){
    active=name
    const body=el('div')
    $('workBody').replaceChildren(body)
    $('workBody').hidden=name==='Terminal'
    $('consoleBody').hidden=name!=='Terminal'
    error.textContent=''
    $('workTabs').replaceChildren(...Object.keys(panels).map(k=>{
      const b=button(t(k),()=>show(k))
      b.setAttribute('aria-pressed',String(k===name))
      return b
    }))
    panels[name]?.(body,run,insert)
  }
  $('workspaceOpen').onclick=()=>{
    $('workPath').textContent=cwd()
    dialog.showModal();show(active)
  }
  $('closeWork').onclick=()=>dialog.close()
  const split=$('split'),aside=document.querySelector('aside')
  function width(x){
    const w=Math.min(480,Math.max(210,x))
    aside.style.width=w+'px'
    localStorage.sidebarWidth=w
  }
  if(localStorage.sidebarWidth)width(+localStorage.sidebarWidth)
  split.onpointerdown=e=>split.setPointerCapture(e.pointerId)
  split.onpointermove=e=>{if(split.hasPointerCapture(e.pointerId))width(e.clientX)}
  split.ondblclick=()=>width(276)
  let timer,version=0
  input.addEventListener('input',e=>{
    const hint=$('suggestions'), id=++version
    hint.replaceChildren()
    clearTimeout(timer)
    const end=input.selectionStart
    const match=input.value.slice(0,end).match(/(?:^|\s)([@$/])([^\s/\\]*)$/)
    if(!e.isTrusted || !compose.pro() || !match)return
    const [,tag,q]=match, start=end-q.length-1
    timer=setTimeout(async()=>{
      try{
        let options
        if(tag==='/'){
          const templates=JSON.parse(localStorage.chatTemplates||'[]').filter(x=>!x.cwd||x.cwd===cwd())
          options=[{title:'review',text:t('Prüfe den Code auf Fehler und nenne konkrete Fundstellen.')},...templates]
        }else if(tag==='$')options=(await run('skills')).map(x=>({title:x,text:'$'+x}))
        else options=(await run('files','',{query:q})).map(([x])=>({title:x,text:'@'+x}))
        if(id!==version||!compose.pro()||input.selectionStart!==end)return
        for(const x of options.filter(x=>x.title.toLowerCase().includes(q.toLowerCase())).slice(0,6)){
          hint.append(button(x.title,()=>{
            if(input.readOnly)return
            input.setRangeText(x.text+' ',start,end,'end')
            input.dispatchEvent(new Event('input'));input.focus()
          }))
        }
      }catch(e){if(id===version)notice(e)}
    },300)
  })
  input.addEventListener('keydown',e=>{if(e.key==='Escape'){version++;$('suggestions').replaceChildren()}})
  function start(open){
    const key=location.hash.slice(1)
    if(!key.startsWith('launch.') || !localStorage[key] || !compose.pro())return
    const {path,id}=JSON.parse(localStorage[key])
    localStorage.removeItem(key)
    history.replaceState(null,'','/')
    $('cwd').value=path
    compose.load()
    if(id)open('resume',{id})
  }
  function event(event,data){
    if(event==='command/exec/outputDelta'){output(data);return true}
    if(compose.pro() && !event.endsWith('delta')){
      debug.push(new Date().toLocaleTimeString()+' '+event)
      if(debug.length>200)debug.shift()
    }
    if(event==='turn/started'||event==='turn/completed')side.mark(data.threadId,event==='turn/started')
  }
  return {start,event}
}
