import {names,arrange,splitRows,movePanel,layoutSuffix} from './layouts.mjs'
import {useSavedLayouts} from './SavedLayouts'
import {Resizers,PhoneResizer} from './Resize'
import {template,bands,rowPlacement,packPanels} from './resize.mjs'
import React,{createContext,useContext,useState} from 'react'

const plots=['scope','fft','waterfall']
const slots=Object.keys(names).slice(0,6)
const defaults={order:slots,station:true,receiver:true}
const key='inmar.workspace.v2'
function readOrder(){
 try{
  const saved=JSON.parse(localStorage.getItem(key)||'null')
  const order=saved?.order??JSON.parse(localStorage.getItem('inmar.panelOrder.v1')||'null')
  if(Array.isArray(order)&&order.length&&new Set(order).size===order.length&&order.every(id=>Object.hasOwn(names,id)))
    return {...defaults,...saved,order}
 }catch{}
 return defaults
}
const Layout=createContext(null)
export function useVisible(id){return useContext(Layout).prefs.order.includes(id)}
export function Workspace({children}){
 const [prefs,set]=useState(readOrder)
 const {order}=prefs
 const [source,select]=useState('')
 const [target,hover]=useState(null)
 const [view,resize]=useState(mode)
 React.useEffect(()=>{
  const change=()=>resize(mode())
  window.addEventListener('resize',change)
  return ()=>window.removeEventListener('resize',change)
 },[])
 const cancel=()=>{select('');hover(null)}
 function save(next){
  set(next)
  try{localStorage.setItem(key,JSON.stringify(next))}catch{}
  cancel()
 }
 function swap(a,b){
  if(!a||!b||a===b)return cancel()
  save({...prefs,order:order.map(id=>id===a?b:id===b?a:id)})
 }
 function toggle(id){
  if(order.includes(id)&&order.length===1)return
  if(prefs.lengths){
   const next=splitRows(order,prefs.lengths).map(row=>row.filter(k=>k!==id))
   if(!order.includes(id)){
    if(next.at(-1).length>=3)next.push([])
    next.at(-1).push(id)
   }
   return save(arrange(prefs,next))
  }
  save({...prefs,order:order.includes(id)?order.filter(k=>k!==id):[...order,id]})
 }
 const classic=!prefs.lengths&&order.length===6&&slots.every(id=>order.includes(id))
 const wide=view==='wide'
 const stacked=prefs.stacked&&order.length===2&&order.includes('fft')&&order.includes('waterfall')
 const count=stacked||order.length===1?1:wide&&order.length>=5?3:2
 const rows=prefs.lengths?splitRows(order,prefs.lengths):classic&&wide?splitRows(order,[2,3,1]):
  Array.from({length:Math.ceil(order.length/count)},(_,i)=>order.slice(i*count,(i+1)*count))
 function drop(id,over){
  if(!over)return cancel()
  if(over.side==='swap')return swap(id,over.id)
  save(movePanel(prefs,rows,id,over.id,over.side))
 }
 const slot=id=>slots[order.indexOf(id)]
 return <Layout.Provider value={{rows,view,drop,slot,source,target,select,hover,swap,cancel,save,prefs,toggle,classic}}>
 <div className="workspace" data-spectrum={slot('scope')} data-peaks={slot('peaks')}
 data-station={prefs.station} data-receiver={prefs.receiver}
 onKeyDown={e=>{if(e.key==='Escape')cancel()}}>
 {children}
 </div></Layout.Provider>
}

// Fill each row completely, giving the first panel the extra columns.
function grid(lines,cols){
 const rows=lines.length
 const areas=[],heights=[],matrix=[]
 let minimum=0
 for(let i=0;i<rows;i++){
  const row=lines[i]
  const plot=row.some(id=>plots.includes(id))
  const min=row.includes('scope')?280:plot?235:row.includes('peaks')?174:145
  minimum+=min
  heights.push('minmax('+min+'px,'+(plot?1.6:1)+'fr)')
  const cells=[...Array(cols-row.length).fill(row[0]),...row]
  matrix.push(cells)
  areas.push('"'+cells.join(' ')+'"')
 }
 return {matrix,style:{'--minimum':'calc('+minimum+'px + '+(rows-1)+' * var(--gap))',gridTemplateAreas:areas.join(' '),gridTemplateColumns:'repeat('+cols+',minmax(0,1fr))',gridTemplateRows:heights.join(' ')}}
}
const Sizes=createContext(null)
const mode=()=>window.innerWidth<700?'phone':window.innerWidth<1080?'medium':'wide'
export function Dashboard({children}){
 const {classic,prefs,save,rows,view}=useContext(Layout)
 const {order}=prefs
 const [draft,preview]=useState(null)
 const ref=React.useRef(null)
 const [bounds,measure]=useState({width:0,gap:0})
 React.useLayoutEffect(()=>{
  const el=ref.current
  const update=()=>{
   const width=el.clientWidth,gap=parseFloat(getComputedStyle(el).columnGap)
   measure(old=>old.width===width&&old.gap===gap?old:{width,gap})
  }
  update()
  const observer=new ResizeObserver(update)
  observer.observe(el)
  return ()=>observer.disconnect()
 },[])
 React.useEffect(()=>preview(null),[view])
 const phone=view==='phone',wide=view==='wide'
 const capacity=Math.max(wide?4:2,Math.floor(bounds.width/250))
 const lines=rows.flatMap(row=>Array.from({length:Math.ceil(row.length/capacity)},(_,i)=>row.slice(i*capacity,(i+1)*capacity)))
 const cols=classic?(wide?3:2):Math.max(...lines.map(row=>row.length))
 const layout=view+'-'+cols+layoutSuffix(prefs)
 // Use the other desktop/tablet width profile when the row geometry matches.
 const fallback=(wide?'medium':'wide')+'-'+cols+layoutSuffix(prefs)
 const saved=prefs.sizes?.[layout]||(!phone&&prefs.sizes?.[fallback])||{}
 const sizes={...saved,...draft}
 function commit(next){
  save({...prefs,sizes:{...prefs.sizes,[layout]:{...saved,...next}}})
 }
 const areas=classic?slots:order
 const custom=classic?null:grid(lines,cols)
 const style=custom?.style??{}
 const matrix=classic?(wide?
  [['scope','scope','channels'],['peaks','calls','packets'],['peaks','grants','packets']]:
  [['scope','channels'],['peaks','calls'],['packets','grants']]):
  custom.matrix
 const limits={
  cols:Array(cols).fill(Math.min(270,bounds.width/cols-bounds.gap)),
  rows:matrix.map(row=>Math.max(...row.map(area=>{
   const id=order[areas.indexOf(area)]
   const span=matrix.filter(r=>r.includes(area)).length
   if(id==='scope')return 220/span
   if(plots.includes(id))return 188
   if(id==='peaks'&&span===1)return 136
   return 96
  })))
 }
 if(!phone){
  const width=template(sizes.cols,limits.cols),height=template(sizes.rows,limits.rows)
  if(width)style.gridTemplateColumns=width
  if(height)style.gridTemplateRows=height
 }
 const groups=bands(matrix,areas,order)
 const placements=prefs.lengths?{...Object.fromEntries(lines.map((row,i)=>['band'+i,row.map(()=>1)])),...sizes}:sizes
 const packed=!phone&&bounds.width&&sizes.heights&&packPanels(groups,placements,bounds.width,bounds.gap)
 if(packed)Object.assign(style,{minHeight:packed.height+12,flex:'0 0 auto',height:packed.height+12,gridTemplateRows:'none',gridTemplateAreas:'none',gridTemplateColumns:'none'})
 const place=id=>phone||!groups[id]?{}:packed?packed.boxes[id]:rowPlacement(groups[id],placements,bounds.width,bounds.gap)
 return <Sizes.Provider value={{phone,sizes,commit,preview,place}}>
 <div ref={ref} className={'dashboard'+(classic?'':' custom')} style={style}>
 {children}
 <Resizers key={layout} {...{matrix,limits,order,names,areas,phone,commit,preview,groups,place}}/>
 </div></Sizes.Provider>
}
export function PanelPicker({revision}){
 const {save,prefs,toggle,rows}=useContext(Layout)
 const {order}=prefs
 const {quick,manager}=useSavedLayouts(names,prefs,save,revision)
 return <>
 <div className="layout-tools">{quick}
 <button className="panel-picker" popoverTarget="panel-menu">Panels · {order.length} ▾</button></div>
 <div popover="auto" id="panel-menu">
 <nav><strong>Workspace</strong><button popoverTarget="panel-menu" popoverTargetAction="hide">Done</button></nav>
 {manager}
 <small>QUICK LAYOUTS</small>
 <div className="presets">
 <button onClick={()=>save({...prefs,lengths:undefined,order:['scope','master']})}>Monitor</button>
 <button onClick={()=>save({...prefs,lengths:undefined,stacked:false,order:['fft','waterfall','master','packets']})}>Split plots</button>
 <button onClick={()=>save({...prefs,lengths:undefined,stacked:true,order:['fft','waterfall']})}>Stack plots</button>
 <button onClick={()=>save({...prefs,lengths:undefined,order:['master']})}>Trackers only</button>
 <button style={{flexBasis:'100%'}} onClick={()=>save(arrange(prefs,[['waterfall','packets'],...rows.map(row=>row.filter(id=>!['waterfall','packets'].includes(id)))]))}>Waterfall + Packets on top</button>
 </div>
 <div className="resize-tip">Drag ⠿ to a side to insert, top or bottom to create a row, or center to swap. Drag borders to resize.</div>
 <small>ROW PLACEMENT</small>
 <div className="row-picker">{rows.map((row,i)=>row.map(id=><label key={id}>{names[id]}
 <select aria-label={'Row for '+names[id]} value={i} onChange={e=>{
  const n=Number(e.target.value)
  if(rows[n])save(movePanel(prefs,rows,id,rows[n].at(-1),'right'))
  else save(arrange(prefs,[...rows.map(row=>row.filter(k=>k!==id)),[id]]))
 }}>
 {rows.map((_,n)=><option key={n} value={n}>Row {n+1}</option>)}
 <option value={rows.length} disabled={row.length===1&&i===rows.length-1}>New row</option>
 </select></label>))}</div>
 <small>VISIBLE PANELS</small>
 {Object.entries(names).map(([id,title])=><label key={id}>
 <input type="checkbox" checked={order.includes(id)} disabled={order.length===1&&order.includes(id)} onChange={()=>toggle(id)}/>
 {id==='scope'?'Spectrum · FFT + waterfall':title}</label>)}
 <small>CONTROLS</small>
 {['station','receiver'].map(id=><label key={id}><input type="checkbox" checked={prefs[id]} onChange={()=>save({...prefs,[id]:!prefs[id]})}/>
 {id==='station'?'Station and drive':'Receiver'}</label>)}
 <button className="reset-layout" onClick={()=>save({...prefs,sizes:{}})}>Reset all panel sizes</button>
 <button className="reset-layout" onClick={()=>save(defaults)}>Reset layout</button>
 </div></>
}
export function Panel({id,children}){
 const {slot,source,target,prefs:{order},classic}=useContext(Layout)
 const {phone,sizes,commit,preview,place}=useContext(Sizes)
 return <article className={plots.includes(id)?(id==='scope'?'scope':'scope '+id):'panel '+(id==='peaks'?'peak-list':id)}
 data-sized={phone&&!!sizes[id]||undefined} hidden={!order.includes(id)} data-panel={id} data-moving={source===id||undefined} data-drop={target?.id===id?target.side:undefined}
 style={{gridArea:classic?slot(id):id,order:order.indexOf(id),height:phone?sizes[id]:undefined,...place(id)}}>{children}
 {phone&&<PhoneResizer title={names[id]} commit={v=>commit({[id]:v.height})}
 preview={v=>preview(v?{[id]:v.height}:null)}/>}</article>
}
export function Grip({id}){
 const {source,select,hover,swap,drop,cancel}=useContext(Layout)
 const drag=React.useRef(null)
 function hit(e){
  const el=document.elementsFromPoint(e.clientX,e.clientY).find(el=>el.matches('[data-panel]')) as HTMLElement
  if(!el||el.dataset.panel===id)return null
  const rect=el.getBoundingClientRect()
  const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
  const side=y<.23?'above':y>.77?'below':x<.3?'left':x>.7?'right':'swap'
  return {id:el.dataset.panel,side}
 }
 const choose=()=>source?swap(source,id):select(id)
 return <button className="grip" aria-label={'Move '+names[id]} aria-pressed={source===id}
 title="Drop left or right to insert, top or bottom for a new row, center to swap. Esc cancels."
 onPointerDown={e=>{
  if(!e.isPrimary||e.button!==0)return
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.current={x:e.clientX,y:e.clientY,pointer:e.pointerId,moving:false}
 }}
 onPointerMove={e=>{
  const d=drag.current
  if(!d||d.pointer!==e.pointerId)return
  if(!d.moving&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return
  d.moving=true
  select(id)
  const over=hit(e)
  hover(over)
 }}
 onPointerUp={e=>{
  const d=drag.current
  if(!d||d.pointer!==e.pointerId)return
  drag.current=null
  if(d.moving)drop(id,hit(e))
  else choose()
 }}
 onLostPointerCapture={()=>{if(drag.current){drag.current=null;cancel()}}}
 onKeyDown={e=>{if(e.key==='Escape')drag.current=null}}
 onClick={e=>{if(!e.detail)choose()}}>⠿</button>
}
