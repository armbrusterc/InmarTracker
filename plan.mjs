import {identity} from './aircraft.mjs'
import {record} from './network-table.mjs'
import {covered} from './traffic.mjs'
import {profiles,defaultId,advertised} from './profiles.mjs'
export const plan=profiles[defaultId].p

export function monitor(hz,previous={},traffic,s,heard=[],changed=()=>{},table=[],route=()=>{}){
  const seeds=profiles[s?.profile??defaultId].p
  const channels=seeds.filter(([f])=>covered(hz,f,s))
    .map(([freq,rate])=>({freq,rate,count:0,last:0,confirmed:false}))
  function probe(row){
    if((!row.verified&&!(row.count>=2))||!covered(hz,row.freq,s)||channels.some(c=>c.freq===row.freq)||
       (!row.verified&&channels.filter(c=>c.learned).length>=16))return
    const ch={freq:row.freq,rate:row.rate||0,count:0,last:0,confirmed:!!row.verified,learned:true,fromU:row.fromU}
    channels.push(ch)
    return ch
  }
  for(const row of heard)probe(row)
  for(const ch of channels){
    const old=previous.channels?.find(c=>c.freq===ch.freq)
    if(old)Object.assign(ch,{rate:ch.rate||old.rate,count:old.count,last:old.last,confirmed:old.confirmed})
  }
  const diagnostics={tables:0,acars:0,data:0,...previous.diagnostics}
  const fresh=new Set()
  const events=previous.events?.slice(0,100)??[]
  let cTotal=previous.cTotal??0,tTotal=previous.tTotal??0
  function accept(line,now=Date.now(),rate){
    if(rate){
      const source=Number(line.split(' ',2)[/^(TABLE|MSG) /.test(line)?1:0])
      const ch=channels.find(c=>c.freq===source)
      if(!ch||ch.rate&&ch.rate!==rate)return
    }
    if(line.startsWith('TABLE ')){
      const [source,type,...bytes]=line.slice(6).split(' ').map(Number)
      if(!channels.some(c=>c.freq===source))return
      diagnostics.tables++
      const added=[]
      const seen=new Set()
      for(const item of advertised(type,bytes)){
        if(seen.has(item.freq))continue
        seen.add(item.freq)
        if(item.satellite!=null){
          if(record(table,item,source,type,now)){
            route()
            changed()
            const local=heard.find(r=>r.freq===item.freq)
            const ch=local&&probe(local)
            if(ch)added.push(ch)
          }
          continue
        }
        let row=heard.find(r=>r.freq===item.freq)
        if(!row){
          if(heard.length>=128)continue
          row={...item,source,type,count:0}
          heard.push(row)
        }
        row.ges=item.ges
        row.count++
        row.last=now
        const ch=probe(row)
        if(ch)added.push(ch)
        changed()
      }
      return added
    }
    if(line.startsWith('MSG ')){
      const [,source,kind,tag,body,address,reg]=line.split(' ')
      if(!channels.some(ch=>ch.freq===Number(source))||body===undefined||!['0','1'].includes(kind))return
      const text=Buffer.from(body,'hex').toString('utf8').replace(/[\x00-\x08\x0e-\x1f]/g,' ')
      diagnostics[kind==='0'?'acars':'data']++
      traffic?.packet({time:now,freq:Number(source),kind:kind==='0'?'ACARS':'Data',
        ...(kind==='0'?identity(reg,address,text):{}),
        tag:Buffer.from(tag,'hex').toString('ascii'),body:kind==='0'?text:body})
      return
    }
    const [freq,type,rx,ges,beam]=line.split(' ').map(Number)
    const ch=channels.find(c=>c.freq===freq)
    if(!ch||!Number.isInteger(type)||type<0||type>255)return
    if(!ch.rate&&rate)ch.rate=rate
    fresh.add(freq)
    ch.count++
    ch.last=now
    ch.confirmed=ch.count>=3
    if(ch.confirmed){
      const row=heard.find(r=>r.freq===freq)
      if(row&&(!row.verified||now-row.verified>60000)){row.verified=now;row.rate=ch.rate;changed()}
    }
    const c=type>=49&&type<=52
    if(!c&&type!==81)return
    if(c && (!Number.isInteger(rx)||rx<=1510000000||rx>1591917500||rx%2500))return
    if(c)cTotal++
    else tTotal++
    events.unshift({time:now,freq,type,rx:c?rx:null,ges:c?ges:null,spot:c&&!!beam})
    if(c)traffic?.assigned(events[0])
    if(events.length>100)events.pop()
  }
  function promote({id,freq},rate,count,now=Date.now()){
    if(!/^U[1-9]\d*$/.test(id)||!Number.isSafeInteger(freq)||freq%2500||
       ![600,1200,10500].includes(rate)||!Number.isSafeInteger(count)||count<3||
       !covered(hz,freq,s)||channels.some(ch=>ch.freq===freq))return
    let row=heard.find(r=>r.freq===freq)
    if(!row){
      if(heard.length>=128)return
      row={freq,count:0}
      heard.push(row)
    }
    Object.assign(row,{verified:now,rate,fromU:id,units:count})
    const ch=probe(row)
    Object.assign(ch,{count,last:now,confirmed:true})
    fresh.add(freq)
    changed()
    return ch
  }
  function snapshot(active,now=Date.now()){
    return {diagnostics:{...diagnostics},channels:channels.map(ch=>({...ch,live:active&&fresh.has(ch.freq)&&ch.confirmed&&now-ch.last<12000})),events:events.slice(),lastC:events.find(e=>e.rx),cTotal,tTotal}
  }
  function resetNarrow(){
    for(const ch of channels)if(ch.rate!==10500)fresh.delete(ch.freq)
  }
  return {channels,accept,promote,snapshot,resetNarrow,disconnect:()=>fresh.clear()}
}
