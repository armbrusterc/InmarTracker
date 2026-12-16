import path from 'node:path'
import fs from 'node:fs'
import {isIPv4} from 'node:net'

export const privateIP=ip=>isIPv4(ip)&&/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip)
export const dataFile=name=>path.join(process.env.INMAR_DATA_DIR||'.',name)
export function readConfig(file=dataFile('station.json')){
  try{return JSON.parse(fs.readFileSync(file,'utf8'))}
  catch(e){if(e.code==='ENOENT')return {};throw e}
}
export function saveConfig(value,file=dataFile('station.json')){
  const tmp=file+'.'+process.pid+'.tmp'
  fs.writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{mode:0o600})
  fs.renameSync(tmp,file)
}
export const cfg=readConfig()
export function hasSite(c){
  return Number.isFinite(c.lat)&&Math.abs(c.lat)<=90&&Number.isFinite(c.lon)&&Math.abs(c.lon)<=180&&
    Number.isFinite(c.alt??0)&&(c.alt??0)>=-500&&(c.alt??0)<=10000&&
    Number.isFinite(c.agl??0)&&(c.agl??0)>=0&&(c.agl??0)<=1000
}
export const enabled=c=>Boolean(c.drive&&c.driveEnabled!==false)
export function publicSite(c){
  return {lat:c.lat??null,lon:c.lon??null,alt:c.alt??0,agl:c.agl??0,drive:c.drive||'',driveEnabled:enabled(c),configured:hasSite(c)}
}
export function updated(c,input){
  const next={...c,lat:input.lat,lon:input.lon,alt:input.alt,agl:input.agl??c.agl??0}
  if(!hasSite(next)||!Number.isFinite(input.alt))throw Error('Use latitude −90 to 90, longitude −180 to 180 altitude −500 to 10,000 m and antenna height 0 to 1,000 m.')
  if(typeof input.driveEnabled!=='boolean'||typeof input.drive!=='string')throw Error('Check drive settings')
  const host=input.drive.trim()
  if(input.driveEnabled&&!host)throw Error('Enter a Discovery Drive address or disable drive control.')
  if(host&&host!==c.drive){
    const [a,b]=host.split('.').map(Number)
    const lan=isIPv4(host)&&(a===10||a===192&&b===168||a===172&&b>=16&&b<=31)
    if(!lan&&!/^[a-z0-9][a-z0-9-]{0,62}\.local$/i.test(host))
      throw Error('Use a local network IPv4 address or a .local hostname without http://.')
  }
  return {...next,drive:host,driveEnabled:input.driveEnabled}
}
