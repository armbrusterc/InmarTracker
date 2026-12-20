import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const input=Buffer.alloc(4096*24*2)
for(const bin of [-665,708]){
  for(let i=0;i<input.length/2;i++){
    const theta=2*Math.PI*bin*i/4096
    input[2*i]=Math.round(128+64*Math.cos(theta))
    input[2*i+1]=Math.round(128+64*Math.sin(theta))
  }
  const result=spawnSync(process.platform==='win32'?'build/Release/spectrum.exe':'build/spectrum',{input})
  assert.equal(result.status,0)
  const bins=new Float32Array(result.stdout.buffer,result.stdout.byteOffset,4096)
  const peak=Math.max(...bins)
  assert.equal(bins.indexOf(peak),2048+bin)
  assert.ok(Math.abs(peak+6.02)<.05)
}
console.log('FFT frequency and amplitude checks passed')

import {existsSync} from 'node:fs'
import {monitor} from './plan.mjs'
const worker=process.platform==='win32'?'build/Release/aero.exe':'build/aero'
if(existsSync(worker)){
  const result=spawnSync(worker,['--self-test'],{encoding:'utf8'})
  assert.equal(result.status,0)
  assert.equal(result.stdout.trim(),'1545110000 50 1545125000 42 1')
  const m=monitor(1545500000)
  m.accept(result.stdout.trim(),1000)
  m.accept('1545110000 81 0 0 0',2000)
  assert.ok(!m.snapshot(true,2000).channels.some(c=>c.live))
  m.accept('1545110000 10 0 0 0',3000)
  const a=m.snapshot(true,4000)
  assert.equal(a.cTotal,1)
  assert.equal(a.tTotal,1)
  assert.equal(a.lastC.rx,1545125000)
  assert.equal(a.lastC.spot,true)
  assert.equal(a.channels.filter(c=>c.live).length,1)
  assert.ok(!m.snapshot(true,16000).channels.some(c=>c.live))
  console.log('Assignment, CRC rejection and channel aging checks passed')
}

import {reconnect} from './reconnect.mjs'
const log=monitor(1545500000)
const delays=[]
const timeout=()=>Object.assign(Error('XTR timeout'),{code:'ETIMEDOUT'})
let tries=0
await reconnect(new AbortController().signal,async()=>{
  if(!tries++){
    for(let i=0;i<3;i++)log.accept('1545110000 81 0 0 0')
    log.accept('1545110000 50 1545125000 42 1')
    log.disconnect()
  }
  if(tries<7)throw timeout()
  assert.ok(!log.snapshot(true).channels.some(c=>c.live))
  log.accept('1545110000 81 0 0 0')
},()=>{},async ms=>delays.push(ms))
assert.deepEqual(delays,[2000,4000,8000,16000,30000,30000])
assert.equal(log.snapshot(true).tTotal,4)
assert.equal(log.snapshot(true).cTotal,1)
assert.equal(log.snapshot(true).events.length,5)
assert.ok(log.snapshot(true).channels.some(c=>c.live))
const release=new AbortController()
let calls=0
await reconnect(release.signal,async()=>{calls++;throw timeout()},(_,at)=>{if(at)release.abort()})
assert.equal(calls,1)
console.log('Reconnect, history and release checks passed')

import {label,trackerLabel} from './labels.mjs'
assert.equal(label(1545020000),'P1')
assert.equal(label(1545075000),'P5')
assert.equal(label(1546077500),'P17')
assert.equal(trackerLabel(2),'M2')
assert.equal(trackerLabel(1),'M1')

import {traffic,voiceCenter,covered,contrast} from './traffic.mjs'
import {label as sourceLabel} from './labels.mjs'
const air=traffic()
const grants=monitor(1545500000,{},air)
const grant='1545075000 52 1542942500 208 0'
grants.accept(grant,1000)
grants.accept(grant,2000)
assert.equal(air.tracks.length,1)
assert.equal(air.tracks[0].id,'C1')
assert.equal(sourceLabel(air.tracks[0].freq),'P5')
assert.equal(air.tracks[0].repeats,1)
grants.disconnect()
grants.accept('1545100000 52 1542982500 2 0',4000)
assert.equal(air.tracks[0].id,'C2')
assert.equal(grants.snapshot(false).events[0].id,'C2')
grants.accept(grant,50000)
assert.equal(air.tracks[0].id,'C1')
assert.equal(air.tracks[0].repeats,0)
assert.equal(air.tracks.length,2)
assert.ok(covered(voiceCenter(1542942500),1542942500))
assert.ok(!covered(1545500000,1542942500))
grants.accept('MSG 1545075000 0 4831 544553540a31')
assert.equal(air.snapshot().packets[0].body,'TEST\n1')
const bins=new Float32Array(4096).fill(-65)
bins.fill(-50,2042,2055)
assert.equal(contrast(bins,1544000000,1544000000),15)
console.log('C tracker, grant repeat, packet and RF checks passed')
const voice=process.platform==='win32'?'build/Release/voice.exe':'build/voice'
if(existsSync('build/voice.enabled')){
  assert.ok(existsSync(voice))
  const pcm=spawnSync(voice,['--self-test'])
  assert.equal(pcm.status,0)
  assert.equal(pcm.stdout.length,320)
  console.log('AMBE frame to 8 kHz PCM smoke test passed')
}
grants.accept('MSG 1545075000 0 4831 ')
assert.equal(air.snapshot().packets[0].body,'')
assert.equal(air.snapshot().packets[0].tag,'H1')

import {tuning,fftSize,binHz,toBin,startPath} from './tuning.mjs'
const modules=['plutosdr','hackrf','rtlsdr']
const pluto=tuning(new URLSearchParams({device:'plutosdr',selector:'ip:192.0.2.1',rate:5000000,bw:5000000,hz:1544500000,gain:300}),modules)
assert.equal(monitor(pluto.hz,{},undefined,pluto).channels.length,17)
assert.ok(covered(pluto.hz,1542942500,pluto))
assert.ok(!covered(pluto.hz,1542942500,{...pluto,bw:2000000}))
assert.deepEqual(tuning(new URL(startPath(pluto),'http://localhost').searchParams,modules),pluto)
for(const rate of [1000000,2048000,2400000,5000000,8000000,61440000]){
  const bin=toBin(1545075000,1545000000,rate)
  assert.ok(Math.abs(binHz(bin,1545000000,rate)-1545075000)<=rate/fftSize(rate)/2)
  assert.equal(trackerLabel(1),'M1')
}
for(const invalid of [{device:'xtr',rate:5000000},{device:'missing'},{selector:'ip:localhost,driver=other'},{rate:0},{rate:62000000}]){
  assert.throws(()=>tuning(new URLSearchParams({...pluto,...invalid}),modules))
}
console.log('Receiver settings, coverage, retune and frequency mapping passed')

import {carrierOffset} from './offset.mjs'
const raster=monitor(1544000000).channels
const peaks=new Float32Array(4096).fill(-80)
const offset=()=>carrierOffset(peaks,{hz:1544000000,rate:2400000},raster)
assert.equal(offset(),0)
for(const c of raster.filter(c=>c.rate===600)){
  const i=toBin(c.freq+600,1544000000)
  peaks[i]=-42
}
assert.ok(Math.abs(offset()-600)<150)
console.log('Shared carrier offset checks passed')
await import('./tests/station.mjs')
await import('./tests/profiles.mjs')

import {pColor,placePips} from './labels.mjs'
assert.equal(new Set(Array.from({length:20},(_,i)=>pColor('P'+(i+1)))).size,20)
for(const width of [240,350,700,1440]){
  for(const pos of [0,.25,.99]){
    const xs=Array.from({length:36},(_,i)=>width*pos+i/100)
    const marks=placePips(xs,width)
    const prev=new Map()
    assert.equal(marks.length,xs.length)
    for(const {x,row} of marks){
      assert(x>=16&&x<=width-16)
      if(prev.has(row))assert(x-prev.get(row)>35.99)
      prev.set(row,x)
    }
  }
}
assert.deepEqual(placePips([34,100,200],800).map(m=>m.x),[34,100,200])
console.log('P-channel palette, crowded labels and waterfall edge layout passed')

import {grantSource} from './labels.mjs'
const colors=traffic()
const firstGrant={freq:1545075000,rx:1542942500,time:1000,type:52,ges:208}
colors.assigned(firstGrant)
const restored=traffic(colors.snapshot()).tracks[0]
assert.deepEqual(grantSource(restored),{name:'P5',color:pColor('P5')})
assert.deepEqual(grantSource(restored,[1545075000]),{name:'P1',color:pColor('P1')})
colors.assigned({...firstGrant,freq:1545100000,time:2000})
assert.equal(colors.tracks.length,1)
assert.equal(grantSource(colors.tracks[0]).color,pColor('P9'))
assert.equal(grantSource(firstGrant).color,pColor('P5'))
console.log('C marker source colors, history and reassignment passed')
await import('./tests/discovery.mjs')
await import('./tests/analysis.mjs')

import {registry} from './trackers.mjs'
{
 const data={},bank=registry(data)
 const s={hz:1545500000,rate:2400000}
 const f=1545000000
 assert.equal(bank.add(f,7),7)
 assert.equal(bank.add(f+400,1),7)
 assert.equal(bank.add(f-2500000,7),8)
 assert.deepEqual(bank.visible(s).map(t=>t.id),[7])
 assert.deepEqual(bank.visible({...s,hz:f-2500000}).map(t=>t.id),[8])
 assert.deepEqual(bank.catalog(),[['M7',f],['M8',f-2500000]])
 bank.remove(7)
 assert.deepEqual(bank.catalog(),[['M8',f-2500000]])
 bank.add(f,7)
 assert.equal(bank.visible(s).length,0)
 assert.equal(bank.add(f),7)
 const bins=new Float32Array(4096)
 const i=bank.visible(s)[0].i
 bins[i+3]=10
 bank.measure(bins,s)
 assert.equal(bank.visible(s)[0].i,i+3)
 const peak={freq:f,width:3200}
 assert.equal(bank.identify(peak,new Set()),'U1')
 assert.equal(bank.identify({...peak,freq:f+2500},new Set()),'U2')
 assert.equal(bank.grant(f),'C1')
 assert.deepEqual(bank.plan([f,f+2500]),[f,f+2500])
 const reload=registry(JSON.parse(JSON.stringify(data)))
 assert.equal(reload.visible({...s,rate:5000000})[0].freq,f)
 assert.equal(reload.identify({...peak,freq:f-500},new Set()),'U1')
 assert.equal(reload.identify({...peak,freq:f+5000000},new Set()),'U3')
 assert.deepEqual(reload.plan([f+2500,f+5000]),[f,f+2500,f+5000])
 const calls=traffic({},reload.grant)
 calls.assigned({rx:f,time:1})
 calls.assigned({rx:f+2500,time:2})
 assert.equal(calls.tracks[0].id,'C2')
 calls.assigned({rx:f,time:40000})
 assert.equal(calls.tracks[0].id,'C1')
 assert.equal(calls.tracks[0].assignment,40000)
 assert.deepEqual(reload.catalog().map(([id])=>id),['M7','M8','U1','U2','U3','C1','C2'])
 console.log('Persistent M/U/P/C identities, migration, removal and reassignment passed')
}

import {shift,edges,template} from './resize.mjs'
{
 const original=[340,210],minimum=[188,96]
 assert.deepEqual(shift(original,0,85,minimum),[420,130])
 assert.deepEqual(shift(original,0,-999,minimum),[188,362])
 assert.deepEqual(shift(original,0,999,minimum),[454,96])
 assert.deepEqual(original,[340,210])
 assert.equal(template([300,300],minimum),'minmax(188px,0.5fr) minmax(96px,0.5fr)')
 assert.equal(template([300],minimum),undefined)
 const layout=[['scope','scope','channels'],['peaks','calls','packets'],['peaks','grants','packets']]
 assert.deepEqual(edges(layout,'scope'),[{side:'e',x:1},{side:'s',y:0},{side:'se',x:1,y:0}])
 assert.deepEqual(edges([['fft'],['waterfall']],'waterfall'),[{side:'n',y:0}])
 assert.deepEqual(edges([['master']],'master'),[])
 console.log('Grid snapping, size limits, proportions and spanning handles passed')
}

import {saveNamed,recall,snapshot} from './layouts.mjs'
{
 const a={order:['fft','waterfall'],stacked:true,station:false,receiver:true,
  sizes:{'wide-1-fft-waterfall':{rows:[300,500]},'wide-2-scope-master':{cols:[500,500]}}}
 const b={...a,sizes:{'wide-1-fft-waterfall':{rows:[500,300]}}}
 let saved=saveNamed([],' Waterfall ',a)
 saved=saveNamed(saved,'FFT',b)
 assert.throws(()=>saveNamed(saved,'fft',a))
 assert.throws(()=>saveNamed(saved,'  ',a))
 assert.deepEqual(snapshot(recall(a,saved[1].layout)),snapshot(b))
 assert.deepEqual(recall(recall(a,saved[1].layout),saved[0].layout),a)
 assert.equal(saved[0].name,'Waterfall')
 assert.equal(saveNamed(saved,'Wide',a,'FFT')[1].name,'Wide')
 console.log('Named layouts, independent divider snapshots and duplicate names passed')
}

import {bands,rowPlacement} from './resize.mjs'
{
 const grid=[['scope','scope','channels'],['peaks','calls','packets'],['peaks','grants','packets']]
 const ids=[...new Set(grid.flat())]
 const groups=bands(grid,ids,ids)
 const top={band0:[800,400]}
 assert.equal(rowPlacement(groups.scope,top,1208,8).width,800)
 assert.deepEqual(rowPlacement(groups.packets,top,1208,8),{})
 const both={...top,band1:[394,400,398]}
 assert.equal(rowPlacement(groups.channels,both,1208,8).width,400)
 assert.equal(rowPlacement(groups.calls,both,1208,8).width,400)
 assert.equal(rowPlacement(groups.grants,both,1208,8).width,400)
 const split=bands([['fft','waterfall'],['master','packets']],['fft','waterfall','master','packets'],['fft','waterfall','master','packets'])
 assert.notEqual(split.fft.key,split.master.key)
 assert.equal(rowPlacement(split.fft,top,708,8).width,430)
 console.log('Independent widths for split and spanning rows passed')
}
{
 const log=traffic({},undefined,(packet,done)=>{
   if(packet.tag==='expected')done({protocol:'ADS-C',text:'Test'})
 })
 for(let i=0;i<60;i++)log.packet({tag:'expected',time:i})
 log.packet({tag:'unknown',time:60})
 const s=log.snapshot()
 assert.equal(s.messages.length,50)
 assert.equal(s.packets.length,30)
 assert.equal(s.messages[0].time,59)
 assert.equal(s.packets[0].fans,undefined)
 assert.equal(s.messages[0].fans.protocol,'ADS-C')
 console.log('Separate FANS history and raw fallback passed')
}

import {fansText} from './fans.mjs'
{
 const body='- #AB/CD TESTXYZ.AT1.example'
 assert.equal(fansText({tag:'H1',body}),'TESTXYZ.AT1.example')
 assert.equal(fansText({tag:'AA',body}),body)
 assert.equal(fansText({tag:'H1',body:'- #AB/CD TESTXYZ.ABC'}),'- #AB/CD TESTXYZ.ABC')
}

await import('./tests/drive.mjs')

await import('./tests/arrival.mjs')
await import('./tests/aircraft.mjs')
await import('./tests/auto-aero.mjs')

{
 const {packetRows}=await import('./traffic.mjs')
 const empty={time:100,freq:1,tag:'H1',kind:'ACARS',body:''}
 const data={...empty,body:'TEST'}
 const packets=[empty,empty,data,data,{...empty,body:' \r\n\x7f\u200b'}]
 const shown=packetRows(packets,false)
 assert.equal(new Set(shown.map(r=>r.key)).size,5)
 assert.deepEqual(packetRows(packets),shown.filter(r=>r.hasBody))
 assert.equal(packetRows(packets).length,2)
 assert.equal(packetRows([{...empty,fans:{text:'decoded'}}]).length,1)
 assert.deepEqual(packetRows([data,...packets]).slice(1),packetRows(packets))
}

{
 const log=traffic({packets:[{body:'old'},{body:''}]})
 assert.equal(log.snapshot().contentPackets.length,1)
 for(let i=0;i<35;i++)log.packet({body:String(i)})
 for(let i=0;i<100;i++)log.packet({body:i%2?'':' \u200b'})
 const saved=JSON.parse(JSON.stringify(log.snapshot()))
 assert.equal(saved.packets.length,30)
 assert.ok(saved.packets.every(p=>!p.body||p.body===' \u200b'))
 assert.deepEqual(saved.contentPackets.map(p=>p.body),Array.from({length:30},(_,i)=>String(34-i)))
 const restored=traffic(saved)
 restored.packet({body:'new'})
 assert.equal(restored.snapshot().contentPackets.at(-1).body,'6')
 assert.equal(restored.snapshot().contentPackets[0].body,'new')
 console.log('Independent raw and filtered packet histories passed')
}

{
 const {splitRows,movePanel,layoutSuffix}=await import('./layouts.mjs')
 const order=['waterfall','fft','packets','calls','peaks','master']
 const rows=splitRows(order,[3,3])
 const moved=movePanel({order},rows,'fft','calls','left')
 assert.deepEqual(moved.lengths,[2,4])
 const lines=splitRows(moved.order,moved.lengths)
 assert.deepEqual(lines,[['waterfall','packets'],['fft','calls','peaks','master']])
 const saved=saveNamed([],'Two over four',{...moved,sizes:{['wide-4'+layoutSuffix(moved)]:{band0:[2,1]}}})
 const restored=recall({order},saved[0].layout)
 assert.deepEqual(restored.lengths,[2,4])
 assert.equal(Object.keys(restored.sizes).length,1)
 assert.deepEqual(movePanel(moved,lines,'master','fft','above').lengths,[2,1,3])
 assert.deepEqual(movePanel(moved,lines,'fft','master','below').lengths,[2,3,1])
 console.log('Custom row insertion, splitting and saved dividers passed')
}

{
 const {packPanels,bands}=await import('./resize.mjs')
 const ids=['waterfall','packets','a','b','c','d']
 const groups=bands([['waterfall','waterfall','waterfall','packets'],ids.slice(2)],ids,ids)
 const sizes={band0:[1,1],band1:[1,1,1,1],heights:{waterfall:400,packets:200,a:100,b:150,c:130,d:140}}
 const {boxes,height}=packPanels(groups,sizes,1240,8)
 assert.equal(boxes.packets.height,200)
 assert.equal(boxes.a.top,408)
 assert.equal(boxes.c.top,208)
 assert.equal(height,558)
 sizes.band0=[2,1]
 assert.equal(packPanels(groups,sizes,1240,8).boxes.c.top,408)
 console.log('Independent panel heights and overlap checks passed')
}

{
 const {changeLayouts}=await import('./shared-layouts.mjs')
 const layout={order:['waterfall','packets'],lengths:[2],station:true,receiver:false,
  sizes:{'wide-2-waterfall-packets@2':{band0:[500,400],heights:{waterfall:320,packets:240}}}}
 const sea={order:['coverage','reader','broadcasts'],lengths:[1,2],station:false,receiver:false,
  sizes:{'wide-2-coverage-reader-broadcasts@1.2':{band1:[420,600],heights:{coverage:300,reader:360,broadcasts:420}}}}
 const savedSea=changeLayouts({revision:0,list:[]},{mode:'new',revision:0,name:'Sea',layout:sea})
 assert.deepEqual(savedSea.list[0].layout.sizes,sea.sizes)
 assert.throws(()=>changeLayouts({revision:0,list:[]},{mode:'new',revision:0,name:'Mixed',layout:{...sea,order:['coverage','packets','broadcasts']}}))
 const store=changeLayouts({revision:0,list:[]},{mode:'new',revision:0,name:'Desktop',layout})
 assert.deepEqual(store.list[0].layout.sizes,layout.sizes)
 const incoming={mode:'import',rows:[{name:'Desktop',layout},{name:'Desktop',layout:{...layout,station:false}}]}
 const merged=changeLayouts(store,incoming)
 assert.deepEqual(merged.list.map(r=>r.name),['Desktop','Desktop (2)'])
 assert.equal(changeLayouts(merged,incoming),merged)
 assert.throws(()=>changeLayouts(merged,{mode:'delete',previous:'Desktop',revision:1}))
 for(const bad of [{lengths:[1]},{order:['unknown']},{sizes:{'wide-2-waterfall-packets@2':{band0:[0,-1]}}}])
  assert.throws(()=>changeLayouts(store,{mode:'new',revision:1,name:'bad',layout:{...layout,...bad}}))
 const renamed=changeLayouts(merged,{mode:'rename',previous:'Desktop',name:'Tablet',revision:2})
 const updated=changeLayouts(renamed,{mode:'update',previous:'Tablet',layout:{...layout,station:false},revision:3})
 assert.equal(updated.list[0].layout.station,false)
 assert.equal(changeLayouts(updated,{mode:'delete',previous:'Tablet',revision:4}).list.length,1)
 console.log('Shared layout migration, conflicts, edits and validation passed')
}

{
 const {sourcePackets}=await import('./traffic.mjs')
 const rows=[{freq:100},{freq:200},{freq:100}]
 assert.deepEqual(sourcePackets(rows,{id:'P2',freq:100}),[rows[0],rows[2]])
 assert.deepEqual(sourcePackets(rows,{id:'C1',freq:100}),[])
 assert.equal(sourcePackets(rows,null),rows)
}
await import('./tests/flight.mjs')
await import('./tests/safetynet.mjs')

import {nextAircraft} from './enrich-queue.mjs'
{
 const queue=new Set(), rows=['a','b','c'].map(key=>({key,time:1}))
 assert.equal(nextAircraft(queue,rows,{}),'a')
 const checked={a:{data:{}}}
 rows.unshift({key:'d'})
 assert.equal(nextAircraft(queue,rows,checked,'a'),'b')
 assert.equal(nextAircraft(queue,rows,checked,'d'),'d')
 assert.equal(nextAircraft(queue,rows.slice(3),checked,'a'),'c')
 assert.equal(nextAircraft(queue,rows.slice(3),{c:{error:'offline'}}),undefined)
}
await import('./tests/stdc.mjs')
await import('./tests/terminals.mjs')
import './tests/decoder-stats.mjs'

{
 const {stackPanel,splitRows,movePanel,layoutSuffix}=await import('./layouts.mjs')
 const {changeLayouts}=await import('./shared-layouts.mjs')
 const rows=[['channels','packets'],['calls'],['aircraft']]
 const prefs={station:false,receiver:false,order:rows.flat(),lengths:[2,1,1]}
 const layout=stackPanel(prefs,rows,'calls','channels')
 assert.deepEqual(layout.order,['channels','calls','packets','aircraft'])
 const key='wide-2'+layoutSuffix(layout)
 layout.sizes={[key]:{band0:[1,2]}}
 const save=layout=>changeLayouts({list:[],revision:1},{mode:'new',name:'Stack',layout,revision:1}).list[0].layout
 assert.deepEqual(save(layout).under,{calls:'channels'})
 assert.deepEqual(save(layout).sizes,layout.sizes)
 assert.throws(()=>save({...layout,under:{calls:'channels',channels:'calls'}}))
 assert.equal(movePanel(layout,splitRows(layout.order,layout.lengths),'calls','aircraft','right').under,undefined)
}

{
 const {columnsFor,setColumns,layoutSuffix}=await import('./layouts.mjs')
 const rows=[['channels','calls','packets'],['aircraft','grants','master']]
 const prefs={order:rows.flat(),lengths:[3,3],under:{calls:'channels'}}
 prefs.sizes={['wide-3'+layoutSuffix(prefs)]:{band0:[2,1],band1:[1,1,1]}}
 const split=setColumns(prefs,rows,1,2)
 assert.deepEqual(split.lengths,[3,2,1])
 assert.deepEqual(split.sizes['wide-2'+layoutSuffix(split)].band0,[2,1])
 const next=setColumns(prefs,rows,0,4)
 assert.deepEqual(next.lengths,[5,1])
 assert.deepEqual(next.under,prefs.under)
 assert.deepEqual(columnsFor(rows,prefs.under)[0],[['channels','calls'],['packets']])
 assert.deepEqual(setColumns(prefs,rows,0,1).lengths,[2,1,3])
 assert.equal(setColumns(prefs,rows,0,6),prefs)
}
await import('./tests/aiming.mjs')
await import('./tests/pluto.mjs')
await import('./tests/health.mjs')
await import('./tests/sorting.mjs')
await import('./tests/drift.mjs')
