import {rfPosition} from './offset.mjs'
import {usePacketFilter} from './PacketFilter'
import {useVisible} from './Layout'
import {peakColor} from './Peaks'
import React,{useLayoutEffect,useRef,useState} from 'react'
import {label,pColor,placePips} from './labels.mjs'

export function Pips({panel,...props}){
 return useVisible(panel)?<Markers {...props}/>:null
}
function Markers({s,items,focus,highlight}){
 const {controls}=usePacketFilter()
 const box=useRef<HTMLDivElement>(null)
 const [width,resize]=useState(0)
 useLayoutEffect(()=>{
   const observer=new ResizeObserver(([entry])=>resize(entry.contentRect.width))
   observer.observe(box.current!)
   return ()=>observer.disconnect()
 },[])
 const live=[...(s.aero?.channels||[]).filter(c=>c.live),...items.filter(t=>Math.abs(t.freq-s.hz)<s.rate/2)]
   .sort((a,b)=>a.freq-b.freq)
 const colorFor=c=>c.name?peakColor(c.name):pColor(label(c.freq,s.frequencies))
 const xs=live.map(c=>width*((rfPosition(c,s.aero?.offset)-s.hz)/s.rate+.5))
 const marks=placePips(xs,width)
 const height=marks.length?52+22*Math.max(...marks.map(m=>m.row)):0
 return <div ref={box} className="pips" style={{height}} onClick={e=>e.stopPropagation()} onMouseMove={e=>e.stopPropagation()}>
 {height>0&&<svg width="100%" height={height+16} aria-hidden="true">
 {marks.map(({x,row},i)=>{
   const f=live[i].freq,color=colorFor(live[i]),active=focus===f
   return <g key={live[i].name||f} stroke={color} opacity={focus&&!active ? .35 : 1}>
     <line x1={x} y1={row*22+18} x2={xs[i]} y2={height} strokeWidth={active?2:1} opacity={active?1:.65}/>
     <line x1={xs[i]} y1={height} x2={xs[i]} y2={height+15} strokeWidth={active?4:2}/>
   </g>
 })}
 </svg>}
 {marks.map(({x,row},i)=>{
   const f=live[i].freq,name=live[i].name||label(f,s.frequencies)
   const filter=controls(name,f)
   return <button {...filter} key={live[i].name||f} type="button" style={{left:x,top:row*22,background:colorFor(live[i])}}
     className={focus===f?'lit':''} title={name+' · '+(f/1e6).toFixed(5)+' MHz'}
     onMouseEnter={()=>highlight(f)} onMouseLeave={()=>highlight(null)}
     onFocus={()=>highlight(f)} onBlur={()=>highlight(null)}
     onClick={e=>{
       filter.onClick(e)
       const row=document.getElementById('channel-'+f)
       if(row&&!row.closest('[hidden]'))row.focus({preventScroll:true})
       else document.getElementById('master-'+name)?.focus({preventScroll:true})
     }}>{name}</button>
 })}
 </div>
}
