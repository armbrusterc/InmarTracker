import {dspEnv,bytesPerSecond} from './receivers.mjs'
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import {WebSocketServer} from 'ws'
import {covered} from './traffic.mjs'

const binary=process.platform==='win32'?'build/Release/voice.exe':'build/voice'
export const available=fs.existsSync('build/voice.enabled')&&fs.existsSync(binary)
const audio=new WebSocketServer({noServer:true,maxPayload:32})
let worker
const totals={sessions:0,sent:0,discarded:0,overruns:0}
export const voiceStats=()=>({...totals,active:!!worker})
export function listen(req,socket,head,center,tracks,running,s){
  const rx=Number(new URL(req.url,'http://localhost').searchParams.get('rx'))
  audio.handleUpgrade(req,socket,head,ws=>{
    if(!running||!available||!covered(center,rx,s)||!tracks.some(t=>t.rx===rx))
      return ws.close(4001,'Channel unavailable')
    if(worker)return ws.close(4002,'Voice monitor in use')
    totals.sessions++
    const child=worker=spawn(binary,[center,rx],{env:dspEnv(s),stdio:['pipe','pipe','inherit']})
    function end(){
      if(worker!==child)return
      worker=null
      child.kill()
      ws.close(4003,'Voice monitor stopped')
    }
    ws.on('close',end)
    ws.on('error',end)
    child.on('error',end)
    child.on('exit',end)
    child.stdin.on('error',end)
    let tail=Buffer.alloc(0)
    child.stdout.on('data',data=>{
      if(worker!==child)return
      const bytes=Buffer.concat([tail,data])
      const length=bytes.length-bytes.length%320
      if(length&&ws.readyState===1&&ws.bufferedAmount<16000){
        ws.send(bytes.subarray(0,length))
        totals.sent+=length/320
      }else totals.discarded+=length/320
      tail=bytes.subarray(length)
    })
    child.maxBytes=bytesPerSecond(s)
    child.endAudio=end
  })
}
export function feedVoice(data){
  if(!worker)return
  if(worker.stdin.writableLength>worker.maxBytes){totals.overruns++;worker.endAudio()}
  else worker.stdin.write(data)
}
export function stopVoice(){worker?.endAudio()}
