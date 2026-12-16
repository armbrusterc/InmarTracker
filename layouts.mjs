export const names={scope:'Spectrum',channels:'P channels',peaks:'Signal tracks',calls:'C channels',packets:'Packet log',grants:'Assignments',
 master:'Track register',aircraft:'Aircraft',fft:'FFT spectrum',waterfall:'Waterfall'}

// Keep only the size profiles for this arrangement. A recalled layout should
// leave other arrangements' remembered dividers alone.
export function snapshot(prefs){
 const {order,station,receiver,stacked=false,sizes={}}=prefs
 const suffix=layoutSuffix(prefs)
 const matching=Object.entries(sizes).filter(([key])=>key.replace(/^[^-]+-\d+/,'')===suffix)
 return {order,station,receiver,stacked,...(prefs.lengths?{lengths:prefs.lengths}:{}),sizes:Object.fromEntries(matching.sort(([a],[b])=>a.localeCompare(b)))}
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
 return {...prefs,stacked:false,order:visible.flat(),lengths:visible.map(row=>row.length)}
}
export function movePanel(prefs,rows,id,target,side){
 if(id===target||!prefs.order.includes(id))return prefs
 const i=rows.findIndex(row=>row.includes(target))
 if(i<0)return prefs
 const next=rows.map(row=>row.filter(item=>item!==id))
 if(side==='above'||side==='below')next.splice(i+Number(side==='below'),0,[id])
 else next[i].splice(next[i].indexOf(target)+Number(side==='right'),0,id)
 return arrange(prefs,next)
}
export const layoutSuffix=({order,lengths})=>'-'+order.join('-')+(lengths?'@'+lengths.join('.'):'')
