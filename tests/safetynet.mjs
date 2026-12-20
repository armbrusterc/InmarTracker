import assert from 'node:assert/strict'
import {createSocket} from 'node:dgram'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {areaOutline,areaPath,areaView,safetyNetArea,messagePositions,messageView} from '../safetynet-geo.mjs'
import {safetyNetMessage,safetyNetInbox,startSafetyNet} from '../safetynet.mjs'

const fixture={pkt_name:'EGC Message',descriptor:{type:0x32},continuation:false,presentation:0,
 service_code_b:0x31,priority_b:1,address_raw:[0x31,4,0,0],message_sequence_number:234,repetition_number:0,
 message:'SYNTHETIC TEST ONLY\r\n<test: do not render this as HTML>'}
assert.equal(safetyNetMessage(fixture).area,'NAVAREA / METAREA')
assert.match(safetyNetMessage(fixture).body,/ONLY\n<test/)
assert.deepEqual(safetyNetMessage(fixture).region,{kind:'named',label:'NAVAREA / METAREA IV'})
assert.deepEqual(safetyNetArea(0x31,[0,4,0,0]),{kind:'named',label:'NAVAREA / METAREA IV'})
assert.equal(safetyNetArea(0x31,[0,4,0]),null)
assert.equal(safetyNetArea(0x31,[0x31,22,0,0]),null)
assert.deepEqual(safetyNetArea(0x13,[0x13,4,0xc1,0xc5,0,0]),
 {kind:'named',label:'NAVAREA / METAREA IV · Coastal A',subject:'Meteorological forecasts'})
// IMO examples: 60N 010W +30° N/+25° E; 56N 034W radius 35 NM.
const rect=safetyNetArea(0x04,[0x04,60,10,0x80|30,25,0,0])
assert.deepEqual(rect,{kind:'rectangle',south:60,west:-10,north:90,east:15})
assert.deepEqual(areaOutline(rect),[[-10,60],[15,60],[15,90],[-10,90]])
const round=safetyNetArea(0x14,[0x14,56,34,0x80,35,0,0])
assert.deepEqual(round,{kind:'circle',lat:56,lon:-34,radius:35})
assert.equal(areaOutline(safetyNetArea(0x14,[0x14,0,0,0,0,0,0])).length,0)
assert.ok(Math.abs(areaOutline(round)[0][1]-56.583)<.002)
assert.deepEqual(safetyNetArea(0x24,[0x24,0x80|38,164,3,231,0,0]),{kind:'circle',lat:-38,lon:164,radius:999})
assert.equal(safetyNetArea(0x04,[0x04,60,10,0x80|31,25,0,0]),null)
assert.equal(safetyNetArea(0x44,[0x44,0,181,0,1,0,0]),null)
const wrapped=areaOutline({kind:'circle',lat:10,lon:179,radius:350})
assert.ok(Math.max(...wrapped.map(([lon])=>lon))>180)
assert.ok(Math.max(...wrapped.map(([lon])=>lon))-Math.min(...wrapped.map(([lon])=>lon))<16)
assert.ok(areaView(wrapped)[2]<100)
assert.match(areaPath(wrapped),/^M.+Z$/)

const rejects=[
 {...fixture,pkt_name:'Full Message'}, {...fixture,pkt_name:undefined}, {...fixture,data:[60]},
 {...fixture,descriptor:{type:0x31}}, {...fixture,continuation:true},
 {...fixture,packet_sequence_number:1}, {...fixture,service_code_b:2}, {...fixture,service_code_b:31},
 {...fixture,address_raw:[0]}, {...fixture,address_raw:[0,0,0,256]}, {...fixture,presentation:1},
 {...fixture,priority_b:4}, {...fixture,message_sequence_number:-1}, {...fixture,repetition_number:32},
 {...fixture,message:' '}, {...fixture,message:'\0garbage'}, {...fixture,message:'x'.repeat(8193)}, null
]
for(const packet of rejects)assert.equal(safetyNetMessage(packet),undefined)
for(const [code,len] of [[0x04,7],[0x13,6],[0x14,7],[0x24,7],[0x31,4],[0x34,7],[0x44,7]]){
 const withCode={...fixture,service_code_b:code}
 assert.ok(safetyNetMessage({...withCode,address_raw:Array(len).fill(0)}))
 assert.equal(safetyNetMessage({...withCode,address_raw:Array(len-1).fill(0)}),undefined)
}
let now=1000
const inbox=safetyNetInbox('Synthetic receiver',()=>now)
assert.equal(inbox.accept(rejects[0]),false)
inbox.accept(fixture)
now++
inbox.accept({...fixture,repetition_number:1,address_raw:[0x31,4,22,99]})
assert.equal(inbox.snapshot()[0].count,2)
assert.equal(inbox.snapshot()[0].firstSeen,1000)
assert.equal(inbox.snapshot()[0].lastSeen,1001)
inbox.accept({...fixture,message:'SYNTHETIC REVISION'})
inbox.accept({...fixture,address_raw:[0x31,9,0,0]})
inbox.accept({...fixture,source:{station_id:'other'}})
assert.equal(inbox.snapshot().length,4)
now+=6*60*60*1000
inbox.accept(fixture)
assert.equal(inbox.snapshot().length,5)
assert.equal(inbox.snapshot()[0].count,1)
for(let i=0;i<125;i++)inbox.accept({...fixture,message_sequence_number:1000+i})
assert.equal(inbox.snapshot().length,100)
const resumed=safetyNetInbox('Synthetic receiver',()=>now)
resumed.restore(inbox.snapshot())
assert.deepEqual(resumed.snapshot(),inbox.snapshot())
resumed.accept({...fixture,message_sequence_number:1124})
assert.equal(resumed.snapshot()[0].count,2)
assert.equal(safetyNetInbox().snapshot().length,0)
assert.equal(startSafetyNet().snapshot().status,'disabled')
assert.equal(startSafetyNet({port:'8770oops'}).snapshot().status,'invalid port')

const probe=createSocket('udp4')
probe.bind(0,'127.0.0.1')
await once(probe,'listening')
const port=probe.address().port
const occupied=startSafetyNet({port})
async function until(ok){
 for(let i=0;i<100&&!ok();i++)await wait(10)
 assert.ok(ok())
}
try{
 await until(()=>occupied.snapshot().status==='port already in use')
}finally{occupied.close()}
await new Promise(resolve=>probe.close(resolve))

const listener=startSafetyNet({port,channel:'Synthetic receiver'})
const send=createSocket('udp4')
try{
 await until(()=>listener.snapshot().status==='listening')
 for(const packet of ['not json',...rejects.map(p=>JSON.stringify(p)),JSON.stringify(fixture),JSON.stringify(fixture)]){
   await new Promise((resolve,reject)=>send.send(Buffer.from(packet),port,'127.0.0.1',err=>err?reject(err):resolve()))
 }
 await until(()=>listener.snapshot().rows[0]?.count===2)
 assert.equal(listener.snapshot().rows.length,1)
 assert.equal(listener.snapshot().channel,'Synthetic receiver')
}finally{send.close();listener.close()}
console.log('SafetyNET public-route validation, repeat folding, bounds and local UDP passed')

// Synthetic maritime text. The regional limits must not create a marker.
const bulletin='RIGLIST. NORTH OF 65N, EAST OF 5W.\n71-21.60N 022-09.30E - TEST RIG\n66-00.00N 006-00.00E - TEST TWO'
const rigs=messagePositions(bulletin)
assert.equal(rigs.length,2)
assert.equal(rigs[0].label,'TEST RIG')
assert.equal(rigs[0].lat,71.36)
assert.equal(rigs[0].lon,22.155)
assert.equal(bulletin.slice(rigs[1].start,rigs[1].end),rigs[1].raw)
const [beacon]=messagePositions('EMERGENCY LOCATOR TRANSMITTER AT 27 24.00N\n067 21.00W')
assert.equal(beacon.label,'Beacon position')
assert.equal(beacon.lat,27.4)
assert.equal(beacon.lon,-67.35)
const [sar]=messagePositions('LAT 29 57 36 S LONG 049 21 00 W')
assert.ok(Math.abs(sar.lat+29.96)<1e-8)
assert.equal(sar.lon,-49.35)
assert.equal(messagePositions("12°30′S, 023°15′E")[0].lat,-12.5)
for(const invalid of ['91-00.00N 006-13.42W','90-01.00N 006-13.42W','32 60 S 056 01 E',
 '29 57 60 S LONG 049 20 00 W','32.0N 180.1W','1.5N','11N 004E','031-02.12N 045-32.33W']){
 assert.equal(messagePositions(invalid).length,0,invalid)
}
assert.deepEqual(messageView(rect,[]),areaView(rect))
const seam=messagePositions('12.1S 179.5E / 12.2S 179.6W')
assert.equal(seam.length,2)
assert.ok(messageView([],seam)[2]<10)
assert.ok(messageView([],rigs,0)[2]<messageView([],rigs)[2])
console.log('SafetyNET text coordinates, labels, invalid pairs and wrapped map views passed')
