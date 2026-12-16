import fs from 'node:fs'

// Append individual updates so a lookup never rewrites the full cache on the
// receiver's event loop. Compact on restart and periodically during operation.
export function flightCache(file,clock=Date.now){
 const entries=new Map()
 let writes=0,error=''
 function remember(record){
  const {key,until}=record
  if(typeof key!=='string'||!Number.isFinite(until))return
  entries.delete(key)
  if(until>clock())entries.set(key,record)
  if(entries.size>12000)entries.delete(entries.keys().next().value)
 }
 function compact(){
  const now=clock(),lines=[]
  for(const [key,record] of entries){
   if(record.until<=now)entries.delete(key)
   else lines.push(JSON.stringify(record))
  }
  const tmp=file+'.'+process.pid+'.tmp'
  fs.writeFileSync(tmp,lines.join('\n')+'\n',{mode:0o600})
  fs.renameSync(tmp,file)
  writes=0
 }
 try{
  for(const line of fs.readFileSync(file,'utf8').split('\n')){
   if(!line)continue
   // An interrupted final append must not invalidate earlier records.
   try{remember(JSON.parse(line))}catch{}
  }
  compact()
 }catch(e){
  if(e.code!=='ENOENT')error='Could not load flight cache: '+e.message
 }
 function get(key){
  const record=entries.get(key)
  if(record?.until>clock())return record.value
  entries.delete(key)
 }
 function put(key,value,until){
  const record={key,value,until}
  remember(record)
  try{
   if(++writes>=2000||error)compact()
   else fs.appendFileSync(file,JSON.stringify(record)+'\n',{mode:0o600})
   error=''
  }catch(e){error='Could not save flight cache: '+e.message}
 }
 return {get,put,get error(){return error}}
}
