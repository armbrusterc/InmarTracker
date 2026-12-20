// SPDX-License-Identifier: GPL-3.0-only
import React,{useState} from 'react'
import {useSort} from './Sort'

const hz=n=>n==null?'—':(n>0?'+':'')+n+' Hz'
const utc=t=>new Date(t).toISOString().slice(11,19)

export function Drift({s,send}){
 const [draft,edit]=useState(String(s.mskPpm??''))
 const [busy,wait]=useState(false)
 React.useEffect(()=>edit(String(s.mskPpm??'')),[s.mskPpm,s.hz])
 const sort=useSort({UTC:'time','Measured Hz':'measured','Applied Hz':'applied',Refs:'references',Mode:r=>r.manual?'Manual':'Auto'},'UTC')
 const d=s.drift
 if(!d||s.status!=='Receiving')return null
 const ppm=d.measured==null?null:(d.measured*1e6/s.hz).toFixed(3)
 const data=d.history,range=Math.max(250,...data.flatMap(r=>[Math.abs(r.applied),Math.abs(r.measured??0)]))
 const first=data[0]?.time
 function line(key){
   let draw=false,path=''
   for(const r of data){
     if(r[key]==null){draw=false;continue}
     const x=400*(r.time-first)/Math.max(1,data.at(-1).time-first)
     path+=(draw?'L':'M')+x+','+(40-36*r[key]/range)
     draw=true
   }
   return path
 }
 async function apply(value){
   wait(true)
   try{await send('msk-ppm?'+new URLSearchParams({hz:s.hz,device:s.device,value}))}
   finally{wait(false)}
 }
 return <details className="drift">
  <summary>Frequency drift · {s.mskPpm==null?'Auto':'Manual '+s.mskPpm+' ppm'} · measured {hz(d.measured)} · applied {hz(d.applied)}</summary>
  <div className="drift-tools">
   <label>MSK ppm <input type="number" min="-20" max="20" step="any" placeholder={ppm??'0.000'} value={draft} onChange={e=>edit(e.target.value)}/></label>
   <button disabled={busy||!draft||Math.abs(Number(draft))>20} onClick={()=>apply(draft)}>Apply manual</button>
   <button disabled={busy||s.mskPpm==null} onClick={()=>apply('auto')}>Auto</button>
  </div>
  <small>600 / 1,200 bps Aero · positive when the peak appears high · {d.resyncs} resyncs</small>
  <small>{ppm==null?'Waiting for consistent references':ppm+' ppm measured · '+d.references+' references'} · ±{range} Hz scale</small>
  <svg viewBox="0 0 400 80" preserveAspectRatio="none" role="img" aria-label="Frequency drift, oldest on left, newest on right">
   <path d="M0 40H400" stroke="#506476" strokeDasharray="3 4"/>
   <path d={line('applied')} stroke="#ffd081" fill="none" strokeWidth="3"/>
   <path d={line('measured')} stroke="#64ecdd" fill="none" strokeWidth="1.5"/>
  </svg>
  <small><span style={{color:'#64ecdd'}}>Measured</span> · <span style={{color:'#ffd081'}}>Applied</span> · {first?utc(first)+' – '+utc(data.at(-1).time)+' UTC':'Collecting samples'}</small>
  <div className="drift-list"><table>{sort.head}<tbody>{sort.rows(data.slice().reverse()).map(r=><tr key={r.time}>
   <td>{utc(r.time)}</td><td>{r.measured??'—'}</td><td>{r.applied}</td><td>{r.references}</td><td>{r.manual?'Manual':'Auto'}</td>
  </tr>)}</tbody></table></div>
 </details>
}
