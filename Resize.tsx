import React,{useRef} from 'react'
import {shift,step} from './resize.mjs'

const direction={n:'top',s:'bottom',w:'left',e:'right'}
function Handle({edge,title,limits,commit,preview,phone,groups}){
 const drag=useRef(null)
 const {x,y,side,band}=edge
 function begin(el){
  const grid=el.closest('.dashboard')
  if(phone)return {height:el.parentElement.offsetHeight}
  const boxes=Object.fromEntries(Object.keys(groups).map(id=>[id,grid.querySelector('[data-panel="'+id+'"]').getBoundingClientRect()]))
  const heights=Object.fromEntries(Object.entries(boxes).map(([id,r])=>[id,r.height]))
  const widths=Object.fromEntries(Object.values(groups).map((g:any)=>[g.key,g.ids.map(id=>boxes[id].width)]))
  return {cols:widths[band.key],heights,widths}
 }
 function changed(start,dx,dy){
  if(phone)return {height:Math.max(180,start.height+Math.round(dy/step)*step)}
  const result={}
  if(y!=null){
   const id=band.panel??band.ids[band.index]
   const min=k=>k==='scope'?220:['fft','waterfall'].includes(k)?188:k==='peaks'?136:96
   const heights={...start.heights}
   const stack=band.stacks?.find(items=>items.includes(id))
   const next=stack?.[stack.indexOf(id)+1]
   // Inside a stack, transfer height to the adjacent panel. At its bottom,
   // move the same edge on each column of this row only.
   const affected=stack&&!next?band.stacks.map(items=>items.at(-1)):[id]
   const delta=Math.min(next?heights[next]-min(next):Infinity,
    Math.max(Math.round(dy/step)*step,...affected.map(k=>min(k)-heights[k])))
   for(const k of affected)heights[k]+=delta
   if(next)heights[next]-=delta
   Object.assign(result,start.widths,{heights})
  }
  if(x!=null)result[band.key]=shift(start.cols,x,dx,limits.cols)

  return result
 }
 function finish(){
  drag.current=null
  preview(null)
 }
 const label='Resize '+title+' '+Array.from(side,c=>direction[c]).join(' ')
 return <button type="button" className={'sizer '+side} title={label+' · drag or use arrow keys'} aria-label={label}
 onPointerDown={e=>{
  if(!e.isPrimary||e.button!==0)return
  e.preventDefault()
  e.currentTarget.focus({preventScroll:true})
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.current={id:e.pointerId,left:e.clientX,top:e.clientY,start:begin(e.currentTarget)}
 }}
 onPointerMove={e=>{
  const d=drag.current
  if(d?.id!==e.pointerId)return
  d.value=changed(d.start,e.clientX-d.left,e.clientY-d.top)
  preview(d.value)
 }}
 onPointerUp={e=>{
  const d=drag.current
  if(d?.id!==e.pointerId)return
  if(d.value)commit(changed(d.start,e.clientX-d.left,e.clientY-d.top))
  finish()
 }}
 onLostPointerCapture={()=>{if(drag.current)finish()}}
 onKeyDown={e=>{
  if(e.key==='Escape'){finish();return}
  const dx=x==null?0:e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0
  const dy=y==null?0:e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0
  if(dx||dy){
   e.preventDefault()
   commit(changed(begin(e.currentTarget),dx,dy))
  }
 }}/>
}

export function Resizers({matrix,limits,order,names,areas,phone,commit,preview,groups,place}){
 if(phone)return null
 // The bottom handle belongs to this panel, even on the final row.
 function handles(id){
  const band=groups[id]
  const sides=[]
  if(band.index>0)sides.push({side:'w',x:band.index-1})
  if(band.index<band.ids.length-1)sides.push({side:'e',x:band.index})
  return [{side:'s',y:true,band},...sides.map(e=>({...e,band})),
   ...sides.map(e=>({...e,side:'s'+e.side,y:true,band}))]
 }
 return order.map((id,i)=><div key={id} className="resize-zone" style={{gridArea:areas[i],...place(id)}}>
 {handles(id).map(edge=><Handle key={edge.side} edge={edge} title={names[id]}
 groups={groups} limits={limits} commit={commit} preview={preview}/>)}</div>)
}
export function PhoneResizer({title,commit,preview}){
 return <Handle edge={{side:'s',y:0}} title={title} phone commit={commit} preview={preview}/>
}
