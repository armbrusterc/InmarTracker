import {useSort} from './Sort'
import {Aim} from './Aim'
import {profiles,centerFor} from './profiles.mjs'
import {driveIssue,targetIssue} from './pointing.mjs'
import {Profile} from './Profile'
import React,{useState} from 'react'

const deg=n=>n.toFixed(2)+'°'
const angles=t=>deg(t.az)+' AZ · '+deg(t.el)+' EL'
const name=t=>t.id===39215?'Alphasat (4-F4)':t.name.replace(/^INMARSAT /i,'Inmarsat ')
const date=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC'
const coord=(n,pos,neg)=>Math.abs(n).toFixed(5)+'° '+(n<0?neg:pos)

function Form({site,save,cancel,revealed,reveal}){
 const [feet,units]=useState(false)
 const [height,setHeight]=useState(String(site.alt))
 const [mast,setMast]=useState(String(site.agl))
 const [motor,enable]=useState(site.driveEnabled)
 const [saving,wait]=useState(false)
 return <form className="setup" onSubmit={async e=>{
   e.preventDefault()
   const f=new FormData(e.currentTarget)
   const scale=feet ? .3048 : 1
   wait(true)
   try{await save({lat:Number(f.get('lat')),lon:Number(f.get('lon')),alt:Number(height)*scale,agl:Number(mast)*scale,driveEnabled:motor,drive:String(f.get('drive')??site.drive)})}
   finally{wait(false)}
 }}>
 <div className="fields">
 {!revealed&&<button type="button" onClick={()=>reveal(true)}>Edit coordinates</button>}
 <div hidden={!revealed} onInvalid={()=>reveal(true)}><div className="fields">
 <label>Latitude °<input required type="number" name="lat" step="any" min="-90" max="90" placeholder="Latitude" defaultValue={site.lat??''}/></label>
 <label>Longitude °<input required type="number" name="lon" step="any" min="-180" max="180" placeholder="Longitude" defaultValue={site.lon??''}/></label>
 </div></div>
 <label>Ground altitude (MSL)<div><input required type="number" step="any" value={height} onChange={e=>setHeight(e.target.value)}/>
 <select aria-label="Unit for both heights" value={feet?'ft':'m'} onChange={e=>{
   const next=e.target.value==='ft'
   if(height)setHeight(String(+(Number(height)*(next?1/.3048:.3048)).toFixed(6)))
   if(mast)setMast(String(+(Number(mast)*(next?1/.3048:.3048)).toFixed(6)))
   units(next)
 }}><option>m</option><option>ft</option></select></div></label>
 <label>Antenna above ground ({feet?'ft':'m'})<input required type="number" min="0" step="any" value={mast} onChange={e=>setMast(e.target.value)}/></label>
 </div>
 <div className="hint">Use decimal degrees. South and west are negative. Masking only hides coordinates on screen.</div>
 <div className="fields">
 <label className="check"><input type="checkbox" checked={motor} onChange={e=>enable(e.target.checked)}/> Use Discovery Drive</label>
 {motor&&<label>Local address<input required name="drive" placeholder="drive.local" defaultValue={site.drive}/></label>}
 <span/>
 {site.configured&&<button type="button" onClick={cancel}>Cancel</button>}
 <button className="primary" disabled={saving}>Save station</button>
 </div>
 </form>
}

export function Station({s,send,frames,focus,active}){
 const fleet=useSort({Satellite:name,NORAD:'id',Azimuth:'az',Elevation:'el',Range:'range','TLE epoch · UTC':'epoch'},'Elevation',-1)
 const [aim,setAim]=useState(null)
 const {site,orbit,drive}=s
 const [editing,setEditing]=useState(!site.configured)
 const [shown,reveal]=useState(false)
 const revealed=!site.configured||shown
 function edit(value){
   reveal(false)
   setEditing(value)
 }
 const [expanded,expand]=useState(false),[below,include]=useState(false)
 const [selected,select]=useState<number|null>(null)
 const [pending,confirmTarget]=useState(null)
 const [notice,report]=useState('')
 const [auto,tune]=useState(true)
 function choose(id){
   select(id);confirmTarget(null);report('')
 }
 const visible=orbit.all.filter(t=>t.visible)
 const target=selected===null?(visible.find(t=>t.id===s.profile)||visible[0]):visible.find(t=>t.id===selected)
 const allowAim=active&&target&&!editing&&!drive.moving&&!s.busy&&!s.handoff?.id
 React.useEffect(()=>{if(!allowAim||target?.id!==aim)setAim(null)},[allowAim,target?.id,aim])
 const ready=Number.isFinite(drive.az)&&Number.isFinite(drive.el)
 const blocked=driveIssue(drive)||targetIssue(target)||(editing?'Close station settings to point the dish.':s.busy?'Drive command pending.':s.switching?'Receiver is switching bands.':'')
 const canPoint=!blocked
 const plan=profiles[target?.id]
 React.useEffect(()=>{
   if(!canPoint||pending!==target?.id)confirmTarget(null)
 },[canPoint,target?.id,pending])
 async function move(){
   if(!canPoint||pending!==target.id)return
   confirmTarget(null)
   const label=name(target)
   report('')
   if(await send('point?id='+target.id+'&confirmed=yes&auto='+(plan&&auto?'yes':'no'))&&!(auto&&plan))report('Setpoint sent for '+label+'. Verify the drive angles.')
 }
 return <article className="station">
 <nav className="location"><div><div className="site">{site.configured?
   <><button className="coordinates" aria-label={shown?'Hide station coordinates':'Show station coordinates'}
    title={shown?'Click to hide coordinates':'Click to show coordinates'} onClick={()=>reveal(!shown)}>
    {shown?coord(site.lat,'N','S')+' · '+coord(site.lon,'E','W'):'**.*****° · ***.*****°'}
   </button> · {+(site.alt+site.agl).toFixed(2)} m MSL at antenna</>:'Set your observing location'}</div></div>
 {site.configured&&<div className="actions"><button onClick={()=>expand(!expanded)}><b>{visible.length} / {orbit.all.length}</b> in view {expanded?'▴':'▾'}</button>
 <button onClick={()=>edit(!editing)}>{editing?'Close settings':'Station setup'}</button></div>}</nav>
 {editing&&<Form site={site} revealed={revealed} reveal={reveal} cancel={()=>edit(false)} save={async input=>{
   if(await send('station',input)){edit(false);choose(null);expand(true)}
 }}/>}
 {site.configured&&<>
 <div className="pointing">
 <label><select aria-label="Visible satellite" value={target?.id??''} onChange={e=>choose(Number(e.target.value))}>
 {!target&&<option value="" disabled>{visible.length?'Select a visible satellite':orbit.loading?'Updating orbits…':'No visible satellites'}</option>}
 {visible.map(t=><option key={t.id} value={t.id}>{name(t)}</option>)}</select></label>
 <div><small>Target AZ true</small><strong>{target?deg(target.az):'—'}</strong></div>
 <div><small>EL</small><strong>{target?deg(target.el):'—'}</strong></div>
 <button disabled={!allowAim} onClick={()=>{confirmTarget(null);setAim(target.id)}}>Aim assist</button>
 {allowAim&&aim===target.id&&<Aim {...{s,target,frames,focus}} title={name(target)} close={()=>setAim(null)}/>}
 {site.driveEnabled?<><div><small>Actual</small><code>{ready?angles(drive):drive.error||'Connecting…'}</code></div>
 <button disabled={!canPoint} title={blocked||'Review target before moving'} onClick={()=>{report('');confirmTarget(target.id)}}>
 {drive.moving?'Moving…':s.busy?'Sending…':'Point dish'}</button>
 <button className="stop" onClick={async()=>{confirmTarget(null);report('');if(await send('stop'))report('Stop requested. Verify drive position.')}}>■ Stop drive</button></>:<small>MANUAL POINTING</small>}
 </div>
 {site.driveEnabled&&blocked&&<div className="hint" role="status"><b>POINTING HOLD</b> · {blocked}</div>}
 {site.driveEnabled&&canPoint&&pending===target?.id&&<div className="point-review" role="group" aria-label="Confirm dish movement">
 <div><strong>Point to {name(target)}?</strong> {angles(target)}<br/>
 {drive.localRotctl&&<div className="rotctl-warning">The drive reports a rotctl connection from this host. Disconnect any other control application before confirming.</div>}
 Confirm the entire path is clear and no other controller is active. This moves the dish once.
 {plan?<label className="check auto-tune"><input type="checkbox" checked={auto} onChange={e=>tune(e.target.checked)}/>
 {s.active?'Retune':'Load'} {plan.name} · {(centerFor(target.id,s)/1e6).toFixed(4)} MHz after arrival{!s.active&&' (RX stays idle)'}</label>:
 <div>No profile for this target. RX stays unchanged.</div>}</div>
 <button onClick={()=>confirmTarget(null)}>Cancel</button>
 <button className="primary" onClick={move}>Confirm move</button>
 </div>}
 {s.handoff?.message&&<div className="hint" role="status">{s.handoff.message}</div>}
 {site.driveEnabled&&notice&&<div className="hint" role="status">{notice}</div>}
 <Profile s={s} target={target} send={send}/>
 {expanded&&<>
 <nav className="meta"><label className="check"><input type="checkbox" checked={below} onChange={e=>include(e.target.checked)}/> Include below horizon</label>
 <span/>{orbit.fetched?'CelesTrak · '+date(orbit.fetched):'Local elements'}
 <button disabled={orbit.loading||Date.now()<orbit.next} title={orbit.next?'Next refresh available '+date(orbit.next):''} onClick={()=>send('orbits')}>{orbit.loading?'Updating…':'Refresh TLEs'}</button></nav>
 <div className="fleet"><table>{fleet.head}
 <tbody>{fleet.rows(below?orbit.all:visible).map(t=><tr key={t.id} className={target?.id===t.id?'chosen':t.visible?'':'below'}>
 <td><button disabled={!t.visible} onClick={()=>choose(t.id)}>{name(t)}</button></td><td>{t.id}</td><td>{deg(t.az)}</td>
 <td>{deg(t.el)}</td><td>{Math.round(t.range).toLocaleString()} km</td><td>{date(t.epoch).slice(0,16)}</td>
 </tr>)}</tbody></table></div>
 <div className="hint">Elevation above 0° means geometric visibility. Terrain, service status, band and beam coverage can still limit reception. Select a row to preview. Apply the RX plan or point the drive separately.</div>
 </>}
 {orbit.error&&<p>{orbit.error}. Showing available local elements.</p>}
 {orbit.stale>0&&<p>{orbit.stale} stale or invalid orbits excluded.</p>}
 </>}
 {!site.configured&&<Profile s={s} target={null} send={send}/>}
 </article>
}
