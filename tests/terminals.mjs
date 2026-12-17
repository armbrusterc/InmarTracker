// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {terminalRegistry,parseMappings} from '../terminals.mjs'
import {monitorStdc} from '../stdc-monitor.mjs'
import {stdcParser} from '../stdc.mjs'

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'inmar-terminals-'))
const file=path.join(dir,'registry.sqlite')
let registry=terminalRegistry(file)
try{
 const ask=body=>registry.request(body)
 const detail=()=>ask({mode:'detail',mes:'00abcd'})
 const monitor=monitorStdc(()=>123456,registry)
 const parse=stdcParser(()=>{},monitor,1537700000)
 const protect=bytes=>{
  let a=0,b=0
  for(const v of bytes){a+=v;b+=a}
  return Buffer.from([...bytes,-a-b,b])
 }
 const header=protect([0x7d,1,0,1,0,0,32,44,0,0,0,0])
 const packet=(type,les)=>protect([type,12,0,171,205,les,...Buffer.from('SECRET')])
 const bad=packet(0xa3,1)
 bad[2]^=1
 const input=Buffer.concat([header,bad,packet(0xa3,44),packet(0xa8,45),packet(0x83,45),packet(0xaa,45)],640)
 parse(input)
 parse(input)
 assert.equal(ask({mode:'list'}).total,1)
 assert.deepEqual(detail().stations,['AOR-W / 044','AOR-W / 045'])
 assert.equal(detail().total,3)
 assert.equal(detail().polls,1)
 assert.equal(detail().confirmations,1)
 assert.equal(detail().assignments,1)
 assert.equal(detail().number,1)
 assert.equal(monitor.snapshot().log.find(r=>r.type==='A3'&&r.ok).mes,'00ABCD')
 assert.ok(!JSON.stringify(detail()).includes('SECRET'))
 const mapped=ask({mode:'save',mes:'0x00abcd',revision:0,name:'Example',mmsi:'012345678'})
 assert.throws(()=>ask({mode:'save',mes:mapped.mes,revision:0,name:'Stale'}))
 const text='mes,name,mmsi,imo,callsign,source\r\n00ABCD,Other,,,,\r\n010203,"Demo, II",001234567,,test,Example'
 assert.deepEqual(ask({mode:'preview',text}).conflicts,['00ABCD'])
 assert.equal(ask({mode:'list'}).total,1)
 assert.equal(ask({mode:'import',text}).added,1)
 assert.equal(ask({mode:'import',text}).unchanged,1)
 assert.equal(ask({mode:'list',query:'Demo, II'}).rows[0].vessel.mmsi,'001234567')
 assert.throws(()=>ask({mode:'import',text:'mes,name\n000010,Test\n000011,'}))
 assert.equal(ask({mode:'list'}).total,2)
 assert.throws(()=>parseMappings('mes,name\n000123,Test\n0x000123,Double'))
 assert.throws(()=>parseMappings('mes,name\nFFFFFF,Test'))
 assert.equal(parseMappings('[{"mes":"AB0012","callsign":"foo"}]')[0].vessel.callsign,'FOO')
 for(let i=0;i<152;i++)monitor.packet(2+i,packet(0xa3,44),1537700000)
 registry.close()
 registry=terminalRegistry(file)
 assert.equal(detail().vessel.name,'Example')
 assert.equal(detail().events.length,150)
 assert.equal(detail().events[0].frame,153)
 assert.equal(detail().total,155)
 assert.equal(detail().number,1)
 ask({mode:'unlink',mes:mapped.mes,revision:1})
 assert.equal(detail().vessel,null)
 assert.equal(detail().total,155)
 assert.ok(!fs.readFileSync(file).includes('SECRET'))
 console.log('MES registry restart, packet privacy, activity history, vessel editing and atomic imports passed')
}finally{registry.close();fs.rmSync(dir,{recursive:true,force:true})}
