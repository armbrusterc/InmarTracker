import {aircraftHistory} from './aircraft.mjs'
import {span,toBin,xtrRate} from './tuning.mjs'
export function covered(center,rx,s){return Math.abs(center-rx)<span(s)*11/24}
export function voiceCenter(rx,s){
  // Hold the lower P channels where possible while listening to 1542.9 MHz.
  return covered(1544000000,rx,s)?1544000000:rx+Math.min(200000,Math.floor(span(s)/5))
}

const packetLimit=30
const hasBody=p=>/[^\s\p{Cc}\p{Cf}]/u.test(p.body??'')
export const hasContent=p=>hasBody(p)||/[^\s\p{Cc}\p{Cf}]/u.test(p.fans?.text??'')

export function traffic(previous={},grant,decode){
  let sequence=previous.sequence??0
  const tracks=previous.tracks?.slice()??[]
  const ids=new Map(tracks.map(t=>[t.rx,t.id]))
  const packets=previous.packets?.slice(0,packetLimit)??[]
  const contentPackets=(previous.contentPackets??packets).filter(hasContent).slice(0,packetLimit)
  const aircraft=previous.aircraft?.slice()??packets.filter(p=>p.kind==='ACARS')
  let airSequence=Math.max(Date.now(),...aircraft.map(p=>p.airId??0))
  for(const p of [...aircraft].reverse())p.airId??=++airSequence
  const history=aircraftHistory()
  for(const p of [...aircraft].reverse())if(hasContent(p))history.add(p)
  // An upgrade snapshot can contain many per-aircraft histories. Keep the
  // legacy broadcast window bounded after rebuilding the detail index.
  if(aircraft.length>150)aircraft.length=150
  const messages=previous.messages?.slice()??[]
  function classify(p){
    decode?.(p,fans=>{
      const hadContent=hasContent(p)
      p.fans=fans
      if(p.kind==='ACARS'&&p.airId){
        if(!hadContent&&hasContent(p))history.add(p)
        else history.invalidate()
      }
      messages.unshift(p)
      if(messages.length>50)messages.pop()
    })
  }
  for(const p of [...packets].reverse())classify(p)
  function assigned(e){
    if(!e.rx)return
    // A repeated grant updates its existing tracker. A new source or a long
    // gap on the same carrier starts a new assignment.
    const old=tracks.find(t=>t.rx===e.rx)
    const repeat=old&&old.freq===e.freq&&old.ges===e.ges&&old.type===e.type&&e.time-old.time<30000
    const id=ids.get(e.rx)??(grant?grant(e.rx):'C'+(++sequence))
    ids.set(e.rx,id)
    sequence=Math.max(sequence,Number(id.slice(1)))
    const assignment=repeat?old.assignment:e.time
    if(old)tracks.splice(tracks.indexOf(old),1)
    e.id=id
    tracks.unshift({...e,assignment,repeats:repeat?old.repeats+1:0})
    if(tracks.length>50)tracks.pop()
  }
  function packet(p){
    if(p.kind==='ACARS'){
      p.airId=++airSequence
      if(hasContent(p))history.add(p)
      aircraft.unshift(p)
      if(aircraft.length>150)aircraft.pop()
    }
    classify(p)
    packets.unshift(p)
    if(packets.length>packetLimit)packets.pop()
    if(hasContent(p)){
      contentPackets.unshift(p)
      if(contentPackets.length>packetLimit)contentPackets.pop()
    }
  }
  return {assigned,packet,tracks,history,snapshot:()=>({tracks,packets,contentPackets,messages,aircraft,aircraftList:history.list(),sequence})}
}

// Measure a 7.6 kHz core against adjacent bins in the same FFT frame.
export function contrast(frame,center,rx,rate=xtrRate){
  const k=toBin(rx,center,rate),step=rate/frame.length
  const radius=Math.round(14062.5/step)
  if(k<radius||k>=frame.length-radius)return null
  const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]
  const core=[],ref=[]
  for(let i=-radius;i<=radius;i++){
    if(Math.abs(i)*step<=3800)core.push(frame[k+i])
    if(Math.abs(i)*step>=8000)ref.push(frame[k+i])
  }
  return Math.round((median(core)-median(ref))*10)/10
}

// The newest packet is first. Count from the oldest so a new arrival in
// the same millisecond doesn't take the key of an existing row.
export function packetRows(packets,hideEmpty=true){
  const seen=new Map(),rows=[]
  for(let i=packets.length-1;i>=0;i--){
    const p=packets[i]
    if(hideEmpty&&!hasContent(p))continue
    const bodyPresent=hasBody(p)
    const base=JSON.stringify([p.time,p.freq,p.kind,p.tag,bodyPresent])
    const n=seen.get(base)||0
    seen.set(base,n+1)
    rows.push({p,key:base+'-'+n,hasBody:bodyPresent})
  }
  return rows.reverse()
}

// Only P decoders produce packet records. A C grant's parent frequency
// must never make its parent's packets appear to come from the C channel.
export function sourcePackets(rows,active){
 if(!active)return rows
 return active.id.startsWith('P')?rows.filter(p=>p.freq===active.freq):[]
}
