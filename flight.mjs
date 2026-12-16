import {registration} from './aircraft.mjs'

const text=v=>typeof v==='string'?v.trim().slice(0,100):''
const norm=v=>text(v).toUpperCase().replaceAll('-','')
const hex=v=>typeof v==='string'&&/^[0-9A-F]{6}$/i.test(v)&&!/^000000$|^FFFFFF$/i.test(v)?v.toUpperCase():''
const airport=a=>[text(a?.iata_code)||text(a?.icao_code),text(a?.municipality)].filter(Boolean).join(' · ')

// Public data is supplemental. No query can change an ACARS identity or a track.
export function flightLookup(request=fetch,clock=Date.now,store){
 const cache=new Map()
 let liveCalls=(store?.get('budget')||[]).filter(t=>clock()-t<86400000)
 let nextLive=liveCalls.length?liveCalls.at(-1)+1000:0
 function cached(url,now){
  const entry=cache.get(url)
  if(entry?.until>now)return entry.result
  return store?.get(url)
 }
 async function get(url,ttl){
  const now=clock(),old=cached(url,now)
  if(old)return old
  const result=(async()=>{
   try{
    const r=await request(url,{redirect:'error',signal:AbortSignal.timeout(5000)})
    if(r.status===404)return {}
    if(!r.ok)return {failed:true}
    return {data:await r.json(),at:clock()}
   }catch{return {failed:true}}
  })()
  const entry={result,until:now+ttl}
  cache.set(url,entry)
  if(cache.size>1000)cache.delete(cache.keys().next().value)
  const response=await result
  if(response.failed)entry.until=now+15000
  else{
   if(response.data?.response?.aircraft)entry.until=now+90*86400000
   store?.put(url,response,entry.until)
  }
  return result
 }
 return async function lookup({reg,aes,flight},automatic=false){
  const tail=registration(reg),candidate=hex(aes)
  if(!tail&&!candidate)throw Error('No usable aircraft identifier.')
  const notes=[]
  const db='https://api.adsbdb.com/v0/'
  const record=await get(db+'aircraft/'+(tail||candidate),86400000)
  const a=record.data?.response?.aircraft
  const dbHex=hex(a?.mode_s)
  const valid=a&&(tail?norm(a.registration)===norm(tail):dbHex===candidate)
  if(record.failed)notes.push('Aircraft directory unavailable.')
  else if(a&&!valid)notes.push('Directory identity mismatch. Record excluded.')
  const aircraft=valid?{reg:text(a.registration),hex:dbHex,type:text(a.type),model:text(a.icao_type),
    owner:text(a.registered_owner),country:text(a.registered_owner_country_name)}:null
  if(tail&&candidate&&aircraft?.hex&&candidate!==aircraft.hex)notes.push('AES differs from the registry ICAO address. Matched by registration.')
  const now=clock()
  async function routeFor(value){
   const code=text(value).toUpperCase().replaceAll(' ','')
   if(!/^[A-Z0-9]{2,3}[0-9][A-Z0-9]{0,4}$/.test(code))return
   const route=await get(db+'callsign/'+code,21600000)
   const f=route.data?.response?.flightroute
   if(route.failed)notes.push('Route directory unavailable.')
   if(f&&[f.callsign,f.callsign_icao,f.callsign_iata].includes(code))
    return {origin:airport(f.origin),destination:airport(f.destination),airline:text(f.airline?.name),
     number:text(f.callsign_iata)||code,callsign:text(f.callsign_icao),until:(route.at||now)+21600000}
  }
  if(automatic){
   const route=await routeFor(flight)
   return {aircraft,notes,tentative:!tail,checked:now,route,flightUntil:route?.until,directoryOnly:true}
  }
  const address=aircraft?.hex||candidate
  const url='https://api.adsb.lol/v2/'+(aircraft?.hex||!tail?'hex/'+address:'reg/'+tail)
  if(!cached(url,now)){
   liveCalls=liveCalls.filter(t=>now-t<86400000)
   if(liveCalls.length>=450)return {limited:true,aircraft,tentative:!tail,notes:[...notes,'Station ADS-B request budget exhausted.']}
   if(now<nextLive)return {aircraft,tentative:!tail,retryAfter:nextLive-now,notes:[...notes,'Please wait a second before refreshing.']}
   nextLive=now+1000
   liveCalls.push(now)
   store?.put('budget',[...liveCalls],now+86400000)
  }
  const feed=await get(url,60000)
  const records=feed.data?.ac
  const matches=Array.isArray(records)?records.filter(r=>{
   const h=hex(r.hex),regKey=norm(r.r)
   if(!h)return false
   if(aircraft?.hex&&h!==aircraft.hex)return false
   if(!tail&&candidate!==h)return false
   if(tail&&!aircraft?.hex&&norm(tail)!==regKey)return false
   return !regKey||!norm(tail||aircraft?.reg)||regKey===norm(tail||aircraft.reg)
  }):[]
  const out={aircraft,notes,checked:feed.at||now,tentative:!tail}
  if(!tail)notes.push('Possible match only. AES was tested as an ICAO address without a decoded registration.')
  if(!Array.isArray(records)){out.limited=true;notes.push('ADS-B service unavailable.')}
  else if(!records.length)notes.push('No recent ADS-B report. Coverage may be limited.')
  else if(matches.length!==1)notes.push('No unique aircraft match. Flight details withheld.')
  else{
   const r=matches[0]
   const timestamp=feed.data.now
   const observed=(timestamp<1e12?timestamp*1000:timestamp)-r.seen*1000
   if(!Number.isFinite(timestamp)||!Number.isFinite(r.seen)||r.seen<0||observed>clock()+30000||clock()-observed>180000){
    notes.push('ADS-B report is stale or undated.')
    return out
   }
   const callsign=text(r.flight).toUpperCase()
   out.report={observed,hex:hex(r.hex),reg:text(r.r),model:text(r.t),callsign,
    altitude:r.alt_baro==='ground'?'Ground':Number.isFinite(r.alt_baro)?Math.round(r.alt_baro)+' ft':'',
    speed:Number.isFinite(r.gs)?Math.round(r.gs)+' kt':'',track:Number.isFinite(r.track)?Math.round(r.track)%360+'°':''}
   out.route=await routeFor(callsign)
   out.flightUntil=out.route?.until
  }
  return out
 }
}
