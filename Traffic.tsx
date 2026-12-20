import {useSort} from './Sort'
import {PaneTitle} from './PaneTitle'
import {usePacketFilter} from './PacketFilter'
import {Panel,Grip} from './Layout'
import React,{useEffect,useRef,useState} from 'react'
import {covered,voiceCenter,packetRows,sourcePackets} from './traffic.mjs'
import {label,grantSource} from './labels.mjs'

const fmt=f=>(f/1e6).toFixed(5)
const utc=t=>new Date(t).toISOString().slice(11,19)
export const Traffic=React.memo(function Traffic({s,send}){
 const {active,controls,clear}=usePacketFilter()
 const [hideEmpty,hide]=useState(true)
 const [selected,select]=useState(''),[message,show]=useState(''),[volume,setVolume]=useState(.25)
 const changing=s.switching
 const current=useRef<any>(null)
 const [protocol,choose]=useState('')
 const calls=useSort({RX:'time',ID:'id',Source:t=>label(t.freq,s.frequencies),MHz:'rx',GES:'ges',dB:'db',Grants:'repeats'})
 const log=useSort({RX:r=>r.p.time,Source:r=>label(r.p.freq,s.frequencies),Type:r=>r.p.kind,Tag:r=>r.p.tag,Protocol:r=>r.p.fans?.protocol,Message:r=>r.p.fans?.text||r.p.body})
 const tracks=s.air?.tracks||[],all=s.air?.packets||[],messages=sourcePackets(s.air?.messages||[],active)
 const history=sourcePackets(hideEmpty?(s.air?.contentPackets??all):all,active)
 const packets=packetRows(protocol?messages.filter(p=>p.fans.protocol===protocol):history,!protocol&&hideEmpty)
 function stop(reason=''){
   const v=current.current
   current.current=null
   if(v){clearTimeout(v.timer);v.socket?.close();v.ctx.close()}
   select('');show(reason)
 }
 useEffect(()=>()=>stop(),[])
 useEffect(()=>{
   if(selected&&(!tracks.some(t=>t.id===selected&&t.assignment===current.current?.assignment)||s.status!=='Receiving'))stop('Audio stopped · receiver or assignment changed')
 },[selected,s])
 async function listen(t){
   stop()
   try{
     const ctx=new AudioContext()
     const gain=ctx.createGain()
     gain.gain.value=volume
     gain.connect(ctx.destination)
     const v:any=current.current={ctx,gain,assignment:t.assignment}
     select(t.id)
     await ctx.resume()
     if(current.current!==v)return
     const socket=v.socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/voice?rx='+t.rx)
     socket.binaryType='arraybuffer'
     let next=0
     const waiting=()=>show(t.id+' · waiting for voice frames')
     waiting()
     socket.onclose=e=>{if(current.current===v)stop(e.reason||'Voice link closed')}
     socket.onmessage=({data})=>{
       if(current.current!==v)return
       const samples=new Int16Array(data)
       const buffer=ctx.createBuffer(1,samples.length,8000)
       const dst=buffer.getChannelData(0)
       samples.forEach((x,i)=>dst[i]=x/32768)
       if(next>ctx.currentTime+1)return
       const node=ctx.createBufferSource()
       node.buffer=buffer;node.connect(gain)
       if(next<ctx.currentTime+.01)next=ctx.currentTime+.1
       node.start(next);next+=buffer.duration
       show(t.id+' · decoded audio')
       clearTimeout(v.timer);v.timer=setTimeout(waiting,1300)
     }
   }catch(e){stop(String(e))}
 }
 async function tune(center){
   if(!confirm('Retune the receiver to '+fmt(center)+' MHz? This interrupts reception and moves some P channels out of range.'))return
   stop()
   await send('retune?hz='+center)
 }
 return <>
 <Panel id="calls"><nav><Grip id="calls"/><PaneTitle id="calls" count={tracks.length}/>
 {s.available&&<label>Volume <input type="range" min="0" max="1" step=".01" value={volume} onChange={e=>{
   const level=Number(e.target.value);setVolume(level)
   if(current.current)current.current.gain.gain.value=level
 }}/></label>}</nav>
 {message&&<p>{message}</p>}
 {!tracks.length&&<div className="event">Awaiting a voice assignment</div>}
 <div className="scroll">{calls.bar}{calls.rows(tracks).map(t=>{
   const inside=covered(s.hz,t.rx,s)
   const source=grantSource(t,s.frequencies)
   return <nav className="event c-track" key={t.id} style={{borderLeftColor:source.color}}>
    <strong style={{color:source.color}}><button className="source-id" {...controls(t.id,t.rx)}>{t.id}</button> ← <button className="source-id" {...controls(source.name,t.freq)}>{source.name}</button></strong>
    <code>{fmt(t.rx)} MHz</code>
    <small>GES {t.ges} · {utc(t.time)} UTC{t.spot?' · SPOT':''}</small>
    <span>{inside?(s.status==='Receiving'&&t.db!=null?t.db+' dB vs adjacent':'In band'):'Outside RX'} · {t.repeats+1} grants</span>
    {inside?s.available&&<button disabled={s.status!=='Receiving'} onClick={()=>selected===t.id?stop():listen(t)}>{selected===t.id?'Stop audio':'Listen'}</button>:
    <button disabled={changing} onClick={()=>tune(voiceCenter(t.rx,s))}>Tune to channel</button>}
   </nav>
 })}</div>
 </Panel>
 <Panel id="packets"><nav><Grip id="packets"/><PaneTitle id="packets" count={packets.length} detail={s.libacars}/>
 {active&&<button className="clear-source" aria-label={'Clear packet filter '+active.id} onClick={clear}>{active.id} ×</button>}
 <select aria-label="Packet protocol" title={'UTC · '+s.libacars} value={protocol} onChange={e=>choose(e.target.value)}>
 <option value="">All</option>
 {['ADS-C','CPDLC'].map(name=><option key={name} value={name}>{name} · {messages.filter(p=>p.fans.protocol===name).length}</option>)}
 </select>
 {!protocol&&<>
 <button title="Keep the last 30 packets with content" aria-pressed={hideEmpty} onClick={()=>hide(!hideEmpty)}>Hide empty</button></>}
 </nav>
 {!packets.length&&<div className="event">{active?active.id.startsWith('P')?'No matching packets from '+active.id+' in recent history.':active.id+' has no packet decoder. Select a P channel for decoded packets.':protocol?s.libacars+' · No verified '+protocol+' uplinks yet':hideEmpty&&all.length?"No packets with payload":"Awaiting a complete packet"}</div>}
 <div className="scroll">{log.bar}{log.rows(packets).map(({p,key,hasBody})=><div className="event packet" style={{"--source":grantSource(p,s.frequencies).color} as React.CSSProperties} key={key}>
 <code title="UTC">{utc(p.time)}</code>　<b>{label(p.freq,s.frequencies)} · {p.kind} {p.tag}</b>
  {p.fans?<><strong className="fans-label">{p.fans.protocol} ↑</strong>
 <div className="body">{p.fans.text}</div>
 <details><summary>Original ACARS · CRC valid</summary><div className="body">{p.body}</div></details></>:
 <div className="body">{hasBody?p.body:<small>Empty payload</small>}</div>}</div>)}</div></Panel>
 </>
})
