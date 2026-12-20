import assert from 'node:assert/strict'
import {aimMeter,aimLevel,phoneDirection,azDelta,references} from '../aiming.mjs'
assert.equal(azDelta(1,359),2)
assert.equal(azDelta(358,2),-4)
const s={rate:2400000,hz:1545500000}
const refs=references({p:[[1545200000,600],[1544900000,600],[1545800000,1200]],egc:[1537700000]},s)
assert.equal(refs.length,3)
const bins=new Float32Array(4096).fill(-80)
bins[2048]=20
bins[1536]=-60
assert.equal(aimLevel(bins,s.hz,s.rate,refs),0)
assert.equal(aimLevel(bins,s.hz,s.rate,refs.slice(0,1)),20)
bins[1024]=-64
assert.equal(aimLevel(bins,s.hz,s.rate,refs),16)
const update=aimMeter()
for(let i=0;i<6;i++)update(17,i*100)
const down=update(5,600)
assert.equal(down.best,17)
assert.ok(down.level<17&&down.level>5)
assert.equal(update(3,3000).best,0)
const e={alpha:270,beta:120,gamma:0}
assert.equal(phoneDirection(e).az,null)
const east=phoneDirection({...e,absolute:true})
assert.equal(east.az,90)
assert.ok(Math.abs(east.elevation-30)<.001)
assert.equal(phoneDirection({...e,webkitCompassHeading:195}).az,195)
assert.equal(phoneDirection({...e,webkitCompassHeading:195,webkitCompassAccuracy:-1}).az,null)
assert.equal(phoneDirection({...e,beta:0,absolute:true}).az,null)
assert.equal(phoneDirection({...e,beta:null}),null)
console.log('Aim reference, peak hold, heading and tilt checks passed')
