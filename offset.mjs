// SPDX-License-Identifier: GPL-3.0-only
import {toBin} from './tuning.mjs'

// Positive means the signal appears above its nominal frequency. A missing
// estimate must not undo a good correction. Stay inside half the 5 kHz raster.
export function measureOffset(bins,{hz,rate},channels){
  const step=rate/bins.length,radius=Math.ceil(2250/step)
  const offsets=new Map()
  for(const c of channels){
    if(c.rate!==600)continue
    const i=toBin(c.freq,hz,rate)
    if(i<radius+2||i+radius+2>=bins.length)continue
    let k=i
    for(let j=i-radius;j<=i+radius;j++)if(bins[j]>bins[k])k=j
    const peak=bins[k],left=bins[k-1],right=bins[k+1]
    if(!Number.isFinite(peak)||peak<=Math.max(left,right)||peak-Math.max(bins[k-2],bins[k+2])<6)continue
    const fraction=.5*(left-right)/(left+right-2*peak)
    const offset=hz+(k+fraction-bins.length/2)*step-c.freq
    if(Math.abs(offset)<=2250)offsets.set(k,offset)
  }
  const values=[...offsets.values()].sort((a,b)=>a-b)
  const median=values[Math.floor(values.length/2)]
  const group=values.filter(v=>Math.abs(v-median)<250)
  if(group.length<3||group.length*2<=values.length)return null
  return {hz:Math.round(group[Math.floor(group.length/2)]),references:group.length}
}
export function carrierOffset(bins,s,channels){
  const hz=measureOffset(bins,s,channels)?.hz??0
  return Math.abs(hz)<150?0:hz
}

export function frequencyControl(center,manual,clock=()=>performance.now(),wall=Date.now){
  const recent=[],history=[]
  const manualHz=ppm=>Math.round(ppm*center/1e6)
  let applied=manual==null?0:manualHz(manual),measured=null,references=0
  let lastValid=-Infinity,lastSample=-Infinity,lastChange=-Infinity,resyncs=0
  function record(now){
    history.push({time:wall(),measured,applied,references,manual:manual!=null})
    if(history.length>120)history.shift()
    lastSample=now
  }
  function apply(value,now){
    const changed=value!==applied
    if(changed){applied=value;lastChange=now;resyncs++}
    if(changed||now-lastSample>=5000)record(now)
    return changed
  }
  function update(reading){
    const now=clock()
    if(now-lastValid>3000){recent.length=0;measured=null;references=0}
    if(reading){
      lastValid=now
      recent.push(reading.hz)
      if(recent.length>7)recent.shift()
      const sorted=recent.slice().sort((a,b)=>a-b)
      const middle=sorted[Math.floor(sorted.length/2)]
      if(sorted.filter(v=>Math.abs(v-middle)<=120).length>=5){
        measured=middle
        references=reading.references
      }else{measured=null;references=0}
    }
    const adjust=reading&&manual==null&&measured!=null&&
      Math.abs(measured-applied)>=120&&now-lastChange>=12000
    return apply(adjust?measured:applied,now)
  }
  function setManual(ppm){
    manual=ppm
    const now=clock()
    lastChange=-Infinity
    lastSample=-Infinity
    return apply(ppm==null?measured??0:manualHz(ppm),now)
  }
  function snapshot(){return {measured,applied,references,resyncs,history}}
  return {update,setManual,snapshot,get offset(){return applied}}
}

// Keep IDs and packet attribution on the published frequency, but draw
// narrowband markers at the observed RF position in the unshifted FFT.
export const rfPosition=(channel,offset=0)=>
  channel.name||channel.rate===10500?channel.freq:channel.freq+offset
