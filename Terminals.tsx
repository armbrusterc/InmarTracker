import {Confirmation,toast} from './Feedback'
// SPDX-License-Identifier: GPL-3.0-only
import {useSort} from './Sort'
import React,{useEffect,useRef,useState} from 'react'
import {Grip,Panel,useVisible} from './Layout'
import {PaneTitle} from './PaneTitle'

const time=n=>n?new Date(n).toISOString().slice(0,19).replace('T',' ')+' UTC':'Not observed'
const identity=v=>v?.name||v?.callsign||v?.mmsi||v?.imo||'Unidentified'
const fields={name:'Vessel name',callsign:'Call sign',mmsi:'MMSI',imo:'IMO',source:'Source or note'}
async function request(body,signal?){
 const r=await fetch('/terminals',{method:'POST',headers:{'X-Station':'1','Content-Type':'application/json'},body:JSON.stringify(body),signal})
 if(!r.ok)throw Error(await r.text())
 return r.json()
}

function Editor({entry,close,done}){
 const previewSort=useSort({MES:'mes',Vessel:identity},'MES')
 const dialog=useRef<HTMLDialogElement>(null)
 const [busy,wait]=useState(false)
 const [error,fail]=useState('')
 const [text,change]=useState('')
 const [review,preview]=useState(null)
 const [removing,remove]=useState(false)
 const importing=entry==='import'
 useEffect(()=>{dialog.current.showModal()},[])
 async function submit(body){
  fail('');wait(true)
  try{
   const result=await request(body)
   if(body.mode==='preview')preview(result)
   else if(body.mode==='import'){preview({...result,applied:true});done(null)}
   else {done(result.mes);toast(body.mode==='unlink'?'Vessel mapping removed.':'Vessel mapping saved.')}
  }catch(e){fail(e.message)}finally{wait(false)}
 }
 return <dialog className="mes-dialog" ref={dialog} aria-label={importing?'Import mappings':'Vessel association'}
  onCancel={e=>{e.preventDefault();if(!busy)close()}}>
  <nav><strong>{importing?'Import mappings':entry.mes?'S'+entry.number+' · '+entry.mes:'Add vessel mapping'}</strong>
   <button disabled={busy} onClick={close}>Close</button></nav>
  {importing?<form onSubmit={e=>{e.preventDefault();submit({mode:review?'import':'preview',text})}}>
   <p>CSV or JSON array · 2,000 records maximum · 1 MiB</p>
   <p>Use six hexadecimal digits for MES. Existing mappings are never overwritten.</p>
   <code>mes,name,mmsi,imo,callsign,source</code>
   <input type="file" aria-label="Mapping file" accept=".csv,.json,text/csv,application/json" disabled={busy} onChange={async e=>{
    const file=e.target.files?.[0]
    preview(null);change('');fail('')
    if(!file)return
    if(file.size>1048576)return fail('File exceeds 1 MiB.')
    wait(true)
    try{change(await file.text())}catch{fail('Could not read file.')}finally{wait(false)}
   }}/>
   <textarea aria-label="Mappings" rows={5} value={text} placeholder="Paste mappings or select a file" disabled={busy}
    onChange={e=>{preview(null);change(e.target.value);fail('')}}/>
   {review&&<div role="status">
    <b>{review.added} {review.applied?'imported':'ready'}</b> · {review.unchanged} unchanged · {review.conflicts.length} conflicts skipped
    {review.conflicts.length>0&&<p>Review manually · {review.conflicts.slice(0,20).join(', ')}{review.conflicts.length>20?' …':''}</p>}
    {review.samples.length>0&&previewSort.bar}{previewSort.rows(review.samples).map(v=><div key={v.mes}><code>{v.mes}</code> · {identity(v)}</div>)}
   </div>}
   {!review?.applied&&<button className="primary" disabled={busy||!text.trim()||review?.added===0}>{review?'Import '+review.added+' mappings':'Preview import'}</button>}
  </form>:<form onSubmit={e=>{
   e.preventDefault()
   submit({...Object.fromEntries(new FormData(e.currentTarget)),mode:'save',revision:entry.revision??0})
  }}>
   <label>MES ID<input name="mes" required readOnly={!!entry.mes} defaultValue={entry.mes} placeholder="00ABCD" maxLength={8}/></label>
   {Object.entries(fields).map(([key,label])=><label key={key}>{label}
    <input name={key} maxLength={key==='mmsi'?9:key==='imo'?7:key==='callsign'?16:96} defaultValue={entry.vessel?.[key]??''}/>
   </label>)}
   <small>Use a known association. A terminal address alone does not verify a vessel.</small>
   <nav><button className="primary" disabled={busy}>Save mapping</button>
    {entry.vessel&&<button type="button" disabled={busy} onClick={()=>remove(true)}>Remove mapping</button>}</nav>
  </form>}
  {removing&&<Confirmation title="Remove vessel mapping?" label="Remove mapping" danger cancel={()=>remove(false)}
    accept={()=>{remove(false);submit({mode:'unlink',mes:entry.mes,revision:entry.revision})}}>
    Unlink {entry.mes} for all viewers. Terminal history will remain.
  </Confirmation>}
  {error&&<p role="alert">{error}</p>}
 </dialog>
}

export function Terminals({selected,select,registryError}){
 const visible=useVisible('terminals')
 const [editor,edit]=useState(null)
 const [query,search]=useState('')
 const [offset,page]=useState(0)
 const sort=useSort({RX:'last',ID:'number',MES:'mes',Vessel:'vessel',Packets:'total',Polls:'polls',Conf:'confirmations',Assigned:'assignments'},'RX',-1,()=>page(0))
 const events=useSort({RX:'time',Type:'type',Name:'name',LES:'les',Frame:'frame',Bytes:'bytes',MHz:'frequency'})
 const [result,set]=useState(null)
 const [revision,refresh]=useState(0)
 const [error,report]=useState('')
 useEffect(()=>{
  if(!visible)return
  const controller=new AbortController()
  let timer
  async function load(){
   try{
    const next=await request(selected?{mode:'detail',mes:selected}:{mode:'list',query,offset,sort:sort.key,dir:sort.dir},controller.signal)
    if(!controller.signal.aborted){set(next);report('')}
   }catch(e){if(!controller.signal.aborted)report(e.message)}
   finally{if(!controller.signal.aborted)timer=setTimeout(load,4000)}
  }
  load()
  return ()=>{controller.abort();clearTimeout(timer)}
 },[selected,visible,query,offset,revision,sort.key,sort.dir])
 if(!visible)return null
 const row=selected&&result?.mes===selected?result:null
 const list=!selected&&result?.rows?result:null
 return <Panel id="terminals">
  <nav><Grip id="terminals"/><PaneTitle id="terminals" count={list?.total}/>
   {selected?<button onClick={()=>select('')}>← All terminals</button>:<>
    <button onClick={()=>edit({})}>Add mapping</button>
    <button onClick={()=>edit('import')}>Import</button></>}
  </nav>
  {(registryError||error)&&<p role="alert">{registryError||error}</p>}
  {!selected&&<div className="mes-search">
   <input type="search" aria-label="Search terminals" placeholder="MES ID, S number, vessel or callsign" value={query} onChange={e=>{search(e.target.value);page(0)}}/>
   {(offset>0||list?.total>50)&&<>
    <button disabled={!offset} onClick={()=>page(offset-50)}>Prev</button>
    <small>{offset+1}–{offset+(list?.rows.length||0)}</small>
    <button disabled={offset+50>=list?.total} onClick={()=>page(offset+50)}>Next</button></>}
  </div>}
  <div className="std-scroll">
   {!selected&&sort.bar}
   {list?.rows.length===0&&<div className="sn-empty">{query?'No matches.':'Waiting for addressed STD-C packets.'}</div>}
   {list?.rows.map(r=><button className="mes-row" key={r.mes} onClick={()=>select(r.mes)}>
    <b>S{r.number} · {r.mes}</b><span>{identity(r.vessel)}</span><small>{r.total} packets</small>
    <small>{time(r.last)}</small><small>{r.polls} polls · {r.confirmations} conf · {r.assignments} assigned</small>
   </button>)}
   {row&&<>
    <div className="std-entry"><nav><b>S{row.number} · {row.mes}</b><strong>{identity(row.vessel)}</strong>
     <button onClick={()=>edit(row)}>{row.vessel?'Edit mapping':'Associate vessel'}</button></nav>
     {row.vessel&&<div>{[row.vessel.method,...Object.entries(fields).filter(([k])=>k!=='name'&&row.vessel[k]).map(([k,v])=>v+' '+row.vessel[k])].join(' · ')}</div>}
     <div>First · {time(row.first)}<br/>Last · {time(row.last)}</div>
     <div>LES · {row.stations.join(', ')||'—'}</div>
     <div>{row.total} packets · {row.polls} polls · {row.confirmations} confirmations · {row.assignments} assignments</div>
    </div>
    {events.bar}{events.rows(row.events).map(e=><div className="std-entry" key={e.id}>
     <time>{time(e.time)}</time><b>{e.type}</b> {e.name}
     <div><small>{e.les} · Frame {e.frame} · {e.bytes} B {e.frequency?'· '+e.frequency/1e6+' MHz':''}</small></div>
    </div>)}
   </>}
  </div>
  {editor&&<Editor entry={editor} close={()=>edit(null)} done={mes=>{
   refresh(r=>r+1)
   if(mes){edit(null);select(mes)}
  }}/>}
 </Panel>
}
