import {dspEnv,bytesPerSecond} from './receivers.mjs'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'


export function decoder(hz,m,s,offset=0,launchWorker=spawn){
  const workers=new Set()
  let error='',closed=false
  let timer
  const pending=[]
  function schedule(channels){
    pending.push(...channels)
    if(!timer)timer=setTimeout(()=>{
      timer=null
      for(const group of decoderGroups(pending.splice(0)))launch(group)
    },1500)
  }
  function launch(group){
    const child=launchWorker(process.platform==='win32'?'build/Release/aero.exe':'build/aero',[hz-(group[1]===10500?0:offset),...group],{env:dspEnv(s),stdio:['pipe','pipe','inherit']})
    child.group=group
    workers.add(child)
    function failed(reason){
      if(closed||!workers.delete(child))return
      error='Decoder unavailable for some channels · '+reason
      child.kill()
    }
    child.on('error',e=>failed(e.code))
    child.stdin.on('error',e=>failed(e.code))
    child.on('exit',()=>failed('worker exited'))
    createInterface({input:child.stdout}).on('line',line=>{if(!closed&&workers.has(child)){
      const added=m.accept(line,Date.now(),group[1])
      if(added?.length)schedule(added)
    }})
    child.failed=failed
  }
  for(const group of decoderGroups(m.channels))launch(group)
  return {
    schedule,
    resync(next){
      if(closed||next===offset)return
      offset=next
      // Keep OQPSK demodulators locked. Queued groups use the new offset
      // when their timer fires. Ignore late output from retired processes.
      m.resetNarrow?.()
      for(const child of [...workers]){
        if(child.group[1]===10500)continue
        workers.delete(child)
        child.kill()
        launch(child.group)
      }
    },
    feed(data){
      for(const child of workers){
        if(child.stdin.writableLength>2*bytesPerSecond(s))child.failed('processing too slow')
        else child.stdin.write(data)
      }
    },
    snapshot(){return {...m.snapshot(!closed),error,offset,workers:workers.size}},
    close(){closed=true;clearTimeout(timer);m.disconnect();for(const child of workers)child.kill()}
  }
}

// Each process handles one data rate and one contiguous subband. New table
// entries can join the stream without restarting confirmed decoders.
export function decoderGroups(channels){
  const groups=[]
  for(const rate of [600,1200,10500]){
    let group
    for(const ch of channels.slice().sort((a,b)=>a.freq-b.freq)){
      if(ch.rate!==rate&&!(ch.learned&&!ch.rate&&rate!==10500))continue
      if(!group||group.length>=10||ch.freq-group[0]>240000){
        group=[]
        groups.push(group)
      }
      group.push(ch.freq,rate)
    }
  }
  return groups
}
