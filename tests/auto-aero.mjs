import assert from 'node:assert/strict'
import {automaticTests,candidates} from '../auto-aero.mjs'
import {diagnostic} from '../probe.mjs'
import {monitor} from '../plan.mjs'
import {frequencies} from '../profiles.mjs'
import {setTimeout as wait} from 'node:timers/promises'

const settings={profile:33278,hz:1545500000,rate:2400000}
const freq=1545865000, heard=[], log=monitor(settings.hz,{},null,settings,heard)
const row={id:'U3',first:20,freq:freq+500,width:2500}
const current=(manual=[],calls=[])=>candidates([row],settings,500,log.channels,calls,manual)
assert.equal(current([row]).length,0)
assert.equal(current([],[{rx:freq}]).length,0)
const t=current()[0]
assert.equal(t.freq,freq)
assert.ok(!log.promote(t,600,2))
assert.ok(!log.promote({...t,id:'M2'},600,3))
let busy='',blocked=''
const banks=[]
const run=(s,v,o,notify,_,duration,match)=>diagnostic(s,v,o,notify,(_,monitor)=>{
  banks.push(monitor)
  return {snapshot:()=>({}),close(){},feed(){}}
},30,match)
const control=automaticTests({settings,offset:500,current,blocked:()=>blocked,busy:()=>busy,
  notify(){},promote:log.promote,run})
control.tick()
busy='Manual'
control.tick()
const hit=(bank,n)=>{for(let i=0;i<n;i++)bank.accept(freq+' 1 0 0 0')}
hit(banks[0],3)
busy=''
blocked='Moving'
control.tick()
assert.equal(banks.length,1)
assert.ok(!control.match(t,600,3))
blocked=''
row.first++
assert.ok(!control.match(t,600,3))
control.tick()
banks[1].accept('MSG '+freq+' 1')
hit(banks[1],2)
async function until(done){
  const end=Date.now()+3000
  while(!done()){
    assert.ok(Date.now()<end,'Diagnostic did not advance')
    await wait(5)
  }
}
await until(()=>banks.length>=3)
hit(banks[1],1)
hit(banks[2],2)
assert.equal(heard.length,0)
hit(banks[2],2)
assert.equal(heard.length,1)
assert.equal(heard[0].fromU,'U3')
assert.equal(heard[0].rate,1200)
assert.equal(current().length,0)
assert.ok(!log.promote(t,1200,3))
assert.equal(log.snapshot(true).events.length,0)
assert.ok(log.snapshot(true).channels.find(c=>c.freq===freq).live)
const saved=JSON.parse(JSON.stringify(heard))
assert.ok(frequencies(settings.profile,saved).includes(freq))
assert.ok(!frequencies(settings.profile,[]).includes(freq))
assert.equal(monitor(settings.hz,{},null,settings,saved).channels.find(c=>c.freq===freq).rate,1200)
control.pause()
row.freq+=20000
row.id='U4'
control.tick()
await until(()=>{control.tick();return control.snapshot().rows.some(r=>r.id==="U4"&&!r.running)})
control.tick()
assert.equal(banks.length,6)
assert.equal(control.snapshot().queued,0)
control.pause()
console.log('Automatic AERO testing, cancellation, promotion and reload passed')
