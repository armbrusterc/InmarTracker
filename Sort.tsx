// SPDX-License-Identifier: GPL-3.0-only
import React,{useState} from 'react'
import {ordered} from './sorting.mjs'

// The source arrays also drive tracking and retention. Sort only the view.
export function useSort(columns:Record<string,string|((r:any)=>any)>,initial='RX',direction=initial==='RX'?-1:1,onChange?:()=>void){
 const [{key,dir},set]=useState({key:initial,dir:direction})
 const rx=k=>k==='RX'||k==='UTC'
 function button(k:string){
  const active=k===key
  const next=active?-dir:rx(k)?-1:1
  const hint=rx(k)?(next===1?'Oldest first':'Newest first'):(next===1?'Ascending':'Descending')
  return <button type="button" className="sort-key" key={k} aria-pressed={active}
    aria-label={k+(active?(dir===1?', ascending':', descending'):'')+'. '+hint}
    title={(rx(k)?'Reception order':k)+' · '+hint}
    onClick={()=>{set({key:k,dir:next});onChange?.()}}>{k}{active&&<span aria-hidden="true">{dir===1?'↑':'↓'}</span>}</button>
 }
 const keys=Object.keys(columns)
 return {key,dir,button,
  rows:(rows:any[]=[])=>ordered(rows,columns[key],dir,rx(key)),
  bar:<div className="sort-bar" role="group" aria-label="Sort by">{keys.map(button)}</div>,
  head:<thead><tr>{keys.map(k=><th key={k} scope="col" aria-sort={key!==k?'none':dir===1?'ascending':'descending'}>{button(k)}</th>)}</tr></thead>}
}
