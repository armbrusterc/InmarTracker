// Sizes are stored as proportions so the same layout scales with the window.
export const step=16
export function shift(sizes,index,delta,limits){
  const next=sizes.slice()
  const roomLeft=Math.max(0,sizes[index]-limits[index])
  const roomRight=Math.max(0,sizes[index+1]-limits[index+1])
  const amount=Math.max(-roomLeft,Math.min(roomRight,Math.round(delta/step)*step))
  next[index]+=amount
  next[index+1]-=amount
  return next
}

export function template(sizes,limits){
  if(!Array.isArray(sizes)||sizes.length!==limits.length||sizes.some(n=>!Number.isFinite(n)||n<=0))return
  const total=sizes.reduce((a,b)=>a+b,0)
  return sizes.map((n,i)=>'minmax('+limits[i]+'px,'+(n/total)+'fr)').join(' ')
}

// A spanning panel can only resize where there is a neighboring grid track.
export function edges(matrix,name){
  const xs=[],ys=[]
  matrix.forEach((row,y)=>row.forEach((cell,x)=>{
    if(cell===name){xs.push(x);ys.push(y)}
  }))
  if(!xs.length)return []
  const x=[],y=[]
  if(Math.min(...xs)>0)x.push({side:'w',x:Math.min(...xs)-1})
  if(Math.max(...xs)<matrix[0].length-1)x.push({side:'e',x:Math.max(...xs)})
  if(Math.min(...ys)>0)y.push({side:'n',y:Math.min(...ys)-1})
  if(Math.max(...ys)<matrix.length-1)y.push({side:'s',y:Math.max(...ys)})
  return [...x,...y,...x.flatMap(a=>y.map(b=>({side:b.side+a.side,x:a.x,y:b.y})))]
}

// Horizontal dividers are local to each row. A tall panel joins the
// corresponding columns only across the rows it physically spans.
export function bands(matrix,areas,order){
  const bands={}
  let first=0
  matrix.forEach((row,i)=>{
    if(i&& !row.some(cell=>matrix[i-1].includes(cell)))first=i
    const cells=[...new Set(row)]
    for(const [index,area] of cells.entries()){
      const id=order[areas.indexOf(area)]
      if(bands[id])bands[id].end=i+2
      else bands[id]={start:i+1,end:i+2,key:'band'+first,index,
        ids:cells.map(c=>order[areas.indexOf(c)])}
    }
  })
  return bands
}

export function rowPlacement(band,sizes,width,gap){
  const weights=sizes[band.key]
  if(!width||!Array.isArray(weights)||weights.length!==band.ids.length||
    weights.some(n=>!Number.isFinite(n)||n<=0))return {}
  const available=width-gap*(weights.length-1)
  const widths=Array(weights.length).fill(0)
  let free=available,remaining=weights.reduce((a,b)=>a+b,0)
  for(const i of weights.map((_,i)=>i).sort((a,b)=>weights[a]-weights[b])){
    widths[i]=Math.max(Math.min(270,available/weights.length),free*weights[i]/remaining)
    remaining-=weights[i]
    free-=widths[i]
  }
  return {gridArea:band.start+' / 1 / '+band.end+' / -1',
    left:widths.slice(0,band.index).reduce((a,b)=>a+b+gap,0),width:widths[band.index]}
}

// Place each panel immediately below the lowest earlier panel it overlaps.
// A height change can move panels down without stretching their neighbors.
export function packPanels(groups,sizes,width,gap){
 const boxes={}
 let height=0
 for(const [id,band] of Object.entries(groups)){
  const {left,width:w}=rowPlacement(band,sizes,width,gap)
  const h=sizes.heights[id]
  if(!Number.isFinite(left)||!Number.isFinite(w)||!(h>0))return
  let top=0
  for(const other of Object.values(boxes)){
   if(left<other.left+other.width-.5&&left+w>other.left+.5)
    top=Math.max(top,other.top+other.height+gap)
  }
  boxes[id]={position:'absolute',gridArea:'auto',left,top,width:w,height:h}
  height=Math.max(height,top+h)
 }
 return {boxes,height}
}
