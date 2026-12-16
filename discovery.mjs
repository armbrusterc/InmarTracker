import {span} from './tuning.mjs'

// Work on averaged FFT frames. Estimate a local noise floor from adjacent
// blocks so a sloping passband does not turn into a band of false detections.
export function peaks(bins,s,known=[],threshold=9){
  const n=bins.length,step=s.rate/n
  const edge=Math.max(2,Math.ceil((1-span(s)/s.rate*.96)*n/2))
  const block=Math.max(32,Math.round(60000/step))
  const floors=[]
  for(let i=0;i<n;i+=block){
    const a=bins.slice(Math.max(0,i-block),i+2*block).sort()
    floors.push(a[Math.floor(a.length*.3)])
  }
  const out=[]
  for(let i=edge;i<n-edge;i++){
    const floor=floors[Math.floor(i/block)]
    if(!(bins[i]-floor>=threshold))continue
    let lo=i,hi=i
    while(lo>edge&&bins[lo-1]-floor>=6)lo--
    while(hi+1<n-edge&&bins[hi+1]-floor>=6)hi++
    i=hi
    if(hi===lo||lo<=n/2+1&&hi>=n/2-1)continue
    const freq=Math.round(s.hz+((lo+hi)/2-n/2)*step)
    const width=Math.round((hi-lo+1)*step)
    if(known.some(c=>Math.abs(c.freq-freq)<width/2+(c.rate===10500?6500:c.rate===8400?5000:1300)))continue
    let high=-Infinity
    for(let j=lo;j<=hi;j++)high=Math.max(high,bins[j])
    out.push({freq,width,db:Math.round(high-floor)})
  }
  return out.sort((a,b)=>b.db-a.db).slice(0,64)
}

export const nominal=(freq,offset=0)=>Math.round((freq-offset)/2500)*2500

export function survey(identify){
  let rows=[],seq=0,mean,frames=0
  return {
    retire(id){rows=rows.filter(r=>r.id!==id)},
    measure(bins,s,known,now=Date.now()){
      // Smooth only the detector. The waterfall retains the full frame rate.
      if(!mean)mean=bins.slice()
      const weight=1/Math.min(++frames,6)
      for(let i=0;i<bins.length;i++)mean[i]+=(bins[i]-mean[i])*weight
      if(frames>=4)this.feed(peaks(mean,s,known),now)
    },
    feed(found,now=Date.now()){
      const used=new Set()
      const reserved=new Set(rows.map(r=>r.id).filter(Boolean))
      for(const p of found){
        let row=rows.filter(r=>!used.has(r)&&Math.abs(r.freq-p.freq)<Math.max(1600,Math.min(25000,p.width/2)))
          .sort((a,b)=>Math.abs(a.freq-p.freq)-Math.abs(b.freq-p.freq))[0]
        if(!row){row={...p,hits:0,first:now};rows.push(row)}
        used.add(row)
        row.freq=Math.round(.7*row.freq+.3*p.freq)
        row.width=Math.round(.7*row.width+.3*p.width)
        row.db=p.db
        row.last=now
        row.hits++
        if(!row.id&&row.hits>=5&&now-row.first>=900){
          row.id=identify?identify(row,reserved):'U'+(++seq)
          reserved.add(row.id)
        }
      }
      rows=rows.filter(r=>now-r.last<(r.id?12000:750))
    },
    snapshot(now=Date.now()){
      return rows.filter(r=>r.id&&now-r.last<12000).map(r=>({...r,coasting:now-r.last>1500})).sort((a,b)=>a.freq-b.freq)
    }
  }
}
