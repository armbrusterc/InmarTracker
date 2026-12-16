// Read-only checks against a running station. No RX, drive or layout changes.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import WS from 'ws'

for(const ip of ['127.0.0.1',...process.argv.slice(2)]){
 const origin='http://'+ip+':8787'
 const r=await fetch(origin)
 assert.equal(r.status,200)
 assert.ok(r.headers.get('content-security-policy').includes('ws://'+ip+':8787'))
 assert.equal((await fetch(origin+'/ui.js')).status,200)
 const legal=await (await fetch(origin+'/licenses')).text()
 assert.match(legal,/GNU GENERAL PUBLIC LICENSE/)
 assert.match(legal,/Copyright .*Meta Platforms/)
 const {files}=await (await fetch(origin+'/ui-source.json')).json()
 assert.ok(files['ui.tsx']&&files['package-lock.json']&&files['LICENSE'])
 assert.ok(!files['server.mjs']&&!files['station.json']&&!files['flight-admin.txt'])
 const list=originHeader=>fetch(origin+'/layouts',{method:'POST',headers:{origin:originHeader,'X-Station':'1'},body:'{"mode":"list"}'})
 assert.equal((await list('http://invalid.example')).status,403)
 const layouts=await list(origin)
 assert.equal(layouts.status,200)
 const ws=new WS('ws://'+ip+':8787',{origin})
 try{
  const [data]=await once(ws,'message',{signal:AbortSignal.timeout(6000)})
  const s=JSON.parse(data)
  assert.equal(s.layoutRevision,(await layouts.json()).revision)
  assert.equal(s.available,process.env.ENABLE_VOICE==='true')
  assert.ok(s.drivers.includes('plutosdr'))
  assert.ok(s.drivers.includes('rtlsdr'))
  assert.ok(s.drivers.includes('hackrf'))
  console.log(ip==='127.0.0.1'?'Local':'LAN',s.version,s.status,'site configured:',s.site.configured,'FANS:',s.libacars,'drive status:',s.drive.error?'unavailable':s.drive.moving?'moving':Number.isFinite(s.drive.az)?'stationary':'no telemetry')
 }finally{ws.close()}
}
