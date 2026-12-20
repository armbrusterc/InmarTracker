// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {stdcChannel,stdcParser} from '../stdc.mjs'
import {safetyNetInbox} from '../safetynet.mjs'

function checked(data){
 let a=0,b=0
 for(const v of data){a+=v;b+=a}
 return Buffer.from([...data,-a-b,b])
}
function egc(seq,text,type=0xb0,more=false,les=44,code=0x31,area=[4]){
 const header=checked([type,11+area.length+text.length,code,32+(more?128:0),0,7,seq,0,les,...area])
 return checked([...header,...Buffer.from(text)])
}
function frame(n,...packets){
 const data=Buffer.alloc(640)
 Buffer.concat([checked([0x7d,109,n>>8,n&255,0,0,0,0,0,0,0,0]),...packets]).copy(data)
 return data
}
const box=safetyNetInbox()
const parse=stdcParser(box.accept)
const packet=egc(1,'TEST')
const full=frame(123,packet)
assert.deepEqual(parse(full),{number:123,packets:2})
assert.equal(box.snapshot()[0].body,'TEST')
const damaged=frame(124,packet)
damaged[29]^=1
assert.equal(parse(damaged).packets,1)
parse(frame(125,egc(1,'ABC',0xb1,true)))
parse(frame(126,egc(1,'DEF',0xb2)))
assert.equal(box.snapshot()[0].body,'ABCDEF')
parse(frame(127,egc(1,'SKIP',0xb0,true)))
parse(frame(128,egc(3,'GAP')))
parse(frame(129,egc(1,'NO PAIR',0xb2)))
assert.equal(box.snapshot().length,2)
const wrap=(id,data)=>checked([id,data.length+2,...data])
parse(frame(130,wrap(0xbd,packet.subarray(0,10))))
parse(frame(131,wrap(0xbe,packet.subarray(10,-2))))
assert.equal(box.snapshot()[0].count,2)
assert.equal(stdcChannel({profile:33278,hz:1545500000,rate:2400000}).inBand,false)
assert.equal(stdcChannel({profile:33278,hz:1537800000,rate:2400000}).inBand,true)

// Production logged 32- and 187-byte coastal B1/B2 packets with equal
// sequence numbers. Reproduce that shape with synthetic text and checksums.
const coastal=safetyNetInbox()
const receive=stdcParser(coastal.accept)
const segment=(type,seq,more,text,les=44)=>egc(seq,text,type,more,les,0x13,[4,0xc1,0x45])
const prefix='COASTAL TEST    ',middle='A'.repeat(171)
const first=segment(0xb1,1,true,prefix),second=segment(0xb2,1,true,middle)
assert.deepEqual([first.length,second.length],[32,187])
assert.notDeepEqual(first.subarray(12,14),second.subarray(12,14))
receive(frame(200,first,second))
assert.equal(coastal.count(),0)
receive(frame(201,segment(0xb1,2,false,'END'),segment(0xb2,2,false,'')))
const [message]=coastal.snapshot()
assert.equal(message.body,prefix+middle+'END')
assert.equal(message.region.label,'NAVAREA / METAREA IV · Coastal A')
assert.equal(message.address,'2C04C145')
receive(frame(202,segment(0xb1,1,false,prefix),segment(0xb2,1,false,'WRONG LES',45)))
assert.equal(coastal.count(),1)
receive(frame(203,segment(0xb2,2,false,'WRONG PAIR')))
assert.equal(coastal.count(),1)
receive(frame(204,egc(0,'INVALID START')))
assert.equal(coastal.count(),1)

// Encode a known public text frame and synthesize BPSK with a frequency error.
const binary=process.platform==='win32'?'build/Release/stdc.exe':'build/stdc'
if(existsSync(binary)){
 const bits=new Uint8Array(10368)
 const sync=Buffer.from('07eacdda4e2f28c2','hex')
 for(let i=0;i<64;i++)bits[162*i]=bits[162*i+1]=(sync[i>>3]>>(7-i%8))&1
 let state=0,mask=128,index=0
 for(let i=0;i<640;i++){
  for(let bit=0;bit<8;bit++){
   state=((state<<1)|(((full[i]>>bit)^mask)&1))&127
   for(const poly of [109,79]){
    const row=index%64,col=index>>6
    bits[162*(row*23%64)+2+col]=((state&poly).toString(2).split('1').length-1)%2
    index++
   }
  }
  if(i%4===3)mask=(mask>>1)|(((mask^(mask>>2)^(mask>>3)^(mask>>4))&1)<<7)
 }
 const sampleRate=48000
 for(const floats of [0,1]){
  const iq=floats?new Float32Array(sampleRate*22):new Uint8Array(sampleRate*22)
  for(let i=0;i<iq.length/2;i++){
   const phase=2*Math.PI*(6000+215.5)*i/sampleRate+2.8
   const sign=bits[(Math.floor(i/40)+bits.length-600)%bits.length]?1:-1
   const a=sign*(floats ? .6 : 75),bias=floats?0:128
   iq[i*2]=bias+a*Math.cos(phase)
   iq[i*2+1]=bias+a*Math.sin(phase)
  }
  const run=spawnSync(binary,['6000'],{input:Buffer.from(iq.buffer),env:{...process.env,INMAR_RATE:String(sampleRate),INMAR_FLOAT:String(floats)},timeout:10000})
  assert.equal(run.status,0)
  const output=run.stdout.toString().trim().split(' ')
  assert.equal(output[1],'128')
  assert.deepEqual(Buffer.from(output[2],'hex'),full)
 }
 console.log('STD-C CU8 and CF32 IQ through frame recovery passed')
}
console.log('STD-C checksums, split packets, EGC assembly, gaps and band coverage passed')

// Only packet metadata and public network fields may leave the decoder.
const {monitorStdc}=await import('../stdc-monitor.mjs')
let clock=1000
const monitor=monitorStdc(()=>clock)
const inspect=stdcParser(()=>true,monitor,1537700000)
const update=checked([0xab,10,1,1,44,0,0x41,0,0x2a,0x80])
const privateData=checked([0xaa,8,...Buffer.from('HIDDEN')])
const service=egc(1,'TEST')
service[2]=2
const format=egc(1,'TEST')
format[7]=7
const badAddress=checked([0xb0,11,0x31,32,0,7,1,0,44,4,0])
const fix=p=>checked([...p.subarray(0,-2)])
const damagedPacket=Buffer.from(packet)
damagedPacket[12]^=1
inspect(frame(100,update,privateData,fix(service),fix(format),fix(badAddress),damagedPacket,packet))
const report=monitor.snapshot()
assert.equal(report.counters.egc,4)
assert.equal(report.counters.accepted,1)
assert.equal(report.counters.unsupported,1)
assert.equal(report.counters.presentation,1)
assert.equal(report.counters.address,1)
assert.equal(report.counters.badChecksum,1)
assert.equal(report.counters.valid,7)
assert.equal(report.stations[0].les,'AOR-W / 044')
assert.deepEqual(report.stations[0].services,['SafetyNET','FleetNET'])
assert.equal(report.channels[0].hz,1537700000)
assert.ok(!JSON.stringify(report).includes('HIDDEN'))
assert.ok(!JSON.stringify(report).includes('TEST'))
assert.equal(report.activity.find(r=>r.type==='B0').minute,4)
clock+=61000
assert.equal(monitor.snapshot().activity.find(r=>r.type==='B0').minute,0)
inspect(frame(102,egc(1,'PART',0xb1,true)))
inspect(frame(104,egc(2,'END',0xb2)))
assert.equal(report.counters.gaps,2)
assert.equal(report.counters.incomplete,1)
assert.equal(report.counters.orphan,1)
for(let n=105;n<330;n++)inspect(frame(n))
assert.equal(monitor.snapshot().log.length,200)
console.log('STD-C diagnostics, privacy, station, frequency and activity tests passed')
