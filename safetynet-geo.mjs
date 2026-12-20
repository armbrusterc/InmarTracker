// SPDX-License-Identifier: GPL-3.0-only
// Bit fields: Inmarsat C SDM CD004, vol. 4 ch. 3 §3.10.1.7. The raw envelope
// contains one LES identifier before C3 and two checksum bytes after it.
// The SDM specifies rectangular extents in degrees and circular radius in NM.
const roman=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX','XXI']
const coastalSubjects={A:'Navigational warnings',L:'Other navigational warnings',B:'Meteorological warnings',E:'Meteorological forecasts'}
const rectangle=new Set([0x04,0x34])
const circle=new Set([0x14,0x24,0x44])

export function safetyNetArea(code,address){
 if(address.length!==(code&15)+3)return null
 const [a,b,c,d]=address.slice(1,-2)
 if(code===0x31||code===0x13){
   if(!roman[a])return null
   const label='NAVAREA / METAREA '+roman[a]
   if(code===0x31)return {kind:'named',label}
   const coastal=String.fromCharCode(b&0x7f),subject=coastalSubjects[String.fromCharCode(c&0x7f)]
   return {kind:'named',label:/^[A-Z]$/.test(coastal)?label+' · Coastal '+coastal:label,...(subject&&{subject})}
 }
 if(!rectangle.has(code)&&!circle.has(code))return null
 const lat=(a&127)*(a&128?-1:1),lon=b*(c&128?-1:1)
 if(Math.abs(lat)>90||Math.abs(lon)>180)return null
 if(rectangle.has(code)){
   const north=c&127,east=d
   if(!north||!east||lat+north>90)return null
   return {kind:'rectangle',south:lat,west:lon,north:lat+north,east:lon+east}
 }
 const radius=(c&127)*256+d
 return radius>0?{kind:'circle',lat,lon,radius}:null
}

const rad=Math.PI/180
const nauticalMilesPerRadian=3440.065
const unwrap=(value,near)=>value+360*Math.round((near-value)/360)

export function areaOutline(region){
 if(region?.kind==='rectangle'){
   const {south,west,north,east}=region
   return [[west,south],[east,south],[east,north],[west,north]]
 }
 if(region?.kind!=='circle')return []
 const {lat,lon,radius}=region
 const distance=radius/nauticalMilesPerRadian
 // The simple plotted footprint cannot represent a circle larger than a hemisphere.
 if(distance>=Math.PI/2)return []
 const sinLat=Math.sin(lat*rad),cosLat=Math.cos(lat*rad)
 const sd=Math.sin(distance),cd=Math.cos(distance),ring=[]
 for(let i=0;i<=96;i++){
   const bearing=i*Math.PI/48
   const value=Math.asin(Math.max(-1,Math.min(1,sinLat*cd+cosLat*sd*Math.cos(bearing))))
   const lng=lon+Math.atan2(Math.sin(bearing)*sd*cosLat,cd-sinLat*Math.sin(value))/rad
   ring.push([unwrap(lng,ring.at(-1)?.[0]??lon),value/rad])
 }
 const pole=lat+distance/rad>=90?90:lat-distance/rad<=-90?-90:0
 if(pole)ring.push([ring.at(-1)[0],pole],[ring[0][0],pole])
 return ring
}

export function areaView(outline){
 if(!outline.length)return [0,0,360,180]
 const xs=outline.map(([lon])=>lon+180),ys=outline.map(([,lat])=>90-lat)
 const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
 const width=Math.min(360,Math.max(42,(x1-x0)*1.4,(y1-y0)*2.1))
 const height=Math.min(180,Math.max(28,(y1-y0)*1.38,width/2.25))
 return [(x0+x1-width)/2,Math.max(0,Math.min(180-height,(y0+y1-height)/2)),width,height]
}

export const areaPath=outline=>outline.length?
  'M'+outline.map(([lon,lat])=>[(lon+180).toFixed(3),(90-lat).toFixed(3)].join(' ')).join('L')+'Z':''

// Match complete, hemisphere-qualified pairs. A bare limit such as "north
// of 65N, east of 5W" is not a reported position.
const component=digits=>String.raw`(\d{1,${digits}})(?:(\.\d+)\s*°?|(?:\s*[-°]\s*|\s+)(\d{2}(?:\.\d+)?)(?:(?:\s*['′]\s*|[-\s]+)(\d{2}(?:\.\d+)?)\s*["″]?|['′])?)\s*`
const pair=new RegExp(String.raw`\b${component(2)}([NS])[\s,;/]+(?:(?:LON(?:G(?:ITUDE)?)?)\b[\s.:]*)?${component(3)}([EW])\b`,'gi')
function coordinate([deg,decimal,min,sec,hem],limit){
 if(+min>=60||+sec>=60||(sec&&min.includes('.')))return null
 const value=decimal?Number(deg+decimal):+deg+Number(min)/60+Number(sec||0)/3600
 return value<=limit?value*(/[SW]/i.test(hem)?-1:1):null
}

export function messagePositions(body=''){
 const points=[]
 const rigList=/\bRIG\s*LIST\b/i.test(body)
 const beacon=/\b(?:EPIRB|ELT|PLB|EMERGENCY LOCATOR TRANSMITTER|DISTRESS BEACON)\b/i.test(body)
 for(const match of body.matchAll(pair)){
  const lat=coordinate(match.slice(1,6),90),lon=coordinate(match.slice(6,11),180)
  if(lat==null||lon==null||/[.\d+-]/.test(body[match.index-1]||''))continue
  const raw=match[0],start=match.index,end=start+raw.length
  const rig=rigList&&body.slice(end,end+90).match(/^[ \t]*[-–—][ \t]*([^\r\n]+)/)?.[1].trim()
  const label=rig||(!points.length&&beacon?'Beacon position':'Position '+(points.length+1))
  points.push({lat,lon,raw,start,end,label})
 }
 return points
}

// Keep positions on the same wrapped copy as the broadcast footprint.
export function messageView(outline,points,focus=-1){
 if(!points.length)return areaView(outline)
 const selected=points[focus]
 const reference=selected?.lon??outline[0]?.[0]??points[0].lon
 const coords=selected?[[selected.lon,selected.lat]]:[
   ...outline,...points.map(({lon,lat})=>[unwrap(lon,reference),lat])]
 const xs=coords.map(([x])=>x+180),ys=coords.map(([,y])=>90-y)
 const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
 const width=Math.max(selected?2:5,(x1-x0)*1.4,(y1-y0)*2.1)
 const height=Math.max((y1-y0)*1.4,width/2)
 if(width>=360||height>=180)return areaView([])
 return [(x0+x1-width)/2,Math.max(0,Math.min(180-height,(y0+y1-height)/2)),width,height]
}
