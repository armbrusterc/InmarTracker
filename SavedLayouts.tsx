import {Confirmation,toast} from './Feedback'
import React,{useEffect,useState} from 'react'
import {compatible,recall,snapshot} from './layouts.mjs'

const key='inmar.namedLayouts.v1'
function load(names){
 try{
  const rows=JSON.parse(localStorage.getItem(key)||'[]')
  return rows.filter(({name,layout})=>typeof name==='string'&&name&&Array.isArray(layout?.order)&&
   layout.order.length&&layout.order.every(id=>Object.hasOwn(names,id))&&new Set(layout.order).size===layout.order.length)
 }catch{return []}
}

async function request(body){
 const r=await fetch('/layouts',{method:'POST',headers:{'X-Station':'1'},body:JSON.stringify(body)})
 if(!r.ok)throw Error(await r.text())
 return r.json()
}

export function useSavedLayouts(names,prefs,save,revision,screen){
 const [store,setStore]=useState({revision:-1,list:[]})
 const list=store.list.filter(row=>compatible(row.layout.order,screen))
 const [retry,refresh]=useState(0)
 const [failed,markFailed]=useState(false)
 const [busy,setBusy]=useState(false)
 const accept=next=>setStore(old=>old.revision>next.revision?old:next)
 const [name,edit]=useState('')
 const [selected,select]=useState('')
 const [message,notify]=useState('')
 const [action,review]=useState('')
 useEffect(()=>{
  if(revision==null)return
  let cancelled=false
  async function sync(){
   try{
    const current=await request({mode:'list'})
    if(cancelled)return
    accept(current)
    markFailed(false)
    const rows=load(names)
    if(rows.length&&localStorage.getItem(key+'.imported')!=='yes'){
     const next=await request({mode:'import',rows})
     localStorage.setItem(key+'.imported','yes')
     if(!cancelled)accept(next)
    }
   }catch(e){
    if(!cancelled){markFailed(true);notify('Layout sync failed. '+e.message)}
   }
  }
  sync()
  return ()=>{cancelled=true}
 },[revision,retry])
 useEffect(()=>{review('')},[store.revision])
 const current=JSON.stringify(snapshot(prefs))
 const matches=row=>JSON.stringify(row.layout)===current
 const active=list.find(row=>row.name===selected&&matches(row))||list.find(matches)
 const choice=list.find(row=>row.name===selected)||active
 function apply(value){
  const row=list.find(r=>r.name===value)
  if(row){save(recall(prefs,row.layout));select(value);review('');notify('');edit('')}
 }
 async function write(mode){
  if(busy||store.revision<0)return
  setBusy(true)
  try{
   const previous=choice?.name
   const next=await request({mode,previous,name,revision:store.revision,
    layout:mode==='new'||mode==='update'?snapshot(prefs):undefined})
   accept(next)
   select(mode==='delete'?'':mode==='update'?previous:name.trim())
   toast(mode==='delete'?'Shared layout deleted.':mode==='rename'?'Shared layout renamed.':'Saved for all viewers.')
   edit('');review('')
  }catch(e){review('');notify(e.message);toast(e.message,true);refresh(n=>n+1)}
  finally{setBusy(false)}
 }
 const quick=list.length>0&&<select className="layout-switch" aria-label="Switch saved layout" value={active?.name||''}
 onChange={e=>apply(e.target.value)}>
 <option disabled value="">Custom layout</option>
 {list.map(row=><option key={row.name} value={row.name}>{row.name}</option>)}</select>
 const manager=<div className="saved-layouts">
 <small>SHARED LAYOUTS · ALL VIEWERS</small>
 {failed&&<button onClick={()=>{notify('');refresh(n=>n+1)}}>Retry sync</button>}
 <form onSubmit={e=>{e.preventDefault();write('new')}}>
 <input placeholder="Layout name" aria-label="Layout name" maxLength={40} value={name} onChange={e=>{edit(e.target.value);notify('')}}/>
 <button disabled={busy||store.revision<0||!name.trim()}>Save as new</button>
 </form>
 {list.length>0&&<div className="saved-row">
 <select aria-label="Manage saved layout" value={choice?.name||''} onChange={e=>{select(e.target.value);review('');notify('');edit('')}}>
 <option disabled value="">Select layout</option>
 {list.map(row=><option key={row.name} value={row.name}>{row.name}</option>)}</select>
 <button disabled={!choice} onClick={()=>apply(choice.name)}>Load</button></div>}
 {choice&&<div className="saved-row">
 {['update','rename','delete'].map(mode=><button key={mode} disabled={busy} onClick={()=>{
  review(mode);notify('');if(mode==='rename')edit(choice.name)
 }}>{mode[0].toUpperCase()+mode.slice(1)}</button>)}</div>}
 {choice&&action&&<Confirmation title={{update:'Update shared layout?',delete:'Delete shared layout?',rename:'Rename shared layout'}[action]}
  label={{update:'Update layout',delete:'Delete layout',rename:'Rename layout'}[action]} busy={busy}
  danger={action==='delete'} disabled={action==='rename'&&(!name.trim()||name.trim()===choice.name)}
  cancel={()=>{review('');edit('')}} accept={()=>write(action)}>
  {action==='update'?'Replace “'+choice.name+'” with the current layout for all viewers.':
   action==='delete'?'Remove “'+choice.name+'” for all viewers.':
   <label>New name for “{choice.name}” · all viewers<input maxLength={40} value={name} onChange={e=>edit(e.target.value)}/></label>}
 </Confirmation>}
 <div role="status">{message}</div>
 </div>
 return {quick,manager}
}
