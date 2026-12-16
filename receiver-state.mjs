// SPDX-License-Identifier: GPL-3.0-only
import {readConfig,saveConfig,dataFile} from './station.mjs'
import {tuning,startPath} from './tuning.mjs'
import {profiles} from './profiles.mjs'

export function receiverState(drivers,file=dataFile('receiver-settings.json')){
 let error='',active=false,homeHz=0,settings
 const sources=Object.create(null)
 function validate(row){
  if(!row||typeof row.device!=='string'||!Number.isInteger(row.hz)||!Number.isInteger(row.rate)||
     !Number.isInteger(row.gain)||typeof row.agc!=='boolean')throw Error('Incomplete receiver settings')
  return tuning(new URLSearchParams(startPath(row).split('?')[1]),drivers)
 }
 try{
  const saved=readConfig(file)
  for(const [id,row] of Object.entries(saved.sources||{})){
   if(row?.device===id){
    try{sources[id]=validate(row)}catch{if(id===saved.device)throw Error("Invalid selected receiver")}
   }
  }
  if(saved.device){
   const row=validate(sources[saved.device])
   if(!Number.isInteger(saved.profile)||!profiles[saved.profile])throw Error('Unknown satellite profile')
   if(!Number.isInteger(saved.homeHz)||saved.homeHz!==0&&(saved.homeHz<1530000000||saved.homeHz>1610000000))
    throw Error('Invalid return frequency')
   settings={...row,profile:saved.profile}
   homeHz=saved.homeHz
   active=saved.active===true
  }
 }catch(e){error='Could not restore receiver. Check receiver-settings.json and installed drivers.'}
 function save(current,home,running){
  const row=validate(current)
  const next={...sources,[row.device]:row}
  saveConfig({device:row.device,profile:current.profile,homeHz:home,active:running,sources:next},file)
  sources[row.device]=row
  error=''
 }
 return {settings,homeHz,active,sources,save,get error(){return error}}
}
