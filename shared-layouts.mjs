import {validStacks,names,compatible,saveNamed,snapshot} from './layouts.mjs'

function validated(layout){
 const {order,station,receiver,stacked=false,lengths,sizes={}}=layout??{}
 const valid=n=>Number.isFinite(n)&&n>0&&n<=100000
 const check=ok=>{if(!ok)throw Error('Invalid panel arrangement or dimensions.')}
 check(Array.isArray(order)&&order.length&&order.every(id=>typeof id==='string'&&Object.hasOwn(names,id))&&new Set(order).size===order.length)
 check(compatible(order,"safetynet")||compatible(order,"aero"))
 check([station,receiver,stacked].every(v=>typeof v==='boolean'))
 if(lengths!==undefined)check(Array.isArray(lengths)&&lengths.every(n=>Number.isInteger(n)&&n>0)&&lengths.reduce((a,b)=>a+b,0)===order.length)
 check(sizes&&typeof sizes==='object'&&!Array.isArray(sizes))
 check(validStacks(layout))
 const result=snapshot(layout)
 for(const [key,values] of Object.entries(result.sizes)){
  check(/^(wide|medium|phone)-\d+-/.test(key)&&values&&typeof values==='object'&&!Array.isArray(values))
  for(const [k,v] of Object.entries(values)){
   if(key.startsWith('phone-'))check(order.includes(k)&&valid(v))
   else if(k==='heights')check(v&&Object.keys(v).length===order.length&&order.every(id=>valid(v[id])))
   else check(/^(rows|cols|band\d+)$/.test(k)&&Array.isArray(v)&&v.length<=Object.keys(names).length&&v.every(valid))
  }
 }
 return result
}

export function changeLayouts(store,request){
 const {mode,previous,name,layout,revision}=request
 let list=store.list
 if(mode==='import'){
  for(const row of request.rows){
   const data=validated(row.layout)
   const base=row.name.trim()
   let candidate=base,n=1
   while(true){
    const old=list.find(r=>r.name.toLowerCase()===candidate.toLowerCase())
    if(!old){list=saveNamed(list,candidate,data);break}
    if(JSON.stringify(old.layout)===JSON.stringify(data))break
    const suffix=' ('+(++n)+')'
    candidate=base.slice(0,40-suffix.length)+suffix
   }
  }
 }else{
  if(revision!==store.revision)throw Error('Shared layouts changed. Review the updated list and try again.')
  const old=list.find(row=>row.name===previous)
  if(mode!=='new'&&!old)throw Error('Layout no longer exists.')
  if(mode==='delete')list=list.filter(row=>row!==old)
  else if(mode==='new')list=saveNamed(list,name,validated(layout))
  else if(mode==='update')list=saveNamed(list,previous,validated(layout),previous)
  else if(mode==='rename')list=saveNamed(list,name,old.layout,previous)
  else throw Error('Unknown layout action.')
 }
 if(list.length>200)throw Error('The station can store up to 200 layouts.')
 return list===store.list?store:{revision:store.revision+1,list}
}
