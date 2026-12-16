import {registration} from './aircraft.mjs'

const day=86400000
const minute=60000,faLimit=10
function retryDelay(header,now){
 const value=header?.trim()
 if(value&&/^\d+$/.test(value)){
  const ms=Number(value)*1000
  if(Number.isSafeInteger(now+ms))return ms
 }
 const date=Date.parse(value)
 return date>now?date-now:900000
}
const names={fr24:'Flightradar24',fa:'FlightAware'}
const str=v=>typeof v==='string'?v.trim().slice(0,64):''
const norm=v=>str(v).toUpperCase().replaceAll('-','')
function parse(id,json,tail,hex,now){
 const fr=id==='fr24'
 const rows=fr?json?.data:json?.flights
 if(!Array.isArray(rows))throw Error()
 const matches=rows.filter(r=>{
  if(norm(fr?r.reg:r.registration)!==norm(tail))return false
  if(fr)return !hex||!r.hex||norm(r.hex)===hex
  const off=Date.parse(r.actual_off)
  return !r.cancelled&&!r.actual_on&&!r.actual_in&&off<=now&&now-off<day
 })
 if(matches.length!==1)return {notes:['No unique active flight for this registration.']}
 const r=matches[0]
 const observed=fr?Date.parse(r.timestamp):now
 if(!Number.isFinite(observed)||now-observed>180000||observed>now+30000)
  return {notes:['Flight position is stale or undated.']}
 const report={observed,reg:tail,hex:fr?str(r.hex):hex,model:str(fr?r.type:r.aircraft_type),
  callsign:str(fr?r.callsign:r.ident_icao||r.ident)}
 if(fr){
  if(Number.isFinite(r.alt))report.altitude=r.alt+' ft'
  if(Number.isFinite(r.gspeed))report.speed=r.gspeed+' kt'
  if(Number.isFinite(r.track))report.track=r.track+'°'
 }
 const airport=a=>str(a?.code_iata||a?.code_icao||a?.code)
 const route=fr?{number:str(r.flight),origin:str(r.orig_iata||r.orig_icao),destination:str(r.dest_iata||r.dest_icao)}:
  {number:str(r.ident_iata),origin:airport(r.origin),destination:airport(r.destination)}
 const arrival=Date.parse(r.estimated_on||r.estimated_in||r.scheduled_on)
 const flightUntil=fr?now+60000:Number.isFinite(arrival)&&arrival>now?Math.min(arrival,now+day):now+1800000
 return {report,route,flightUntil,notes:[]}
}

export function paidFlights(initial,save,store,request=fetch,clock=Date.now){
 let config=initial,blocked='',until=0
 const pending=new Map()
 // Legacy settings only tracked combined daily usage. Conservatively count
 // the last minute of that history once when upgrading.
 function faWindow(now){
  return (config.faCalls??config.calls??[]).filter(t=>now-t<minute).sort((a,b)=>a-b)
 }
 function pacing(now,auto){
  const recent=faWindow(now)
  const windowEnd=recent.length>=faLimit?recent[recent.length-faLimit]+minute:0
  const spaced=auto&&recent.length?recent.at(-1)+minute/faLimit:0
  const resume=Math.max(windowEnd,spaced,config.faResume||0)
  return {recent,wait:Math.max(0,resume-now)}
 }
 function usage(){
  return (config.calls||[]).filter(t=>clock()-t<day)
 }
 // Reserve estimated costs in integer millionths of a US dollar before dispatch.
 function ledger(){
  const month=new Date(clock()).toISOString().slice(0,7)
  return config.ledger?.month===month?config.ledger:{month,spent:0,count:0}
 }
 function affordable(){
  return config.price>0&&ledger().spent+config.price<=config.ceiling
 }
 function status(){
  const now=clock()
  const {recent,wait}=pacing(now,false)
  const rate=config.id==='fa'?{used:recent.length,limit:faLimit,waitSeconds:Math.ceil(wait/1000)}:undefined
  return {minute:rate,id:config.id||'',limit:config.limit||0,used:usage().length,automatic:config.id==='fa'&&!!config.automatic,
   rate:(config.price||0)/1e6,budget:(config.ceiling||0)/1e6,spent:ledger().spent/1e6,monthly:ledger().count,
   name:names[config.id]||'',warning:clock()<until?blocked:config.id&&!affordable()?'Paid requests paused · check monthly cap and rate.':''}
 }
 function configure({id,key,limit,automatic,budget=0,rate=0}){
  if(!['','fr24','fa'].includes(id))throw Error('Unknown provider')
  if(id){
   if(!key&&config.id===id)key=config.key
   if(typeof key!=='string'||!/^\S{8,2048}$/.test(key)||/[^!-~]/.test(key))throw Error('Enter a valid API key')
   if(!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Choose 1–1000 requests per rolling day')
  }
  if(!Number.isFinite(budget)||budget<0||budget>100000||!Number.isFinite(rate)||rate<0||rate>1000)
   throw Error('Invalid estimated price or budget')
  const counters={calls:usage(),ledger:ledger(),faCalls:faWindow(clock()),faResume:config.faResume||0}
  const next=id?{id,key,limit,automatic:id==='fa'&&automatic===true,price:Math.round(rate*1e6),
   ceiling:Math.round(budget*1e6),...counters}:counters
  save(next)
  config=next
  blocked=''
  until=0
 }
 function eligible(){
  return config.id==='fa'&&affordable()&&config.automatic&&!pacing(clock(),true).wait&&clock()>=until&&usage().length<config.limit
 }
 async function lookup(base,row,auto){
  const {id,key,limit}=config
  if(!id||auto&&id==='fr24')return base
  const tail=registration(base.aircraft?.reg||row.reg||'')
  if(!tail)return base
  const cacheKey='paid/'+id+'/'+norm(tail)+'/'+norm(row.flight)
  const hex=base.aircraft?.hex||''
  const merge=value=>({...value,aircraft:base.aircraft,tentative:base.tentative,
   notes:[...value.notes,...(base.tentative?['Possible match based on AES only.']:[])]})
  const cached=store.get(cacheKey)
  if(cached&&(!base.report?.callsign||norm(base.report.callsign)===norm(cached.report?.callsign))){
   if(base.report)return {...base,route:base.route||cached.route,flightUntil:base.flightUntil||cached.flightUntil,
    provider:base.route?undefined:cached.provider}
   return merge(cached)
  }
  if(auto?(!config.automatic||base.route||!base.directoryOnly):!base.limited)return base
  const note=message=>({...base,paidAttempted:true,notes:[...base.notes,message]})
  const finish=value=>{
   if(!value.throttled)return merge(value)
   if(auto)return base
   const wait=pacing(clock(),false).wait
   return {paidDeferred:true,retryAfter:wait,notes:['FlightAware HTTP 429. Retry in '+Math.ceil(wait/1000)+' s.']}
  }
  if(pending.has(cacheKey))return finish(await pending.get(cacheKey))
  // Cache hits and callers joining the same request never reserve a slot.
  const now=clock()
  const {recent,wait}=pacing(now,auto)
  if(id==='fa'&&wait){
   if(auto)return base
   return {paidDeferred:true,retryAfter:wait,notes:['FlightAware paused. Retry in '+Math.ceil(wait/1000)+' s.']}
  }
  if(!affordable())return note('Monthly estimate limit reached or pricing not configured.')
  if(clock()<until)return note(blocked)
  const calls=usage()
  if(calls.length>=limit)return note(names[id]+' request cap reached.')
  const {month,spent,count}=ledger()
  // Persist the slot with both budgets before the first await. This also
  // counts failed requests and serializes simultaneous viewers.
  const next={...config,faCalls:id==='fa'?[...recent,now]:recent,calls:[...calls,now],ledger:{month,spent:spent+config.price,count:count+1}}
  try{save(next)}catch{return note('Could not record usage. Paid lookup skipped.')}
  config=next
  const fr=id==='fr24'
  const url=fr?'https://fr24api.flightradar24.com/api/live/flight-positions/full?registrations='+encodeURIComponent(tail)+'&limit=1':
   'https://aeroapi.flightaware.com/aeroapi/flights/'+encodeURIComponent(tail)+'?ident_type=registration&max_pages=1'
  const headers=fr?{Authorization:'Bearer '+key,'Accept-Version':'v1'}:{'x-apikey':key}
  const job=(async()=>{
   try{
    const res=await request(url,{headers,redirect:'error',signal:AbortSignal.timeout(6000)})
    if(id==='fa'&&res.status===429){
     const at=clock()
     const delay=Math.max(minute,retryDelay(res.headers?.get('retry-after'),at))
     config={...config,faResume:Math.max(config.faResume||0,at+delay)}
     try{save(config)}catch{console.warn('Could not persist FlightAware cooldown')}
     return {throttled:true}
    }
    if(!res.ok){
     const auth=[401,402,403].includes(res.status)
     if(config.key===key){
      blocked=names[id]+' HTTP '+res.status+(auth?' · Check key and plan.':' · Retrying later.')
      until=clock()+(auth?day:res.status===429?900000:60000)
     }
     return {notes:[names[id]+' request failed (HTTP '+res.status+').']}
    }
    const value={...parse(id,await res.json(),tail,hex,clock()),provider:names[id],checked:now}
    store.put(cacheKey,value,value.flightUntil||(fr?now+60000:now+1800000))
    return value
   }catch{
    if(config.key===key){blocked=names[id]+' unavailable.';until=clock()+60000}
    return {notes:[names[id]+' unavailable.']}
   }
  })()
  pending.set(cacheKey,job)
  try{return finish(await job)}finally{pending.delete(cacheKey)}
 }
 return {configure,status,lookup,eligible}
}
