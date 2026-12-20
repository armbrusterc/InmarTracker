import {binHz,toBin,fftSize} from './tuning.mjs'

// Identities belong to the spacecraft and absolute downlink, never an FFT bin.
// Keep anchors fixed so successive noisy measurements cannot walk to a neighbor.
export function registry(data={},changed=()=>{}){
  const {manual=[],unknown=[],calls={},controls=[]}=data
  Object.assign(data,{manual,unknown,calls,controls})
  data.m??=0
  data.u??=0
  data.c??=0
  const levels=new Map(),received=new Map()
  function add(freq,preferred){
    if(!Number.isFinite(freq)||freq<1400000000||freq>1700000000)throw Error('Invalid tracker frequency')
    freq=Math.round(freq)
    const old=manual.find(t=>Math.abs(t.freq-freq)<=1200)
    if(old){
      // A stale viewer importing a backup must not undo an explicit removal.
      if(!preferred&&old.removed){delete old.removed;changed()}
      return old.id
    }
    const id=preferred&&!manual.some(t=>t.id===preferred)?preferred:data.m+1
    data.m=Math.max(data.m,id)
    manual.push({freq,id})
    changed()
    return id
  }
  function remove(id){
    const row=manual.find(t=>t.id===id)
    if(!row)throw Error('Unknown tracker')
    row.removed=true
    levels.delete(id)
    received.delete(id)
    changed()
  }
  function visible(s){
    const n=fftSize(s.rate)
    return manual.filter(t=>!t.removed).map(t=>{
      const i=toBin(t.freq,s.hz,s.rate)
      if(i<0||i>=n)return null
      return {id:t.id,i,freq:t.freq,...(received.has(t.id)?{last:received.get(t.id)}:{}),...levels.get(t.id)}
    }).filter(Boolean).sort((a,b)=>a.id-b.id)
  }
  function measure(bins,s){
    levels.clear()
    const rows=visible(s)
    if(!rows.length)return
    const n=bins.length,radius=Math.max(1,Math.round(3500*n/s.rate))
    const floor=Array.from({length:101},(_,i)=>bins[Math.floor((i+.5)*n/101)]).sort((a,b)=>a-b)[50]
    const now=Date.now()
    for(const {id,i} of rows){
      let k=i
      for(let j=Math.max(0,i-radius);j<=Math.min(n-1,i+radius);j++)if(bins[j]>bins[k])k=j
      const level=bins[k]-floor
      if(level>6)received.set(id,now)
      if(level>6)levels.set(id,{i:k,level,freq:Math.round(binHz(k,s.hz,s.rate))})
      else levels.set(id,{level})
    }
  }
  function identify(row,used){
    const match=unknown.filter(t=>!used.has(t.id)&&Math.abs(t.freq-row.freq)<Math.max(1600,Math.min(25000,row.width/2,t.width/2)))
      .sort((a,b)=>Math.abs(a.freq-row.freq)-Math.abs(b.freq-row.freq))[0]
    if(match)return match.id
    const id='U'+(++data.u)
    unknown.push({id,freq:row.freq,width:row.width})
    changed()
    return id
  }
  function grant(rx){
    if(!calls[rx]){
      calls[rx]='C'+(++data.c)
      changed()
    }
    return calls[rx]
  }
  function plan(list){
    for(const f of list)if(!controls.includes(f)){controls.push(f);changed()}
    return controls
  }
  function seed(saved){
    if(!data.u){
      for(const {freq,width,id} of saved.unknown??[]){
        unknown.push({freq,width,id})
        data.u=Math.max(data.u,Number(id.slice(1)))
      }
      data.u=Math.max(data.u,saved.uMax||0)
    }
    if(!data.c){
      for(const t of saved.air?.tracks??[])calls[t.rx]=t.id
      data.c=saved.air?.sequence||0
    }
    changed()
  }
  function catalog(){
    return [
      ...manual.filter(t=>!t.removed).map(t=>['M'+t.id,t.freq]),
      ...unknown.map(t=>[t.id,t.freq]),
      ...Object.entries(calls).map(([freq,id])=>[id,Number(freq)])
    ]
  }
  return {catalog,add,remove,visible,measure,identify,grant,plan,seed,reset:()=>levels.clear()}
}
