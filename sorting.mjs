// SPDX-License-Identifier: GPL-3.0-only
const natural=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
const missing=v=>v==null||v===''||Number.isNaN(v)
export function ordered(rows,read,dir=1,reverseTies=false){
 if(!read)return rows
 return rows.map((row,i)=>({row,i,value:typeof read==='function'?read(row):row[read]}))
  .sort(({value:a,i},{value:b,i:j})=>{
    if(missing(a)||missing(b))return Number(missing(a))-Number(missing(b))
    const cmp=typeof a==='number'&&typeof b==='number'?a-b:natural.compare(String(a),String(b))
    return cmp*dir||(reverseTies&&dir===1?j-i:i-j)
  }).map(entry=>entry.row)
}
