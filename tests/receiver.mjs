import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
import {fftSize,binHz,tuning} from '../tuning.mjs'
process.env.SOAPY_SDR_PLUGIN_PATH=resolve('build/test-drivers',process.platform==='win32'?'Release':'')
const {drivers,acquire,dspEnv}=await import('../receivers.mjs')
assert.ok(drivers.includes('inmartest'),'Configure CMake with -DINMAR_TEST_SDR=ON')
for(const rate of [2048000,5000000,8000000,10000000,61440000]){
  const config=tuning(new URLSearchParams({device:'inmartest',hz:1544500000,rate,gain:200}),drivers)
  const n=fftSize(rate), frames=Math.max(1,Math.round(rate/n/24)), length=n*frames*8
  const controller=new AbortController(),chunks=[]
  let got=0
  await acquire({},config,data=>{
    if(got>=length)return
    chunks.push(data)
    got+=data.length
    if(got>=length)controller.abort()
  },controller.signal)
  const fft=spawnSync(process.platform==='win32'?'build/Release/spectrum.exe':'build/spectrum',[],{
    input:Buffer.concat(chunks,length),env:dspEnv(config)})
  assert.equal(fft.status,0)
  assert.equal(fft.stdout.length,n*4)
  const bins=new Float32Array(Uint8Array.from(fft.stdout).buffer)
  const peak=bins.reduce((best,x,i)=>x>bins[best]?i:best,0)
  assert.equal(binHz(peak,config.hz,rate),config.hz+rate/16)
  assert.ok(Math.abs(bins[peak]+6.02)<0.05)
  console.log('Soapy test tone passed',rate,n)
}
