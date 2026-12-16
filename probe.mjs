import {decoder} from './decoder.mjs'
import {covered} from './traffic.mjs'

export const rates=[600,1200,10500]
export function probeTargets(values,s){
  const targets=[...new Set(values)]
  if(!targets.length||targets.length>12||targets.some(f=>!Number.isSafeInteger(f)||!covered(s.hz,f,s)))
    throw Error('Choose 1–12 in-band carriers')
  return targets
}

// Separate, bounded diagnostic bank. Only CRC-checked SU counts leave
// the probe. It cannot create assignments or change the active plan.
export function diagnostic(s,values,offset,onChange,launch=decoder,duration=20000,onMatch){
  const rows=probeTargets(values,s).map(freq=>({freq,counts:{}}))
  let index=0,worker,timer,error='',running=true
  function stop(reason=''){
    clearTimeout(timer)
    worker?.close()
    running=false
    error=reason
  }
  function next(){
    const rate=rates[index]
    const monitor={
      channels:rows.map(({freq})=>({freq,rate})),
      accept(line){
        const [f,type]=line.split(' ').map(Number)
        const row=rows.find(r=>r.freq===f)
        if(running&&rate===rates[index]&&row&&Number.isInteger(type)&&type>=0&&type<=255){
          row.counts[rate]=(row.counts[rate]||0)+1
          if(row.counts[rate]===3)onMatch?.(f,rate,3)
        }
      },
      snapshot:()=>({}),disconnect(){}
    }
    for(const r of rows)r.counts[rate]=0
    worker=launch(s.hz,monitor,s,offset)
    timer=setTimeout(()=>{
      const failure=worker.snapshot().error
      if(failure)stop(failure)
      else if(++index===rates.length)stop()
      else{worker.close();next()}
      onChange()
    },duration)
  }
  next()
  return {feed:b=>{if(running)worker.feed(b)},stop,
    snapshot:()=>({rows,running,rate:running?rates[index]:null,error})}
}
