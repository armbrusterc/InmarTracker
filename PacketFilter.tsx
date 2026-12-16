import React,{createContext,useContext,useState} from 'react'

const Filter=createContext(null)
export function PacketFilter({profile,children}){
 const [selected,set]=useState(null)
 const active=selected?.profile===profile?selected:null
 React.useEffect(()=>set(null),[profile])
 function toggle(id,freq){
  set(active?.id===id?null:{id,freq,profile})
 }
 function controls(id,freq){
  return {
   'aria-pressed':active?.id===id,
   'data-packet-source':id,
   onClick:e=>{e.stopPropagation();toggle(id,freq)}
  }
 }
 return <Filter.Provider value={{active,controls,clear:()=>set(null)}}>{children}</Filter.Provider>
}
export const usePacketFilter=()=>useContext(Filter)
