// SPDX-License-Identifier: GPL-3.0-only
import {useSort} from './Sort'
import {Terminals} from './Terminals'
import {useVisible} from './Layout'
import React,{useState} from 'react'
import {Grip,Panel} from './Layout'
import {PaneTitle} from './PaneTitle'

const utc=ms=>new Date(ms).toISOString().slice(11,19)
const metrics=[
 ['frames','Valid frames'],['valid','Valid packets'],['badChecksum','Bad checksums'],['badFrame','Bad frames'],
 ['malformed','Malformed'],['gaps','Frame gaps'],['egc','EGC fragments'],['pending','Assembling'],
 ['accepted','Accepted EGC'],['unsupported','Other services'],['presentation','Other formats'],['address','Address errors'],
 ['orphan','Missing start'],['incomplete','Incomplete'],['splitErrors','Split errors'],['rejected','Text rejected'],
 ['duplicates','Repeat parts'],['duplicateFrame','Repeat frames']
]
export function Box({id,tools=null,children}){
 return <Panel id={id}><nav><Grip id={id}/><PaneTitle id={id}/>{tools}</nav>
 <div className="std-scroll">{children}</div></Panel>
}
export function Facts({entries}){
 return <dl className="std-facts">{entries.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
}
function Empty({children}){return <div className="sn-empty">{children}</div>}
export function StdcPanels({monitor,native}){
 const packets=useSort({RX:'time',Type:'type',Name:'name',Terminal:'terminal',MES:'mes',Frame:'frame',Bytes:'bytes',Check:r=>r.ok?'OK':'Bad'})
 const stationSort=useSort({RX:'last',LES:'les',Role:r=>r.role||'LES',MHz:'mhz',Services:r=>r.services.join(' '),Hits:'hits'})
 const channelSort=useSort({RX:'last',MHz:'hz',Link:'link',LES:'les',Source:'source',Hits:'hits'})
 const activitySort=useSort({'Packet type':'type','60 s':'minute',Total:'total',RX:'last'},'Total',-1)
 const [selected,select]=useState('')
 const visible=useVisible('terminals')
 const [filter,choose]=useState('all')
 const [paused,freeze]=useState(null)
 const {network:n,log=[],stations=[],channels=[],activity=[],counters:c={}}=monitor??{}
 const rows=(paused??log).filter(row=>filter==='all'||(filter==='egc'?row.result:filter==='errors'?!row.ok:row.type===filter))
 return <>
 <Terminals selected={selected} select={select} registryError={monitor?.registryError}/>
 <Box id="stdlog"  tools={<>
  <select aria-label="STD-C packet type" value={filter} onChange={e=>choose(e.target.value)}>
   <option value="all">All types</option><option value="egc">EGC</option><option value="errors">Bad checksum</option>
   {activity.map(a=><option key={a.type} value={a.type}>{a.type} · {a.name}</option>)}
  </select>
  <button aria-pressed={!!paused} onClick={()=>freeze(paused?null:log)}>{paused?'Resume':'Pause'}</button>
 </>}>
 {!rows.length&&<Empty>{log.length?'No matching packets in the latest 200.':'Waiting for STD-C frames.'}</Empty>}
 {packets.bar}{packets.rows(rows).map(row=><div className="std-entry" key={row.id} data-quality={!row.ok?'bad':row.result?'egc':'valid'}>
  <div><time>{utc(row.time)}</time> <b>{row.type}</b> {row.name} {row.mes&&(visible?<button className="mes-link" onClick={()=>{
    select(row.mes)
    document.querySelector('[data-panel="terminals"]')?.scrollIntoView({block:'nearest'})
   }}>S{row.terminal} · {row.mes}</button>:<small>S{row.terminal} · {row.mes}</small>)}</div>
  <small>Frame {row.frame??'—'} · {row.bytes} B · {row.detail||'Checksum OK'}</small>
  {row.result&&<strong>{row.result}</strong>}
 </div>)}
 </Box>
 <Box id="diagnostics" tools={monitor&&<small>Since {utc(monitor.since)} UTC</small>}>
 <Facts entries={metrics.map(([id,title])=>[title,c[id]??0])}/>
 </Box>
 <Box id="network">
 {!n?<Empty>Waiting for the first valid bulletin board.</Empty>:<>
 <Facts entries={[
 ['Region / LES',n.les],['Channel',n.role],['Network version',n.version],['Signalling channels',n.signalling],
 ['Satellite',n.operational?'Operational':'Not operational'],['Station',n.inService?'In service':'Out of service'],
 ['Frame',native?.number??'—'],['Last bulletin',utc(n.last)+' UTC'],['Sync',native?.sync!=null?native.sync+'/128':'—'],
 ['Offset',native?.offset!=null?native.offset+' Hz':'—']
 ]}/>
 <div className="std-entry">Advertised services · {n.services.join(', ')||'None listed'}</div>
 </>}
 </Box>
 <Box id="stations" tools={<small>{stations.length} observed</small>}>
 {!stations.length&&<Empty>Waiting for station announcements.</Empty>}
 {stationSort.bar}{stationSort.rows(stations).map(r=><div className="std-entry" key={r.les}>
 <div><b>{r.les}</b> · {r.role||'LES'} {r.mhz&&'· '+r.mhz}</div>
 <div>{r.services.join(' · ')||'No service flags'}</div>
 <small>{utc(r.last)} UTC · {r.hits} observations</small></div>)}
 </Box>
 <Box id="frequencies" tools={<small>{channels.length} observed</small>}>
 {!channels.length&&<Empty>Waiting for channel information.</Empty>}
 {channelSort.bar}{channelSort.rows(channels).map(r=><div className="std-entry" key={r.hz+'-'+r.les}>
 <div><b>{(r.hz/1e6).toFixed(4)} MHz</b> · {r.link}</div>
 <small>{r.les} · {r.source} · {utc(r.last)} UTC · ×{r.hits}</small></div>)}
 </Box>
 <Box id="activity">
 {!activity.length?<Empty>Waiting for valid packets.</Empty>:
 <table className="std-activity">{activitySort.head}
 <tbody>{activitySort.rows(activity).map(a=><tr key={a.type}><td><b>{a.type}</b> {a.name}</td><td>{a.minute}</td><td>{a.total}</td><td>{a.last?utc(a.last):'—'}</td></tr>)}</tbody></table>}
 </Box>
 </>
}
