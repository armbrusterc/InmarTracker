// SPDX-License-Identifier: GPL-3.0-only
import React,{useEffect,useRef,useState} from 'react'
import {azDelta,phoneDirection} from './aiming.mjs'

const clamp=n=>Math.max(-1,Math.min(1,n))
const direction=(delta,pos,neg)=>Math.abs(delta)<1?'Centered':(delta>0?pos:neg)+' '+Math.abs(delta).toFixed(1)+'°'

export function AimSight({target}){
 const [enabled,setEnabled]=useState(false),[pose,setPose]=useState(null)
 const [adjust,correct]=useState('0'),[message,report]=useState('')
 const [camera,view]=useState('off'),[error,fail]=useState('')
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null)
 const attempt=useRef(0),motion=useRef(0)
 function stop(){
  attempt.current++
  stream.current?.getTracks().forEach(t=>t.stop())
  stream.current=null
  if(video.current)video.current.srcObject=null
 }
 function disable(){
  motion.current++
  stop();view('off');setEnabled(false);setPose(null);report('');fail('')
 }
 useEffect(()=>{
  const hide=()=>{if(document.hidden)disable()}
  document.addEventListener('visibilitychange',hide)
  return ()=>{document.removeEventListener('visibilitychange',hide);motion.current++;stop()}
 },[])
 async function start(){
  const api=window.DeviceOrientationEvent as any
  if(!window.isSecureContext)return report('Phone sensors need trusted HTTPS. The meter and tone still work over HTTP.')
  if(!api)return report('Orientation sensors are unavailable in this browser.')
  const id=++motion.current
  try{
   if(api.requestPermission&&await api.requestPermission(true)!=='granted')throw Error()
   if(id===motion.current){setEnabled(true);report('Waiting for phone orientation…')}
  }catch{if(id===motion.current)report('Motion permission denied. Check this site’s browser permissions.')}
 }
 useEffect(()=>{
  if(!enabled)return
  let last=-Infinity,absolute=-Infinity
  function read(e){
   const now=performance.now()
   const p=phoneDirection(e)
   if(!p)return
   if(e.type==='deviceorientationabsolute'&&p.az!=null)absolute=now
   else if(now-absolute<1200)return
   if(now-last<65)return
   last=now
   setPose(p);report('')
  }
  const timer=setInterval(()=>{
   if(performance.now()-last>2500){setPose(null);report('No fresh orientation. Check sensor permissions and hold the phone upright.')}
  },1000)
  window.addEventListener('deviceorientationabsolute',read)
  window.addEventListener('deviceorientation',read)
  return ()=>{
   clearInterval(timer)
   window.removeEventListener('deviceorientationabsolute',read)
   window.removeEventListener('deviceorientation',read)
  }
 },[enabled])
 async function toggleCamera(){
  if(camera!=='off'){stop();view('off');return}
  const id=++attempt.current
  fail('');view('waiting')
  try{
   const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:{exact:'environment'}},audio:false})
   if(id!==attempt.current){feed.getTracks().forEach(t=>t.stop());return}
   stream.current=feed
   video.current.srcObject=feed
   await video.current.play()
   if(id===attempt.current)view('on')
  }catch{
   if(id===attempt.current){stop();view('off');fail('Rear camera unavailable. Check permissions or use the compass alone.')}
  }
 }
 const heading=pose?.az==null?null:(pose.az+Math.max(-180,Math.min(180,Number(adjust)||0))+360)%360
 const dx=heading==null?null:azDelta(target.az,heading)
 const dy=pose?target.el-pose.elevation:null
 return <>
 <div className="aim-tools">
 <button aria-pressed={enabled} onClick={enabled?disable:start}>{enabled?'Exit phone sight':'Phone sight'}</button>
 {enabled&&<><button aria-pressed={camera==='on'} onClick={toggleCamera}>{camera==='off'?'Enable rear camera':'Stop camera'}</button>
 <label>AZ correction ° <input type="number" min="-180" max="180" step=".1" value={adjust} onChange={e=>correct(e.target.value)}/></label></>}
 </div>
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 {enabled&&<>
 <div className="aim-sight">
  <video ref={video} playsInline muted hidden={camera!=='on'}/>
  <div className="aim-cross"/>
  {pose&&dx!=null&&<div className="aim-mark" style={{left:(50+40*clamp(dx/30))+'%',top:(50-32*clamp(dy/22))+'%'}}/>}
  {pose&&<><div className="aim-heading">{pose.source} · AZ {heading==null?'—':heading.toFixed(1)+'°'} · EL {pose.elevation.toFixed(1)}°</div>
  <div className="aim-turn">{dx==null?'No heading':direction(dx,'Right →','← Left')} · {direction(dy,'↑ Raise','↓ Lower')}</div></>}
 </div>
 <div className="aim-note">Hold the phone upright in portrait. Point its back at the sky and center the ring. Indicative only. Correct compass bias against a known true bearing, away from metal. Use the RF tone for final alignment.</div>
 </>}
 </>
}
