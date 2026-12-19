import {$,quota,notice} from './ui.js'

export function updates(api, side, loadModels) {
  const button = $('refresh'), status = $('refreshStatus')
  const label = button.title
  let revision = 0, hide

  function push(data) {
    ++revision
    quota(data)
    $('limits').title = 'Kontingente aktualisiert um '+new Date().toLocaleTimeString('de-DE')
  }
  async function read() {
    const version = ++revision
    const data = await api('quota')
    if (version === revision) push(data)
  }
  function show(message, kind) {
    clearTimeout(hide)
    status.textContent = message
    status.className = kind
    status.hidden = false
    if (kind !== 'loading') hide = setTimeout(()=>status.hidden=true, 2600)
  }
  button.onclick = async () => {
    if (button.disabled) return
    button.disabled = true
    button.setAttribute('aria-busy','true')
    show('Aktualisiere …','loading')
    try {
      const tasks = [read(),side.reload(),loadModels()]
      const [results] = await Promise.all([
        Promise.allSettled(tasks), new Promise(done=>setTimeout(done,650))
      ])
      const errors = results.flatMap((r,i)=>r.status==='rejected'
        ? [['Kontingente','Chatliste','Modelle'][i]+' – '+r.reason.message] : [])
      if (errors.length) {
        show('Aktualisierung unvollständig','failed')
        notice(errors.join(' · '))
      } else {
        const time = new Date().toLocaleTimeString('de-DE')
        show('✓ Aktualisiert um '+time,'success')
        button.title = label+' · Zuletzt um '+time
      }
    } finally {
      button.disabled = false
      button.setAttribute('aria-busy','false')
    }
  }
  return {read,push}
}
