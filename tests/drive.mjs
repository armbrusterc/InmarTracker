import assert from 'node:assert/strict'
import {cfg} from '../station.mjs'
import {point,stop,telemetry} from '../drive.mjs'

const original={...cfg},network=globalThis.fetch
const info={safeMode:'OFF',emergencyStowActive:'NO',flipModeEnabled:'OFF',windStowActive:'NO',
  tempestMotionHold:'NO',tempestStowRequested:false,weatherApiStowRequested:false,
  serialActive:0,stellariumConnActive:'Disconnected',rotctl_client_ip:''}
const status={correctedAngle_az:201,correctedAngle_el:38,motorSpeedPctAz:0,motorSpeedPctEl:0,
  azSensorReady:true,elSensorReady:true,needs_unwind:0,faultTripped:0,magnetFault:0,
  badAngleFlag:0,i2cErrorFlag_az:0,i2cErrorFlag_el:0}
const sent=[]
globalThis.fetch=async (url,opts)=>{
  const {host,pathname}=new URL(url)
  assert.equal(host,'mock.local')
  if(pathname==='/status')return Response.json(status)
  if(pathname==='/info')return Response.json(info)
  assert.equal(opts.method,'POST')
  sent.push([pathname,Object.fromEntries(opts.body)])
  return new Response(null,{status:204})
}
try{
  Object.assign(cfg,{drive:'mock.local',driveEnabled:true})
  const env={INMAR_CONTAINER:process.env.INMAR_CONTAINER,INMAR_LAN_IP:process.env.INMAR_LAN_IP}
 try{
  process.env.INMAR_CONTAINER='1'
  process.env.INMAR_LAN_IP='192.168.213.14'
  info.rotctl_client_ip=process.env.INMAR_LAN_IP
  const local=await telemetry()
  assert.equal(local.blocked,'')
  assert.equal(local.localRotctl,true)
  info.safeMode='ON'
  assert.match((await telemetry()).blocked,/safeMode/)
  info.safeMode='OFF'
  info.rotctl_client_ip='192.168.213.15'
  assert.match((await telemetry()).blocked,/Another rotctl/)
  delete process.env.INMAR_LAN_IP
  info.rotctl_client_ip=undefined
  assert.match((await telemetry()).blocked,/Cannot verify/)
 }finally{
  info.rotctl_client_ip=''
  for(const [key,value] of Object.entries(env))if(value===undefined)delete process.env[key];else process.env[key]=value
 }
 const target=()=>({visible:true,az:85.77,el:4.54})
  await point(target)
  assert.deepEqual(sent.pop(),['/update_variable',{new_setpoint_az:'85.77',new_setpoint_el:'4.54'}])
  await assert.rejects(point(()=>({...target(),visible:false})),/horizon/)
  await assert.rejects(point(()=>({...target(),el:0})),/horizon/)
  await assert.rejects(point(()=>({...target(),az:NaN})),/horizon/)
  info.tempestMotionHold='YES'
  assert.match((await telemetry()).blocked,/Tempest motion hold/)
  await assert.rejects(point(target),/Tempest motion hold/)
  info.tempestMotionHold='NO'
  info.windStowActive='YES'
  await assert.rejects(point(target),/windStowActive/)
  info.windStowActive='NO'
  status.motorSpeedPctAz=10
  await assert.rejects(point(target),/moving/)
  status.motorSpeedPctAz=0
  status.faultTripped=1
  await assert.rejects(point(target),/fault/)
  status.faultTripped=0
  const pending=point(target)
  await stop()
  await assert.rejects(pending,/cancelled/)
  assert.deepEqual(sent,[['/stopMotors',{}]])
}finally{
  globalThis.fetch=network
  for(const key of Object.keys(cfg))delete cfg[key]
  Object.assign(cfg,original)
}
console.log('Simulated drive, visible targets, interlocks and pending stop passed')
