import {Drift} from './Drift'
import React,{useState} from 'react'
import {networkPluto,plutoBuffers,presets,defaults,startPath,xtrGains} from './tuning.mjs'

export function Receiver({s,send}){
  const [form,edit]=useState({...defaults,device:s.device,selector:s.selector,hz:s.hz,rate:s.rate,bw:s.bw,gain:s.gain,agc:s.agc,mskPpm:s.mskPpm,rxBuffer:s.rxBuffer,ppm:s.ppm??0})
  const [saved,mark]=useState(false)
  const set=patch=>{mark(false);edit(v=>({...v,...patch}))}
  const drivers=s.drivers||[]
  const tcp=form.device==='rtl_tcp',xtr=form.device==='xtr',pluto=form.device==='plutosdr'
  const network=pluto&&form.selector.trim().startsWith('ip:')
  const stats=s.rxStats
  function changeSelector(selector:string){
    const ip=pluto&&selector.trim().startsWith('ip:')
    if(ip===network)return set({selector})
    const preset=ip?networkPluto:presets.plutosdr
    const fresh=!s.receiverSources?.plutosdr&&form.rate===(ip?presets.plutosdr.rate:networkPluto.rate)&&form.bw===form.rate
    set({selector,rxBuffer:ip?networkPluto.rxBuffer:undefined,...(fresh?{rate:preset.rate,bw:preset.bw}:{})})
  }
  const options=[...new Set([...Object.keys(presets),...drivers])]
  return <section className="receiver">
    <label>RX source<select value={form.device} disabled={s.active} onChange={e=>{
      const device=e.target.value
      set({mskPpm:undefined,rxBuffer:undefined,...(s.receiverSources?.[device]??{...defaults,gain:200,...presets[device],device,hz:device==='plutosdr'||device==='hackrf'?1544500000:form.hz})})
    }}>{options.map(id=>{
      const missing=id!=='xtr'&&id!=='rtl_tcp'&&!drivers.includes(id)
      return <option key={id} value={id} disabled={missing}>{presets[id]?.name||id}{missing?' · driver missing':''}</option>
    })}</select></label>
    {!xtr&&<label>{tcp?'Host or IP · port 1234 default':pluto?'Pluto URI':'Serial'}<input placeholder={tcp?'radio.local:1234':pluto?'Auto · ip:192.168.2.1':'Auto'} value={form.selector} disabled={s.active} onChange={e=>changeSelector(e.target.value)}/></label>}
    <label>Center MHz<input type="number" step=".000001" value={form.hz/1e6||''} disabled={s.active} onChange={e=>set({hz:Math.round(+e.target.value*1e6)})}/></label>
    <label>Sample rate MS/s<input type="number" step="any" min="1" max={tcp?3.2:61.44} value={form.rate/1e6||''} disabled={s.active||xtr} onChange={e=>set({rate:Math.round(+e.target.value*1e6)})}/></label>
    {pluto&&<label>RX buffer · samples<select disabled={s.active}
      value={form.rxBuffer??(network?networkPluto.rxBuffer:'')} onChange={e=>set({rxBuffer:Number(e.target.value)||undefined})}>
      {!network&&<option value="">Driver default</option>}
      {plutoBuffers.map(size=><option key={size} value={size}>{size.toLocaleString('en-US')}{size===2097152?' · experimental':''}</option>)}
    </select></label>}
    {!s.active&&<label title="600 / 1,200 bps Aero only. Leave blank for automatic correction.">MSK ppm
      <input type="number" min="-20" max="20" step="any" placeholder="Auto" value={form.mskPpm??''}
       onChange={e=>set({mskPpm:e.target.value===''?undefined:Number(e.target.value)})}/></label>}
    {tcp&&<label>Hardware PPM<input type="number" step="1" value={form.ppm} disabled={s.active} onChange={e=>set({ppm:+e.target.value})}/></label>}
    {!xtr&&!tcp&&<label>RF BW MHz · 0 auto<input type="number" step="any" min="0" value={form.bw/1e6} disabled={s.active} onChange={e=>set({bw:Math.round(+e.target.value*1e6)})}/></label>}
    <label>Gain dB{xtr?<select value={form.gain} disabled={s.active} onChange={e=>set({gain:+e.target.value})}>{xtrGains.map(g=><option key={g} value={g}>{g/10}</option>)}</select>:
      <input type="number" step=".1" value={form.gain/10} disabled={s.active||form.agc} onChange={e=>set({gain:Math.round(+e.target.value*10)})}/>}</label>
    {!xtr&&form.device!=='hackrf'&&<label>AGC<input type="checkbox" checked={form.agc} disabled={s.active} onChange={e=>set({agc:e.target.checked})}/></label>}
    {s.receiverError&&<small role="alert">{s.receiverError}</small>}
    <ReturnBand s={s} send={send}/>
    {!s.active&&<button disabled={s.switching} title="Save this source and tuning without starting reception"
     onClick={async()=>mark(await send(startPath(form).replace('start?','receiver?')))}>{saved?'Saved':'Save RX'}</button>}
    <button className="primary" title="Active reception resumes after restart. Release RX keeps it idle." disabled={s.switching} onClick={()=>send(s.active?'release':startPath(form))}>{s.active?'Release RX':'Start RX'}</button>
    {pluto&&s.active&&stats&&<small style={{flexBasis:'100%',lineHeight:1.6}}>
      RX · {(s.rate/1e6).toFixed(3)} MS/s requested · {stats.actual?
        <>{(stats.actual/1e6).toFixed(4)} MS/s received · {(stats.actual*32/1e6).toFixed(2)} Mbps IQ ·
          refill {stats.ms.toFixed(1)} ms (max {stats.maxMs.toFixed(1)}) · queue {stats.depth}/4</>:'Measuring…'}
      {' · '}HW overflow {['clear at last check','detected','unknown (flag already set)'][stats.overflow]??'unavailable'}
      {' · '}{stats.dropped} known lost samples · {stats.stalls} stalls · {stats.timeouts} timeouts · {stats.retries} retries
    </small>}
    <Drift s={s} send={send}/>
  </section>
}

export function ReturnBand({s,send}){
  if(!s.homeHz)return null
  return <button className="violet" disabled={s.switching} onClick={()=>send('return')}>↩ Return to {s.homeHz/1e6} MHz</button>
}
