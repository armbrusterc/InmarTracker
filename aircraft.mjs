// Never derive a flight number from an airframe address or a channel number.
export function registration(value=''){
  const reg=value.trim().toUpperCase().replace(/^\.+/,'')
  return /^[A-Z0-9][A-Z0-9-]{1,6}$/.test(reg)&&!/^0+$|^UNKNOWN$/.test(reg)?reg:''
}

export function flightNumber(body){
  const found=new Set()
  for(const match of body.matchAll(/(?:^|[\r\n,;\/])\s*(?:FLIGHT|FLT|FN)(?:\s*(?:NUMBER|NBR|NO\.?|ID))?[\s:=#-]+([A-Z][A-Z0-9]|[0-9][A-Z]|[A-Z]{3})[ \t]*(\d{1,4}[A-Z]?)\b/gi)){
    found.add((match[1]+match[2]).toUpperCase())
  }
  return found.size===1?[...found][0]:''
}

export function identity(regHex,address,body){
  const reg=registration(Buffer.from(regHex||'','hex').toString('latin1'))
  const aes=/^[0-9A-F]{6}$/i.test(address)&&!/^000000$|^FFFFFF$/i.test(address)?address.toUpperCase():''
  return {reg,aes,flight:flightNumber(body)}
}

// Use a validated ARINC registration for buffered messages from older workers.
export function aircraftReg(p){
  if(p.reg)return p.reg
  if(!p.fans)return ''
  const match=p.body.match(/\.(?:AT1|ADS|CC1|CR1|DR1|DIS)([.A-Z0-9-]{7})/)
  return match?registration(match[1]):''
}

export function aircraftRows(packets){
  const rows=new Map(),byAddress=new Map()
  for(const p of packets){
    const reg=aircraftReg(p)
    if(!reg||!p.aes)continue
    if(!byAddress.has(p.aes))byAddress.set(p.aes,reg)
    else if(byAddress.get(p.aes)!==reg)byAddress.set(p.aes,'')
  }
  for(const p of packets){
    const reg=aircraftReg(p)||byAddress.get(p.aes)||''
    if(!reg&&!p.aes)continue
    const key=reg?'reg-'+reg:'aes-'+p.aes
    if(!rows.has(key))rows.set(key,{key,reg,aes:p.aes,flight:'',messages:[]})
    const row=rows.get(key)
    row.aes||=p.aes
    row.flight||=p.flight
    row.messages.push(p)
  }
  return [...rows.values()]
}

// Keep address-only traffic separate until read time. An AES address may
// later turn out to be associated with more than one registration.
export function aircraftHistory(){
  const buckets=new Map()
  const links=new Map()
  let cache
  function add(p){
    const reg=aircraftReg(p)
    if(!reg&&!p.aes)return
    const key=reg?'reg-'+reg:'aes-'+p.aes
    const group=buckets.get(key)??{key,reg,aes:p.aes,entries:[]}
    if(reg&&p.aes){
      if(!links.has(p.aes))links.set(p.aes,new Set())
      links.get(p.aes).add(key)
    }
    group.aes=p.aes||group.aes
    group.entries.unshift(p)
    if(group.entries.length>150)group.entries.pop()
    buckets.delete(key)
    buckets.set(key,group)
    if(buckets.size>1024){
      const oldest=buckets.keys().next().value
      buckets.delete(oldest)
      for(const [address,keys] of links){
        keys.delete(oldest)
        if(!keys.size)links.delete(address)
      }
    }
    cache=null
  }
  function index(){
    if(cache)return cache
    const rows=new Map()
    for(const group of buckets.values()){
      const keys=!group.reg&&links.get(group.aes)
      const target=keys?.size===1?buckets.get(keys.values().next().value):group
      let row=rows.get(target.key)
      if(!row){
        row={key:target.key,reg:target.reg,aes:target.aes,messages:[]}
        rows.set(target.key,row)
      }
      row.messages.push(...group.entries)
    }
    const summaries=[]
    for(const row of rows.values()){
      const list=row.messages
      if(list.length>buckets.get(row.key).entries.length)list.sort((a,b)=>b.airId-a.airId)
      if(list.length>150)list.length=150
      row.flight=list.find(p=>p.flight)?.flight||''
      const {messages,...info}=row
      summaries.push({...info,count:list.length,time:list[0].time,latest:list[0].airId,decoded:list.filter(p=>p.fans).length})
    }
    summaries.sort((a,b)=>b.latest-a.latest)
    cache={rows,summaries}
    return cache
  }
  return {add,invalidate(){cache=null},list:()=>index().summaries,detail:key=>index().rows.get(key)}
}
