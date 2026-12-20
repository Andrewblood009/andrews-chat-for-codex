import {$,el,button,copy} from './ui.js'
import {t} from './locale.js'
export function line(...nodes){
  const row=el('div',null,'strip')
  row.append(...nodes)
  return row
}
export function field(label){
  const box=el('input')
  box.placeholder=label
  box.autocomplete='off'
  return box
}
export function result(data){
  const text=data.stdout+data.stderr
  const out=el('pre',text || '✓')
  if(data.exitCode) out.className='warn'
  return line(out,copy(text))
}
export function files(body,run,insert){
  const search=field(t('Suche')), path=el('small'), list=el('div')
  let folder='', serial=0
  async function show(name){
    folder=name
    path.textContent=name
    const id=++serial
    list.textContent='…'
    const rows=await run('files',folder,{query:search.value})
    if(id!==serial)return
    list.replaceChildren(...rows.map(([file,dir])=>{
      const b=button((dir?'▸ ':'↗ ')+file,()=>{
        if(!dir)return insert('@'+file)
        search.value=''
        show(file)
      })
      b.className='entry'
      return b
    }))
  }
  search.onkeydown=e=>{if(e.key==='Enter')show(folder)}
  body.append(line(button('↑',()=>{search.value='';show(folder.split(/[\\/]/).slice(0,-1).join('\\'))}),
    search,button(t('Suche'),()=>show(folder)),button('Explorer',()=>run('explorer',folder))),path,list)
  return show('')
}
export function git(body,run){
  const output=el('div'), arg=field(t('Datei / Branch / Commit'))
  let id=0
  async function show(op,write=false){
    const value=arg.value.trim()
    if(write && (!value || !confirm(op+' · '+$('workPath').textContent+'\n'+value+'?')))return
    const version=++id
    output.textContent='…'
    const data=await run(op,value)
    if(version!==id)return
    output.replaceChildren(result(data))
    if(write && !data.exitCode)output.append(result(await run('status')))
  }
  const ops=(arr,write)=>line(...arr.map(op=>button(op,()=>show(op,write))))
  const edit=el('details')
  edit.append(el('summary',t('Bearbeiten')),arg,ops(['stage','unstage','restore','switch','create','worktree','commit'],true))
  body.append(ops(['status','diff','staged','stats','log','branches'],false),edit,output)
  return show('status')
}
export function github(body,run,insert){
  const list=el('div'), view=el('div')
  async function load(op){
    list.textContent='…'
    view.replaceChildren()
    const data=await run(op)
    if(data.exitCode)return list.replaceChildren(result(data))
    list.textContent=''
    for(const {title,number,url} of JSON.parse(data.stdout)){
      const link=el('a','↗')
      if(/^https:\/\/github\.com\//i.test(url))link.href=url
      link.target='_blank';link.rel='noopener noreferrer'
      async function read(action){
        view.textContent='…'
        const item=await run(action,String(number))
        view.replaceChildren(result(item))
        if(!item.exitCode)view.prepend(button(t('Einfügen'),()=>insert(url+'\n'+item.stdout)))
      }
      const row=line(button('#'+number+' '+title,()=>read(op+'View')),link)
      if(op==='pr')row.append(button('Diff',()=>read('prDiff')))
      list.append(row)
    }
    if(!list.children.length)list.textContent='—'
  }
  body.append(line(button('Issues',()=>load('issue')),button('Pull Requests',()=>load('pr'))),view,list)
}
export function terminals(run){
  const panel=$('consoleBody'), tabs=el('div',null,'strip'), sessions=[]
  panel.append(tabs)
  function select(s){
    sessions.forEach(x=>{
      x.box.hidden=x!==s
      x.tab.classList.toggle('active',x===s)
    })
    s.input.focus()
  }
  let index=0
  function add(){
    const input=field('PowerShell · 75 s'), log=el('pre'), box=el('div')
    const s={input,box,log}
    const stop=button(t('■ Stopp'),()=>run('terminate','',{process:s.id}))
    stop.hidden=true
    const go=button('▶',async()=>{
      if(!input.value.trim() || s.id)return
      const cmd=input.value
      if(!confirm(t('Befehl ausführen?')+'\n'+$('workPath').textContent+'\n'+cmd))return
      log.textContent+='\n'+$('workPath').textContent+' > '+cmd+'\n'
      s.id=crypto.randomUUID()
      s.streams={stdout:new TextDecoder(),stderr:new TextDecoder()}
      input.disabled=go.disabled=true;stop.hidden=false
      try{
        const data=await run('terminal',cmd,{process:s.id})
        log.textContent+=(data.stdout+data.stderr+'\nExit '+data.exitCode+'\n')
        log.scrollTop=log.scrollHeight
      }catch(e){log.textContent+=e.message}
      finally{s.id=null;stop.hidden=true;input.disabled=go.disabled=false}
    })
    input.onkeydown=e=>{if(e.key==='Enter')go.click()}
    s.tab=button('PS '+(++index),()=>select(s))
    box.append(log,line(input,go,stop,button('⌫',()=>log.textContent=''),button('×',()=>{
      if(s.id)return
      sessions.splice(sessions.indexOf(s),1);box.remove();s.tab.remove()
      sessions.length?select(sessions.at(-1)):add()
    })))
    sessions.push(s);tabs.append(s.tab);panel.append(box);select(s)
  }
  tabs.append(button('+',add));add()
  return data=>{
    const s=sessions.find(x=>x.id===data.processId)
    if(!s)return
    const bytes=Uint8Array.from(atob(data.deltaBase64),x=>x.charCodeAt(0))
    s.log.append(s.streams[data.stream].decode(bytes,{stream:true}))
    if(data.capReached)s.log.append(' […]')
    s.log.scrollTop=s.log.scrollHeight
  }
}
