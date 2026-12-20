// SPDX-License-Identifier: GPL-3.0-only
import React,{useEffect,useRef,useState} from 'react'
import {AimSight} from './AimSight'
import {createPortal} from 'react-dom'
import {aimLevel,aimMeter,azDelta,references} from './aiming.mjs'
import {fftSize} from './tuning.mjs'
import {covered} from './traffic.mjs'
import {profiles} from './profiles.mjs'

function Angle({az=false,value,actual}){
 const delta=actual==null?null:az?azDelta(value,actual):value-actual
 const turn=n=>az?n:n-90
 const needle=(angle,color,length)=> <g transform={'rotate('+turn(angle)+' 100 100)'}>
  <path d={'M100 100 V'+(100-length)} stroke={color} strokeWidth="4" strokeLinecap="round"/>
  <path d="M93 0 L100 -12 L107 0Z" transform={'translate(0 '+(100-length)+')'} fill={color}/>
 </g>
 return <div className="aim-angle">
  <svg aria-hidden="true" viewBox="0 0 200 200">
   <circle cx="100" cy="100" r="95" stroke="#305466" fill="#071520"/>
   {Array.from({length:az?72:19},(_,i)=><path key={i} transform={'rotate('+turn(i*5)+' 100 100)'} d={i%3?'M100 9v5':'M100 9v10'} stroke="#7093a5" strokeWidth="2"/>)}
   {az?<><text x="100" y="36">N</text><text x="100" y="176">S</text><text x="30" y="105">W</text><text x="170" y="105">E</text></>:
   <><path d="M15 100H185 M100 100V16" stroke="#476579" strokeDasharray="4 4"/><text x="100" y="145">HORIZON</text></>}
   {actual!=null&&needle(actual,'#ffc46b',57)}
   {needle(value,'#55f5ce',76)}
   <circle cx="100" cy="100" r="6" fill="#e2faff"/>
  </svg>
  <div><small>{az?'TRUE AZIMUTH':'ELEVATION'}</small><strong>{value.toFixed(2)}°</strong>
  {delta!=null?<div className="aim-actual">Drive {actual.toFixed(1)}° · {Math.abs(delta)<.1?'Aligned':
    (az?delta>0?'↻ CW':'↺ CCW':delta>0?'↑ Up':'↓ Down')+' '+Math.abs(delta).toFixed(1)+'°'}</div>:
    <div>{az?'Clockwise from true north':'Above the horizon'}</div>}</div>
 </div>
}

function Tone({level}){
 const audio=useRef<AudioContext|null>(null)
 const [on,enable]=useState(false),[volume,adjust]=useState(20),[error,fail]=useState('')
 const current=useRef({level,volume})
 current.current={level,volume}
 function stop(){
  const ctx=audio.current
  audio.current=null
  if(ctx)void ctx.close()
 }
 useEffect(()=>stop,[])
 async function toggle(){
  if(on){enable(false);stop();return}
  fail('')
  try{
   const ctx=audio.current=new AudioContext()
   await ctx.resume()
   if(audio.current===ctx)enable(true)
  }catch{stop();fail('Audio unavailable. Check browser audio permissions.')}
 }
 useEffect(()=>{
  if(!on)return
  let timer
  function beep(){
   const ctx=audio.current
   if(!ctx)return
   const {level,volume}=current.current
   const ratio=Math.min(1,(level??0)/30)
   if(level!=null&&volume&&!document.hidden){
    const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime
    osc.frequency.value=260+ratio*1100
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(volume*.0015,t+.012)
    gain.gain.linearRampToValueAtTime(0,t+.105)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t);osc.stop(t+.11)
   }
   timer=setTimeout(beep,level==null?100:640-490*ratio)
  }
  beep()
  return ()=>clearTimeout(timer)
 },[on])
 return <><button className="primary" aria-pressed={on} onClick={toggle}>{on?'Mute tone':'Enable tone'}</button>
 <label>Volume <input type="range" min="0" max="100" value={volume} onChange={e=>adjust(+e.target.value)}/></label>
 {error&&<p role="alert">{error}</p>}</>
}

function Signal({s,target,frames,focus}){
 const options=references(profiles[target.id],s)
 const [mode,choose]=useState(options.length?'auto':'manual')
 const [mhz,edit]=useState(focus?String(focus/1e6):'')
 const [reset,clear]=useState(0)
 const [reading,show]=useState(null)
 const freq=Number(mhz)*1e6
 const manual=mode==='manual'
 const selected=manual?[{freq,rate:600}]:mode==='auto'?options:options.filter(r=>r.freq===+mode)
 const problem=s.status!=='Receiving'?'Waiting for receiver · '+s.status:
  manual&&!mhz?'Enter an in-band carrier frequency':
  manual&&!covered(s.hz,freq,s)?'Frequency outside receiver band':
  manual&&Math.abs(freq-s.hz)<s.rate/fftSize(s.rate)?'Choose a carrier away from the receiver center spike':
  !selected.length?'No reference in band. Choose a carrier or load the satellite plan.':''
 const key=[s.hz,s.rate,s.bw,s.gain,s.agc,s.ppm,s.device,s.selector,s.profile,mode,manual?mhz:'',reset,problem].join('/')
 useEffect(()=>{
  show(null)
  if(problem)return
  const update=aimMeter()
  let last=0
  const timer=setInterval(()=>{
   const f=frames.current
   if(!f||performance.now()-f.time>1200||f.center!==s.hz||f.rate!==s.rate||f.profile!==s.profile){show(null);return}
   if(f.time===last)return
   last=f.time
   const value=update(aimLevel(f.bins,f.center,f.rate,selected),last)
   show(value&&{...value,key})
  },100)
  return ()=>clearInterval(timer)
 },[key])
 const data=reading?.key===key?reading:null
 const level=data?.level,peak=data?.best||0
 const scale=Math.max(30,Math.ceil(Math.max(peak,level||0)/10)*10)

 const history=data?.history??[]
 return <>
 <div className="aim-tools aim-audio"><Tone level={level}/><button onClick={()=>clear(n=>n+1)}>Reset peak</button></div>
 <div className="aim-tools aim-reference">
  <label>Reference <select value={mode} onChange={e=>choose(e.target.value)}>
   {!!options.length&&<option value="auto">Auto · {options.length} in-band carriers</option>}
   {options.map(r=><option key={r.freq} value={r.freq}>{r.freq/1e6} MHz · {r.label}</option>)}
   <option value="manual">Custom MHz</option>
  </select></label>
  {manual&&<input aria-label="Carrier MHz" type="number" step="any" placeholder="MHz" value={mhz} onChange={e=>edit(e.target.value)}/>}
  <div>RX {s.hz/1e6} MHz</div>
 </div>
 {target.id!==s.profile&&<p>Selected target differs from the loaded RX plan. Verify the carrier before peaking.</p>}
 <div className="aim-meter">
 <div className="aim-read"><div><small>ABOVE LOCAL FLOOR</small><strong>{level==null?'—':level.toFixed(1)} <em>dB</em></strong></div>
 <div><small>BEST</small><strong>{peak?peak.toFixed(1):'—'}</strong></div>
 <div><small>BELOW BEST</small><strong>{peak?Math.max(0,peak-level).toFixed(1):'—'}</strong></div></div>
 <div className="aim-bar"><div style={{width:100*(level||0)/scale+'%'}}/>{!!peak&&<i style={{left:100*peak/scale+'%'}}/>}</div>
 <div className="aim-scale">{[0,1,2,3].map(i=><div key={i}>{i*scale/3|0}</div>)}</div>
 <svg className="aim-trend" viewBox="0 0 119 40" preserveAspectRatio="none" aria-label="Recent signal history">
  <polyline points={history.map((v,i)=>(120-history.length+i)+','+(39-38*v/scale)).join(' ')} fill="none" stroke="#54ebc8" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
 </svg>
 <div role="status">{problem||(!data?'Waiting for fresh spectrum':level<5?'Weak or no clear carrier · sweep slowly':'Peak one axis at a time · reverse when the tone falls')}</div>
 </div>

 <div className="aim-note">Higher, faster beeps mean a stronger signal. Keep gain steady. {mode==='auto'&&options.length>=3?'Auto uses the second strongest planned carrier. ':''}Confirm the satellite with a valid decode.</div>
 </>
}

export function Aim({s,target,title,frames,focus,close}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const el=ref.current
  el.showModal()
  return ()=>el.close()
 },[])
 const drive=s.site.driveEnabled&&!s.drive.error?s.drive:null
 return createPortal(<dialog ref={ref} className="aim" aria-label="Manual aiming assistant" onCancel={close}>
  <div className="aim-body">
   <div className="aim-head"><div><small>MANUAL AIM</small><h2>{title}</h2></div><button onClick={close}>Close</button></div>
   <div className="aim-angles"><Angle az value={target.az} actual={drive?.az}/><Angle value={target.el} actual={drive?.el}/></div>
   <AimSight target={target}/>
   <Signal key={[target.id,s.hz,s.rate].join('/')} {...{s,target,frames,focus}}/>
  </div>
 </dialog>,document.body)
}
