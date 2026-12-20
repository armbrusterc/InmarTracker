import {useSort} from './Sort'
import {FlightProvider} from './FlightProvider'
import {useEnrichment} from './useEnrichment'
import {FlightInfo} from './FlightInfo'
import {PaneTitle} from './PaneTitle'
import React,{useState,useEffect} from 'react'
import {Panel,Grip,useVisible} from './Layout'
import {hasContent} from './traffic.mjs'
import {grantSource} from './labels.mjs'

const utc=time=>new Date(time).toISOString().slice(11,19)
export function Aircraft({s,send}){
 const aircraft=useSort({Registration:x=>x.r.reg||x.reg,Flight:x=>x.r.flight||x.flight,UTC:x=>x.r.time,Msgs:x=>x.r.count},'UTC')
 const messages=useSort({RX:'time',Source:p=>grantSource(p,s.frequencies).name,Tag:'tag',Protocol:p=>p.fans?.protocol,Flight:'flight',Message:p=>p.fans?.text||p.body})
 const [query,search]=useState('')
 const [selected,select]=useState(null)
 const [error,report]=useState('')
 const [retry,refresh]=useState(0)
 const rows=s.air?.aircraftList||[]
 const current=selected&&(rows.find(r=>r.key===selected.key)||
  (!selected.reg&&selected.aes&&rows.find(r=>r.aes===selected.aes)))
 useEffect(()=>{
  if(!current)return
  const controller=new AbortController()
  const params=new URLSearchParams({profile:String(s.profile),key:current.key,priority:'1'})
  async function read(){
   try{
    const response=await fetch('/aircraft?'+params,{method:'POST',headers:{'X-Station':'1'},signal:controller.signal})
    if(!response.ok)throw Error(await response.text())
    const row=await response.json()
    if(!controller.signal.aborted){
     report('')
     select({...row,messages:row.messages.filter(hasContent)})
    }
   }catch(e){if(!controller.signal.aborted)report(e.message)}
  }
  read()
  return ()=>controller.abort()
 },[current?.key,current?.latest,current?.decoded,current?.count,s.profile,retry])
 const visible=useVisible('aircraft')
 const enrichment=useEnrichment(s,visible,rows,send)
 if(!visible)return null
 const toggle=<button aria-pressed={enrichment.enabled} disabled={!s.enrichment} onClick={enrichment.toggle}
  title="Station-wide, even with no viewers. Check all aircraft using configured services. Sends aircraft identifiers only.">Auto enrich</button>
 if(selected)return <Panel id="aircraft">
  <nav><Grip id="aircraft"/><PaneTitle id="aircraft"/>{toggle}
   <button onClick={()=>select(null)}>← Aircraft list</button>
  </nav>
  <div className="air-summary">
   <b>{selected.reg||'Registration unknown'}</b>
   {selected.flight&&<strong>{selected.flight}</strong>}
   {selected.aes&&<code>AES {selected.aes}</code>}
   <small>{selected.messages?.length??selected.count} MSG</small>
  </div>
  <div className="scroll" key="detail">
   {enrichment.error&&<div role="alert">{enrichment.error}</div>}
   <FlightInfo key={selected.key} enrichment={enrichment} aircraft={selected}/>
   {error&&<div role="alert">{error} <button onClick={()=>refresh(n=>n+1)}>Retry</button></div>}
   {!error&&!selected.messages&&<div className="empty">Loading traffic…</div>}
   {messages.bar}{messages.rows(selected.messages||[]).map(p=>{
    const source=grantSource(p,s.frequencies)
    return <div key={p.airId} className="event packet" style={{'--source':source.color} as React.CSSProperties}>
     <code>{utc(p.time)}</code> <b>{source.name} · {p.tag} {p.fans?.protocol} {p.flight}</b>
     <div className="body">{p.fans?.text||p.body}</div>
     {p.fans&&hasContent({body:p.body})&&<details><summary>Original ACARS</summary><div className="body">{p.body}</div></details>}
    </div>
   })}
  </div>
 </Panel>
 const filter=query.trim().toUpperCase()
 const matches=rows.map(r=>{
  const entry=enrichment.results[r.key]
  const data=entry?.data
  const a=data?.aircraft,o=data?.report,f=data?.route
  const reg=a?.reg||o?.reg
  const flight=f?.number||o?.callsign
  const route=f?.origin&&f.destination&&[f.origin,f.destination].map(v=>v.split(' · ')[0]).join(' → ')
  const stale=o&&enrichment.now-o.observed>180000
  const summary=[data?.provider,a?.model||o?.model||a?.type,f?.airline||a?.owner,o?.callsign,route,
   stale&&'Last report '+utc(o.observed)+' UTC',data?.pauseUntil&&'ADS-B limit'].filter(Boolean).join(' · ')
  const status=enrichment.pending===r.key?'Checking…':entry?.error?'Lookup failed':
   a||o?(data.tentative?'Possible':'Public')+(summary?' · '+summary:''):
   data?summary||(data.notes.some(n=>n.includes('unavailable'))?'Unavailable':'No match'):enrichment.enabled?'Queued':''
  return {r,reg,flight,status}
 }).filter(({r,reg,flight,status})=>!filter||[r.reg,r.aes,r.flight,reg,flight,status].some(v=>v?.toUpperCase().includes(filter)))
 return <Panel id="aircraft"><nav><Grip id="aircraft"/><PaneTitle id="aircraft" count={matches.length}/>{toggle}
 <input type="search" aria-label="Filter aircraft" placeholder="Reg, flight, AES" value={query} onChange={e=>search(e.target.value)}/></nav>
 {enrichment.error&&<div role="alert">{enrichment.error}</div>}
 {enrichment.enabled&&<small className="enrich-status" role="status">{enrichment.checked}/{rows.length} checked · * public data · adsbDB / ADSB.lol</small>}
 <div className="scroll">
 <FlightProvider provider={s.enrichment?.provider} send={send}/>
 <div className="air-row headings">{['Registration','Flight','UTC','Msgs'].map(aircraft.button)}</div>
 {!matches.length&&<div className="empty">{query?'No matching aircraft':'Awaiting ACARS messages with content'}</div>}
 {aircraft.rows(matches).map(({r,reg,flight,status})=>{
  return <div key={r.key}>
  <button className="air-row" onClick={()=>{report('');select(r)}}>
   <b title={!r.reg&&reg?'Public registration':''}>{r.reg||(reg?reg+'*':'—')}</b>
   <span>{r.flight||(flight?flight+'*':'—')}</span><span>{utc(r.time)}</span><span>{r.count} ›</span>
   {(r.aes||status)&&<small>{r.aes&&'AES '+r.aes}{status&&<b> {status}</b>}</small>}
  </button>
 </div>})}</div></Panel>
}
