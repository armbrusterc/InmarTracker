import {toBin} from './tuning.mjs'

// Estimate a shared tuning error from the 600 bps raster. Reject isolated
// spikes and ambiguous peaks. Positive offsets mean RF appears high.
export function carrierOffset(bins,settings,channels){
  const {hz,rate}=settings,step=rate/bins.length
  const offsets=[]
  for(const c of channels){
    if(c.rate!==600)continue
    const i=toBin(c.freq,hz,rate)
    const radius=Math.max(1,Math.round(1500/step))
    if(i<radius+2||i+radius+2>=bins.length)continue
    let k=i
    for(let j=i-radius;j<=i+radius;j++)if(bins[j]>bins[k])k=j
    const peak=bins[k],left=bins[k-1],right=bins[k+1]
    if(!Number.isFinite(peak)||peak<=Math.max(left,right)||peak-Math.max(bins[k-2],bins[k+2])<6)continue
    const fraction=.5*(left-right)/(left+right-2*peak)
    const offset=hz+(k+fraction-bins.length/2)*step-c.freq
    if(Math.abs(offset)<1600)offsets.push(offset)
  }
  offsets.sort((a,b)=>a-b)
  const median=offsets[Math.floor(offsets.length/2)]
  if(offsets.filter(value=>Math.abs(value-median)<250).length<3)return 0
  return Math.abs(median)<150?0:Math.round(median)
}
