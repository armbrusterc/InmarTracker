import assert from 'node:assert/strict'
import {PassThrough} from 'node:stream'
import {EventEmitter} from 'node:events'
import {monitor} from '../plan.mjs'
import {fansDecoder} from '../fans.mjs'

const log=monitor(1545500000)
const {freq,rate}=log.channels[0]
for(let i=0;i<3;i++)log.accept(freq+' 1',1000,rate)
log.accept('TABLE '+freq+' 0')
log.accept('MSG '+freq+' 0 4141 4142')
log.accept('MSG '+freq+' 1 4141 4142')
log.accept('MSG '+freq+' 1 4141 4142',1000,999)
const saved=log.snapshot(true,1001)
assert.deepEqual(saved.diagnostics,{tables:1,acars:1,data:1})
assert.ok(saved.channels[0].live)
const restored=monitor(1545500000,saved).snapshot(true,1002)
assert.deepEqual(restored.diagnostics,saved.diagnostics)
assert.equal(restored.channels[0].live,false)
const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),kill(){}})
const fans=fansDecoder(process.execPath,()=>child)
const results=[]
for(let i=0;i<101;i++)fans.decode({kind:'ACARS',body:'test'},r=>results.push(r.protocol))
assert.equal(fans.snapshot().pending,100)
child.stdout.write('libacars test\nskip\ninvalid\ncrc\nADS-C 41\nCPDLC 42\n')
child.emit('close')
assert.deepEqual(results,['ADS-C','CPDLC'])
assert.deepEqual(fans.snapshot(),{submitted:100,skip:1,invalid:1,crc:1,'ADS-C':1,CPDLC:1,dropped:1,lost:95,pending:0})
