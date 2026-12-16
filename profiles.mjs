import data from './profiles.json' with {type:'json'}
import {covered} from './traffic.mjs'

export const profiles=data
export const defaultId=33278
export function centerFor(id,s){
  const p=profiles[id].p
  // Prefer the original center if it covers the whole plan. For narrow
  // receivers try each contiguous group, prioritizing the most channels.
  const score=hz=>p.filter(([f])=>covered(hz,f,s)).length
  let center=1545500000,best=score(center)
  if(best===p.length)return center
  for(let i=0;i<p.length;i++)for(let j=i;j<p.length;j++){
    const hz=Math.round((p[i][0]+p[j][0])/20000)*10000+12500
    const n=score(hz)
    if(n>best){best=n;center=hz}
  }
  return center
}

export function frequencies(id,heard){
  const list=profiles[id].p.map(([f])=>f)
  for(const row of heard)if((row.verified||row.count>=2)&&!list.includes(row.freq))list.push(row.freq)
  return list
}

// Only downlink entries. Other slots in the ground station table can be
// return links. A satellite-ID broadcast may refer to another satellite.
export function advertised(type,bytes){
  const b=bytes
  if(b.length!==8||!b.every(x=>Number.isInteger(x)&&x>=0&&x<=255))return []
  const channel=i=>((b[i]&127)<<8)+b[i+1]
  const rows=[]
  if([2,5].includes(type)&&(b[0]&3)<=1)
    rows.push({number:channel(2),ges:b[1]})
  if([11,12].includes(type)){
    const satellite=((b[0]&3)<<4)|(b[1]>>4)
    const longitude=b[3]>=240?null:b[3]*1.5-(b[3]>120?360:0)
    for(const i of [4,6])rows.push({number:channel(i),satellite,longitude})
  }
  return rows.map(({number,...r})=>({...r,freq:1510000000+2500*number}))
    .filter(r=>r.freq>=1530000000&&r.freq<=1559000000)
}
