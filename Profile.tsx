import React,{useState} from 'react'
import {profiles,centerFor} from './profiles.mjs'
import {covered} from './traffic.mjs'
import {label} from './labels.mjs'

const mhz=f=>(f/1e6).toFixed(5)
export function Profile({s,target,send}){
 const [open,toggle]=useState(false)
 const active=profiles[s.profile]
 if(!active)return null
 const id=target?.id??s.profile
 const next=profiles[id]
 const center=next&&centerFor(id,s)
 const current=id===s.profile
 const apply=()=>send('profile?id='+id)
 const heard=s.heard||[]
 const network=s.network||[]
 const extra=new Set(network.filter(r=>r.target===id&&!next?.p.some(([f])=>f===r.freq)).map(r=>r.freq)).size
 return <>
 <nav className="meta plan-bar">
 <div><div className="site">RX plan <b>{active.name}</b> · {active.p.length} P presets{active.historical?' · historical':''}</div></div>
 <button onClick={()=>toggle(!open)}>Plan · {network.length} reports {open?'▴':'▾'}</button>
 <span/>
 {next?<>{next.historical&&<small>Historical survey</small>}
 {(!current||center!==s.hz)&&<button className="primary" disabled={s.switching}
 onClick={apply}>{s.active?'Tune':'Load'} {next.name} · {mhz(center)} MHz</button>}</>:
 <div>No AERO plan for {target.name}. RX unchanged.</div>}
 </nav>
 {target&&!current&&next&&<div className="hint">Applying this plan changes the receiver only. Confirm the dish is aimed at {next.name} before attributing observations.</div>}
 {extra>0&&<div className="hint">{next.name} · {extra} additional control {extra===1?'frequency':'frequencies'} from system tables</div>}
 {open&&<>
 {network.length>0&&<>
 <h4>Network announcements</h4>
 <div className="hint">Two reports and a single AERO profile within 1.5° of the broadcast longitude add a candidate. A network ID can change orbital slots. Reception is verified separately.</div>
 <div className="fleet"><table>
 <thead><tr><th>Network ID</th><th>Slot</th><th>MHz</th><th>Heard via</th><th>Reports</th><th>Matched plan</th></tr></thead>
 <tbody>{network.map(r=><tr key={[r.via,r.satellite,r.longitude,r.freq].join('/')} className={r.target===s.profile?'chosen':''}>
 <td>{r.satellite}</td><td>{Math.abs(r.longitude)}° {r.longitude<0?'W':'E'}</td><td>{mhz(r.freq)}</td>
 <td>{profiles[r.via]?.name} · {mhz(r.source)}</td><td>{r.count}</td>
 <td>{r.target?profiles[r.target].name+(profiles[r.target].p.some(([f])=>f===r.freq)?' · preset':' · candidate'):r.reason}</td>
 </tr>)}</tbody></table></div>
 </>}
 <div className="hint">Active plan · {active.name}. Surveyed centers are candidates. Two matching system-table reports enable 600 and 1200 bps probes in range. Three valid units on that carrier confirm reception. Satellite announcements can describe other spacecraft.</div>
 <div className="fleet"><table>
 <thead><tr><th>Channel</th><th>MHz</th><th>Source</th><th>Reports</th><th>Reception</th></tr></thead>
 <tbody>{[...new Set([...active.p.map(([f])=>f),...heard.map(r=>r.freq)])].sort((a,b)=>a-b).map((f:number)=>{
   const ref=active.p.find(([hz])=>hz===f)
   const row=heard.find(r=>r.freq===f)
   const ch=s.aero?.channels.find(c=>c.freq===f)
   const inside=covered(s.hz,f,s)
   return <tr key={f} className={ch?.live?'chosen':''}>
   <td>{label(f,s.frequencies)} · {ref?ref[1]+' bps':row.rate?row.rate+' bps':'advertised'}</td><td>{mhz(f)}</td>
   <td>{row?.fromU?row.fromU+' → P · CRC verified':row?.via?profiles[row.via].name+' · SAT ID '+row.satellite:row?.ges!=null?label(row.source,s.frequencies)+' · GES '+row.ges:row?'Local decode':'Survey'}</td>
   <td>{row?.count||'—'}</td>
   <td>{!inside?<button disabled={s.switching||!s.active||(!ref&&!row?.verified&&row?.count<2)}
    onClick={()=>send('retune?hz='+(f+100000))}>Tune into view</button>:
    ch?.live?'Live':ch?.confirmed||row?.verified?'Seen previously':ch&&s.active?'Monitoring':'Candidate'}</td></tr>
 })}</tbody></table></div>
 <div className="hint">Voice survey · MHz · {active.voice.map(mhz).join(' / ')}</div>
 {active.egc.length>0&&<div className="hint">STD-C reference only · {active.egc.map(mhz).join(' / ')} MHz</div>}
 </>}
 {s.saveError&&<p>{s.saveError}</p>}
 </>
}
