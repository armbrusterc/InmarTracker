// SPDX-License-Identifier: GPL-3.0-only
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {existsSync} from 'node:fs'
import {bytesPerSecond,dspEnv} from './receivers.mjs'
import {covered} from './traffic.mjs'
import {profiles} from './profiles.mjs'
import {addressLength} from './safetynet.mjs'

import {monitorStdc} from './stdc-monitor.mjs'
const binary=process.platform==='win32'?'build/Release/stdc.exe':'build/stdc'
const available=existsSync(binary)
function valid(p){
 let sum=0,weighted=0
 for(const b of p){sum+=b;weighted+=sum}
 return (sum&255)===0&&(weighted&255)===0
}

// Keep only supported public text. Never forward the other TDM packet types.
export function stdcParser(accept,monitor=monitorStdc(),frequency){
 const c=monitor.counters
 function reason(key,text){c[key]++;return text}
 const partial=new Map()
 let split,previous
 function part(p,frame){
  c.egc++
  if(p.length<8)return reason('malformed','Short header')
  const code=p[2],size=addressLength(code)
  if(!size)return reason('unsupported','Unsupported service')
  if(p[7]!==0)return reason('presentation','Unsupported format')
  // SDM vol. 4 §3.10: LES ID, C3 address, two EGC checksum bytes.
  // Only the LES and C3 are stable across the packets of a message.
  const end=8+size
  if(p.length<end)return reason('address','Truncated EGC address or checksum')
  const envelope=p.subarray(8,end),sequence=p.readUInt16BE(4),priority=p[3]>>5&3
  const key=[code,sequence,priority,p[3]&31,envelope.subarray(0,-2).toString('hex')].join(':')
  const seq=p[6],type=p[0]
  let current=partial.get(key)
  const text=Array.from(p.subarray(end),b=>String.fromCharCode(b&127)).join('').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,' ')
  if(current&&current.seq===seq&&current.type===type&&current.last===text)return reason('duplicates','Repeated fragment')
  if(current){
   const paired=current.type===0xb1
   if(paired?type!==0xb2||seq!==current.seq:type===0xb2||seq!==current.seq+1){
    partial.delete(key)
    c.incomplete++;current=null
   }
  }
  if(!current&&(seq!==1||type===0xb2))return reason('orphan','Missing start')
  const body=(current?.body??'')+text
  if(body.length>8192){partial.delete(key);return reason('rejected','Too long')}
  if(type===0xb1||p[3]&128){
   if(partial.size>=64&&!partial.has(key)){partial.delete(partial.keys().next().value);c.incomplete++}
   partial.set(key,{seq,type,body,last:text,frame})
   return 'Assembling'
  }
  partial.delete(key)
  const accepted=accept({pkt_name:'EGC Message',descriptor:{type:0x32},continuation:false,presentation:0,
   service_code_b:code,address_raw:[...envelope],priority_b:priority,message_sequence_number:sequence,
   repetition_number:p[3]&31,message:body})
  return accepted===false?reason('rejected','Text rejected'):reason('accepted','Inbox accepted')
 }
 return frame=>{
  if(frame.length!==640||frame[0]!==0x7d){c.badFrame++;return}
  if(!valid(frame.subarray(0,14))){
   c.badFrame++;monitor.packet(null,frame.subarray(0,14),frequency,false);return
  }
  const number=frame.readUInt16BE(2)
  if(number===previous){c.duplicateFrame++;return}
  c.frames++
  if(previous!=null&&(previous+1)%10000!==number){
   c.gaps++;c.incomplete+=partial.size
   if(split)c.splitErrors++
   split=null;partial.clear()
  }
  previous=number
  for(const [key,row] of partial)if((number-row.frame+10000)%10000>8){partial.delete(key);c.incomplete++}
  let packets=0
  for(let i=0;i<639&&frame[i];){
   const type=frame[i]
   const n=type<128?(type&15)+1:type<192?frame[i+1]+2:3+256*frame[i+1]+frame[i+2]
   if(!Number.isInteger(n)||n<3||i+n>639){c.malformed++;break}
   const p=frame.subarray(i,i+n)
   i+=n
   const row=monitor.packet(number,p,frequency,valid(p))
   if(!row.ok)continue
   packets++
   if(type>=0xb0&&type<=0xb2)row.result=part(p.subarray(0,-2),number)
   // A split packet is protected by both wrapper checksums.
   if(type===0xbd){
    if(split)c.splitErrors++
    split=p.subarray(2,-2)
   }
   if(type===0xbe&&!split){row.result=reason('splitErrors','Missing split start');continue}
   if(type===0xbe&&split){
    const joined=Buffer.concat([split,p.subarray(2,-2)])
    split=null
    if(joined[0]>=0xb0&&joined[0]<=0xb2){
     if(joined.length===joined[1])row.result=part(joined,number)
     else row.result=reason('splitErrors','Invalid split length')
    }
   }
  }
  c.pending=partial.size
  return {number,packets}
 }
}

export function stdcChannel(s){
 const frequency=profiles[s.profile]?.egc?.[0]
 return {frequency,available,inBand:!!frequency&&covered(s.hz,frequency,s)}
}

export function startStdc(s,inbox,monitor=monitorStdc()){
 const {frequency,inBand}=stdcChannel(s)
 if(!available||!inBand)return
 const info={frames:0,packets:0}
 const parse=stdcParser(p=>inbox.accept({...p,source:{station_id:'NCS-'+frequency}}),monitor,frequency)
 const child=spawn(binary,[String(frequency-s.hz)],{env:dspEnv(s),stdio:['pipe','pipe','ignore']})
 let done=false
 function stop(error){
  if(done)return
  done=true
  info.error=error
  child.kill()
 }
 child.on('error',()=>stop('Worker unavailable'))
 child.stdin.on('error',()=>stop('Worker disconnected'))
 child.on('exit',()=>stop('Worker exited'))
 createInterface({input:child.stdout}).on('line',line=>{
  if(done)return
  const [offset,sync,hex]=line.split(' ')
  if(!hex||hex.length!==1280)return
  const result=parse(Buffer.from(hex,'hex'))
  if(result){
   info.frames++
   info.packets+=result.packets
   Object.assign(info,{last:Date.now(),number:result.number,offset:Number(offset),sync:Number(sync)})
  }
 })
 return {info,close:()=>stop(),feed(b){
  if(done)return
  if(child.stdin.writableLength>bytesPerSecond(s))return stop('Worker overloaded')
  child.stdin.write(b)
 }}
}
