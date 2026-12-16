import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {classify} from '../classify.mjs'

const exe=process.platform==='win32'?'build/Release/analyze.exe':'build/analyze'
if(existsSync(exe)){
  const rate=1024000,n=1<<20
  const input=Buffer.alloc(n*2)
  const carrier=125000
  let seed=428
  for(let i=0,prev=-1,sign=1,bit=0;i<n;i++){
    const symbol=i*1219/rate
    if(Math.floor(symbol)!==bit){
      bit=Math.floor(symbol);prev=sign
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      sign=seed>>31?-1:1
    }
    const k=Math.min(1,(symbol-bit)*3)
    const v=60*(prev+(sign-prev)*k)
    const phase=2*Math.PI*i*(carrier+220)/rate
    input[2*i]=Math.round(128+v*Math.cos(phase))
    input[2*i+1]=Math.round(128+v*Math.sin(phase))
  }
  function run(iq){
    const worker=spawnSync(exe,[carrier,3000],{input:iq,encoding:'utf8',env:{...process.env,INMAR_RATE:String(rate),INMAR_FLOAT:'0'}})
    assert.equal(worker.status,0)
    return JSON.parse(worker.stdout)
  }
  const signal=run(input)
  const target={freq:1545915000,width:3000,samples:Array(3).fill(signal)}
  const result=classify(target,33278)
  assert.equal(result.modulation,'BPSK')
  assert.equal(result.rate,1219)
  assert.match(result.service,/Atlas/)
  assert.equal(classify(target,25153).source,undefined)
  assert.equal(classify({...target,samples:Array(3).fill(run(input.fill(128)))},33278).modulation,'Unresolved')
  console.log('Native BPSK clock recovery, profile attribution and silence checks passed')
}
const features=[401,512,337].map(f=>({step:1,contrast:18,variation:.6,
  clock:[[f,.01],[1200,.009]],second:[[360,.7],[1560,.004],[-840,.003]],fourth:[[720,.45]]}))
const weak=classify({freq:1546272500,width:3000,samples:features},33278)
assert.equal(weak.rate,1200)
assert.equal(weak.modulation,'BPSK')
assert.equal(weak.source,undefined)
