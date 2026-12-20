// SPDX-License-Identifier: GPL-3.0-only
// Forward terminal addresses only on validated signalling packets. Never store payloads.
const short=['Acknowledgement request','Network notice','Channel clear','Signalling','LES TDM descriptor','Network monitor','Signalling channel','Bulletin board']
const labels={
 0x81:'Announcement',0x83:'Channel assignment',0x84:'LES TDM descriptor',0x90:'Acknowledgement',
 0x91:'Distress acknowledgement',0x92:'Login acknowledgement',0x93:'Logout acknowledgement',
 0x99:'Forced clear',0x9a:'Data report acknowledgement',0xa0:'Distress test acknowledgement',
 0xa1:'Area poll',0xa2:'Group poll',0xa3:'Individual poll',0xa4:'Mobile to base poll',0xa5:'Mobile poll',
 0xa8:'Confirmation',0xa9:'Message status',0xaa:'Message data',0xab:'Network update',
 0xac:'Status request',0xad:'Test result',0xb0:'EGC single',0xb1:'EGC part 1',0xb2:'EGC part 2',
 0xbd:'Multiframe start',0xbe:'Multiframe end'
}
const region=['AOR-W','AOR-E','POR','IOR']
const station=id=>region[id>>6]+' / '+String((id>>6)*100+(id&63)).padStart(3,'0')
const services=mask=>['Distress','SafetyNET','Inmarsat-C','Store & forward','Half duplex','Full duplex','Closed network','FleetNET'].filter((_,i)=>mask&(128>>i))
const hex=n=>n.toString(16).toUpperCase().padStart(2,'0')
// Known forward-link packet structures with a three-byte MES address at offset 2.
const minimum=new Map([[0xa3,8],[0xa8,11],[0x83,14],[0x81,12],[0x92,10],[0x93,8],[0xa9,12],[0xac,9]])
export function monitorStdc(now=Date.now,registry){
 const counters={frames:0,valid:0,badFrame:0,duplicateFrame:0,gaps:0,badChecksum:0,malformed:0,
  egc:0,unsupported:0,presentation:0,address:0,orphan:0,incomplete:0,duplicates:0,rejected:0,accepted:0,splitErrors:0,pending:0}
 const log=[],stations=new Map(),channels=new Map(),traffic=new Map()
 let network=null,serial=0
 let since=now(),registryError=''
 function restore(saved){
  if(!saved?.counters||!Array.isArray(saved.log))return
  since=saved.since
  network=saved.network
  Object.assign(counters,saved.counters,{pending:0})
  log.push(...saved.log.slice(0,200))
  serial=log[0]?.id||0
  for(const row of saved.stations.slice().reverse())stations.set(row.les,row)
  for(const row of saved.channels.slice().reverse())channels.set(row.hz+':'+row.les,row)
  for(const row of saved.activity)traffic.set(parseInt(row.type,16),{...row,recent:[]})
 }
 function observe(map,key,data){
  const old=map.get(key)
  map.delete(key)
  map.set(key,{...old,...data,last:now(),hits:(old?.hits??0)+1})
  if(map.size>256)map.delete(map.keys().next().value)
 }
 function learn(hz,source,les,link='Downlink'){
  const min=link==='Downlink'?1530000000:1626000000
  if(hz<min||hz>min+35000000)return ''
  observe(channels,hz+':'+les,{hz,source,les,link})
  return (hz/1e6).toFixed(4)+' MHz'
 }
 function describe(p,frequency){
  const t=p[0],end=p.length-2
  const down=i=>1510500000+p.readUInt16BE(i)*2500
  const up=i=>1611500000+p.readUInt16BE(i)*2500
  if(t===0x7d&&end===12){
   const les=station(p[7]),role=['Reserved','NCS','LES TDM','Joint NCS / TDM','Standby NCS'][p[6]>>5]||'Reserved'
   network={version:p[1],signalling:p[4]>>2,les,role,services:services(p[9]),operational:!!(p[8]&64),inService:!!(p[8]&32),last:now()}
   observe(stations,les,{les,role,services:network.services})
   if(frequency)learn(frequency,'Received preset',les)
   return role+' · '+les+' · v'+network.version
  }
  if(t===0xab||t===0x92){
   const start=t===0xab?4:9
   if(end<start)return ''
   const count=p[start-1]
   if(start+6*count>end){counters.malformed++;return 'Invalid station list'}
   for(let j=start;j<start+6*count;j+=6){
    const les=station(p[j]),hz=down(j+4)
    const mhz=learn(hz,'Station list',les)
    observe(stations,les,{les,services:services(p[j+2]),mhz})
   }
   return count+' stations'
  }
  if(t===0x6c&&end>=4)return learn(up(2),'Signalling',network?.les||'—','Uplink')
  if(t===0x83&&end>=12){
   const les=station(p[5]),out=(p[6]&12)!==0
   const channel=out?learn(down(10),'Assignment',les):learn(up(9),'Assignment',les,'Uplink')
   return [les,out?'LC '+p[7]:'',channel].filter(Boolean).join(' · ')
  }
  if(t===0x81&&end>=10)return station(p[5])+' · LC '+p[9]
  if(t===0x27&&end>=3)return station(p[1])+' · LC '+p[2]
  if(t>=0xb0&&t<=0xb2&&end>=8)return 'C2 '+hex(p[2])+' · #'+p.readUInt16BE(4)+' · part '+p[6]+' · format '+p[7]
  return ''
 }
 function packet(frame,p,frequency,ok=true){
  const t=p[0],type=hex(t),name=labels[t]??(t<128?short[t>>4]:'Unknown')
  const time=now()
  const row={id:++serial,time,frame,type,name,bytes:p.length,ok,detail:''}
  if(ok){
   counters.valid++
   row.detail=describe(p,frequency)
   if(registry&&minimum.has(t)&&p.length>=minimum.get(t)){
    const mes=p.subarray(2,5).toString('hex').toUpperCase()
    if(mes!=='000000'&&mes!=='FFFFFF'){
     try{
      row.terminal=registry.record(mes,row,station(p[5]),frequency)
      row.mes=mes
      registryError=''
     }catch{registryError='Terminal activity could not be saved. Check station storage.'}
    }
   }
   const entry=traffic.get(t)??{type,name,total:0,recent:[]}
   entry.total++
   entry.last=time
   entry.recent.push(time)
   if(entry.recent.length>2048)entry.recent.shift()
   traffic.set(t,entry)
  }else{counters.badChecksum++;row.detail='Checksum failed'}
  log.unshift(row)
  if(log.length>200)log.pop()
  return row
 }
 function snapshot(){
  const cutoff=now()-60000
  const activity=Array.from(traffic.values(),({type,name,total,recent,last})=>({type,name,total,last,minute:recent.filter(t=>t>cutoff).length}))
  return {since,registryError,network,counters,log,stations:[...stations.values()].reverse(),channels:[...channels.values()].reverse(),activity:activity.sort((a,b)=>b.total-a.total)}
 }
 return {counters,packet,snapshot,restore}
}
