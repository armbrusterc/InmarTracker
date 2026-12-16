import assert from 'node:assert/strict'
import {arrival} from '../arrival.mjs'
const target={name:'Test',visible:true,id:25153,az:359.95,el:40}
const at={az:0.05,el:40.2,setAz:0,setEl:40,moving:false}
const a=arrival()
a.arm(target)
assert.equal(a.check({...at,moving:true},target),undefined)
assert.equal(a.check(at,target),undefined)
assert.equal(a.check({...at,el:41},target),undefined)
assert.equal(a.check(at,target),undefined)
assert.equal(a.check(at,target),25153)
assert.equal(a.check(at,target),undefined)
for(const change of [{error:'timeout'},{blocked:'stow'},{setAz:20},{el:NaN}]){
  a.arm(target)
  a.check({...at,...change},target)
  assert.ok(!a.snapshot().id)
}
a.arm(target,0)
a.check(at,target,180001)
assert.ok(!a.snapshot().id)
a.arm(target)
a.cancel('Stopped')
assert.ok(!a.snapshot().id)
console.log('Arrival tolerance, wraparound, cancellation and interlocks passed')
a.arm(target)
const drift={...at,az:0.47}
const updated={...target,az:0.04}
assert.equal(a.check(drift,updated),undefined)
assert.equal(a.check(drift,updated),target.id)
