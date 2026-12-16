// Signal characteristics and service attribution are separate decisions.
// These frequency references are scoped to the Americas 4-F3 profile.
const novatel='https://docs.novatel.com/OEM7/Content/PDFs/PreviousVersions/OEM7_Commands_Logs_Manual_v19.pdf#page=712'
const references={
  1545865000:[2438,'TerraStar / VERIPOS · 98W',novatel],
  1545885000:[2438,'TerraStar / VERIPOS · SP98W1',novatel],
  1545915000:[1219,'Hemisphere Atlas · AMER','https://hemispheregnss.zendesk.com/hc/en-us/articles/17494147550995-Recent-change-in-Atlas-MEAS-footprint-coverage-area'],
  1545245000:[4876,'Fugro ARSAT · link 13','https://fsp.support/library/j3kjh45nksf76va/24011500-A3.pdf']
}
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]
export function classify({freq,width,samples},profile){
  const result={freq,width,modulation:'Unresolved',rate:null,confidence:'Low',service:'Unknown service'}
  if(samples.length<3)return result
  const tolerance=Math.max(2,samples[0].step*1.5)
  const near=(x,y)=>Math.abs(x-y)<=tolerance
  // A timing line must recur in independent IQ windows. Requiring strength
  // as well as repeatability avoids picking the tallest bin of pure noise.
  const clocks=samples.map(t=>{
    if(t.contrast<=6)return []
    const lines=t.clock.filter(([f,p])=>p>.005&&f>=200&&f<=width*1.2)
    // On narrow BPSK the timing line sometimes drops below random data
    // peaks. Look for the same periodicity on either side of the squared carrier.
    if(t.second[0][1]>.28){
      for(const [f,p] of t.second.slice(1)){
        const d=Math.abs(f-t.second[0][0])
        if(p>.002&&d>=200&&d<=width*1.2)lines.push([d,p])
      }
    }
    return lines
  })
  const candidates=clocks.flat().map(([f])=>{
    const votes=clocks.map(lines=>lines.find(([x])=>near(f,x)))
    const hits=votes.filter(Boolean)
    return {votes,count:hits.length,power:hits.reduce((sum,v)=>sum+v[1],0)}
  }).sort((a,b)=>b.count-a.count||b.power-a.power)
  const votes=candidates[0]?.votes||[]
  const rate=median(votes.filter(Boolean).map(v=>v[0]))
  const strong=samples.filter((_,i)=>votes[i])
  const matched=strong.length
  result.windows=matched
  result.resolution=samples[0].step
  result.contrast=median(samples.map(t=>t.contrast))
  if(matched<2||rate<200||rate>width*1.2)return result
  // Two strong tones in the squared signal separated by the symbol clock
  // support MSK. A dominant single tone supports binary phase modulation.
  const msk=strong.filter(t=>t.second[1][1]>.09&&near(Math.abs(t.second[0][0]-t.second[1][0]),rate))
  const binary=strong.filter(t=>t.second[0][1]>.28&&t.second[1][1]<.08&&t.fourth[0][1]>.08&&
    near(t.fourth[0][0]/2,t.second[0][0])&&t.variation>.18)
  const quad=strong.filter(t=>t.second[0][1]<.08&&t.fourth[0][1]>.07)
  const [kind,count]=[['MSK',msk.length],['BPSK',binary.length],['QPSK-like',quad.length]].sort((a,b)=>b[1]-a[1])[0]
  result.rate=Math.round(rate)
  if(count<2)return result
  result.modulation=kind
  result.confidence=count===3&&tolerance<=4?'High':'Moderate'
  if(kind!=='BPSK')return result
  const ref=profile===33278&&references[freq]
  if(ref&&tolerance<8&&near(rate,ref[0])){
    result.service=ref[1]
    result.source=ref[2]
  }else if(tolerance<8&&[609,1219,2438,4876].some(r=>near(rate,r))){
    result.service='Possible positioning corrections'
  }
  return result
}
