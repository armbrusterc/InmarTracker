import React,{useEffect,useState} from 'react'

const join=(...parts)=>parts.filter(Boolean).join(' · ')
const utc=t=>new Date(t).toISOString().slice(11,19)+' UTC'
export function FlightInfo({aircraft,enrichment}){
 const {data,error}=enrichment.results[aircraft.key]||{}
 const busy=enrichment.pending===aircraft.key
 const [now,tick]=useState(Date.now)
 const a=data?.aircraft,r=data?.report,f=data?.route
 useEffect(()=>{
  if(!r)return
  const timer=setInterval(()=>tick(Date.now()),15000)
  return ()=>clearInterval(timer)
 },[r])
 useEffect(()=>{
  if(enrichment.enabled)void enrichment.lookup(aircraft.key,true)
 },[aircraft.key,enrichment.enabled])
 const stale=r&&now-r.observed>180000
 return <section className="flight-info">
  <nav><strong>Flight data</strong>
   <button disabled={busy||!!enrichment.manual} onClick={()=>enrichment.lookup(aircraft.key)}>{busy?'Checking…':data?'Refresh':'Look up flight'}</button>
  </nav>
  {!data&&<div className="hint">Checks {aircraft.reg?'registration':'AES as a possible ICAO address'} and callsign with the configured services. No message text is sent.</div>}
  {error&&<div role="alert">{error}</div>}
  {data&&<>
   {data.provider&&<strong>{data.provider}</strong>}
   {a&&<div><b>{join(a.reg,a.model,a.type)}</b><div>{join('ICAO '+(a.hex||'unknown'),a.country)}</div>
    {a.owner&&<div>Registered owner · {a.owner}</div>}</div>}
   {data.notes.map(note=><div className="flight-note" key={note}>{note}</div>)}
   {!r&&f&&<div>{join(f.number,f.airline)} {f.origin} → {f.destination}</div>}
   {r&&<div>
    <small>{stale?'LAST REPORT':data.tentative?'POSSIBLE MATCH':data.provider?'FLIGHT CHECK':'ADS-B REPORT'} · {utc(r.observed)}</small>
    <div><b>{join(r.callsign||'No callsign',f?.number,f?.airline)}</b></div>
    {!a&&<div>{join(r.reg,r.model,'ICAO '+(r.hex||'unknown'))}</div>}
    <code>{join(r.altitude,r.speed,r.track)}</code>
    {f?.origin&&f.destination&&<div>{data.provider?'Route':'Estimated route'} · {f.origin} → {f.destination}</div>}
   </div>}
   <footer><a href="https://www.adsbdb.com/" target="_blank" rel="noreferrer">adsbDB</a>
   <a href="https://www.adsb.lol/" target="_blank" rel="noreferrer">ADSB.lol · ODbL</a>
   {data.checked&&<small>Checked {utc(data.checked)}</small>}</footer>
  </>}
 </section>
}
