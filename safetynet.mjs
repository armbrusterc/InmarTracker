// SPDX-License-Identifier: GPL-3.0-only
import {createHash} from 'node:crypto'
import {createSocket} from 'node:dgram'
import {safetyNetArea} from './safetynet-geo.mjs'

// Public-area SafetyNET service codes. The wire code uses the written C2
// digits as hex; the lengths here are for the on-air, not the API, address.
const services=new Map([
  [0x04,['Area warning','Rectangular area',7]],
  [0x13,['Coastal warning','Coastal area',6]],
  [0x14,['Shore-to-ship distress relay','Circular area',7]],
  [0x24,['Area warning','Circular area',7]],
  [0x31,['Warning or forecast','NAVAREA / METAREA',4]],
  [0x34,['Search and rescue coordination','Rectangular area',7]],
  [0x44,['Search and rescue coordination','Circular area',7]]
])
export const addressLength=code=>services.get(code)?.[2]
const priorities=['Routine','Safety','Urgency','Distress']
const uint=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max
const receiveWindow=6*60*60*1000
const maxRows=100

export function safetyNetMessage(p){
 // Match completed-format SatDump EGC output. Even when the final fragment is
 // present, earlier missing fragments cannot be ruled out by this export.
 if(p?.pkt_name!=='EGC Message'||p.descriptor?.type!==0x32||p.continuation!==false||
    Object.hasOwn(p,'packet_sequence_number')||Object.hasOwn(p,'data')||p.presentation!==0)return
 const spec=services.get(p.service_code_b),address=p.address_raw
 if(!spec||!Array.isArray(address)||address.length!==spec[2]||!address.every(b=>uint(b,255))||
    !uint(p.priority_b,3)||!uint(p.message_sequence_number,65535)||!uint(p.repetition_number,31)||
    typeof p.message!=='string'||!p.message.trim()||p.message.length>8192||
    /[^\x09\x0a\x0d\x20-\x7e]/.test(p.message))return
 const station=p.source?.station_id
 return {service:spec[0],area:spec[1],address:Buffer.from(address).toString('hex').toUpperCase(),
   code:p.service_code_b.toString(16).padStart(2,'0').toUpperCase(),priority:priorities[p.priority_b],
   sequence:p.message_sequence_number,region:safetyNetArea(p.service_code_b,address),body:p.message.replace(/\r\n?/g,'\n'),
   station:typeof station==='string'&&/^[a-zA-Z0-9_.:-]{1,48}$/.test(station)?station:''}
}

export function safetyNetInbox(channel='Inmarsat-C',now=Date.now){
 const rows=[]
 function accept(p){
   const message=safetyNetMessage(p)
   if(!message)return false
   const {station,...display}=message
   const at=now()
   // The decoder does not identify the originating LES. Keep this fallback
   // receiver/channel-specific and bounded; do not treat sequence as a global ID.
   const key=createHash('sha256').update(JSON.stringify([
     channel,station,display.code,display.address,display.sequence,display.priority,display.body
   ])).digest('hex')
   const index=rows.findIndex(r=>r.key===key&&at>=r.firstSeen&&at-r.firstSeen<=receiveWindow)
   let row
   if(index>=0){
     row=rows.splice(index,1)[0]
     row.lastSeen=at
     row.count++
   }else{
     row={...display,frequency:station.startsWith("NCS-")?Number(station.slice(4)):undefined,key,id:key+':'+at,firstSeen:at,lastSeen:at,count:1}
   }
   rows.unshift(row)
   if(rows.length>maxRows)rows.pop()
   return true
 }
 // Only used by the private, one-time upgrade snapshot.
 function restore(saved){
  if(!Array.isArray(saved))return
  for(const row of saved.slice(0,maxRows)){
   if(!/^[a-f0-9]{64}:\d+$/.test(row?.id)||typeof row.body!=='string'||row.body.length>8192)continue
   rows.push({...row,key:row.id.split(':')[0]})
  }
 }
 return {accept,restore,count:()=>rows.length,snapshot:()=>rows.map(({key,...row})=>row)}
}

export function startSafetyNet({port,channel,dockerPort=false}={}){
 const inbox=safetyNetInbox(channel)
 let status='disabled',socket
 if(port){
   const n=Number(port)
   if(!/^\d+$/.test(String(port))||!Number.isInteger(n)||n<1024||n>65535)status='invalid port'
   else{
     status='starting'
     socket=createSocket('udp4')
     socket.on('message',packet=>{
       if(packet.length>32768)return
       let message
       try{message=JSON.parse(packet.toString('utf8'))}catch{return}
       inbox.accept(message)
     })
     socket.once('listening',()=>{status='listening'})
     socket.on('error',e=>{
       status=e.code==='EADDRINUSE'?'port already in use':'input unavailable'
       try{socket.close()}catch{/* Input was already closed. */}
     })
     socket.bind(n,dockerPort?'0.0.0.0':'127.0.0.1')
   }
 }
 return {accept:inbox.accept,restore:inbox.restore,count:inbox.count,close(){try{socket?.close()}catch{/* Already closed. */}},
   snapshot:()=>({status,channel,rows:inbox.snapshot()})}
}
