import assert from 'node:assert/strict'
import {receiverHealth,aeroHealth} from '../health.mjs'

let now=0
const h=receiverHealth(1000,0,()=>now)
function run(seconds,bytes){
  let trips=0
  for(let i=0;i<seconds;i++){
    now+=1000
    h.feed(bytes)
    if(h.tick())trips++
  }
  return trips
}
h.feed(1000)
assert.equal(run(9,1000),0)
assert.equal(h.snapshot().level,'measuring')
assert.equal(run(1,1000),0)
assert.equal(h.snapshot().level,'good')
assert.equal(run(20,950),0)
assert.equal(h.snapshot().level,'warn')
assert.equal(run(3,100),0)
assert.equal(run(15,1000),0)
assert.equal(h.snapshot().level,'good')
assert.equal(run(32,250),1)
assert.equal(h.snapshot().lastPercent,25)
h.reset()
assert.equal(run(60,100),0)
assert.equal(h.snapshot().restarts,1)
assert.equal(run(65,100),1)
h.reset()
assert.equal(run(140,1000),0)
const burst=receiverHealth(1000,2100,()=>now)
for(let i=0;i<100;i++){
  now+=1000
  if(i%2===0)burst.feed(2000)
  assert.equal(burst.tick(),false)
}
assert.equal(burst.snapshot().level,'good')
const a={channels:[{last:0,confirmed:false}]}
assert.equal(aeroHealth(a,true,now).label,'Searching')
a.channels[0]={last:now,confirmed:true,live:true}
assert.equal(aeroHealth(a,true,now).level,'good')
a.channels[0].live=false
assert.equal(aeroHealth(a,true,now+13000).label,'Lock lost')
assert.equal(aeroHealth(a,false,now+13000).label,'Standby')
assert.equal(aeroHealth({...a,error:'worker exited'},true).level,'bad')
console.log('RX health, warmup, brief dips, watchdog cooldown, burst delivery and decoder status passed')
