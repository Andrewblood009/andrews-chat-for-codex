import {lang,t} from './locale.js'
import {$,notice} from './ui.js'

export function dictation(state, controls) {
  const input = $('prompt'), mic = $('mic'), info = $('voiceInfo')
  let active
  state.voice = false

  function release(session) {
    clearInterval(session.clock)
    session.stream?.getTracks().forEach(t => t.stop())
    if (session.ctx && session.ctx.state !== 'closed') session.ctx.close()
    session.node?.disconnect()
    session.ctx = null
  }
  function finish(s) {
    release(s)
    if (active !== s) return
    active = null
    info.classList.remove('transcribing')
    s.controller.abort()
    state.voice = false
    $('dictation').hidden = true
    mic.classList.remove('recording')
    mic.title = t('Deutsch diktieren (Alt+M)')
    mic.ariaLabel = t('Diktieren')
    controls()
    input.focus()
  }
  function fail(s,error) {
    if (s !== active) return
    finish(s)
    const messages = {
      NotAllowedError:t('Bitte erlaube den Mikrofonzugriff in den Browser- und Windows-Einstellungen.'),
      NotFoundError:t('Kein Mikrofon gefunden.'),
      NotReadableError:t('Das Mikrofon ist belegt oder nicht erreichbar.')
    }
    notice(messages[error.name] || error.message)
  }
  async function transcribe(s) {
    release(s)
    mic.classList.remove('recording')
    mic.disabled = true
    mic.title = mic.ariaLabel = t('Diktat wird verarbeitet')
    info.classList.add('transcribing')
    info.textContent = t('Whisper transkribiert lokal')
    $('level').hidden = true
    try {
      const response = await fetch('/dictate?lang='+lang(),{
        method:'POST', body:new Blob(s.chunks,{type:'application/octet-stream'}),
        signal:s.controller.signal
      })
      if (response.status === 404) throw Error("Bitte Andrew's Chat for Codex schließen und über das Desktop-Symbol neu starten.")
      const result = await response.json()
      if (!response.ok) throw Error(result.error || t('Diktat fehlgeschlagen.'))
      if (active !== s) return
      const left = input.value.slice(0,s.start), right = input.value.slice(s.end)
      const before = /\S$/.test(left) ? ' ' : ''
      const after = /^[\p{L}\p{N}]/u.test(right) ? ' ' : ''
      input.setRangeText(before + result.text + after, s.start, s.end, 'end')
      finish(s)
      input.dispatchEvent(new Event('input'))
      input.scrollTop = input.scrollHeight
    } catch (error) { fail(s,error) }
  }
  function stop(s) {
    if (s !== active || !s.node || s.stopping) return
    s.stopping = true
    clearInterval(s.clock)
    s.node.port.postMessage('stop')
  }
  async function toggle() {
    if (active) return stop(active)
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode)
      return notice(t("Bitte öffne Andrew's Chat for Codex in einem aktuellen Chrome oder Edge."))
    notice()
    const s = active = {controller:new AbortController(), chunks:[],
      start:input.selectionStart, end:input.selectionEnd}
    state.voice = true
    controls()
    $('level').hidden = false
    $('level').value = 0
    $('dictation').hidden = false
    info.textContent = t('Mikrofon wird aktiviert …')
    try {
      s.ctx = new AudioContext({sampleRate:16000})
      await s.ctx.resume()
      if (s !== active) return
      s.stream = await navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1, echoCancellation:true, noiseSuppression:true, autoGainControl:true
      }})
      if (active !== s) return release(s)
      await s.ctx.audioWorklet.addModule('/static/pcm.js')
      if (active !== s) return release(s)
      const source = s.ctx.createMediaStreamSource(s.stream)
      s.node = new AudioWorkletNode(s.ctx,'microphone')
      s.node.port.onmessage = ({data})=>{
        if (active !== s) return
        s.chunks.push(data.samples)
        if (data.done) return transcribe(s)
        $('level').value = Math.min(1,data.peak*4)
      }
      source.connect(s.node).connect(s.ctx.destination)
      s.stream.getAudioTracks()[0].onended = ()=>stop(s)
      mic.classList.add('recording')
      mic.title = mic.ariaLabel = t('Diktat beenden (Alt+M)')
      const started = Date.now()
      const update = ()=>{
        const elapsed = Math.floor((Date.now()-started)/1000)
        info.textContent = t('Aufnahme')+' · '+Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0')+' / 3:00'
        if (elapsed >= 180) stop(s)
      }
      update()
      s.clock = setInterval(update,250)
    } catch (error) { fail(s,error) }
  }
  let holding=false
  function releaseKey(){
    if(!holding)return
    holding=false
    if(active?.node) stop(active)
    else if(active) finish(active)
  }
  window.addEventListener('blur',releaseKey)
  document.addEventListener('keyup',e=>{if(e.code==='KeyM')releaseKey()})
  mic.onclick = toggle
  $('discard').onclick = ()=>{ if (active) finish(active) }
  window.addEventListener('pagehide',()=>{ if (active) finish(active) })
  document.addEventListener('keydown',e=>{
    if (e.repeat || document.querySelector('dialog[open]')) return
    if (e.altKey && e.code==='KeyM') {
      e.preventDefault()
      if(e.shiftKey && active)return
      holding=e.shiftKey
      mic.click()
    }
    if (e.key==='Escape' && active) finish(active)
  })
}
