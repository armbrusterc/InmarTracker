import {useSort} from './Sort'
import {PaneTitle} from './PaneTitle'
import {usePacketFilter} from './PacketFilter'
import {Panel,Grip} from './Layout'
import React from 'react'
import {covered} from './traffic.mjs'

export const peakColor=name=>name.startsWith('M')?'#ffce72':'#92c5ff'
export {nominal} from './discovery.mjs'

export function Peaks({s,items,send,remove}){
 const {controls}=usePacketFilter()
 const manual=items.filter(t=>t.manual),unknown=items.filter(t=>!t.manual)
 const auto=s.autoAero
 const probe=s.probe
 const busy=probe?.running
 const analysis=s.analysis
 const analyzing=analysis?.running
 const analyze=rows=>send('analyze?'+rows.map(t=>'freq='+t.nominal).join('&'))
 const eligibleAnalysis=t=>covered(s.hz,t.nominal,s)&&!(t.width>16000)
 const canAnalyze=rows=>s.status==='Receiving'&&!analyzing&&rows.length>0&&rows.length<=12
 const test=rows=>send('probe?'+rows.map(t=>'freq='+t.nominal).join('&')+(rows.length===1&&!rows[0].manual?'&u='+rows[0].id:''))
 const eligible=manual.filter(t=>covered(s.hz,t.nominal,s))
 const signalFor=t=>analysis?.results?.find(r=>r.freq===t.nominal)
 const fields={ID:'name',MHz:'freq',dB:'db',kHz:'width',Mode:t=>signalFor(t)?.modulation,Bd:t=>signalFor(t)?.rate,Service:t=>signalFor(t)?.service}
 const manualSort=useSort({...fields,RX:'last'},'ID')
 const unknownSort=useSort({...fields,RX:'last'},'MHz')
 function group(title,rows){
   const sort=rows===manual?manualSort:unknownSort
   const narrow=rows.filter(eligibleAnalysis)
   return <div className="peak-group"><nav><strong>{title} · {rows.length}</strong>
    <button disabled={!canAnalyze(narrow)} onClick={()=>analyze(narrow)}>Analyze all</button>
    {rows===manual&&eligible.length>0&&<button disabled={busy||s.status!=='Receiving'||eligible.length>12} onClick={()=>test(eligible)}>Test all</button>}</nav>
    <div className="scroll">{sort.bar}{sort.rows(rows).map(t=>{
      const signal=signalFor(t)
      const result=probe?.rows.find(r=>r.freq===t.nominal)
      const match=result&&Object.keys(result.counts).find(k=>result.counts[k]>=3)
      const check=!t.manual&&auto?.rows?.find(r=>r.id===t.id&&r.first===t.first)
      const inside=covered(s.hz,t.nominal,s)
      return <nav className="event" key={t.name} tabIndex={-1} id={'channel-'+t.freq}>
       <button className="source-id" {...controls(t.name,t.freq)} style={{color:peakColor(t.name)}}>{t.name}</button>
       <code>{(t.freq/1e6).toFixed(5)} MHz</code>
       <span>{!inside?'Outside RX':s.status!=='Receiving'?'Paused':t.coasting?'Coasting':t.db?.toFixed(1)+' dB'}{t.width?' · ~'+(t.width/1000).toFixed(1)+' kHz':''}</span>
       {check&&!result&&<span>{check.running?'Auto AERO · '+check.rate+' bps':Object.values(check.counts||{}).some((n:number)=>n>=3)?'AERO match · recheck':check.error?'Test incomplete':'No AERO match'}</span>}
       {result&&<span title={'Test center '+(result.freq/1e6)+' MHz'}>{match?<b>AERO {match} bps · {result.counts[match]} valid</b>:busy?'Testing '+probe.rate+' bps':probe.error?'Incomplete':'No AERO match'}</span>}
       {signal&&<div className="classification">
        <b>{signal.modulation}{signal.rate?' · ~'+signal.rate+' Bd':''}</b>
        <div>{signal.confidence} confidence · {signal.windows}/3 timing matches</div>
        {signal.source?<a href={signal.source} target="_blank" rel="noreferrer">Likely {signal.service} ↗</a>:signal.service}
       </div>}
       <div className="peak-actions"><button disabled={!canAnalyze([t])||!eligibleAnalysis(t)} title="Measure narrowband IQ up to 16 kHz wide" onClick={()=>analyze([t])}>Analyze</button>
       <button title="Checks 600, 1200 and 10500 bps for 20 seconds each. Three CRC-valid units indicate a match. RX stays tuned." disabled={!inside||busy||s.status!=='Receiving'} onClick={()=>test([t])}>Test AERO</button>
       {t.manual&&<button onClick={()=>remove(t.id)}>Remove</button>}</div>
      </nav>
    })}</div></div>
 }
 return <Panel id="peaks"><nav><Grip id="peaks"/><PaneTitle id="peaks"/><small>M {manual.length} · U {unknown.length}</small>
 {auto&&<button aria-pressed={auto.enabled} title="Automatically test newly discovered U tracks on this receiver" onClick={()=>send('auto-aero?enabled='+(auto.enabled?'no':'yes'))}>Auto AERO {auto.enabled?'on':'off'}</button>}
 {busy&&<button onClick={()=>send('cancel-probe')}>Stop test</button>}</nav>
 {auto?.enabled&&auto.reason&&<div className="hint">{auto.reason}</div>}
 <details><summary>Analysis guide &amp; test counts{auto?.queued?' · '+auto.queued+' queued':''}</summary>
 <div className="hint">Auto AERO promotes verified U tracks into the active satellite plan. Manual M trackers stay manual.</div>
 <div className="hint">Analyze measures modulation and symbol timing in three IQ windows for up to 12 narrowband peaks (≤16 kHz). Confidence describes the waveform. Service names are reference matches.</div>
 <div className="hint">AERO tests use the nearest corrected 2.5 kHz channel center for 20 seconds per rate. Three CRC-valid units establish a match.</div>
 {probe&&<div className="hint">{probe.error||(busy?'Testing '+probe.rate+' bps':'Last test complete')} · {probe.rows.map(r=>(r.freq/1e6)+' MHz ('+[600,1200,10500].map(k=>r.counts[k]??'–').join('/')+')').join(' · ')} · valid units at 600 / 1200 / 10500 bps</div>}

 <div className="hint">U markers follow persistent peaks outside the monitored P and assigned C channels. Widths are approximate. Manual peaks take precedence.</div>
 </details>
 {analysis?.error&&<p>{analysis.error}</p>}
 {analyzing&&<p>Analyzing IQ · {analysis.round} / 3 windows</p>}
 <div className="peak-groups">
 {group('Manual',manual)}
 {group('Detected',unknown)}
 </div></Panel>
}
