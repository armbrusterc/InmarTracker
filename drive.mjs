import {targetIssue,driveIssue} from './pointing.mjs'
import os from 'node:os'
import {cfg,enabled,privateIP} from './station.mjs'
async function request(path,body){
  if(!enabled(cfg))throw Error("Drive not configured")
  const res=await fetch('http://'+cfg.drive+'/'+path,{method:body?'POST':'GET',body,redirect:'error',signal:AbortSignal.timeout(4000)})
  if(!res.ok)throw Error('Drive HTTP '+res.status)
  if(!body)return res.json()
}
let stopSequence=0
export function stop(){
  stopSequence++
  return request('stopMotors',new URLSearchParams())
}
export async function position(){
  const d=await request('status')
  return {az:d.correctedAngle_az,el:d.correctedAngle_el,moving:!!(d.motorSpeedPctAz||d.motorSpeedPctEl),d}
}
function rotctlClient(ip){
  if(ip===''||ip==='NO ROTCTL CONNECTION')return 'none'
  if(!ip)return 'unknown'
  const host=process.env.INMAR_LAN_IP
  if(process.env.INMAR_CONTAINER==='1'&&privateIP(host)&&ip===host)return 'local'
  return Object.values(os.networkInterfaces()).flat().some(x=>x.address===ip)?'local':'other'
}
function interlock(info,d,client){
  const required={safeMode:'OFF',emergencyStowActive:'NO',flipModeEnabled:'OFF',windStowActive:'NO',tempestMotionHold:'NO',tempestStowRequested:false,weatherApiStowRequested:false,serialActive:0,stellariumConnActive:'Disconnected'}
  for(const [key,v] of Object.entries(required)){
    if(info[key]===v)continue
    if(key==='tempestMotionHold'&&info[key]==='YES')
      return 'Tempest motion hold. Waiting for the drive to clear its weather interlock.'
    return 'Drive interlock: '+key+' ('+(info[key]??'unavailable')+')'
  }
  if(client==='unknown')return 'Cannot verify the rotctl connection.'
  if(client==='other')return 'Another rotctl client is connected. Disconnect it before pointing.'
  if(![0,1,-1].includes(d.needs_unwind)||!d.azSensorReady||!d.elSensorReady||
    ['faultTripped','magnetFault','badAngleFlag','i2cErrorFlag_az','i2cErrorFlag_el'].some(k=>d[k]!==0))return 'Drive fault or sensor unavailable'
  return ''
}
export async function telemetry(){
  const {az,el,moving,d}=await position()
  let blocked,client
  try{
    const info=await request('info')
    client=rotctlClient(info.rotctl_client_ip)
    blocked=interlock(info,d,client)
  }
  catch(e){blocked='Cannot verify drive interlocks: '+e.message}
  return {az,el,moving,blocked,localRotctl:client==='local',setAz:d.setpoint_az,setEl:d.setpoint_el}
}
export async function ready(){
  const p=await telemetry()
  const reason=driveIssue(p)
  if(reason)throw Error(reason)
  return p
}
export async function point(target){
  const sequence=stopSequence
  await ready()
  if(sequence!==stopSequence)throw Error('Pointing cancelled by Stop drive')
  const t=target()
  const reason=targetIssue(t)
  if(reason)throw Error(reason)
  const az=(Number(t.az.toFixed(2))%360).toFixed(2),el=t.el.toFixed(2)
  await request('update_variable',new URLSearchParams({new_setpoint_az:az,new_setpoint_el:el}))
  return t
}
