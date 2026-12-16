import {setTimeout as wait} from 'node:timers/promises'

const transient=new Set(['ETIMEDOUT','ECONNRESET','ECONNREFUSED','EHOSTUNREACH','EHOSTDOWN','ENETDOWN','ENETUNREACH','EPIPE','EAI_AGAIN','ENOTFOUND'])
export async function reconnect(signal,attempt,report,sleep=wait){
  let failures=0
  while(!signal.aborted){
    const started=Date.now()
    report('Connecting')
    try{
      await attempt(signal)
      return
    }catch(e){
      if(signal.aborted)return
      if(!transient.has(e.code)&&!(failures&&e.message==='XTR: BUSY'))throw e
      if(Date.now()-started>30000)failures=0
      const seconds=Math.min(30,2**Math.min(++failures,5))
      report(e.message+' · retry in '+seconds+'s',Date.now()+seconds*1000)
      try{await sleep(seconds*1000,undefined,{signal})}
      catch(err){if(!signal.aborted)throw err}
    }
  }
}
