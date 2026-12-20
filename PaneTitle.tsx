import React,{useEffect,useId,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {names} from './layouts.mjs'

const help={
 aeroDiag:'Accepted signalling units by channel bit rate, tables and packets for this tuning and profile. A live P channel has confirmed traffic within 12 seconds.',
 fansDiag:'ACARS bodies submitted to libacars since server startup. Skipped bodies include ordinary traffic without a supported FANS payload.',
 voiceDiag:'Monitor activity since server startup. Counts 320-byte audio blocks queued for playback or discarded before transmission. Input overruns stop the monitor.',
 terminals:'Forward-link MES addresses observed in valid STD-C signalling. Vessel associations are supplied by viewers or imports. Select a terminal for counts and packet history.',
 stdlog:'Last 200 packet descriptors, newest first. The log omits private message text and terminal identifiers. Select EGC to inspect fragment handling.',
 diagnostics:'Counts since monitoring began for this profile. A checksum failure excludes a packet from accepted traffic. Multiple fragments can form one broadcast.',
 network:'Last valid bulletin board for this profile. Status and service flags are advertised by the network.',
 stations:'Ocean region and Land Earth Station (LES) identifiers observed in bulletins or station lists, with advertised services.',
 frequencies:'Frequencies observed on air or announced in station lists, signalling and assignments. Uplinks are references only.',
 activity:'Valid packets per type over the last 60 seconds and since monitoring began. Bulletin boards are included.',
 broadcasts:'Supported public SafetyNET messages from the station. Select one to inspect its text and addressed area.',
 coverage:'Amber markers show coordinates from the message text. Teal outlines show broadcast coverage. Select a position to zoom.',
 reader:'Message text, sequence, priority and local receipt times. Reception can be incomplete.',
 scope:'Current signal power and its history across the tuned band. Select a peak to place a manual track.',
 fft:'Signal power by frequency, in decibels above the band median. Select a peak to mark its frequency.',
 waterfall:'Frequency runs left to right. New samples enter at the top. Brighter traces indicate stronger signals.',
 channels:'P channels carry control messages and data. Select a channel to filter the packet log by its source.',
 peaks:'Manual (M) and automatically detected (U) signals. Test AERO checks a signal for valid control data.',
 calls:'C channels carry assigned voice traffic. The arrow identifies the P channel that issued the assignment.',
 packets:'Complete messages from P channels, newest first. Select a tracker to isolate its traffic, or clear the filter with ×.',
 grants:'P-channel instructions allocating voice (C) or data (T) channels. Each entry shows the issuing channel and UTC time. Repeated assignments are included.',
 master:'All tracks for this satellite, including saved frequencies outside the current receiver window. Select a column to sort.',
 aircraft:'Select an aircraft to review its last 150 ACARS messages with content. Auto enrich runs on the station even when all viewers disconnect. Results from adsbDB and ADSB.lol are shared.'
}

export function PaneTitle({id,count=null,detail=''}){
 const button=useRef<HTMLButtonElement>(null)
 const tip=useRef<HTMLDivElement>(null)
 const [open,show]=useState(false)
 const pinned=useRef(false)
 const uid=useId()
 function close(){pinned.current=false;show(false)}
 useLayoutEffect(()=>{
  if(!open)return
  function position(){
   const r=button.current.getBoundingClientRect(),box=tip.current
   const left=Math.max(8,Math.min(r.left,window.innerWidth-box.offsetWidth-8))
   const top=r.bottom+box.offsetHeight+12>window.innerHeight?r.top-box.offsetHeight-6:r.bottom+6
   Object.assign(box.style,{left:left+'px',top:Math.max(8,top)+'px'})
  }
  position()
  window.addEventListener('resize',position)
  document.addEventListener('scroll',position,true)
  return ()=>{window.removeEventListener('resize',position);document.removeEventListener('scroll',position,true)}
 },[open,detail])
 useEffect(()=>{
  if(!open)return
  const outside=e=>{if(!button.current?.contains(e.target)&&!tip.current?.contains(e.target))close()}
  const escape=e=>{if(e.key==='Escape')close()}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('keydown',escape)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[open])
 return <>
 <button className="pane-title" ref={button} aria-describedby={open?uid:undefined}
  onPointerEnter={e=>{if(e.pointerType==='mouse')show(true)}}
  onPointerLeave={()=>{if(!pinned.current)show(false)}} onFocus={()=>show(true)} onBlur={close}
  onClick={()=>{if(pinned.current)close();else{pinned.current=true;show(true)}}}>
  {names[id]}{count!=null&&<b> {count}</b>}<i aria-hidden="true">?</i>
 </button>
 {open&&createPortal(<div id={uid} role="tooltip" className="pane-help" ref={tip}>
  <b>{names[id]}</b>{help[id]}{detail&&<div>{detail}</div>}
 </div>,document.body)}
 </>
}
