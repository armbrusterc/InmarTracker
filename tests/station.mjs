import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {readConfig,enabled,publicSite,updated} from '../station.mjs'
import {parseCatalog,look,catalog} from '../orbits.mjs'

const text=`INMARSAT 4-F3
1 33278U 08039A   26349.49652682 -.00000120  00000+0  00000+0 0  9991
2 33278   4.4691  32.0174 0003054 236.5605 256.3283  1.00271468 48364`
const alpha=`ALPHASAT
1 39215U 13038A   26349.59209520  .00000156  00000+0  00000+0 0  9991
2 39215   3.0064   0.0451 0001991 257.5568  64.6681  1.00272613 45836`
const site=updated({rx:'bridge'},{lat:38,lon:-90,alt:100,agl:10,driveEnabled:false,drive:'drive.local'})
assert.equal(site.rx,'bridge')
assert.equal(publicSite(site).rx,undefined)
assert(!enabled(site))
assert(enabled({drive:'drive.local'}))
assert(!publicSite({}).configured)
for(const invalid of [{lat:91},{lon:-181},{alt:null},{agl:-1},{driveEnabled:true,drive:''}]){
  assert.throws(()=>updated(site,{...site,...invalid}))
}
const rows=parseCatalog(text+'\n'+text.replace('4-F3','R/B'))
assert.equal(rows.length,1)
assert.throws(()=>parseCatalog(text.replace('48364','48365')))
const time=new Date('2026-12-15T18:00:00Z')
const observe=changes=>look(rows[0],{...site,...changes},time)
assert(observe({}).visible)
assert(!observe({lon:90}).visible)
assert(observe({}).range<observe({agl:0}).range)
assert.equal(observe({}).range,observe({alt:110,agl:0}).range)
assert.equal(look(rows[0],site,new Date(+time+9*86400000)),null)

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'inmar-'))
const file=path.join(dir,'cache.json')
const clock=Date.now
try{
  Date.now=()=>+time
  let calls=0
  const download=async url=>{
    calls++
    return new Response(url.includes('ALPHASAT')?alpha:text)
  }
  const config=readConfig(file)
  const db=catalog(config,file,download)
  await db.refresh()
  assert.equal(calls,0)
  Object.assign(config,site)
  await db.refresh()
  await db.refresh(true)
  assert.equal(calls,2)
  assert.equal(db.snapshot(time).all.length,2)
  Date.now=()=>+time+7*3600000
  const offline=catalog(site,file,async()=>{throw Error('offline')})
  await offline.refresh()
  assert.match(offline.snapshot(time).error,/offline/)
  assert.deepEqual(offline.snapshot(time).all,db.snapshot(time).all)
}finally{
  Date.now=clock
  fs.rmSync(dir,{recursive:true,force:true})
}
console.log('Station settings, antenna height, visibility and orbit cache checks passed')
