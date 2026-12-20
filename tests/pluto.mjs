// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {tuning,startPath,plutoBuffers} from '../tuning.mjs'
import {receiverState} from '../receiver-state.mjs'

const drivers=['plutosdr','hackrf']
const base={device:'plutosdr',selector:'ip:192.0.2.1',hz:1544500000,gain:300}
const parse=patch=>tuning(new URLSearchParams({...base,...patch}),drivers)
const legacy=parse({})
assert.equal(legacy.rate,6000000)
assert.equal(legacy.rxBuffer,1048576)
assert.equal(parse({rate:8000000}).rate,8000000)
for(const selector of ['','usb:1.2.3']){
  const row=parse({selector})
  assert.equal(row.rate,5000000)
  assert.equal(row.rxBuffer,undefined)
}
assert.equal(parse({device:'hackrf',selector:'',rxBuffer:1048576}).rxBuffer,undefined)
assert.deepEqual(plutoBuffers,[65536,131072,262144,524288,1048576,2097152])
for(const rxBuffer of [-1,0,1,4096,1048577,4194304,'','NaN'])assert.throws(()=>parse({rxBuffer}))
const dir=mkdtempSync(join(tmpdir(),'inmar-pluto-'))
try{
  const file=join(dir,'receiver-settings.json')
  for(const rxBuffer of plutoBuffers){
    const row=parse({rxBuffer,rate:7000000})
    assert.deepEqual(tuning(new URLSearchParams(startPath(row).split('?')[1]),drivers),row)
    const settings={...row,profile:33278}
    receiverState(drivers,file).save(settings,0,true)
    const restored=receiverState(drivers,file)
    assert.deepEqual(restored.settings,settings)
    assert.equal(restored.active,true)
  }
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('Pluto defaults, validation, USB compatibility and persisted buffers passed')
