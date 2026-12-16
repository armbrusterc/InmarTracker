// Preserve queue order when incoming messages reorder the aircraft list.
export function nextAircraft(queue,rows,results,selected){
 const missing=new Set(rows.filter(r=>!results[r.key]).map(r=>r.key))
 for(const key of queue)if(!missing.has(key))queue.delete(key)
 for(const key of missing)queue.add(key)
 return queue.has(selected)?selected:queue.values().next().value
}

// One worker for the station. Only the active satellite gets background work.
export function stationEnrichment(lookup,clock=Date.now,store){
 const profiles=new Map()
 const epoch=clock()
 let next=0,busy=false
 function bank(profile){
  if(!profiles.has(profile))profiles.set(profile,{
   results:Object.create(null),queue:new Set(),pending:new Map(),revision:0
  })
  return profiles.get(profile)
 }
 function restore(profile,rows){
  const b=bank(profile)
  for(const {key,flight} of rows){
   const entry=b.results[key]||store?.get(profile+'/'+key)
   if(!entry)continue
   const data=entry.data
   const changed=flight&&entry.flight!==flight
   if(!entry.expired&&(changed||data?.flightUntil<=clock()||data?.pauseUntil||
      (data?.route&&!data.flightUntil))){
    b.results[key]={at:data?.pauseUntil?0:entry.at,expired:true,flight:entry.flight,revision:++b.revision,
     data:{aircraft:data?.aircraft,tentative:data?.tentative,notes:[]}}
   }else if(!b.results[key])b.results[key]={...entry,revision:++b.revision}
  }
  return b
 }
 function check(profile,row,automatic=false,detail=false){
  const b=bank(profile),key=row.key
  if(b.pending.has(key)){
   const current=b.pending.get(key)
   if(!automatic&&current.background)return current.catch(()=>{}).then(()=>check(profile,row,false,detail))
   return current
  }
  const job=Promise.resolve().then(async()=>{
   let entry
   try{
    const data=await lookup({reg:row.reg,aes:row.aes,flight:row.flight},automatic,detail)
    const previous=b.results[key]
    if(!automatic&&previous?.flight===row.flight&&previous.data?.flightUntil>clock()&&(!data.route||previous.data.provider==='FlightAware')&&
       (!data.report?.callsign||data.report.callsign===(previous.data.report?.callsign||previous.data.route?.callsign))){
     data.route=previous.data.route
     if(!data.report&&previous.data.provider==='FlightAware'){
      data.provider=previous.data.provider
      data.report=previous.data.report
     }
     data.flightUntil=previous.data.flightUntil
    }
    if(data.retryAfter){
     if(!data.paidDeferred)next=Math.max(next,clock()+data.retryAfter)
     return data
    }
    entry={data,flight:row.flight}
   }catch(e){entry={error:e.message,flight:row.flight}}
   b.results[key]={...entry,at:clock(),revision:++b.revision}
   if(entry.error)throw Error(entry.error)
   const result=b.results[key]
   if(!result.data.notes?.some(n=>n.includes('unavailable')))
    store?.put(profile+'/'+key,result,result.at+86400000)
   return entry.data
  }).finally(()=>b.pending.delete(key))
  job.background=automatic
  b.pending.set(key,job)
  return job
 }
 async function step(profile,rows,paidReady=false){
  if(busy||clock()<next)return
  const b=restore(profile,rows),done=Object.create(null),keys=new Set()
  for(const row of rows){
   keys.add(row.key)
   const entry=b.results[row.key]
   if(!entry)continue
   if(entry.expired){
    if(row.time<=entry.at&&(!row.flight||entry.flight===row.flight))done[row.key]=true
    continue
   }
   if(paidReady&&entry.data?.directoryOnly&&!entry.data.route&&!entry.data.paidAttempted&&
      (row.reg||entry.data.aircraft?.reg))continue
   if(entry.data?.flightUntil>clock()||row.time<=entry.at||clock()-entry.at<1800000)done[row.key]=true
  }
  for(const key of Object.keys(b.results))if(!keys.has(key))delete b.results[key]
  const key=nextAircraft(b.queue,rows,done,b.priority)
  b.priority=undefined
  if(!key)return
  busy=true
  try{await check(profile,rows.find(r=>r.key===key),true)}
  catch{/* Each failed lookup is recorded for viewers. */}
  finally{busy=false;next=Math.max(next,clock()+1050)}
 }
 function status(profile,rows=[]){
  const b=restore(profile,rows)
  return {epoch,revision:b.revision,pending:b.pending.keys().next().value||''}
 }
 function changes(profile,since){
  const b=bank(profile)
  return {revision:b.revision,results:Object.fromEntries(Object.entries(b.results).filter(([,v])=>v.revision>since))}
 }
 return {step,check,status,changes,prioritize(profile,key){bank(profile).priority=key}}
}
