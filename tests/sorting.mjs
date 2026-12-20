// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import {ordered} from '../sorting.mjs'
import {terminalRegistry} from '../terminals.mjs'

const rows=Object.freeze([{id:'P10',time:400,count:3},{id:'P2',time:400,count:11},{id:'P1',time:1,count:0},{id:'P3'}])
const ids=list=>list.map(r=>r.id)
assert.deepEqual(ids(ordered(rows,'id')),['P1','P2','P3','P10'])
assert.deepEqual(ids(ordered(rows,r=>r.count,-1)),['P2','P10','P1','P3'])
assert.deepEqual(ids(ordered(rows,'time',1,true)),['P1','P2','P10','P3'])
assert.deepEqual(ids(ordered(rows,'time',-1,true)),ids(rows))
assert.deepEqual(ids(ordered([{id:'P8',time:500},...rows],'time',1,true)),['P1','P2','P10','P8','P3'])
const registry=terminalRegistry(':memory:')
try{
 for(let i=1;i<=53;i++)registry.record(String(i).padStart(6,'0'),{type:'A3',time:i,name:'Poll',frame:i,bytes:12},'LES',null)
 const list=options=>registry.request({mode:'list',...options}).rows
 assert.equal(list({sort:'RX',dir:1})[0].last,1)
 assert.equal(list({sort:'RX',dir:1,offset:50})[0].last,51)
 assert.equal(list({sort:'ID',dir:-1})[0].number,53)
 assert.equal(list({sort:'Vessel',dir:1}).length,50)
 assert.equal(list({sort:'__proto__'})[0].last,53)
 assert.equal(list({sort:'last; DROP TABLE terminals'})[0].last,53)
}finally{registry.close()}
console.log('Natural sorting, RX ties, missing values and cross-page terminal sorting passed')
