import React,{useState} from 'react'

export function FlightProvider({provider,send}){
 const [open,show]=useState(false)
 const [id,choose]=useState('')
 const [busy,wait]=useState(false)
 if(!provider)return null
 const local=['127.0.0.1','localhost'].includes(location.hostname)
 const {name,used,limit,automatic,warning}=provider
 return <>
  <small className="enrich-status">
   {local&&<button onClick={()=>{choose(provider.id);show(!open)}}>{open?'Cancel':'Flight APIs'}</button>}
   {name?' '+name+' · '+used+'/'+limit+' requests in 24h · '+(automatic?'Auto + manual':'Manual only'):local?' Free providers only':''}
   {provider.minute&&<div>{provider.minute.used}/{provider.minute.limit} FlightAware requests in 60 s
    {provider.minute.waitSeconds>0&&<strong> · Retry in {provider.minute.waitSeconds} s</strong>}</div>}
   {name&&<div>{provider.monthly} this month · est. ${(provider.spent||0).toFixed(6)} / ${provider.budget} USD</div>}
   {warning&&<strong role="alert"> {warning}</strong>}
  </small>
  {open&&<form className="flight-info provider" autoComplete="off" onSubmit={async e=>{
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    wait(true)
    try{
     const ok=await send('flight-provider',{id,key:String(form.get('key')||'').trim(),
      code:String(form.get('code')||'').trim(),rate:Number(form.get('rate')),budget:Number(form.get('budget')),limit:Number(form.get('limit')),automatic:form.has('automatic')})
     if(ok)show(false)
    }finally{wait(false)}
   }}>
   <label>Fallback provider <select value={id} onChange={e=>choose(e.target.value)}>
    <option value="">Free only · remove stored key</option>
    <option value="fr24">Flightradar24</option><option value="fa">FlightAware AeroAPI</option>
   </select></label>
   {id&&<React.Fragment key={id}>
    <label>API key <input required={id!==provider.id} name="key" type="password" autoComplete="new-password" maxLength={2048} placeholder={id===provider.id?'Keep current key':'Enter key'}/></label>
    <label>Requests per 24h <input type="number" name="limit" min="1" max="1000" required defaultValue={limit||10}/></label>
    <label>Monthly cap (USD) <input name="budget" type="number" min="0" max="100000" step="0.01" required defaultValue={provider.budget||0}/></label>
    <label>Estimated USD per request <input name="rate" type="number" min="0" max="1000" step="0.000001" required defaultValue={id===provider.id?provider.rate:0}/></label>
    <div>Zero pauses paid calls. Usage resets on the first of each month at 00:00 UTC. Use your plan’s rate for one {id==='fa'?'flight result set':'full flight position'}. Actual charges may vary.</div>
    {id==='fa'&&<label><input name="automatic" type="checkbox" defaultChecked={id===provider.id&&automatic}/> Allow background flight lookups when the free directory has no route</label>}
    <div>Background use may process the entire list. Any viewer can request a manual fallback when ADSB.lol is unavailable or capped.</div>
   </React.Fragment>}
   <label>Station setup code <input name="code" type="password" required autoComplete="off"/></label>
   <div>On the station, run <code>docker compose exec inmartracker cat /data/flight-admin.txt</code> or open flight-admin.txt for native installs.</div>
   <button disabled={busy}>{id?'Save fallback':'Use free providers only'}</button>
  </form>}
 </>
}
