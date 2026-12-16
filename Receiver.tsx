import React,{useState} from 'react'
import {presets,defaults,startPath,xtrGains} from './tuning.mjs'

export function Receiver({s,send}){
  const [form,edit]=useState({...defaults,device:s.device,selector:s.selector,hz:s.hz,rate:s.rate,bw:s.bw,gain:s.gain,agc:s.agc,ppm:s.ppm??0})
  const [saved,mark]=useState(false)
  const set=patch=>{mark(false);edit(v=>({...v,...patch}))}
  const drivers=s.drivers||[]
  const tcp=form.device==='rtl_tcp',xtr=form.device==='xtr',pluto=form.device==='plutosdr'
  const options=[...new Set([...Object.keys(presets),...drivers])]
  return <section className="receiver">
    <label>RX source<select value={form.device} disabled={s.active} onChange={e=>{
      const device=e.target.value
      set(s.receiverSources?.[device]??{...defaults,gain:200,...presets[device],device,hz:device==='plutosdr'||device==='hackrf'?1544500000:form.hz})
    }}>{options.map(id=>{
      const missing=id!=='xtr'&&id!=='rtl_tcp'&&!drivers.includes(id)
      return <option key={id} value={id} disabled={missing}>{presets[id]?.name||id}{missing?' · driver missing':''}</option>
    })}</select></label>
    {!xtr&&<label>{tcp?'Host or IP · port 1234 default':pluto?'Pluto URI':'Serial'}<input placeholder={tcp?'radio.local:1234':pluto?'Auto · ip:192.168.2.1':'Auto'} value={form.selector} disabled={s.active} onChange={e=>set({selector:e.target.value})}/></label>}
    <label>Center MHz<input type="number" step=".000001" value={form.hz/1e6||''} disabled={s.active} onChange={e=>set({hz:Math.round(+e.target.value*1e6)})}/></label>
    <label>Sample rate MS/s<input type="number" step="any" min="1" max={tcp?3.2:61.44} value={form.rate/1e6||''} disabled={s.active||xtr} onChange={e=>set({rate:Math.round(+e.target.value*1e6)})}/></label>
    {tcp&&<label>Correction PPM<input type="number" step="1" value={form.ppm} disabled={s.active} onChange={e=>set({ppm:+e.target.value})}/></label>}
    {!xtr&&!tcp&&<label>RF BW MHz · 0 auto<input type="number" step="any" min="0" value={form.bw/1e6} disabled={s.active} onChange={e=>set({bw:Math.round(+e.target.value*1e6)})}/></label>}
    <label>Gain dB{xtr?<select value={form.gain} disabled={s.active} onChange={e=>set({gain:+e.target.value})}>{xtrGains.map(g=><option key={g} value={g}>{g/10}</option>)}</select>:
      <input type="number" step=".1" value={form.gain/10} disabled={s.active||form.agc} onChange={e=>set({gain:Math.round(+e.target.value*10)})}/>}</label>
    {!xtr&&form.device!=='hackrf'&&<label>AGC<input type="checkbox" checked={form.agc} disabled={s.active} onChange={e=>set({agc:e.target.checked})}/></label>}
    {s.receiverError&&<small role="alert">{s.receiverError}</small>}
    <ReturnBand s={s} send={send}/>
    {!s.active&&<button disabled={s.switching} title="Save this source and tuning without starting reception"
     onClick={async()=>mark(await send(startPath(form).replace('start?','receiver?')))}>{saved?'Saved':'Save RX'}</button>}
    <button className="primary" title="Active reception resumes after restart. Release RX keeps it idle." disabled={s.switching} onClick={()=>send(s.active?'release':startPath(form))}>{s.active?'Release RX':'Start RX'}</button>
  </section>
}

export function ReturnBand({s,send}){
  if(!s.homeHz)return null
  return <button className="violet" disabled={s.switching} onClick={()=>send('return')}>↩ Return to {s.homeHz/1e6} MHz</button>
}
