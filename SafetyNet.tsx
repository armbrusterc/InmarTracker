// SPDX-License-Identifier: GPL-3.0-only
import {useSort} from './Sort'
import {StdcPanels} from './StdcPanels'
import {Dashboard,Panel,Grip} from './Layout'
import {PaneTitle} from './PaneTitle'
import React,{useEffect,useState} from 'react'
import {areaOutline,areaPath,areaView} from './safetynet-geo.mjs'
import {worldLand} from './safetynet-land.mjs'

const utc=(ms:number)=>new Date(ms).toISOString().slice(0,19).replace('T',' ')+' UTC'
const degrees=(n:number,lat:boolean)=>Math.abs(n)+'°'+(n<0?(lat?'S':'W'):(lat?'N':'E'))
const pos=(lat:number,lon:number)=>degrees(lat,true)+' '+degrees(lon,false)
const priorityOptions=['Routine','Safety','Urgency','Distress']

function AreaMap({row}){
 const [overview,fit]=useState(false)
 const region=row?.region
 const outline=areaOutline(region)
 const mapped=outline.length>0
 const [left,top,width,height]=overview?areaView([]):areaView(outline)
 const regionCaption=region?.kind==='rectangle'?
   'Southwest '+pos(region.south,region.west)+' · '+(region.north-region.south)+'° north × '+(region.east-region.west)+'° east':
   region?.kind==='circle'?pos(region.lat,region.lon)+' · '+region.radius+' nautical miles radius':
   region?.kind==='named'?region.label:''
 const hint=!row?'Select a broadcast to see its addressed area.':mapped?
   'Coverage comes from the broadcast address, not the receiver location.':region?.kind==='named'?
   'This broadcast names a region. No verified boundary is included, so no area is drawn.':
   region?'This area is outside the range of this overview map.':
   'No valid coordinates or recognized region in the broadcast address.'
 const pitch=width>160?30:width>70?15:10
 const longitudes=Array.from({length:Math.ceil(width/pitch)+2},(_,i)=>(Math.floor(left/pitch)+i)*pitch)
 const latitudes=Array.from({length:Math.ceil(height/pitch)+2},(_,i)=>(Math.floor(top/pitch)+i)*pitch).filter(y=>y>0&&y<180)
 const copies=[-720,-360,0,360,720].filter(x=>x<=left+width&&x+360>=left)
 const lonText=x=>{const n=((x%360)+360)%360-180;return n?degrees(n,false):'0°'}
 return <Panel id="coverage">
   <nav><Grip id="coverage"/><PaneTitle id="coverage"/>
     {mapped&&<button type="button" aria-pressed={overview} onClick={()=>fit(!overview)}>{overview?'Fit area':'World view'}</button>}</nav>
   <svg className="sn-chart" viewBox={[left,top,width,height].join(' ')} role="img"
     aria-label={mapped?'Map of the addressed '+region.kind:'World map without a selected broadcast footprint'}>
     <defs><path id="sn-land" fillRule="evenodd" d={worldLand}/></defs>
     {copies.map(x=><use key={x} href="#sn-land" x={x} className="sn-land"/>)}
     <g className="sn-grid" aria-hidden="true">
     {longitudes.map(x=><line key={x} x1={x} x2={x} y1={top} y2={top+height} vectorEffect="non-scaling-stroke"/>)}
     {latitudes.map(y=><line key={y} x1={left} x2={left+width} y1={y} y2={y} vectorEffect="non-scaling-stroke"/>)}
     </g>
     {mapped&&[-720,-360,0,360,720].map(x=><path key={x} d={areaPath(outline)} transform={'translate('+x+' 0)'}
       className="sn-footprint" data-coverage-shape={region.kind} vectorEffect="non-scaling-stroke"/>)}
     <g className="sn-axis" fontSize={Math.max(.65,width/88)} aria-hidden="true">
       {longitudes.filter(x=>x>left+width*.045&&x<left+width*.98).map(x=><text key={x} x={x+width*.009} y={top+height*.97}>{lonText(x)}</text>)}
       {latitudes.filter(y=>y>top+height*.025&&y<top+height*.96).map(y=><text key={y} x={left+width*.013} y={y-height*.015}>{90-y?degrees(90-y,true):'0°'}</text>)}
     </g>
   </svg>
   <div className="sn-map-note">
     <div>{regionCaption&&<strong>{regionCaption}</strong>}<div>{hint}</div></div>
     <small>Land: Natural Earth</small>
   </div>
 </Panel>
}

function Priority({value}:{value:string}){
 return <span className="sn-priority" data-priority={value.toLowerCase()}>{value}</span>
}

export function SafetyNet({s,send,err}){
 const [inbox,set]=useState(null)
 const [error,failed]=useState(false)
 const [priority,filter]=useState('')
 const [search,query]=useState('')
 const [selection,select]=useState('')
 useEffect(()=>{
   const controller=new AbortController()
   let timer
   async function poll(){
     try{
       const response=await fetch('/stdc',{cache:'no-store',signal:controller.signal})
       if(!response.ok)throw Error('SafetyNET inbox unavailable')
       const next=await response.json()
       if(!controller.signal.aborted){set(next);failed(false)}
     }catch{if(!controller.signal.aborted)failed(true)}
     finally{if(!controller.signal.aborted)timer=setTimeout(poll,3000)}
   }
   void poll()
   return ()=>{controller.abort();clearTimeout(timer)}
 },[])
 const broadcasts=useSort({RX:'lastSeen',Priority:'priority',Service:'service',Area:r=>r.region?.label??r.area,Count:'count'})
 const messages=inbox?.rows??[]
 const phrase=search.trim().toLowerCase()
 const rows=messages.filter(r=>(!priority||r.priority===priority)&&(!phrase||
   [r.body,r.service,r.priority,r.region?.label??r.area,r.address].some(value=>value.toLowerCase().includes(phrase))))
 const row=rows.find(r=>r.id===selection)??rows[0]
 const native=inbox?.native
 const freq=native?.frequency
 const locked=s.status==='Receiving'&&native?.last&&Date.now()-native.last<22000
 const status=inbox?.status
 const state=error?'Inbox unavailable':{listening:'Input listening',disabled:'Input off',starting:'Starting input','invalid port':'Invalid port','port already in use':'Port in use','input unavailable':'Input unavailable'}[status]??'Connecting'
 return <section id="safetynet-screen" className="sn-screen" aria-labelledby="safetynet-title">
  <div className="sn-hero">
    <div><small>MARITIME · INMARSAT-C</small><h2 id="safetynet-title">STD-C</h2>
      <div>Network signalling, channel activity and SafetyNET broadcasts.</div></div>
    {native&&<div className="sn-feed">
      <span className="sn-dot" data-listening={!!locked&&!native.error&&!error}/>
      <b data-health={error||native.error?'bad':locked?'good':native.last&&s.status==='Receiving'?'warn':undefined}>{error?'Inbox unavailable':!native.available?'STD-C worker unavailable':!freq?'No STD-C preset':native.error||(!native.inBand?'Outside RX':s.status!=='Receiving'?'Receiver idle':locked?'STD-C synchronized':native.last?'STD-C sync lost':'Searching for STD-C')}</b>
      {freq&&<small>{freq/1e6} MHz · {native.frames||0} frames · {native.packets||0} valid packets</small>}
      {native.last>0&&<small>Frame {native.number} · Sync {native.sync}/128 · {native.offset} Hz · {utc(native.last)}</small>}
    </div>}
    {native?.available&&freq&&!native.inBand&&<button disabled={s.switching||!s.active||error} onClick={()=>{
      if(confirm('Retune the shared receiver for '+freq/1e6+' MHz STD-C? Channels outside the new band will stop.'))send('retune?hz='+(freq+100000))
    }}>Tune STD-C</button>}
    {!!s.homeHz&&<button disabled={s.switching} onClick={()=>send('return')}>Return to {s.homeHz/1e6} MHz</button>}
    {err&&<small role="alert">{err}</small>}
    {status!=='disabled'&&<div className="sn-feed"><span className="sn-dot" data-listening={!error&&status==='listening'}/><b>{state}</b>
      <small>{inbox?.channel??'Inmarsat-C EGC'}</small></div>}
  </div>
  {error&&<p role="alert">STD-C update failed. Data may be stale.</p>}
  <Dashboard>
    <StdcPanels monitor={inbox?.monitor} native={native}/>
    <Panel id="broadcasts">
      <nav><Grip id="broadcasts"/><PaneTitle id="broadcasts"/><small>{rows.length} / {messages.length}</small></nav>
      <div className="sn-filters">
        <input aria-label="Search broadcasts" placeholder="Search messages or areas" type="search" value={search} onChange={e=>query(e.target.value)}/>
        <select aria-label="Filter priority" value={priority} onChange={e=>filter(e.target.value)}>
          <option value="">All priorities</option>{priorityOptions.map(p=><option key={p}>{p}</option>)}
        </select>
      </div>
      {broadcasts.bar}
      {!!rows.length&&<ul className="sn-rows">{broadcasts.rows(rows).map(r=><li key={r.id}>
        <button type="button" aria-pressed={r.id===row?.id} onClick={()=>select(r.id)}>
          <span><Priority value={r.priority}/><time dateTime={new Date(r.lastSeen).toISOString()}>{utc(r.lastSeen).slice(11)}</time></span>
          <strong>{r.service}</strong><small>{r.region?.label??r.area}{r.count>1&&' · '+r.count+' receptions'}</small>
        </button>
      </li>)}</ul>}
      {!rows.length&&<div className="sn-empty">{messages.length?'No broadcasts match these filters.':
        status==='listening'?'Waiting for supported public-area broadcasts.':
        status==='disabled'?(native?.inBand?'Waiting for supported public broadcasts.':'Start reception and tune to the STD-C channel.'):
        'No broadcasts available.'}</div>}

    </Panel>
    <AreaMap key={row?.id??'none'} row={row}/>
    <Panel id="reader">
      <nav><Grip id="reader"/><PaneTitle id="reader"/>{row&&<Priority value={row.priority}/>}</nav>
      <div className="sn-detail">{row?<><h4>{row.service}</h4>
        <dl className="sn-meta">
          {!!row.frequency&&<div><dt>Channel</dt><dd>{row.frequency/1e6} MHz</dd></div>}
          <div><dt>Area</dt><dd>{row.region?.label??row.area}</dd></div>
          {row.region?.subject&&<div><dt>Subject</dt><dd>{row.region.subject}</dd></div>}
          <div><dt>Address</dt><dd>C2 {row.code} · {row.address}</dd></div>
          <div><dt>First received</dt><dd>{utc(row.firstSeen)}</dd></div>
          <div><dt>Last received</dt><dd>{utc(row.lastSeen)}</dd></div>
          <div><dt>Sequence</dt><dd>{row.sequence} · {row.count} {row.count===1?'reception':'receptions'}</dd></div>
        </dl>
        <pre className="body sn-body">{row.body}</pre></>:<div className="sn-empty">Select a broadcast to read its full text.</div>}</div>
    </Panel>
  </Dashboard>
  <div className="sn-disclaimer">Receive only · Missing fragments are possible. Not for navigation or distress watch.</div>
 </section>
}
