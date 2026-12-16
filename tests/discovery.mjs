import assert from 'node:assert/strict'
import {peaks,survey} from '../discovery.mjs'
import {diagnostic,probeTargets} from '../probe.mjs'
import {fftSize} from '../tuning.mjs'
import {setTimeout as sleep} from 'node:timers/promises'
const s={rate:2400000,hz:1545500000}
for(const rate of [2400000,5000000,8000000,61440000]){
 const bins=new Float32Array(fftSize(rate)).fill(-80)
 const n=bins.length
 bins.fill(-50,n/4,n/4+5)
 bins.fill(-60,n/2-1,n/2+2)
 bins[n/3|0]=-40
 const found=peaks(bins,{...s,rate})
 assert.equal(found.length,1)
 assert.equal(peaks(bins,{...s,rate},[{freq:found[0].freq,rate:600}]).length,0)
 const scan=survey()
 for(let i=0;i<4;i++)scan.feed(found,i*250)
 assert.equal(scan.snapshot(750).length,0)
 scan.feed(found,1000)
 assert.equal(scan.snapshot(1000)[0].id,'U1')
 assert(scan.snapshot(3000)[0].coasting)
 assert.equal(scan.snapshot(14000).length,0)
}
const freq=1545865000
assert.throws(()=>probeTargets([s.hz+s.rate],s))
assert.throws(()=>probeTargets(Array.from({length:13},(_,i)=>freq+i),s))
const launched=[]
const job=diagnostic(s,[freq],0,()=>{},(_,monitor)=>{
 launched.push(monitor.channels[0].rate)
 monitor.accept('MSG '+freq+' 0 44 42')
 monitor.accept(freq+' 1 0 0 0')
 return {snapshot:()=>({}),close(){}}
},5)
for(let i=0;i<100&&job.snapshot().running;i++)await sleep(5)
assert.deepEqual(launched,[600,1200,10500])
assert.deepEqual(job.snapshot().rows[0].counts,{600:1,1200:1,10500:1})
assert(!job.snapshot().running)
console.log('Automatic peak detection, suppression, persistence and diagnostic banks passed')
const stable=survey(),frame=new Float32Array(4096).fill(-80)
frame.fill(-58,900,921)
for(let i=0;i<20;i++){
 const sample=frame.slice()
 sample[902+i%16]=-80
 stable.measure(sample,s,[],i*250)
}
assert.equal(stable.snapshot(4800).length,1)
