import assert from 'node:assert/strict'
import {flightLookup} from '../flight.mjs'

const now=1797432050000
const aircraft={registration:'G-TEST',mode_s:'ABC123',type:'Example'}
const report={r:'G-TEST',hex:'abc123',flight:'XYZ123 ',seen:8,gs:430,alt_baro:30000}
const route={callsign_icao:'XYZ123',origin:{iata_code:'AAA'},destination:{iata_code:'BBB'}}
function setup(ac=[report],registry=aircraft,feedTime=now){
 const urls=[]
 const lookup=flightLookup(async url=>{
  urls.push(url)
  if(url.includes('/aircraft/')){
   if(registry===null)throw Error('Offline')
   return Response.json({response:{aircraft:registry}})
  }
  if(url.includes('/callsign/'))return Response.json({response:{flightroute:route}})
  if(ac===null)throw Error('Offline')
  return Response.json({now:feedTime,ac})
 },()=>now)
 return {urls,lookup}
}
const input={reg:'GTEST',aes:'ABC123',messages:[{body:'PRIVATE'}]}
const {urls,lookup}=setup()
const hit=await lookup(input)
assert.equal(hit.report.callsign,'XYZ123')
assert.equal(hit.report.observed,now-8000)
assert.equal(hit.route.destination,'BBB')
assert.equal(hit.aircraft.type,'Example')
await lookup(input)
assert.equal(urls.length,3)
assert.ok(!urls.join('').includes('PRIVATE'))
for(const ac of [[],null,[report,report],[{...report,hex:'aaaaaa'}],[{...report,r:'OTHER'}],[{...report,seen:181}]]){
 const result=await setup(ac).lookup(input)
 assert.ok(!result.report&&!result.route&&result.aircraft&&result.notes.length)
}
assert.ok(!(await setup([report],aircraft,now-400000).lookup(input)).report)
assert.ok((await setup([report],null).lookup(input)).report)
assert.ok((await setup().lookup({aes:'ABC123'})).tentative)
await assert.rejects(lookup({aes:'../bad'}))
console.log('Flight match, stale reports, ambiguity, failures and cache checks passed')

{
 let time=now,calls=0
 const check=flightLookup(async url=>{
  if(url.includes('adsb.lol'))calls++
  return Response.json({ac:[]})
 },()=>time)
 for(let n=0;n<450;n++){
  await check({reg:'T'+n})
  time+=2000
 }
 const pending=await check({reg:'T500'},true)
 assert.ok(pending.directoryOnly)
 assert.equal(calls,450)
 assert.ok((await check({reg:'T500'})).limited)
 time+=86400000
 await check({reg:'T501'})
 assert.equal(calls,451)
 console.log('Directory-only auto enrichment, manual lookup and budget recovery passed')
}

import {stationEnrichment} from '../enrich-queue.mjs'
{
 let time=10000000
 const calls=[]
 const station=stationEnrichment(async (id,automatic)=>{
  calls.push({id,automatic})
  return {aircraft:{reg:id.reg},notes:[]}
 },()=>time)
 const rows=['AA','BB','CC'].map(reg=>({reg,key:'reg-'+reg,time:1}))
 // No viewer or status request is needed to drain the queue.
 for(let i=0;i<3;i++){
  await station.step(1,rows)
  time+=1500
 }
 const first=station.changes(1,0)
 assert.equal(first.revision,3)
 assert.deepEqual(station.changes(1,0),first)
 assert.equal(station.changes(2,0).revision,0)
 assert.equal(calls.length,3)
 assert.ok(calls.every(c=>c.automatic))
 await station.step(1,rows)
 assert.equal(calls.length,3)
 const a=station.check(1,rows[0])
 const b=station.check(1,rows[0])
 assert.equal(a,b)
 await a
 assert.deepEqual(Object.keys(station.changes(1,3).results),['reg-AA'])
 assert.equal(calls.length,4)
 time+=1800001
 rows[2].time=time
 await station.step(1,rows)
 assert.equal(calls.at(-1).id.reg,'CC')
 assert.equal(calls.length,5)
 console.log('Unattended enrichment, shared cache, profile isolation, refresh and deduplication passed')
}

import fs from 'node:fs'
import {flightCache} from '../flight-cache.mjs'
{
 const dir=fs.mkdtempSync('build/flight-test-')
 try{
  const file=dir+'/flight-cache.jsonl'
  let time=now
  const clock=()=>time,urls=[]
  const request=async url=>{
   urls.push(url)
   if(url.includes('/aircraft/'))return Response.json({response:{aircraft}})
   if(url.includes('/callsign/'))return Response.json({response:{flightroute:route}})
   return Response.json({now:time,ac:[report]})
  }
  function restart(){
   const store=flightCache(file,clock)
   return stationEnrichment(flightLookup(request,clock,store),clock,store)
  }
  const row={...input,key:'reg-GTEST',flight:'XYZ123',time}
  await restart().step(1,[row])
  assert.equal(urls.length,2)
  assert.ok(!urls.some(url=>url.includes('adsb.lol')))
  assert.ok(!fs.readFileSync(file,'utf8').includes('PRIVATE'))
  fs.appendFileSync(file,'{"incomplete":')
  const station=restart()
  await station.step(1,[])
  assert.equal(station.status(1).revision,0)
  await station.step(1,[row])
  assert.equal(station.changes(1,0).results[row.key].data.route.destination,'BBB')
  assert.equal(station.status(2,[row]).revision,0)
  await station.check(1,row)
  assert.equal(urls.length,3)
  time+=1800001
  await restart().step(1,[{...row,time}])
  assert.equal(urls.length,3)
  time+=86400001
  const fresh=restart()
  assert.equal(fresh.status(1,[row]).revision,0)
  await fresh.step(1,[row])
  assert.equal(urls.length,4)
  assert.ok(urls.at(-1).includes('/callsign/'))
  time+=90*86400000
  await restart().step(1,[{...row,time}])
  assert.equal(urls.length,6)
  const store=flightCache(file,clock)
  store.put('budget',Array(450).fill(time-2000),time+86400000)
  const limited=flightLookup(request,clock,flightCache(file,clock))
  assert.ok((await limited({reg:'N100AA'})).limited)
  console.log('Flight cache restart, empty history, partial write, expiry and ADS-B budget passed')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}

import {paidFlights} from '../paid-flights.mjs'
{
 const limited={limited:true,notes:['ADS-B limit'],aircraft:{reg:'G-TEST',hex:'ABC123'}}
 const key='synthetic-test-key'
 for(const id of ['fr24','fa']){
  const cache=new Map(),store={get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)}
  let saved={},calls=0
  const request=async(url,opts)=>{
   calls++
   assert.ok(!url.includes(key))
   assert.equal(opts.redirect,'error')
   if(id==='fr24'){
    assert.equal(opts.headers.Authorization,'Bearer '+key)
    assert.equal(new URL(url).searchParams.get('registrations'),'G-TEST')
    return Response.json({data:[{reg:'G-TEST',hex:'abc123',flight:'XY123',timestamp:new Date(now).toISOString()}]})
   }
   assert.equal(opts.headers['x-apikey'],key)
   assert.equal(new URL(url).searchParams.get('ident_type'),'registration')
   return Response.json({flights:[{registration:'GTEST',actual_off:new Date(now-30000).toISOString(),ident_iata:'XY123'}]})
  }
  const init=()=>paidFlights(saved,c=>{saved=c},store,request,()=>now)
  const api=init()
  assert.equal(await api.lookup(limited,input,true),limited)
  api.configure({id,key,limit:1,automatic:false})
  assert.equal(await api.lookup(limited,input,true),limited)
  assert.equal(calls,0)
  api.configure({id,limit:1,automatic:true,rate:0.01,budget:1})
  assert.equal(api.eligible(),id==='fa')
  const result=await api.lookup(limited,input,false)
  assert.equal(result.route.number,'XY123')
  assert.equal(init().eligible(),false)
  assert.equal((await init().lookup(limited,input,false)).route.number,'XY123')
  await init().lookup({limited:true,notes:[]},{reg:'N456CD'},false)
  assert.equal(calls,1)
  assert.ok(!JSON.stringify([api.status(),result,...cache]).includes(key))
  api.configure({id:''})
  assert.ok(!saved.key)
 }
 const config={id:'fr24',key,automatic:false,limit:10,price:1,ceiling:10}
 for(const status of [200,401,429]){
  const api=paidFlights(config,()=>{},new MapStore(),async()=>Response.json({data:[{reg:'OTHER',timestamp:new Date(now).toISOString()}]},{status}),()=>now)
  const result=await api.lookup(limited,input,false)
  assert.ok(!result.report)
  assert.equal(!!api.status().warning,status!==200)
 }
 function MapStore(){this.get=()=>undefined;this.put=()=>{}}
 console.log('Paid provider opt-in, authentication, identity, caching, budget, backoff and removal passed')
}

{
 let time=Date.UTC(2026,0,3),calls=0,config={}
 const clock=()=>time
 const map=new Map()
 const store={get:k=>map.get(k)?.until>time?map.get(k).value:undefined,put:(k,value,until)=>map.set(k,{value,until})}
 const init=()=>paidFlights(config,c=>{config=c},store,async()=>{
  calls++
  return Response.json({flights:[{registration:'GTEST',actual_off:new Date(time-300000).toISOString(),
   estimated_on:new Date(time+7200000).toISOString(),ident_iata:'XY'+calls}]})
 },clock)
 const api=init(),settings={id:'fa',key:'synthetic-key',automatic:true,limit:20,rate:0.005,budget:0.015}
 const base={directoryOnly:true,notes:[]}
 api.configure({...settings,rate:0})
 await api.lookup(base,input,true)
 assert.equal(calls,0)
 api.configure(settings)
 const row={...input,flight:'XY1'}
 assert.equal((await api.lookup(base,row,true)).route.number,'XY1')
 time+=3600000
 await init().lookup(base,row,true)
 assert.equal(calls,1)
 time+=3600001
 await init().lookup(base,row,true)
 assert.equal(calls,2)
 time+=6000
 await init().lookup(base,{...row,flight:'XY3'},true)
 assert.equal(calls,3)
 const reset=init()
 reset.configure({id:''})
 reset.configure(settings)
 assert.equal(init().status().spent,0.015)
 await init().lookup(base,{...input,flight:'XY4'},true)
 assert.equal(calls,3)
 time=Date.UTC(2026,1,1)
 assert.equal(init().status().spent,0)
 await init().lookup(base,row,true)
 assert.equal(calls,4)
 console.log('ETA, changed flight, zero rate, persistent monthly cap and UTC rollover passed')
}

{
 let time=Date.UTC(2026,1,1),saved={},calls=0
 const clock=()=>time
 const settings={id:'fa',key:'synthetic-key',automatic:true,limit:100,rate:0.005,budget:2}
 const base={limited:true,directoryOnly:true,notes:[]}
 const row=n=>({reg:'N'+(1000+n)})
 const cache=new Map()
 const store={get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)}
 const init=()=>paidFlights(saved,c=>{saved=structuredClone(c)},store,async url=>{
  calls++
  assert.equal(new URL(url).searchParams.get('max_pages'),'1')
  return Response.json({flights:[]})
 },clock)
 const api=init()
 api.configure(settings)
 await Promise.all([api.lookup(base,row(0),true),api.lookup(base,row(0),false)])
 assert.equal(calls,1)
 time+=5999
 assert.equal(api.eligible(),false)
 assert.equal(await api.lookup(base,row(1),true),base)
 time++
 assert.equal(api.eligible(),true)
 await api.lookup(base,row(1),true)
 const batch=await Promise.all(Array.from({length:13},(_,i)=>api.lookup(base,row(i+2),false)))
 assert.equal(batch.filter(v=>v.paidDeferred).length,5)
 assert.equal(calls,10)
 assert.equal(api.status().spent,0.05)
 assert.equal(api.status().minute.used,10)
 assert.equal((await api.lookup(base,row(0),false)).provider,'FlightAware')
 api.configure({id:''})
 api.configure(settings)
 time+=53999
 assert.equal((await init().lookup(base,row(22),false)).retryAfter,1)
 assert.equal(calls,10)
 time++
 await init().lookup(base,row(22),false)
 assert.equal(calls,11)
 assert.equal(init().status().minute.used,10)
 assert.ok((await init().lookup(base,row(23),false)).paidDeferred)
 console.log('Shared FlightAware rolling limit, concurrency, pacing, caching, settings and restart passed')
}

{
 for(const header of ['120',new Date(Date.UTC(2026,1,1,0,2)).toUTCString(),null]){
  let time=Date.UTC(2026,1,1),calls=0,saved={}
  const clock=()=>time
  const start=()=>paidFlights(saved,c=>{saved=c},{get(){},put(){}},async()=>{
   calls++
   return calls===1?new Response(null,{status:429,headers:header?{'Retry-After':header}:{}}):Response.json({flights:[]})
  },clock)
  const api=start()
  api.configure({id:'fa',key:'synthetic-key',automatic:true,limit:20,rate:0.005,budget:1})
  const base={limited:true,directoryOnly:true,notes:[]}
  const rows=[{key:'first',reg:'N101',time},{key:'second',reg:'N102',time}]
  const station=stationEnrichment((id,auto)=>start().lookup(base,id,auto),clock)
  await station.step(1,rows,true)
  assert.equal(start().eligible(),false)
  time+=2000
  const deferred=await station.check(1,rows[0])
  assert.equal(deferred.retryAfter,(header?120000:900000)-2000)
  await station.step(1,rows,start().eligible())
  assert.ok(station.changes(1,0).results.second.data.directoryOnly)
  assert.equal(calls,1)
  assert.equal(start().status().monthly,1)
  time+=deferred.retryAfter
  assert.equal(start().eligible(),true)
  await station.step(1,rows,start().eligible())
  assert.equal(calls,2)
  // Both directory-only entries are eligible again. Queue order can change
  // while the free worker continues during the pause.
  time+=6000
  await station.step(1,rows,start().eligible())
  assert.equal(calls,3)
  for(const row of rows)assert.equal(station.changes(1,0).results[row.key].data.provider,'FlightAware')
 }
 console.log('FlightAware 429 recovery, Retry-After formats, persisted cooldown and uninterrupted free queue passed')
}
