import {PaneTitle} from './PaneTitle'
import {usePacketFilter} from './PacketFilter'
import React,{useState} from 'react'
import {Panel,Grip,useVisible} from './Layout'
import {grantSource,pColor} from './labels.mjs'
import {peakColor} from './Peaks'
import {covered} from './traffic.mjs'

const types={P:'Control',C:'Assigned',M:'Manual',U:'Automatic'}
function rowsFor(s,manual){
 const rows=new Map(s.catalog||[])
 const current=new Map()
 const live=s.status==='Receiving'
 for(const [i,f] of (s.frequencies||[]).entries())rows.set('P'+(i+1),f)
 for(const c of s.aero?.channels||[]){
  const id='P'+(s.frequencies.indexOf(c.freq)+1)
  current.set(id,{status:live&&c.live?'Live':c.confirmed?'Stale':'Candidate',detail:c.rate?c.rate+' bps':'Auto'})
 }
 for(const t of s.air?.tracks||[]){
  const source=grantSource(t,s.frequencies)
  rows.set(t.id,t.rx)
  current.set(t.id,{status:'Assigned',detail:'← '+source.name,color:source.color})
 }
 for(const t of [...manual,...(s.unknown||[])]){
  const id=t.name||t.id
  rows.set(id,t.freq)
  current.set(id,{status:t.coasting?'Coasting':'Tracking',detail:t.db==null?'':t.db.toFixed(1)+' dB'})
 }
 return Array.from(rows,([id,freq])=>{
  const type=id[0],inside=covered(s.hz,freq,s),info=current.get(id)
  const status=!inside?'Outside RX':!live?'Paused':info?.status||'Saved'
  return {id,freq,type,inside,status,detail:info?.detail||'',color:info?.color||(type==='P'?pColor(id):type==='C'?'#a4b8ca':peakColor(id))}
 })
}
export function Master({s,manual,highlight}){
 const {controls}=usePacketFilter()
 const [type,filter]=useState('')
 const [inside,limit]=useState(false)
 const [sort,setSort]=useState({key:'type',dir:1})
 if(!useVisible('master'))return null
 const all=rowsFor(s,manual)
 const rows=all.filter(r=>(!type||r.type===type)&&(!inside||r.inside))
 const byId=(a,b)=>'PCMU'.indexOf(a.type)-'PCMU'.indexOf(b.type)||Number(a.id.slice(1))-Number(b.id.slice(1))
 rows.sort((a,b)=>sort.dir*((sort.key==='freq'?a.freq-b.freq:sort.key==='status'?a.status.localeCompare(b.status):0)||byId(a,b)))
 function column(key,title){
  const active=key===sort.key
  return <th aria-sort={active?sort.dir===1?'ascending':'descending':'none'}>
  <button onClick={()=>setSort({key,dir:active?-sort.dir:1})}>{title}{active?(sort.dir===1?' ↑':' ↓'):''}</button></th>
 }
 return <Panel id="master"><nav><Grip id="master"/><PaneTitle id="master" count={rows.length}/>
 <select aria-label="Filter tracker type" value={type} onChange={e=>filter(e.target.value)}>
 <option value="">All tracks</option>{Object.entries(types).map(([id,name])=><option key={id} value={id}>{id} · {name}</option>)}</select>
 <button aria-pressed={inside} onClick={()=>limit(!inside)}>In band</button></nav>
 <div className="scroll"><table><thead><tr>{column('type','Type')}{column('freq','MHz')}{column('status','Status')}<th>Info</th></tr></thead>
 <tbody>{rows.map(r=><tr key={r.id} id={'master-'+r.id} {...controls(r.id,r.freq)} tabIndex={0} title={'Filter packets · '+types[r.type]}
 onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.currentTarget.click()}}}
 onMouseEnter={()=>highlight(r.freq)} onMouseLeave={()=>highlight(null)} onFocus={()=>highlight(r.freq)} onBlur={()=>highlight(null)}>
 <td><b style={{color:r.color}}>{r.id}</b></td><td>{(r.freq/1e6).toFixed(5)}</td><td>{r.status}</td><td>{r.detail}</td></tr>)}</tbody></table>
 {!rows.length&&<div className="empty">No matching trackers</div>}</div></Panel>
}
