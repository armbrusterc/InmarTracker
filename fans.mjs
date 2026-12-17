import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {createInterface} from 'node:readline'

// Some H1 frames carry a sublabel and message function identifier before
// the ARINC envelope. Strip only that wrapper and preserve the raw packet.
export function fansText(packet){
  if(packet.tag!=='H1')return packet.body
  return packet.body.replace(/^- #[A-Z0-9]{2}\/[A-Z0-9]{2} (?=\/?[A-Z0-9]{4,7}\.(?:AT1|CR1|CC1|DR1|ADS|DIS))/,'')
}

export function fansDecoder(path=process.platform==='win32'?'build/Release/fans.exe':'build/fans',start=spawn){
  let worker,retry=0,status=existsSync(path)?'Ready':'Not installed'
  const counts={submitted:0,skip:0,crc:0,invalid:0,'ADS-C':0,CPDLC:0,dropped:0,lost:0}
  function launch(){
    const child=start(path,[],{stdio:['pipe','pipe','inherit']})
    const pending=[]
    worker={child,pending}
    const fail=()=>{
      if(worker?.child!==child)return
      counts.lost+=pending.length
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
      if(!done)return
      if(['ADS-C','CPDLC'].includes(protocol)&&hex){
        counts[protocol]++
        done({protocol,text:Buffer.from(hex,'hex').toString('utf8').trim()})
      }else counts[['skip','crc'].includes(protocol)?protocol:'invalid']++
    })
  }
  function decode(packet,done){
    if(status==='Not installed'||packet.kind!=='ACARS'||!packet.body||packet.fans)return
    if(Date.now()<retry||worker?.pending.length>=100){counts.dropped++;return}
    if(!worker)launch()
    counts.submitted++
    worker.pending.push(done)
    worker.child.stdin.write(Buffer.from(fansText(packet)).toString('hex')+'\n')
  }
  return {decode,snapshot:()=>({...counts,pending:worker?.pending.length??0}),status:()=>status,close:()=>worker?.child.stdin.end()}
}
