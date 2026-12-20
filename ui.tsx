import {commandFeedback,toast,Toasts} from './Feedback'
import {rfPosition} from './offset.mjs'
import {useSort} from './Sort'
import {PaneTitle} from './PaneTitle'
import {PacketFilter,usePacketFilter} from './PacketFilter'
import {Aircraft} from './Aircraft'
import {Master} from './Master'
import {Panel,Grip,Workspace,PanelPicker,Dashboard} from './Layout'
import {Peaks,nominal,peakColor} from './Peaks'
import {Pips} from './Pips'
import {Station} from './Station'
import {aeroHealth} from './health.mjs'
import {Receiver} from './Receiver'
import {SafetyNet} from './SafetyNet'
import {binHz,fftSize,xtrRate} from './tuning.mjs'
import {Traffic} from './Traffic'
import {covered} from './traffic.mjs'
import {label,trackerLabel,pColor,grantSource} from './labels.mjs'
import React,{useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
const N=4096,fmt=(f:number)=>(f/1e6).toFixed(5)
// Import all legacy centers, prioritizing the current window on ID collisions.
async function migrate(send,profile,hz){
 try{
  const current='inmar.tracks.'+(profile===33278?'':profile+'.')+hz
  const keys=Object.keys(localStorage).filter(k=>/^inmar\.tracks\.(?:\d+\.)?\d+$/.test(k))
  for(const key of keys.sort((a,b)=>Number(b===current)-Number(a===current))){
   const parts=key.split('.'),center=Number(parts.pop())
   const saved=localStorage.getItem(key)
   let list
   try{list=JSON.parse(saved)}catch{continue}
   if(!Array.isArray(list))continue
   const rows=list.filter(t=>t&&Number.isSafeInteger(t.id)&&(Number.isFinite(t.absolute)||Number.isInteger(t.i)))
    .map(t=>({id:t.id,freq:t.absolute??binHz(t.i,center)})).sort((a,b)=>a.id-b.id)
   if(rows.length&&await send('trackers',{action:'import',profile:Number(parts[2]||33278),rows})){
     localStorage.setItem('inmar.backup.'+key,saved)
     localStorage.removeItem(key)
   }
  }
 }catch{/* Storage may be unavailable in a private browser. */}
}
const Channels=React.memo(function Channels({a,s,focus,highlight}){
 const {controls}=usePacketFilter()
 const [onlyC,filter]=useState(false)
 const pSort=useSort({ID:c=>label(c.freq,s.frequencies),MHz:'freq',bps:'rate',Valid:'count',Status:c=>c.live?'Live':c.confirmed?'Stale':'Candidate',RX:c=>c.last||null},'MHz')
 const grants=useSort({RX:'time',Source:e=>label(e.freq,s.frequencies),Channel:e=>e.id||'T',MHz:e=>e.rx||e.freq,GES:'ges',Beam:e=>e.spot?'Spot':null})
 const rows=a?.channels??[]
 const live=rows.filter(c=>c.live)
 const events=(a?.events??[]).filter(e=>!onlyC||e.rx)
 const time=ms=>new Date(ms).toISOString().slice(11,19)
 return <>
 <Panel id="channels"><nav><Grip id="channels"/><PaneTitle id="channels"/><b>{live.length} live / {rows.length}</b>{pSort.button('RX')}
 {a?.offset!=null&&<small title="MSK tuning correction">{a.offset>0?'+':''}{a.offset} Hz</small>}</nav>
 {a?.error&&<p>{a.error}</p>}
 <div className="bank">
 <div className="columns">{['ID','MHz','bps','Valid','Status'].map(pSort.button)}</div>
 {!rows.length&&<div className="empty">No P channels in band</div>}
 {pSort.rows(rows).map(c=><div key={c.freq} id={'channel-'+c.freq} role="button" tabIndex={0}
 {...controls(label(c.freq,s.frequencies),c.freq)}
 onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.currentTarget.click()}}}
 title={(c.fromU?'Promoted from '+c.fromU+' · ':c.learned?'System table · ':'')+(c.last?'Last valid '+time(c.last)+' UTC':'Awaiting CRC')}
 style={{'--pip':pColor(label(c.freq,s.frequencies))} as React.CSSProperties}
 onMouseEnter={()=>highlight(c.freq)} onMouseLeave={()=>highlight(null)}
 onFocus={()=>highlight(c.freq)} onBlur={()=>highlight(null)}
 className={'channel '+(c.live?'locked':'')+(focus===c.freq?' lit':'')}>
 <b className="pnum">{label(c.freq,s.frequencies)}</b><code>{fmt(c.freq)}</code>
 <span>{c.rate||'Auto'}{c.learned?'*':''}</span><span>{c.count}</span>
 <span>{c.live?'● Live':c.confirmed?'Stale':'Candidate'}</span></div>)}</div>
 </Panel>
 <Panel id="grants"><nav><Grip id="grants"/><PaneTitle id="grants"/><small title="At this center, including repeats">C {a?.cTotal??0} · T {a?.tTotal??0}</small>
 <button aria-pressed={onlyC} onClick={()=>filter(!onlyC)}>C only</button></nav>
 <div className="scroll">
 {!events.length&&<div className="empty">No {onlyC?'C-channel ':''}assignments at this center</div>}
 {grants.bar}{grants.rows(events).map((e,i)=><div className="event" style={{borderLeft:"3px solid "+grantSource(e,s.frequencies).color}} key={i} title={fmt(e.freq)+' MHz · 0x'+e.type.toString(16)}>
 <code>{time(e.time)}</code> <b style={{color:grantSource(e,s.frequencies).color}}>{label(e.freq,s.frequencies)}</b> · {e.rx?<><b style={{color:grantSource(e,s.frequencies).color}}>{e.id||'C'} {fmt(e.rx)}</b> · GES {e.ges}{e.spot?' · spot':''}</>:'T assignment · '+fmt(e.freq)}</div>)}
 </div></Panel>
 </>
})

function CMarker({t,source}){
 const {controls}=usePacketFilter()
 return <button {...controls(t.id,t.rx)}>{t.id}←{source.name}</button>
}
import {AeroHeader,AeroDiagnostics} from './AeroDiagnostics'
function DecoderStatus({s,tracks}){
 const [snapshot,update]=useState(null)
 useEffect(()=>{
  const controller=new AbortController()
  let timer
  async function read(){
   try{
    const response=await fetch('/safetynet/stats',{signal:controller.signal})
    if(!response.ok)throw Error()
    update(await response.json())
   }catch{if(!controller.signal.aborted)update({error:'Unavailable'})}
   finally{if(!controller.signal.aborted)timer=setTimeout(read,4000)}
  }
  read()
  return ()=>{controller.abort();clearTimeout(timer)}
 },[s.hz,s.profile])
 const channels=s.aero?.channels??[]
 const receiving=s.status==='Receiving'
 const aero=aeroHealth(s.aero,receiving)
 const h=s.health
 const locked=snapshot?.last&&Date.now()-snapshot.last<22000
 const status=!snapshot?'Connecting':snapshot.error||(!snapshot.available?'Unavailable':!snapshot.frequency?'No preset':!snapshot.inBand?'Outside RX':!receiving?'Standby':locked?'Synchronized':snapshot.last?'Sync lost':'Searching')
 return <section className="decoder-summary" aria-label="Decoder status">
 <div><small>Receiver</small><b>{s.rate/1e6} MS/s</b> · {tracks} signal tracks
 {receiving&&h?.percent!=null&&<div>{(s.rate*h.percent/1e8).toFixed(3)} MS/s delivered · 10 s</div>}
 {!!h?.restarts&&<div>Watchdog ×{h.restarts} · last {h.lastPercent}%{h.cooldown>0?' · cooldown '+h.cooldown+'s':''}</div>}
 {receiving&&h?.level==='bad'&&!h.cooldown&&<div data-health="bad">Recovery in {Math.max(0,20-h.slowSeconds)}s if still low</div>}</div>
 <div><small>Aero</small><b>{channels.filter(c=>c.live).length} live P</b> · {channels.reduce((n,c)=>n+(c.count||0),0)} valid units
 <div data-health={aero.level}>{aero.label}{aero.age!==null?' · last unit '+aero.age+'s ago':''}</div></div>
 <div><small>Assignments</small><b>{s.aero?.cTotal??0} C</b> · {s.aero?.tTotal??0} T</div>
 <div><small>STD-C</small><b data-health={snapshot?.error?'bad':status==='Sync lost'?'warn':status==='Synchronized'?'good':undefined}>{status}</b> · {snapshot?.frames??0} frames · {snapshot?.packets??0} packets</div>
 <div><small>SafetyNET</small><b>{snapshot?.count??0} broadcasts</b></div>
 </section>
}

function App(){
 const [focus,highlight]=useState<number|null>(null)
 const [s,set]=useState<any>({drive:{},hz:1545500000,rate:xtrRate,gain:190})
 const cursors=useRef({})
 const frames=useRef(null)
 const cursorHint='Select peak to track'
 const size=fftSize(s.rate)
 const tracks=s.manual||[]
 const edit=(change)=>send('trackers',{profile:s.profile,hz:s.hz,rate:s.rate,...change})
 useEffect(()=>{
   const trace=document.querySelector('#trace') as HTMLCanvasElement
   const fall=document.querySelector('#fall') as HTMLCanvasElement
   const fftCopy=document.querySelector<HTMLCanvasElement>('#fft-only')!
   const fallCopy=document.querySelector<HTMLCanvasElement>('#waterfall-only')!
   const mirrors=[[trace,fftCopy],[fall,fallCopy]].map(([src,dst])=>({src,dst,ctx:dst.getContext('2d')!}))
   const copy=()=>{
     for(const {src,dst,ctx} of mirrors)if(!dst.closest('[hidden]')){
       ctx.clearRect(0,0,dst.width,dst.height)
       ctx.drawImage(src,0,0)
     }
   }
   const a=trace.getContext('2d')!,b=fall.getContext('2d')!,row=b.createImageData(N,1)
   let profile,center=0,rate=0,n=N,timer,disposed=false,socket
   function connect(){
   socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host)
   socket.binaryType='arraybuffer'
   socket.onclose=()=>{
     frames.current=null
     if(disposed)return
     set(v=>({...v,status:'Station offline · reconnecting',drive:{},retryAt:0,aero:v.aero&&{...v.aero,channels:v.aero.channels.map(c=>({...c,live:false}))}}))
     timer=setTimeout(connect,2000)
   }
   socket.onmessage=({data})=>{
     if(typeof data==='string'){
       const v=JSON.parse(data)
       if(!profile&&v.profile)void migrate(send,v.profile,v.hz)
       if(profile!==v.profile||center!==v.hz||rate!==v.rate){
         highlight(null);profile=v.profile;center=v.hz;rate=v.rate;n=fftSize(rate)
         b.clearRect(0,0,N,480);a.clearRect(0,0,N,400);copy()
       }
       if(v.status!=='Receiving')frames.current=null
       set(v);return
     }
     if(data.byteLength!==n*4)return
     const bins=new Float32Array(data)
     frames.current={bins,center,rate,profile,time:performance.now()}
     const floor=Array.from({length:101},(_,i)=>bins[Math.floor((i+.5)*n/101)]).sort((x,y)=>x-y)[50]
     const y=p=>360-(p-floor)*10
     a.clearRect(0,0,N,400);a.fillStyle='#8198ad';a.font='26px monospace'
     for(let db=0;db<=30;db+=10){
       a.fillStyle='#243948';a.fillRect(0,360-db*10,N,2)
       a.fillStyle='#91abc0';a.fillText('+'+db,8,352-db*10)
     }
     a.beginPath()
     // Preserve narrow peaks when several FFT bins share one display column.
     for(let i=0;i<N;i++){
       let p=-Infinity
       for(let k=i*n/N;k<(i+1)*n/N;k++)p=Math.max(p,bins[k])
       a.lineTo(i,y(p))
       const q=Math.max(0,Math.min(1,(p-floor+3)/18))
       const j=4*i
       row.data[j]=7+248*q**3
       row.data[j+1]=19+232*q
       row.data[j+2]=32+150*Math.sin(q*2.6)
       row.data[j+3]=255
     }
     a.strokeStyle='#57eec8';a.lineWidth=3;a.stroke()
     b.drawImage(fall,0,1);b.putImageData(row,0,0);copy()

   }
   }
   connect()
   return ()=>{disposed=true;clearTimeout(timer);socket.close()}
 },[])
 const send=React.useCallback(async (path,payload?:any)=>{
   try{
     const r=await fetch('/'+path,{method:'POST',headers:{'X-Station':'1'},body:payload?JSON.stringify(payload):undefined})
     if(!r.ok)throw Error((await r.text()).trim()||'Station request failed (HTTP '+r.status+').')
     commandFeedback(path)
     return r.ok
   }catch(e){toast(e.message||String(e),true);return false}
 },[])
 const freq=i=>binHz(i,s.hz,s.rate)
 const focused=s.aero?.channels.find(c=>c.freq===focus)
 const guide=focused?rfPosition(focused,s.aero.offset):focus
 const manual=tracks.map(t=>{
   const f=t.freq
   const peak=s.unknown?.filter(u=>Math.abs(f-u.freq)<Math.max(2000,u.width/2+1200))
     .sort((a,b)=>Math.abs(f-a.freq)-Math.abs(f-b.freq))[0]
   return {...t,name:trackerLabel(t.id),manual:true,freq:f,db:t.level,coasting:s.status!=='Receiving'||!(t.level>6),peakId:peak?.id,width:peak?.width,
     nominal:nominal(peak?.freq??f,s.aero?.offset)}
 })
 const automatic=(s.unknown||[]).filter(u=>!manual.some(m=>m.peakId===u.id))
   .map(u=>({...u,name:u.id,nominal:nominal(u.freq,s.aero?.offset)}))
 const items=[...manual,...automatic]
 const bin=e=>Math.min(size-1,Math.max(0,Math.floor((e.clientX-e.currentTarget.getBoundingClientRect().left)/e.currentTarget.clientWidth*size)))
 const [screen,show]=useState(()=>{
   try{return sessionStorage.getItem('inmar.screen')==='aero'?'aero':sessionStorage.getItem('inmar.screen')==='safetynet'?'safetynet':'broadband'}
   catch{return 'broadband'}
 })
 const safetyNet=screen==='safetynet'
 const broadband=screen==='broadband'
 const change=id=>{
   show(id)
   try{sessionStorage.setItem('inmar.screen',id)}catch{}
 }
 return <Workspace screen={screen}>
 <header><h1><b>◉</b> InmarTracker <span className="mission">SATCOM MONITOR</span> <small> {s.version}</small></h1>
 <nav className="screen-nav" aria-label="Workspace">{['Broadband','Aero','STD-C'].map(name=>{
   // Keep the original storage key so existing SafetyNET layouts survive the rename.
   const id=name==='STD-C'?'safetynet':name.toLowerCase()
   return <button key={id} type="button" aria-current={screen===id?'page':undefined} onClick={()=>change(id)}>{name}</button>
 })}</nav>
 <PanelPicker key={screen} revision={s.layoutRevision}/>
 <code className="station-status">{(s.hz/1e6).toFixed(3)} MHz · <em className="rx-state" data-live={s.status==='Receiving'&&!s.health} data-health={s.status==='Receiving'?s.health?.level:undefined}
 title="IQ delivered over the last 10 seconds. Below 90% for 20 seconds triggers an automatic reconnect.">{s.retryAt?s.status.split(' · ')[0]+' · retry '+new Date(s.retryAt).toISOString().slice(11,19)+' UTC':s.status==='Receiving'&&s.health?(s.health.percent==null?'Measuring RX':'RX '+s.health.percent+'% · '+({good:'Healthy',warn:'Reduced',bad:'Low'}[s.health.level])):s.status}</em> · {new Date().toISOString().slice(11,19)} UTC</code>
 <a className="license" href="/licenses" target="_blank" rel="noopener">GPLv3 · Source</a></header>
 <div className="aero-screen" hidden={safetyNet}>
 <div className="aero-screen" hidden={!broadband}>
 {s.site&&<Station s={s} send={send} frames={frames} focus={focus} active={broadband}/>}
 {s.device&&<Receiver key={[s.device,s.hz,s.gain,s.rate,s.bw,s.rxBuffer,s.ppm,s.selector,s.agc,s.active].join('/')} s={s} send={send}/>}
 {broadband&&<DecoderStatus s={s} tracks={items.length}/>}
 </div>

 {screen==='aero'&&<AeroHeader s={s} send={send}/>}
 <PacketFilter profile={s.profile}><Dashboard>
 {['scope','fft','waterfall'].map(id=>
 <Panel key={id} id={id}><nav><Grip id={id}/><PaneTitle id={id}/>{id!=='waterfall'&&<small><span>dB ABOVE MEDIAN</span></small>}<code ref={el=>{cursors.current[id]=el}}>{cursorHint}</code></nav>
 <figure onMouseLeave={e=>{cursors.current[id].textContent=cursorHint}} onMouseMove={e=>{
   const f=freq(bin(e)),near=s.aero?.channels.find(c=>Math.abs(rfPosition(c,s.aero.offset)-f)<=2000)
   cursors.current[id].textContent=(near?label(near.freq,s.frequencies)+' · ':'')+fmt(f)+' MHz'
 }} onClick={e=>{if(s.status==='Receiving')edit({action:'add',freq:freq(bin(e))})}}>
 {id!=='waterfall'&&<canvas id={id==='scope'?'trace':'fft-only'} width={N} height={400}/>}<footer>{[0,1,2,3,4].map(k=><div key={k}>{fmt(freq(k*size/4))}</div>)}</footer>
 <Pips panel={id} items={items} s={s} focus={focus} highlight={highlight}/>
 {id!=='fft'&&<canvas id={id==='scope'?'fall':'waterfall-only'} width={N} height={480}/>}
 {focus&&covered(s.hz,focus,s)&&(s.air?.tracks.some(t=>t.rx===focus)||s.aero?.channels.some(c=>c.freq===focus)||items.some(t=>t.freq===focus))&&<aside className="guide" style={{left:((guide-s.hz)/s.rate+.5)*100+'%',borderColor:items.some(t=>t.freq===focus)?peakColor(items.find(t=>t.freq===focus).name):pColor(label(focus,s.frequencies))}}/>}
 {s.air?.tracks.filter(t=>covered(s.hz,t.rx,s)).map((t,i)=>{
   const source=grantSource(t,s.frequencies)
   return <aside className="c-pip" key={t.id} style={{left:((t.rx-s.hz)/s.rate+.5)*100+'%',top:18+i%7*17,color:source.color}}>
     <CMarker t={t} source={source}/>
   </aside>
 })}
 {manual.filter(o=>o.i>=0&&o.i<size).map(o=><aside key={o.id} style={{left:o.i/size*100+'%',borderColor:peakColor(o.name)}}/>)}</figure>
 <footer>{size} bins　·　{Math.round(s.rate/size)} Hz/bin <span/>{id!=='fft'&&'Newest at top · '}{s.status==='Receiving'?'Live':'Paused'}</footer></Panel>
 )}
 <Aircraft key={s.profile} s={s} send={send}/>
 <Master s={s} manual={manual} highlight={highlight}/>
 <AeroDiagnostics s={s} send={send}/>
 <Channels a={s.aero} s={s} focus={focus} highlight={highlight}/>
 <Traffic key={s.profile} s={s} send={send}/>
 <Peaks s={s} items={items} send={send} remove={id=>edit({action:'remove',id})}/>
 </Dashboard></PacketFilter>
 </div>
 {safetyNet&&<SafetyNet s={s} send={send}/>}
 </Workspace>
}
createRoot(document.querySelector('main')!).render(<><Toasts/><App/></>)
