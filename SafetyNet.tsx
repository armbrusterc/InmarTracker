import {RetuneButton} from './Feedback'
// SPDX-License-Identifier: GPL-3.0-only
import {useSort} from './Sort'
import {StdcPanels} from './StdcPanels'
import {Dashboard,Panel,Grip} from './Layout'
import {PaneTitle} from './PaneTitle'
import React,{useEffect,useState} from 'react'
import {areaOutline,areaPath,areaView,messagePositions,messageView} from './safetynet-geo.mjs'
import {worldLand} from './safetynet-land.mjs'

const utc=(ms:number)=>new Date(ms).toISOString().slice(0,19).replace('T',' ')+' UTC'
const degrees=(n:number,lat:boolean)=>Math.abs(n)+'°'+(n<0?(lat?'S':'W'):(lat?'N':'E'))
const pos=(lat:number,lon:number)=>degrees(lat,true)+' '+degrees(lon,false)
const priorityOptions=['Routine','Safety','Urgency','Distress']

function AreaMap({row,points,focus,choose}){
 const overview=focus===-2
 const selected=points[focus]
 const region=row?.region
 const outline=areaOutline(region)
 const mapped=outline.length>0
 const [left,top,width,height]=overview?areaView([]):messageView(outline,points,focus)
 const regionCaption=region?.kind==='rectangle'?
   'Southwest '+pos(region.south,region.west)+' · '+(region.north-region.south)+'° north × '+(region.east-region.west)+'° east':
   region?.kind==='circle'?pos(region.lat,region.lon)+' · '+region.radius+' nautical miles radius':
   region?.kind==='named'?region.label:''
 const hint=points.length?(selected?selected.raw:'Amber markers show positions in the text.'+(mapped?' Teal shows broadcast coverage.':'')):!row?'Select a broadcast to see its addressed area.':mapped?
   'Coverage comes from the broadcast address, not the receiver location.':region?.kind==='named'?
   'This broadcast names a region. No verified boundary is included, so no area is drawn.':
   region?'This area is outside the range of this overview map.':
   'No valid coordinates or recognized region in the broadcast address.'
 const pitch=width>160?60:width>70?20:width>30?10:width>12?5:width>6?2:width>3?1:.5
 const longitudes=Array.from({length:Math.ceil(width/pitch)+2},(_,i)=>(Math.floor(left/pitch)+i)*pitch)
 const latitudes=Array.from({length:Math.ceil(height/pitch)+2},(_,i)=>(Math.floor(top/pitch)+i)*pitch).filter(y=>y>0&&y<180)
 const copies=[-720,-360,0,360,720].filter(x=>x<=left+width&&x+360>=left)
 const lonText=x=>{const n=((x%360)+360)%360-180;return n?degrees(n,false):'0°'}
 return <Panel id="coverage">
   <nav><Grip id="coverage"/><PaneTitle id="coverage"/>
     {(mapped||points.length>0)&&<button type="button" aria-pressed={overview} onClick={()=>choose(overview||selected?-1:-2)}>{overview||selected?'Fit area':'World view'}</button>}</nav>
   {points.length>0&&<select className="sn-positions" aria-label="Reported positions" value={focus<0?-1:focus}
    onChange={e=>choose(Number(e.target.value))}>
     <option value={-1}>All positions ({points.length})</option>
     {points.map((point,i)=><option key={i} value={i}>{i+1} · {point.label} · {point.raw}</option>)}
   </select>}
   <svg className="sn-chart" viewBox={[left,top,width,height].join(' ')} role={points.length?'group':'img'}
     aria-label={points.length?'Reported positions from broadcast text':mapped?'Map of the addressed '+region.kind:'World map without a selected broadcast footprint'}>
     <defs><path id="sn-land" fillRule="evenodd" d={worldLand}/></defs>
     {copies.map(x=><use key={x} href="#sn-land" x={x} className="sn-land"/>)}
     <g className="sn-grid" aria-hidden="true">
     {longitudes.map(x=><line key={x} x1={x} x2={x} y1={top} y2={top+height} vectorEffect="non-scaling-stroke"/>)}
     {latitudes.map(y=><line key={y} x1={left} x2={left+width} y1={y} y2={y} vectorEffect="non-scaling-stroke"/>)}
     </g>
     {mapped&&[-720,-360,0,360,720].map(x=><path key={x} d={areaPath(outline)} transform={'translate('+x+' 0)'}
       className="sn-footprint" data-coverage-shape={region.kind} vectorEffect="non-scaling-stroke"/>)}
     <g className="sn-axis" fontSize={width/31} aria-hidden="true">
       {longitudes.filter(x=>x>left+width*.09&&x<left+width*.9).map(x=><text key={x} x={x+width*.009} y={top+height*.97}>{lonText(x)}</text>)}
       {latitudes.filter(y=>y>top+height*.07&&y<top+height*.92).map(y=><text key={y} x={left+width*.013} y={y-height*.015}>{90-y?degrees(90-y,true):'0°'}</text>)}
     </g>
     {points.map((point,i)=>{
       const x=point.lon+180+360*Math.round((left+width/2-point.lon-180)/360)
       const y=90-point.lat
       const scale=width/300
       if(x<left||x>left+width||y<top||y>top+height)return null
       // Place alternate labels on opposite sides of close groups.
       const west=i%2===1
       const activate=()=>choose(focus===i?-1:i)
       return <g key={i} className="sn-position" transform={'translate('+x+' '+y+') scale('+scale+')'}
        role="button" tabIndex={0} aria-label={point.label+' · '+point.raw} aria-pressed={i===focus}
        onClick={activate} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate()}}}>
         <title>{point.label} · {point.raw}</title>
         <circle r="13" fill="transparent"/>
         <circle r="4.5" className="sn-pin"/>
         <text x={west?-7:7} y="-2" textAnchor={west?'end':'start'}>{i+1}</text>
       </g>
     })}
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

export function SafetyNet({s,send}){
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
 const points=React.useMemo(()=>messagePositions(row?.body),[row?.body])
 const [view,setView]=useState({id:'',index:-1})
 const focus=row&&view.id===row.id?view.index:-1
 const choose=index=>setView({id:row?.id,index})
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
    {native?.available&&freq&&!native.inBand&&!error&&(
      s.switching?<small>Switching bands…</small>:!s.active?<small>Start RX in Broadband to tune STD-C.</small>:
      <RetuneButton key={[s.profile,s.hz,freq].join('/')} center={freq+100000} send={send}>Tune STD-C</RetuneButton>
    )}
    {!!s.homeHz&&<button disabled={s.switching} onClick={()=>send('return')}>Return to {s.homeHz/1e6} MHz</button>}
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
    <AreaMap {...{row,points,focus,choose}}/>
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
        <pre className="body sn-body">{points.map((point,i)=><React.Fragment key={point.start}>
          {row.body.slice(i?points[i-1].end:0,point.start)}<button className="sn-coordinate" type="button"
            aria-pressed={focus===i} title={'Locate '+point.label} onClick={()=>choose(i)}>{point.raw}</button>
        </React.Fragment>)}{row.body.slice(points.at(-1)?.end??0)}</pre></>:<div className="sn-empty">Select a broadcast to read its full text.</div>}</div>
    </Panel>
  </Dashboard>
  <div className="sn-disclaimer">Receive only · Missing fragments are possible. Not for navigation or distress watch.</div>
 </section>
}
