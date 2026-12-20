// SPDX-License-Identifier: GPL-3.0-only
import {covered} from './traffic.mjs'

export const azDelta=(target,actual)=>(target-actual+540)%360-180

export function references(plan,s){
 const rows=(plan?.p??[]).map(([freq,rate])=>({freq,rate,label:'Aero '+rate+' bps'}))
 for(const freq of plan?.egc??[])rows.push({freq,rate:1200,label:'STD-C'})
 return rows.filter(r=>covered(s.hz,r.freq,s))
}

// Compare a carrier's peak bin to the median of two nearby sidebands.
// Exclude the tuner DC bin and avoid following an unrelated band-wide peak.
export function aimLevel(bins,center,rate,refs){
 const step=rate/bins.length,mid=bins.length/2
 const levels=[]
 for(const ref of refs){
  const i=Math.round(mid+(ref.freq-center)/step)
  const radius=Math.max(1,Math.round((ref.rate===10500?6500:1500)/step))
  const gap=radius+Math.max(2,Math.ceil(2500/step))
  const n=Math.max(12,Math.ceil(16000/step))
  let peak=-Infinity
  const noise=[]
  for(let j=i-radius;j<=i+radius;j++)
   if(Math.abs(j-mid)>1&&Number.isFinite(bins[j]))peak=Math.max(peak,bins[j])
  for(let k=gap;k<gap+n;k++)for(const j of [i-k,i+k])
   if(Math.abs(j-mid)>1&&Number.isFinite(bins[j]))noise.push(bins[j])
  if(noise.length<10||!Number.isFinite(peak))continue
  noise.sort((a,b)=>a-b)
  levels.push(Math.max(0,peak-noise[Math.floor(noise.length/2)]))
 }
 if(!levels.length)return null
 // With multiple carriers, prefer a repeatable signal over a lone spur.
 levels.sort((a,b)=>b-a)
 return levels.length>=3?levels[1]:levels[0]
}

export function aimMeter(){
 let last=0,level=0,best=0,count=0
 const history=[]
 return (sample,now)=>{
  if(sample==null||!Number.isFinite(sample))return null
  if(!count||now-last>1200){
   count=0;best=0;history.length=0;level=sample
  }
  level+=(sample-level)*(1-Math.exp(-(now-last)/310))
  last=now
  count++
  if(count>=4)best=Math.max(best,level)
  history.push(level)
  if(history.length>120)history.shift()
  return {level,best,history:history.slice()}
 }
}

// Rear-facing normal in earth coordinates, per W3C Device Orientation appendix A.1.
export function phoneDirection(event){
 const {alpha,beta,gamma,webkitCompassHeading:heading,webkitCompassAccuracy:accuracy}=event
 if(!Number.isFinite(beta)||!Number.isFinite(gamma))return null
 const rad=Math.PI/180
 const b=beta*rad,g=gamma*rad
 const elevation=Math.asin(-Math.cos(b)*Math.cos(g))/rad
 const projection=Math.hypot(Math.sin(g),Math.sin(b)*Math.cos(g))
 let az=null,source='Tilt only'
 if(projection>.06){
  if(Number.isFinite(heading)&&heading>=0&&heading<360&&!(accuracy<0)){
   az=heading
   source='Device compass'
  }else if((event.absolute||event.type==='deviceorientationabsolute')&&Number.isFinite(alpha)){
   az=(Math.atan2(-Math.sin(g),Math.sin(b)*Math.cos(g))/rad-alpha+720)%360
   source='Absolute heading'
  }
 }
 return {az,elevation,source}
}
