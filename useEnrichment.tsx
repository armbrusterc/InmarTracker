import {useEffect,useRef,useState} from 'react'

export function useEnrichment(s,visible,rows,send){
 const {profile}=s
 const {enabled=false,revision=0,epoch,pending=''}=s.enrichment||{}
 const [results,setResults]=useState({})
 const [manual,setManual]=useState('')
 const [error,report]=useState('')
 const cursor=useRef(0)
 useEffect(()=>{
  cursor.current=0
  setResults({})
  report('')
 },[epoch,profile])
 // Fetch changes only. The station publishes a small revision in its regular state.
 useEffect(()=>{
  if(!visible||cursor.current>=revision)return
  const controller=new AbortController()
  let retry
  async function read(){
   try{
    const response=await fetch('/flights?'+new URLSearchParams({profile:String(profile),since:String(cursor.current)}),
     {method:'POST',headers:{'X-Station':'1'},signal:controller.signal})
    if(!response.ok)throw Error(await response.text())
    const update=await response.json()
    if(controller.signal.aborted)return
    cursor.current=update.revision
    setResults(old=>({...old,...update.results}))
    report('')
   }catch(e){
    if(controller.signal.aborted)return
    report('Shared flight data unavailable. Retrying…')
    retry=setTimeout(read,3000)
   }
  }
  void read()
  return ()=>{controller.abort();clearTimeout(retry)}
 },[profile,epoch,visible,revision])
 async function lookup(key,detail=false){
  setManual(key)
  report('')
  try{
   const params=new URLSearchParams({profile:String(profile),key})
   if(detail)params.set('detail','1')
   const res=await fetch('/flight?'+params,{method:'POST',headers:{'X-Station':'1'}})
   if(!res.ok)throw Error(await res.text())
   const data=await res.json()
   if(data.retryAfter)report(data.notes.join(' '))
  }catch(e){report(e.message)}
  finally{setManual('')}
 }
 const toggle=()=>send('auto-enrich?enabled='+(enabled?'no':'yes'))
 return {enabled,toggle,results,pending:manual||pending,manual,lookup,error,now:Date.now(),
  checked:rows.filter(r=>results[r.key]).length}
}
