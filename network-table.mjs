import {profiles} from './profiles.mjs'

// A network ID is only meaningful in the transmitting system table.
// Keep distinct satellite/slot/frequency associations, even for reused carriers.
export function record(table,item,source,type,now){
  const {satellite,longitude,freq}=item
  if(satellite==null||longitude==null)return
  for(let i=table.length-1;i>=0;i--)if(now-table[i].last>=week)table.splice(i,1)
  let row=table.find(r=>r.satellite===satellite&&r.longitude===longitude&&r.freq===freq)
  if(!row){
    if(table.length>=512)return
    row={satellite,longitude,freq,count:0,first:now}
    table.push(row)
  }
  Object.assign(row,{source,type,last:now,count:row.count+1})
  return row
}

const week=7*86400000
const distance=(a,b)=>Math.abs((a-b+540)%360-180)

// Materialize candidates separately from survey data. Never copy reception
// evidence between profiles. A settled slot needs a unique fresh AERO orbit.
export function reconcile(db,orbits,now=Date.now()){
  const network=[]
  const active=new Set()
  for(const [via,rows] of Object.entries(db.tables??{})){
    const current=rows.filter(r=>now>=r.last&&now-r.last<week)
    for(const r of current){
      const matches=orbits.filter(o=>profiles[o.id]&&distance(o.longitude,r.longitude)<=1.5)
      const conflict=current.some(x=>x.satellite===r.satellite&&x.longitude!==r.longitude&&x.count>=2)
      const reason=r.count<2?'Awaiting repeat':conflict?'Conflicting slots':
        !matches.length?'No slot match':matches.length>1?'Ambiguous slot':''
      const target=reason?null:matches[0].id
      network.push({...r,via:Number(via),target,reason})
      if(!target)continue
      const plan=db[target]??=[]
      let row=plan.find(x=>x.freq===r.freq)
      if(!row){
        if(plan.length>=128)continue
        plan.push(row={freq:r.freq})
      }
      active.add(row)
      if(row.ges!=null)continue
      if(!row.via||r.last>=row.last)Object.assign(row,r,{via:Number(via)})
    }
  }
  // v0.5 placed every ID announcement into the receiving plan. Retain
  // independently decoded carriers and GES reports, even if the slot changes.
  for(const id of Object.keys(profiles)){
    const plan=db[id]||[]
    for(let i=plan.length-1;i>=0;i--){
      const row=plan[i]
      if(row.satellite==null||active.has(row))continue
      if(!row.verified&&row.ges==null)plan.splice(i,1)
      else{delete row.via;delete row.satellite;delete row.longitude}
    }
  }
  return network.sort((a,b)=>a.satellite-b.satellite||a.freq-b.freq)
}
