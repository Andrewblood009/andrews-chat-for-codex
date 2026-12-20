import {$,el,button,notice} from './ui.js'
import {t} from './locale.js'

export function composer(state,controls,send,api) {
  const input=$('prompt'), images=[], queue=[]
  let reading=false, revision=0, ctx
  const pro=()=>$('mode').value==='enterprise'
  const key=()=>'draft.'+(state.thread?.id||'new.'+$('cwd').value)
  function save() {
    if (!$('drafts').checked || state.editing) return
    try {
      if (input.value) localStorage.setItem(key(),input.value)
      else localStorage.removeItem(key())
    } catch { notice('localStorage') }
  }
  function load() {
    input.value=$('drafts').checked?localStorage.getItem(key())||'':''
    clear()
  }
  function clear(){
    revision++
    $('suggestions').replaceChildren()
    images.length=0
    previews()
  }
  function previews(){
    $('uploads').replaceChildren(...images.map((url,i)=>{
      const b=button(' ×',()=>{if(!state.lock){images.splice(i,1);previews();controls()}})
      const img=el('img')
      img.src=url
      b.prepend(img)
      return b
    }))
  }
  async function add(files){
    if (reading || state.lock || state.voice) return
    reading=true
    const version=revision
    controls()
    try {
      for(const file of files){
        if(!['image/png','image/jpeg','image/webp'].includes(file.type)) continue
        if(images.length>=6 || file.size*1.34+images.join('').length>12e6) return notice('6 × PNG / JPEG / WebP · 8 MB')
        const url=await new Promise((ok,no)=>{
          const reader=new FileReader()
          reader.onload=()=>ok(reader.result)
          reader.onerror=no
          reader.readAsDataURL(file)
        })
        if(version!==revision) return
        images.push(url)
        previews()
      }
    } finally { reading=false;controls() }
  }
  $('attach').onclick=()=>$('pictures').click()
  $('pictures').onchange=e=>{add([...e.target.files]);e.target.value=''}
  input.onpaste=e=>{
    if(e.clipboardData.files.length){e.preventDefault();add([...e.clipboardData.files])}
  }
  const box=document.querySelector('.composer')
  box.ondragover=e=>e.preventDefault()
  box.ondrop=e=>{e.preventDefault();add([...e.dataTransfer.files])}
  function render(){
    $('mode').disabled=queue.length>0
    $('queueList').replaceChildren(...queue.map(({text},i)=>button('× '+(i+1)+' · '+(text||'▧'),()=>{
      queue.splice(i,1);render();controls()
    })))
  }
  function enqueue(text,other){
    if(!state.run || !pro() || ($('queue').checked===other)) return false
    queue.push({text,images:[...images],model:$('model').value,effort:$('effort').value})
    sent();render();controls()
    return true
  }
  function sent(){
    input.value=''
    clear();save()
  }
  function finish(status){
    if($('alerts').checked && document.hidden && 'Notification' in window && Notification.permission==='granted'){
      try {new Notification('Codex Chat',{body:$('title').textContent.slice(0,90)})} catch {}
    }
    if(ctx && $('sound').checked){
      const o=ctx.createOscillator(),g=ctx.createGain()
      o.connect(g).connect(ctx.destination);g.gain.value=.08
      o.start();o.stop(ctx.currentTime+.18)
    }
    if(status!=='completed' || !pro()) {
      if(queue.length){
        input.value=[input.value,...queue.map(q=>q.text)].filter(Boolean).join('\n\n')
        for(const q of queue)images.push(...q.images)
        queue.length=0;render();previews();save();controls()
      }
      return
    }
    if(queue.length) setTimeout(function drain(){
      if(queue.length && !state.run && (state.lock || state.voice))return setTimeout(drain,150)
      if(queue.length && !state.run && !state.lock && !state.voice){
        const next=queue.shift()
        render()
        send(false,next).catch(e=>{queue.unshift(next);render();notice(e)})
      }
    },0)
  }
  function mode(){
    $('accessPref').hidden=!pro()
    $('workspaceOpen').hidden=$('queuePref').hidden=$('scopeLabel').hidden=!pro()
    if(!pro()) $('suggestions').replaceChildren()
    if($('mode').value==='simple')$('readOnly').checked=false
    document.body.classList.toggle('enterprise',pro())
  }
  for(const id of ['mode','alerts','sound','drafts','queue']){
    const b=$(id)
    if(id==='mode') b.value=localStorage.mode==='enterprise'?'enterprise':'simple'
    else b.checked=localStorage[id]==='true'
    b.onchange=async()=>{
      if(id==='alerts' && b.checked) b.checked='Notification' in window && await Notification.requestPermission()==='granted'
      if(id==='drafts' && !b.checked) Object.keys(localStorage).filter(k=>k.startsWith('draft.')).forEach(k=>localStorage.removeItem(k))
      localStorage[id]=id==='mode'?b.value:b.checked
      if(id==='drafts') save()
      controls()
      mode()
    }
  }
  document.addEventListener('click',()=>{if($('sound').checked && !ctx) ctx=new AudioContext()})
  mode()
  $('cwd').addEventListener('change',()=>{if(!input.value)load();else save()})
  input.addEventListener('input',save)

  return {images,key,load,clear,sent,save,enqueue,finish,pro,blocked:()=>reading||queue.length>0,reading:()=>reading}
}

export function preview(body,items){
  for(const item of items) if(item.type==='image' && /^data:image\/(png|jpeg|webp);base64,/.test(item.url)){
    const img=el('img')
    img.src=item.url
    body.append(img)
  }
  return body
}