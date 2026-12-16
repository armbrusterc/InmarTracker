import {driveIssue,targetIssue} from './pointing.mjs'

function near(az,el,target){
  return Math.abs(((az-target.az+540)%360)-180)<=0.5&&Math.abs(el-target.el)<=0.5
}

// One confirmed pointing command can authorize at most one profile change.
export function arrival(){
  let pending=null,message=''
  function cancel(reason){
    if(pending)message=reason
    pending=null
  }
  function arm(t,now=Date.now()){
    pending={id:t.id,az:t.az,el:t.el,until:now+180000,stable:0}
    message='Waiting for '+t.name+' before switching RX.'
  }
  function check(d,t,now=Date.now()){
    if(!pending)return
    if(now>=pending.until)return cancel('Arrival timed out. RX unchanged.')
    if(t?.id!==pending.id||targetIssue(t))return cancel('Target unavailable. RX unchanged.')
    if(d.blocked||d.error||!Number.isFinite(d.az)||!Number.isFinite(d.el))
      return cancel('Drive unavailable or interlocked. Automatic tuning cancelled.')
    if(Number.isFinite(d.setAz)&&Number.isFinite(d.setEl)&&!near(d.setAz,d.setEl,pending))
      return cancel('Drive setpoint changed. Automatic tuning cancelled.')
    const followsTarget=Number.isFinite(d.setAz)&&Number.isFinite(d.setEl)&&near(d.az,d.el,t)
    if(driveIssue(d)||(!near(d.az,d.el,pending)&&!followsTarget)){pending.stable=0;return}
    if(++pending.stable<2)return
    const id=pending.id
    pending=null
    message='Arrived at '+t.name+'. Applying RX plan.'
    return id
  }
  return {arm,check,cancel,report:text=>{message=text},snapshot:()=>({id:pending?.id,message})}
}
