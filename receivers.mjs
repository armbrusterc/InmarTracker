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

export async function acquire(cfg,s,onIQ,signal){
  if(s.device==='xtr'&&!cfg.rx)throw Error('Set rx in station.json for the XTR bridge')
  if(s.device==='xtr')return receive(cfg.rx,s.hz,s.gain,onIQ,signal)
  if(s.device==='rtl_tcp')return rtlTcp(s,onIQ,signal)
  const key=s.device==='plutosdr'?'uri':'serial'
  const args='driver='+s.device+(s.selector?','+key+'='+s.selector:'')
  const child=spawn(binary,[args,s.rate,s.hz,s.bw,s.agc?'auto':s.gain/10],{env,stdio:['ignore','pipe','pipe']})
  let message='',timeout=false
  const stop=()=>child.kill('SIGKILL')
  const timer=setTimeout(()=>{timeout=true;stop()},15000)
  signal.addEventListener('abort',stop,{once:true})
  child.stderr.on('data',b=>{message=(message+b).slice(-1024)})
  const done=new Promise(resolve=>{
    child.once('error',e=>{message=e.message;resolve(1)})
    child.once('close',resolve)
  })
  try{
    for await(const data of child.stdout){
      timer.refresh()
      onIQ(data)
    }
    const code=await done
    if(signal.aborted)return
    const reason=timeout?'Receiver timeout':message.trim().split('\n').pop()||'Receiver stopped'
    throw Object.assign(Error(reason),{code:timeout||code===3?'ETIMEDOUT':'CONFIG'})
  }finally{
    clearTimeout(timer)
    signal.removeEventListener('abort',stop)
    if(child.exitCode===null)stop()
    await done
  }
}
