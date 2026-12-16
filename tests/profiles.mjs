import assert from 'node:assert/strict'
import {profiles,centerFor,advertised,frequencies} from '../profiles.mjs'
import {monitor} from '../plan.mjs'
import {decoderGroups} from '../decoder.mjs'
import {label} from '../labels.mjs'

for(const [profile,count] of [[25153,6],[28628,20],[28899,20],[33278,17],[39215,6],[50319,10]]){
  const wide={profile,rate:2400000},narrow={profile,rate:1000000}
  const m=monitor(centerFor(profile,wide),{},null,wide)
  assert.equal(m.channels.length,count)
  assert.deepEqual(m.channels.map(c=>[c.freq,c.rate]),profiles[profile].p)
  assert.equal(label(m.channels[0].freq,frequencies(profile,[])),'P1')
  assert(monitor(centerFor(profile,narrow),{},null,narrow).channels.length>=monitor(1545500000,{},null,narrow).channels.length)
}
const heard=[],m=monitor(1545500000,{},null,{profile:33278,rate:2400000},heard)
const freq=1545325000,n=(freq-1510000000)/2500
const line='TABLE 1545110000 5 0 43 '+(n>>8)+' '+(n&255)+' 0 0 0 0'
assert.deepEqual(m.accept(line),[])
assert.equal(m.accept(line)[0].freq,freq)
assert.equal(m.accept(line).length,0)
assert.equal(heard.length,1)
assert.equal(heard[0].ges,43)
assert.equal(heard[0].verified,undefined)
const probe=m.channels.find(c=>c.freq===freq)
assert.deepEqual(decoderGroups([probe]),[[freq,600],[freq,1200]])
for(let i=0;i<3;i++)m.accept(freq+' 1 0 0 0',Date.now(),600)
assert.equal(heard[0].rate,600)
assert.deepEqual(decoderGroups([probe]),[[freq,600]])
assert(heard[0].verified)
assert.equal(monitor(1545500000,{},null,undefined,heard).channels.length,18)
assert.equal(monitor(1545500000).channels.length,17)
assert.equal(advertised(5,[2,43,n>>8,n&255,0,0,0,0]).length,0)
assert.equal(advertised(12,[0,16,0,0,n>>8,n&255,0,0])[0].freq,freq)
assert.equal(advertised(12,[0,16,0,0,0,0,0,0]).length,0)
console.log('Six satellite profiles, system table discovery and independent channel verification passed')

import {reconcile} from '../network-table.mjs'
const orbits=[{id:33278,longitude:-98},{id:25153,longitude:-53.7},{id:28899,longitude:143.4},{id:40384,longitude:-55}]
const db={33278:[],tables:{33278:[]}}
const route=()=>reconcile(db,orbits,1000)
const source=monitor(1545500000,{},null,{profile:33278},db[33278],()=>{},db.tables[33278],route)
const table='TABLE 1545020000 12 20 27 121 204 54 182 54 254'
source.accept(table,999)
assert.equal(route()[0].reason,'Awaiting repeat')
source.accept(table,1000)
assert.deepEqual(db[25153].map(r=>r.freq),[1545015000,1545195000])
assert.equal(db[33278].length,0)
assert.equal(source.channels.length,17)
const remote=monitor(1545500000,{},null,{profile:25153},db[25153])
assert.equal(remote.channels.filter(c=>c.learned).length,2)
assert.equal(db[25153][0].verified,undefined)
const uncertain=structuredClone(db)
assert.equal(reconcile(uncertain,[...orbits,{id:50319,longitude:-54}],1000)[0].reason,'Ambiguous slot')
assert.equal(uncertain[25153].length,0)
assert.equal(reconcile(db,orbits,1000+7*86400000).length,0)
assert.equal(db[25153].length,0)
assert.equal(advertised(12,[0,16,0,240,54,182,0,0])[0].longitude,null)
console.log('Network ID, west longitude, profile routing, ambiguity and expiration passed')

import {reconnect} from '../reconnect.mjs'
let tries=0
await reconnect(new AbortController().signal,async()=>{
  if(!tries++)throw Object.assign(Error('host down'),{code:'EHOSTDOWN'})
},()=>{},async ms=>assert.equal(ms,2000))
assert.equal(tries,2)
