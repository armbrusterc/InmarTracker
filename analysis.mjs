import {classify} from './classify.mjs'
import {spawn} from 'node:child_process'
import {bytesPerSecond,dspEnv} from './receivers.mjs'
import {probeTargets} from './probe.mjs'

export function measure(s,values,peaks,notify,previous=[]){
  const targets=probeTargets(values,s).map(freq=>{
    const p=peaks.filter(p=>Math.abs(p.freq-freq)<=Math.max(1700,p.width/2)).sort((a,b)=>Math.abs(a.freq-freq)-Math.abs(b.freq-freq))[0]
    const width=p?.width??4000
    if(width>16000)throw Error('Select a carrier up to 16 kHz wide')
    return {freq,width,samples:[]}
  })
  let worker,remaining=0,round=0,error='',running=true,timer
  const bytes=2**Math.min(22,Math.ceil(Math.log2(s.rate*.65)))*(bytesPerSecond(s)/s.rate)
  function stop(reason=''){
    running=false;error=reason
    clearTimeout(timer)
    worker?.kill()
    worker=null
  }
  function run(){
    const args=targets.flatMap(t=>[t.freq-s.hz,t.width])
    let result=''
    const child=worker=spawn(process.platform==='win32'?'build/Release/analyze.exe':'build/analyze',args,{env:dspEnv(s)})
    remaining=bytes
    const fail=e=>{if(running){stop(e.message);notify()}}
    timer=setTimeout(()=>fail(Error('Measurement timed out')),15000)
    child.on('error',fail)
    child.stdin.on('error',fail)
    child.stdout.on('data',data=>{result+=data})
    child.on('close',code=>{
      if(!running)return
      clearTimeout(timer)
      try{
        if(code!==0)throw Error('Signal analyzer unavailable')
        const rows=result.trim().split('\n').map(line=>JSON.parse(line))
        if(rows.length!==targets.length)throw Error('Incomplete signal analysis')
        rows.forEach((r,i)=>targets[i].samples.push(r))
        if(++round===3)stop()
        else run()
        notify()
      }catch(e){fail(e)}
    })
  }
  run()
  const retained=previous.filter(r=>!targets.some(t=>t.freq===r.freq)).slice(-52)
  return {stop,snapshot:()=>({results:retained.concat(round===3?targets.map(t=>classify(t,s.profile)):[]),
    running,round,error}),feed(data){
    if(!running||!remaining)return
    const chunk=data.subarray(0,remaining)
    remaining-=chunk.length
    worker.stdin.write(chunk)
    if(!remaining)worker.stdin.end()
  }}
}
