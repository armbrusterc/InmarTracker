import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {createInterface} from 'node:readline'

// Some H1 frames carry a sublabel and message function identifier before
// the ARINC envelope. Strip only that wrapper and preserve the raw packet.
export function fansText(packet){
  if(packet.tag!=='H1')return packet.body
  return packet.body.replace(/^- #[A-Z0-9]{2}\/[A-Z0-9]{2} (?=\/?[A-Z0-9]{4,7}\.(?:AT1|CR1|CC1|DR1|ADS|DIS))/,'')
}

export function fansDecoder(path=process.platform==='win32'?'build/Release/fans.exe':'build/fans'){
  let worker,retry=0,status=existsSync(path)?'Ready':'Not installed'
  function launch(){
    const child=spawn(path,[],{stdio:['pipe','pipe','inherit']})
    const pending=[]
    worker={child,pending}
    const fail=()=>{
      if(worker?.child!==child)return
      worker=null
      status='Unavailable'
      retry=Date.now()+10000
      child.kill()
    }
    child.on('error',fail)
    child.on('close',fail)
    child.stdin.on('error',fail)
    createInterface({input:child.stdout}).on('line',line=>{
      if(worker?.child!==child)return
      if(line.startsWith('libacars ')){status=line;return}
      const done=pending.shift()
      const [protocol,hex]=line.split(' ')
      if(done&&['ADS-C','CPDLC'].includes(protocol)&&hex){
        done({protocol,text:Buffer.from(hex,'hex').toString('utf8').trim()})
      }
    })
  }
  function decode(packet,done){
    if(status==='Not installed'||Date.now()<retry||packet.kind!=='ACARS'||!packet.body||packet.fans)return
    if(!worker)launch()
    if(worker.pending.length>=100)return
    worker.pending.push(done)
    worker.child.stdin.write(Buffer.from(fansText(packet)).toString('hex')+'\n')
  }
  return {decode,status:()=>status,close:()=>worker?.child.stdin.end()}
}
