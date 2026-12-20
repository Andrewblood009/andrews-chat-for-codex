import {t} from './locale.js'
export function client(ws,pending) {
  let seq=0
  return (action,params={})=>new Promise((resolve,reject)=>{
    const id = ++seq
    if (ws.readyState!==WebSocket.OPEN) throw Error(t('Verbindung getrennt'))
    ws.send(JSON.stringify({id,action,params}))
    pending.set(id,{resolve,reject})
  })
}
