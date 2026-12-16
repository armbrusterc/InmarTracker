import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {twoline2satrec,propagate,eciToEcf,gstime,ecfToLookAngles} from 'satellite.js'
import {hasSite,saveConfig,dataFile} from './station.mjs'

const hour=3600000,rad=Math.PI/180
function element(name,l1,l2){
  const id=Number(l1?.slice(2,7))
  if(!id||![l1,l2].every((line,i)=>line?.length===69&&/\d$/.test(line)&&line.startsWith((i+1)+' ')&&
    Number(line.slice(2,7))===id&&[...line.slice(0,68)].reduce((n,c)=>n+(c==='-'?1:Number(c)||0),0)%10===Number(line[68])))
    throw Error('Invalid TLE for '+name)
  const sat=twoline2satrec(l1,l2)
  const epoch=Math.round((sat.jdsatepoch-2440587.5)*86400000)
  if(!Number.isFinite(epoch)||sat.error)throw Error('Invalid orbital elements for '+name)
  return {name,id,epoch,sat}
}
export function parseCatalog(text){
  const lines=text.split(/\r?\n/).filter(s=>s.trim())
  const rows=new Map()
  for(let i=0;i<lines.length;i+=3){
    const name=lines[i].trim().replace(/^0 /,'')
    if(!/^(INMARSAT\b|ALPHASAT\b)/i.test(name)||/R\/B|DEB(RIS)?\b/i.test(name))continue
    const row=element(name,lines[i+1],lines[i+2])
    rows.set(row.id,row)
  }
  if(!rows.size)throw Error('No usable Inmarsat elements')
  return [...rows.values()]
}
export function look(row,c,now=new Date()){
  if(!hasSite(c)||Math.abs(now.getTime()-row.epoch)>168*hour)return null
  const result=propagate(row.sat,now)
  if(!result?.position)return null
  const loc=eciToEcf(result.position,gstime(now))
  const p=ecfToLookAngles({latitude:c.lat*rad,longitude:c.lon*rad,height:((c.alt??0)+(c.agl??0))/1000},loc)
  const az=p.azimuth/rad,el=p.elevation/rad
  if(![az,el,p.rangeSat].every(Number.isFinite))return null
  return {id:row.id,name:row.name,epoch:row.epoch,longitude:Math.atan2(loc.y,loc.x)/rad,az,el,range:p.rangeSat,visible:el>0}
}
function localRows(c){
  const dir=path.join(os.homedir(),'.config','Gpredict','satdata')
  const rows=[]
  for(const id of [20918,21149,21814,21940,23839,24307,24674,24819,25153,28628,28899,33278,39215,39476,40384,40882,42698,44801,50319,55683]){
    try{
      const file=id===33278&&c.tle?c.tle:path.join(dir,id+'.sat')
      const data=fs.readFileSync(file,'utf8')
      const field=key=>data.match(new RegExp('^'+key+'=(.+)$','m'))?.[1]?.trim()
      const row=element(field('NAME')||'NORAD '+id,field('TLE1'),field('TLE2'))
      if(row.id===id)rows.push(row)
    }catch{}
  }
  return rows
}

export function catalog(c,file=dataFile('inmarsat-cache.json'),download=fetch){
  let rows=[],fetched=0,loading=false,error='',attempt=0
  try{
    const cache=JSON.parse(fs.readFileSync(file,'utf8'))
    rows=parseCatalog(cache.text)
    fetched=cache.fetched
  }catch{}
  if(!rows.length)rows=localRows(c)
  async function refresh(manual=false){
    const now=Date.now()
    if(!hasSite(c)||loading)return
    if(now-fetched<(manual?2:6)*hour||now-attempt<15*60000)return
    loading=true;attempt=now
    try{
      const parts=[]
      for(const name of ['INMARSAT','ALPHASAT']){
        const res=await download('https://celestrak.org/NORAD/elements/gp.php?NAME='+name+'&FORMAT=TLE',
          {signal:AbortSignal.timeout(12000),redirect:'error'})
        if(!res.ok)throw Error('CelesTrak HTTP '+res.status)
        const body=await res.text()
        const parsed=parseCatalog(body)
        if(!parsed.some(r=>r.id===(name==='ALPHASAT'?39215:33278)&&Math.abs(now-r.epoch)<168*hour))
          throw Error('Missing or stale '+name+' elements')
        parts.push(body.trimEnd())
      }
      const text=parts.join('\n'),next=parseCatalog(text)
      saveConfig({text,fetched:now},file)
      rows=next;fetched=now;error=''
    }catch(e){error='Orbit update failed · '+e.message}
    finally{loading=false}
  }
  function snapshot(now=new Date()){
    const all=hasSite(c)?rows.map(r=>look(r,c,now)).filter(Boolean).sort((a,b)=>b.el-a.el):[]
    return {all,fetched,loading,error,stale:hasSite(c)?rows.length-all.length:0,
      next:Math.max(fetched+2*hour,attempt+15*60000)}
  }
  return {refresh,snapshot}
}
