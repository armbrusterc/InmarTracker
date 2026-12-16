import {plan} from './plan.mjs'
const original=plan.map(([hz])=>hz).sort((a,b)=>a-b)
export function label(hz,frequencies=original){
  const i=frequencies.indexOf(hz)
  return i<0?'P':'P'+(i+1)
}
export const trackerLabel=id=>'M'+id

// Alternate hues across adjacent P numbers. Keep the full number as a
// second identifier for dense bands and users with limited color vision.
const palette=[
  '#54ebc8','#ffac68','#81baff','#ff86b4','#d1eb68','#b19aff',
  '#5de4ff','#ff8975','#82ed99','#f2a1ff','#ffda61','#79a1ff',
  '#62d9a6','#ffa6dc','#93e2ff','#ffa447','#bbb4ff','#b4f78e',
  '#ff7f95','#40d4e2','#ffed96','#d391ff','#8af3eb','#ffc096'
]
export function pColor(name){
  const n=Number(name.slice(1))
  return n>0?palette[(n-1)%palette.length]:'#95acbf'
}

// Pool adjacent labels that would overlap, keeping the actual RF ticks fixed.
export function placePips(xs,width){
  if(!xs.length||width<=0)return []
  const capacity=Math.max(1,Math.floor((width-36)/36))
  const rows=Math.ceil(xs.length/capacity)
  const pitch=36/rows
  const blocks=[]
  xs.forEach((x,i)=>{
    blocks.push({mean:x-i*pitch,n:1})
    while(blocks.length>1&&blocks.at(-2).mean>blocks.at(-1).mean){
      const b=blocks.pop(),a=blocks.at(-1)
      a.mean=(a.mean*a.n+b.mean*b.n)/(a.n+b.n)
      a.n+=b.n
    }
  })
  const max=width-18-(xs.length-1)*pitch
  return blocks.flatMap(b=>Array(b.n).fill(Math.max(18,Math.min(max,b.mean))))
    .map((x,i)=>({x:x+i*pitch,row:i%rows}))
}

// Source frequency stays with the grant even when the P carrier leaves the passband.
export function grantSource(grant,frequencies){
  const name=label(grant.freq,frequencies)
  return {name,color:pColor(name)}
}
