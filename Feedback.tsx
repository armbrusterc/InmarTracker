// SPDX-License-Identifier: GPL-3.0-only
import React,{useEffect,useId,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'

let serial=0
const eventName='inmar-feedback'
export function toast(text:string,error=false){
 window.dispatchEvent(new CustomEvent(eventName,{detail:{id:++serial,text,error}}))
}

function Notice({item,dismiss}){
 const [hover,setHover]=useState(false),[focused,setFocused]=useState(false)
 useEffect(()=>{
  if(hover||focused)return
  const timer=setTimeout(dismiss,item.error?10000:4800)
  return ()=>clearTimeout(timer)
 },[hover,focused,item.id])
 return <div className="notice" data-error={item.error} onPointerEnter={e=>setHover(e.pointerType==='mouse')} onPointerLeave={()=>setHover(false)}
  onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}>
  <div role={item.error?'alert':'status'}><small>{item.error?'ACTION FAILED':'STATION'}</small>{item.text}</div>
  <button type="button" aria-label="Dismiss notification" onClick={dismiss}>×</button>
 </div>
}

export function Toasts(){
 const [items,set]=useState([])
 useEffect(()=>{
  function add({detail}){
   set(rows=>[...rows.filter(r=>r.text!==detail.text||r.error!==detail.error),detail].slice(-3))
  }
  window.addEventListener(eventName,add)
  return ()=>window.removeEventListener(eventName,add)
 },[])
 return createPortal(<div className="notices">{items.map(item=><Notice key={item.id} item={item}
  dismiss={()=>set(rows=>rows.filter(r=>r.id!==item.id))}/>)}</div>,document.body)
}

export function Confirmation({title,children,label,cancel,accept,danger=false,disabled=false,busy=false}){
 const ref=useRef<HTMLDialogElement>(null)
 const id=useId()
 useLayoutEffect(()=>{
  const dialog=ref.current
  dialog.showModal()
  dialog.querySelector<HTMLButtonElement>('footer button')?.focus()
  return ()=>dialog.close()
 },[])
 return createPortal(<dialog ref={ref} className="decision" aria-labelledby={id} aria-describedby={id+'-body'}
  onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)cancel()}}>
  <h2 id={id}>{title}</h2>
  <div id={id+'-body'}>{children}</div>
  <footer>
   <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
   <button type="button" className={danger?'stop':'primary'} disabled={disabled||busy} onClick={accept}>{busy?'Working…':label}</button>
  </footer>
 </dialog>,document.body)
}

const success={
 return:'Returning to the saved band.',profile:'Receiver profile loaded.',station:'Station saved.',
 start:'Receiver start requested.',release:'Receiver released.',receiver:'Receiver settings saved.',
 'msk-ppm':'Frequency correction updated.', 'flight-provider':'Flight API settings saved.',
 'auto-enrich':'Automatic enrichment updated.', 'auto-aero':'Automatic Aero testing updated.',
 point:'Dish command sent. Verify drive position.',stop:'Stop requested. Verify drive position.',
 probe:'Aero test requested.',analyze:'Signal analysis requested.'
}

export function commandFeedback(path:string){
 const [action,query]=path.split('?')
 if(action==='retune'){
  const hz=Number(new URLSearchParams(query).get('hz'))
  toast('Receiver retuning to '+(hz/1e6).toFixed(5)+' MHz.')
 }else if(Object.hasOwn(success,action))toast(success[action])
}

export function RetuneButton({center,send,children,disabled=false,before=()=>{},route='retune?hz='+center}){
 const [review,show]=useState(false)
 const [busy,wait]=useState(false)
 async function tune(){
  wait(true)
  try{before();await send(route)}
  finally{wait(false);show(false)}
 }
 return <>
  <button type="button" disabled={disabled} onClick={()=>show(true)}>{children}</button>
  {review&&!disabled&&<Confirmation title="Retune shared receiver?" label="Confirm retune" busy={busy}
   cancel={()=>show(false)} accept={tune}>
   Center the receiver on {(center/1e6).toFixed(5)} MHz. All viewers will lose reception outside the new band.
  </Confirmation>}
 </>
}
