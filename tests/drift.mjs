// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {measureOffset,frequencyControl,rfPosition} from '../offset.mjs'
import {tuning,startPath,fftSize} from '../tuning.mjs'
import {monitor} from '../plan.mjs'
import {decoder} from '../decoder.mjs'

const s={hz:1545500000,rate:2399990,device:'plutosdr',selector:'ip:192.0.2.1',gain:300,agc:false,bw:0,profile:33278}
const log=monitor(s.hz,{},null,s)
const refs=log.channels.filter(c=>c.rate===600).slice(0,5)
function peaks(shift,count=5){
 const bins=new Float32Array(fftSize(s.rate)).fill(-95)
 for(const {freq} of refs.slice(0,count)){
   const peak=(freq+shift-s.hz)*bins.length/s.rate+bins.length/2
   for(let j=Math.floor(peak)-2;j<=Math.ceil(peak)+2;j++)bins[j]=Math.max(bins[j],-58-10*(peak-j)**2)
 }
 return measureOffset(bins,s,log.channels)
}
assert.equal(peaks(0,2),null)
assert.equal(peaks(0).hz,0)
assert.equal(peaks(-1540).hz,-1540)
assert.equal(peaks(2040).hz,2040)

let now=0
const control=frequencyControl(s.hz,null,()=>now,()=>now)
function run(value,n){
 let changes=0
 for(let i=0;i<n;i++){now+=250;if(control.update(value==null?null:peaks(value)))changes++}
 return changes
}
assert.equal(run(null,10),0)
assert.equal(run(-1540,4),0)
assert.equal(run(-1540,1),1)
assert.equal(control.offset,-1540)
assert.equal(run(800,3),0)
assert.equal(run(-1490,55),0)
assert.equal(run(null,20),0)
assert.equal(control.offset,-1540)
assert.equal(control.snapshot().measured,null)
assert.equal(run(1050,5),1)
assert.equal(control.setManual(-1),true)
assert.equal(control.offset,-1545)
assert.equal(run(1050,60),0)
assert.equal(control.setManual(undefined),true)
assert.equal(control.offset,1050)
assert.equal(run(0,3000),1)
assert.equal(control.snapshot().history.length,120)
for(const ppm of [0,-0.997,1.52]){
 const params=new URLSearchParams(startPath({...s,mskPpm:ppm}).split('?')[1])
 assert.equal(tuning(params,['plutosdr']).mskPpm,ppm)
}
for(const value of ['NaN','',-21,'Infinity'])assert.throws(()=>tuning(new URLSearchParams({...s,mskPpm:value}),['plutosdr']))

const workers=[]
function spawn(_,args){
 const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),args,
   kill(){this.killed=true;this.emit('exit')}})
 workers.push(child)
 return child
}
const bank=decoder(s.hz,log,s,0,spawn)
const wide=workers.find(w=>w.args[2]===10500)
const narrow=workers.find(w=>w.args[2]===600)
for(const child of [wide,narrow])for(let i=0;i<3;i++)child.stdout.write(child.args[1]+' 81\n')
const before=bank.snapshot()
assert.equal(before.channels.filter(c=>c.live).length,2)
bank.resync(-1540)
assert.equal(narrow.killed,true)
assert.ok(!wide.killed)
assert.equal(bank.snapshot().workers,before.workers)
assert.equal(bank.snapshot().error,'')
assert.deepEqual(bank.snapshot().channels.filter(c=>c.live).map(c=>c.freq),[wide.args[1]])
narrow.stdout.write(narrow.args[1]+' 81\n')
assert.equal(bank.snapshot().tTotal,6)
const replacement=workers.find(w=>!w.killed&&w.args[2]===600)
assert.equal(replacement.args[0],s.hz+1540)
replacement.stdout.write(replacement.args[1]+' 81\n')
assert.equal(bank.snapshot().tTotal,7)
assert.equal(rfPosition(refs[0],-1540),refs[0].freq-1540)
bank.close()
console.log('Continuous Aero correction, holdover, PPM overrides and selective MSK resync passed')
