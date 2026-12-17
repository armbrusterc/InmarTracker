export const names={scope:'Spectrum',channels:'P channels',peaks:'Signal tracks',calls:'C channels',packets:'Packet log',grants:'Assignments',
 master:'Track register',aircraft:'Aircraft',fft:'FFT spectrum',waterfall:'Waterfall',
 terminals:'Terminals',stdlog:'Packet log',diagnostics:'Decoder diagnostics',network:'Network status',stations:'Station directory',frequencies:'Channel register',activity:'Traffic activity',
 broadcasts:'SafetyNET',coverage:'Broadcast area',reader:'Message viewer',
 aeroDiag:'Aero diagnostics',fansDiag:'FANS diagnostics',voiceDiag:'Voice diagnostics'}
export const maritime=['stdlog','diagnostics','network','stations','frequencies','activity','broadcasts','coverage','reader','terminals']
export const stdcRows=[['stdlog','terminals'],['diagnostics','network','activity'],['stations','frequencies'],['broadcasts','coverage','reader']]
export const compatible=(order,screen)=>order.every(id=>maritime.includes(id)===(screen==='safetynet'))

// Keep only the size profiles for this arrangement. A recalled layout should
// leave other arrangements' remembered dividers alone.
export function snapshot(prefs){
 const {order,station,receiver,stacked=false,sizes={}}=prefs
 const suffix=layoutSuffix(prefs)
 const matching=Object.entries(sizes).filter(([key])=>key.replace(/^[^-]+-\d+/,'')===suffix)
 return {order,station,receiver,stacked,...(prefs.under?{under:prefs.under}:{}),...(prefs.lengths?{lengths:prefs.lengths}:{}),sizes:Object.fromEntries(matching.sort(([a],[b])=>a.localeCompare(b)))}
}
export function recall(prefs,layout){
 const sizes={...prefs.sizes}
 for(const key of Object.keys(snapshot({...layout,sizes}).sizes))delete sizes[key]
 return {...layout,sizes:{...sizes,...layout.sizes}}
}
export function saveNamed(list,name,prefs,previous=''){
 name=name.trim()
 if(!name||name.length>40)throw Error('Enter a name of 1–40 characters.')
 if(list.some(row=>row.name!==previous&&row.name.toLowerCase()===name.toLowerCase()))
   throw Error('Name already used. Choose another or update the existing layout.')
 const entry={name,layout:snapshot(prefs)}
 return previous?list.map(row=>row.name===previous?entry:row):[...list,entry]
}

// Store row lengths alongside the flat order so swaps keep their slots.
export function splitRows(order,lengths){
 let i=0
 return lengths.map(n=>order.slice(i,i+=n))
}
export function arrange(prefs,rows){
 const visible=rows.filter(row=>row.length)
 const next={...prefs,stacked:false,order:visible.flat(),lengths:visible.map(row=>row.length)}
 if(prefs.under){
  const links=Object.entries(prefs.under).filter(([id,anchor])=>visible.some(row=>row.includes(anchor)&&row.indexOf(id)>row.indexOf(anchor)))
  if(links.length)next.under=Object.fromEntries(links)
  else delete next.under
 }
 return next
}
export function movePanel(prefs,rows,id,target,side){
 if(id===target||!prefs.order.includes(id))return prefs
 const i=rows.findIndex(row=>row.includes(target))
 if(i<0)return prefs
 const next=rows.map(row=>row.filter(item=>item!==id))
 if(side==='above'||side==='below')next.splice(i+Number(side==='below'),0,[id])
 else next[i].splice(next[i].indexOf(target)+Number(side==='right'),0,id)
 return arrange({...prefs,under:prefs.under&&Object.fromEntries(Object.entries(prefs.under).filter(([k])=>k!==id))},next)
}
export const layoutSuffix=({order,lengths,under})=>'-'+order.join('-')+(lengths?'@'+lengths.join('.'):'')+(under?'~'+order.map(id=>order.indexOf(under[id])+1).join('.'):'')

// Each stack shares one column. Children follow the anchor in reading order.
export function stackPanel(prefs,rows,id,anchor){
 const under={...prefs.under}
 if(!prefs.order.includes(id)||!prefs.order.includes(anchor)||id===anchor||under[anchor])return prefs
 for(const k of Object.keys(under))if(under[k]===id)under[k]=anchor
 under[id]=anchor
 const next=rows.map(row=>row.filter(k=>!under[k]).flatMap(k=>[k,...prefs.order.filter(child=>under[child]===k)]))
 return {...arrange(prefs,next),under}
}
export function validStacks({order,lengths,under}){
 if(under===undefined)return true
 if(!under||typeof under!=='object'||Array.isArray(under)||!lengths)return false
 const rows=splitRows(order,lengths)
 return Object.entries(under).every(([id,anchor])=>order.includes(id)&&order.includes(anchor)&&!under[anchor]&&
  rows.some(row=>row.includes(anchor)&&row.indexOf(id)>row.indexOf(anchor)))
}

// A vertical stack occupies a single horizontal slot.
export function columnsFor(rows,under={}){
 return rows.map(row=>row.filter(id=>!under[id]).map(id=>[id,...row.filter(k=>under[k]===id)]))
}

export function setColumns(prefs,rows,index,count){
 const before=columnsFor(rows,prefs.under)
 const columns=before.map(row=>row.slice())
 const row=columns[index]
 if(!row||!Number.isInteger(count)||count<1||count===row.length||
    count>columns.slice(index).flat().length)return prefs
 if(count<row.length)columns.splice(index+1,0,row.splice(count))
 while(row.length<count){
  const following=columns[index+1]
  row.push(...following.splice(0,count-row.length))
  if(!following.length)columns.splice(index+1,1)
 }
 const next=arrange(prefs,columns.map(r=>r.flat()))
 // Keep local dividers on untouched rows when row numbers change.
 const sizes={...prefs.sizes}
 const max=lines=>Math.max(...lines.map(line=>line.length))
 for(const [key,profile] of Object.entries(snapshot(prefs).sizes)){
  const [view,n]=key.split('-')
  if(view==='phone'||Number(n)!==max(before))continue
  const target=view+'-'+max(columns)+layoutSuffix(next)
  if(sizes[target])continue
  const kept={}
  columns.forEach((line,i)=>{
   const source=before.findIndex(old=>line.length===old.length&&line.every((stack,j)=>stack===old[j]))
   if(profile['band'+source])kept['band'+i]=profile['band'+source]
  })
  if(profile.heights)kept.heights=profile.heights
  if(Object.keys(kept).length)sizes[target]=kept
 }
 return {...next,sizes}
}
