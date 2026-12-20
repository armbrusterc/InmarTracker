// SPDX-License-Identifier: GPL-3.0-only
// One instance per tuning session. Reset the measurement window on connection
// changes, but retain the watchdog history until the next deliberate RX start.
export function receiverHealth(bytesPerSecond,blockMs=0,clock=()=>performance.now()){
  let restarts=0,nextRestart=0,lastPercent=null
  let bytes,last,points,slowSince,current
  function reset(){
    bytes=0
    last=null
    points=[]
    slowSince=null
    current={level:'measuring'}
  }
  reset()
  function feed(length){
    bytes+=length
    last=clock()
    if(!points.length)points.push({time:last,bytes})
  }
  function tick(){
    if(last===null)return false
    const now=clock()
    // Use delivery timestamps so a normal gap between large refills does
    // not look like a shortfall. Include silence when a refill is overdue.
    const end=now-last>Math.max(1000,blockMs*1.6)?now:last
    while(points.length>1&&points[1].time<=end-10000)points.shift()
    const first=points[0]
    if(last-points.at(-1).time>=500)points.push({time:last,bytes})
    const elapsed=end-first.time
    if(elapsed<10000)return false
    const ratio=(bytes-first.bytes)*1000/(elapsed*bytesPerSecond)
    const percent=Math.round(ratio*1000)/10
    const level=ratio>=.98?'good':ratio>=.90?'warn':'bad'
    if(level!=='bad')slowSince=null
    else slowSince??=now
    const slowSeconds=slowSince===null?0:Math.floor((now-slowSince)/1000)
    current={level,percent,slowSeconds}
    if(slowSeconds<20||now<nextRestart)return false
    restarts++
    lastPercent=percent
    nextRestart=now+120000
    return true
  }
  function snapshot(){
    return {...current,restarts,lastPercent,cooldown:Math.max(0,Math.ceil((nextRestart-clock())/1000))}
  }
  return {feed,tick,reset,snapshot}
}

export function aeroHealth(a,receiving,now=Date.now()){
  const channels=a?.channels??[]
  const live=channels.filter(c=>c.live).length
  const last=channels.reduce((t,c)=>Math.max(t,c.last||0),0)
  const age=last?Math.max(0,Math.floor((now-last)/1000)):null
  const lost=channels.filter(c=>c.confirmed&&!c.live&&c.last&&now-c.last>=12000).length
  if(!receiving)return {label:'Standby',age}
  if(a?.error)return {label:'Worker fault',level:'bad',age}
  if(!channels.length)return {label:'Outside plan',age}
  if(lost)return {label:live?lost+' P stale':'Lock lost',level:'warn',age}
  return {label:live?'Locked':'Searching',level:live?'good':undefined,age}
}
