import {diagnostic} from './probe.mjs'
import {covered} from './traffic.mjs'
import {nominal} from './discovery.mjs'

// One diagnostic batch in one decoder subband. No diagnostic packet or
// assignment reaches the operational decoder.
export function candidates(rows,s,offset,channels,assignments,manual){
  const masked=new Set(manual.map(t=>rows.filter(u=>Math.abs(t.freq-u.freq)<Math.max(2000,u.width/2+1200))
    .sort((a,b)=>Math.abs(t.freq-a.freq)-Math.abs(t.freq-b.freq))[0]?.id))
  const out=[]
  for(const r of rows){
    const freq=nominal(r.freq,offset)
    if(r.coasting||masked.has(r.id)||!covered(s.hz,freq,s)||freq<1530000000||freq>1559000000)continue
    if(channels.some(c=>c.freq===freq)||assignments.some(t=>Math.abs(t.rx-freq)<5000))continue
    if(!out.some(t=>t.freq===freq))out.push({id:r.id,first:r.first,freq})
  }
  return out
}

export function automaticTests({settings,offset,current,blocked,busy,promote,notify,run=diagnostic}){
  let job,batch=[],reason='',queued=0
  const tested=new Map()
  function pause(){
    job?.stop('Interrupted')
    job=null
    batch=[]
  }
  function snapshot(){
    return {reason,queued,rows:[...Array.from(tested.values()).slice(-64),...batch.map(t=>({...t,running:true,rate:job?.snapshot().rate}))]}
  }
  function match(t,rate,count){
    if(blocked()||!current().some(r=>r.first===t.first&&r.id===t.id&&r.freq===t.freq))return
    return promote(t,rate,count)
  }
  function tick(){
    reason=blocked()||busy()
    if(reason){pause();queued=0;return}
    const rows=current()
    for(const row of rows)if(tested.get(row.id)?.first!==row.first)tested.delete(row.id)
    while(tested.size>256)tested.delete(tested.keys().next().value)
    if(job&&!job.snapshot().running){
      const {error,rows:results}=job.snapshot()
      for(const t of batch)tested.set(t.id,{...t,error,counts:results.find(r=>r.freq===t.freq)?.counts})
      batch=[];job=null
    }
    const waiting=rows.filter(t=>!tested.has(t.id)&&!batch.some(b=>b.id===t.id))
    queued=waiting.length
    if(job||!waiting.length)return
    batch=waiting.filter(t=>Math.abs(t.freq-waiting[0].freq)<=240000).slice(0,4)
    queued-=batch.length
    const active=batch
    job=run(settings,batch.map(t=>t.freq),offset,notify,undefined,20000,(freq,rate,count)=>{
      if(active!==batch)return
      const t=active.find(t=>t.freq===freq)
      if(t)match(t,rate,count)
    })
    notify()
  }
  return {tick,pause,snapshot,match,current,feed:data=>job?.feed(data)}
}
