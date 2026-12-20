import {createInterface} from 'node:readline'
import {spawn,spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {receive,rtlTcp} from './radio.mjs'
import {fftSize} from './tuning.mjs'

const binary=process.platform==='win32'?'build/Release/receiver.exe':'build/receiver'
const root=path.resolve('build/sdr/lib/SoapySDR')
const folders=fs.existsSync(root)?fs.readdirSync(root).filter(p=>p.startsWith('modules')).map(p=>path.join(root,p)):[]
const env={...process.env}
if(folders.length)env.SOAPY_SDR_PLUGIN_PATH=[...folders,env.SOAPY_SDR_PLUGIN_PATH].filter(Boolean).join(path.delimiter)
const list=fs.existsSync(binary)?spawnSync(binary,['--drivers'],{env,encoding:'utf8',timeout:8000}):null
export const drivers=list?.status===0?list.stdout.split(/\r?\n/).filter(x=>/^[\w-]+$/.test(x)&&!['null','remote','xtr'].includes(x)):[]
const unsignedIQ=s=>s.device==='xtr'||s.device==='rtl_tcp'
export function dspEnv(s){
  return {...process.env,INMAR_RATE:String(s.rate),INMAR_FLOAT:unsignedIQ(s)?'0':'1',INMAR_FFT:String(fftSize(s.rate))}
}
export const bytesPerSecond=s=>s.rate*(unsignedIQ(s)?2:8)

export async function acquire(cfg,s,onIQ,signal,stats={}){
  if(s.device==='xtr'&&!cfg.rx)throw Error('Set rx in station.json for the XTR bridge')
  if(s.device==='xtr')return receive(cfg.rx,s.hz,s.gain,onIQ,signal)
  if(s.device==='rtl_tcp')return rtlTcp(s,onIQ,signal)
  const key=s.device==='plutosdr'?'uri':'serial'
  const args='driver='+s.device+(s.selector?','+key+'='+s.selector:'')
  const child=spawn(binary,[args,s.rate,s.hz,s.bw,s.agc?'auto':s.gain/10,...(s.rxBuffer?[s.rxBuffer]:[])],{env,stdio:['ignore','pipe','pipe']})
  let message='',timeout=false
  const stop=()=>child.kill('SIGKILL')
  const timer=setTimeout(()=>{timeout=true;stop()},15000)
  signal.addEventListener('abort',stop,{once:true})
  let first,total=0
  if(s.rxBuffer)Object.assign(stats,{actual:0,elapsed:0,samples:0,overflow:-1,maxMs:0})
  createInterface({input:child.stderr}).on('line',line=>{
    if(/^IQ_DROP [0-9]+$/.test(line)){
      stats.dropped=(stats.dropped||0)+Number(line.slice(8))
      return
    }
    if(!line.startsWith('IQ ')){if(line.trim())message=line.slice(-1024);return}
    const [count,time,ms,overflow,depth]=line.slice(3).split(' ').map(Number)
    if(first===undefined)first=time
    else total+=count
    Object.assign(stats,{samples:total,elapsed:time-first,actual:time>first?Math.round(total*1000/(time-first)):0,
      ms,maxMs:Math.max(stats.maxMs||0,ms),overflow,depth})
  })
  const done=new Promise(resolve=>{
    child.once('error',e=>{message=e.message;resolve(1)})
    child.once('close',resolve)
  })
  try{
    for await(const data of child.stdout){
      timer.refresh()
      if(!signal.aborted)onIQ(data)
    }
    const code=await done
    if(signal.aborted)return
    const reason=timeout?'Receiver timeout':message.trim().split('\n').pop()||'Receiver stopped'
    if(s.rxBuffer){
      if(/timeout/i.test(reason))stats.timeouts++
      if(/overflow/i.test(reason))stats.stalls++
      if(/create buffer/i.test(reason))throw Error('Pluto buffer allocation failed. Release other clients or choose a smaller buffer.')
    }
    const offline=s.rxBuffer&&s.selector.startsWith('ip:')&&
      /unavailable|context|connect|network|timeout|no match|no device|device not found/i.test(reason)
    throw Object.assign(Error(reason),{code:timeout||code===3||offline?'ETIMEDOUT':'CONFIG'})
  }finally{
    clearTimeout(timer)
    signal.removeEventListener('abort',stop)
    if(child.exitCode===null)stop()
    await done
  }
}
