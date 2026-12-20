import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import net from 'node:net'
import http from 'node:http'
import {once} from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import WS from 'ws'
import {startPath} from '../tuning.mjs'

// Isolated server with no station file or drive, using a fake RTL_TCP source.
const dir=fs.mkdtempSync('build/return-')
const radio=net.createServer()
let child
try{
  radio.listen(0,'127.0.0.1')
  await once(radio,'listening')
  const frequencies=[]
  radio.on('connection',socket=>{
    socket.on('error',()=>{})
    socket.write(Buffer.concat([Buffer.from('RTL0'),Buffer.alloc(8)]))
    let bytes=Buffer.alloc(0)
    socket.on('data',chunk=>{
      bytes=Buffer.concat([bytes,chunk])
      if(bytes.length<25)return
      assert.equal(bytes[20],3)
      assert.equal(bytes.readInt32BE(21),0)
      frequencies.push(bytes.readInt32BE(11))
      socket.write(Buffer.alloc(256*1024,128))
    })
  })
  const probe=net.createServer().listen(0,'127.0.0.1')
  await once(probe,'listening')
  const port=probe.address().port
  probe.close()
  for(const file of fs.readdirSync('.').filter(f=>/\.(mjs|tsx)$/.test(f)||['package.json','profiles.json','index.html'].includes(f)))
    fs.copyFileSync(file,path.join(dir,file))
  for(const file of ['LICENSE','NOTICE','THIRD_PARTY.md','licenses','tools/import-profiles.py','package-lock.json'])
    fs.cpSync(file,path.join(dir,file),{recursive:true})
  fs.writeFileSync(dir+'/server.mjs',fs.readFileSync('server.mjs','utf8').replaceAll('8787',String(port)))
  // Only the disposable server sees these simulated station and drive modules.
  fs.writeFileSync(dir+'/station.json',JSON.stringify({lat:38,lon:-90,drive:'mock.local'}))
  fs.writeFileSync(dir+'/orbits.mjs',`export function catalog(){return {
    refresh:async()=>{},snapshot:()=>({all:[{name:'Test',id:25153,az:137,el:38,visible:true}]})
  }}`)
  fs.writeFileSync(dir+'/drive.mjs',`let n=0
    export async function point(target){n=1;return target()}
    export async function stop(){n=0}
    export async function telemetry(){
      if(n)n++
      return {az:n>2?137:201,el:38,moving:n===2,setAz:137,setEl:38}
    }`)
  const fft=process.platform==='win32'?'build/Release/spectrum.exe':'build/spectrum'
  fs.mkdirSync(path.dirname(path.join(dir,fft)),{recursive:true})
  fs.copyFileSync(fft,path.join(dir,fft))
  const env={...process.env}
  env.INMAR_DATA_DIR='.'
  env.INMAR_HTTPS_ORIGIN='https://aim.test'
  env.INMAR_RESUME='sample.json'
  fs.writeFileSync(dir+'/sample.json',JSON.stringify({hz:1545500000,gain:190,air:{aircraft:[
    {kind:'ACARS',reg:'N123AB',body:'Sample',time:1}
  ]}}))
  fs.writeFileSync(dir+'/flight.mjs',`export function flightLookup(){
    return async ({reg})=>({aircraft:{reg,model:'Sample Jet'},notes:[]})
  }`)
  child=spawn(process.execPath,['server.mjs'],{cwd:dir,env,stdio:['ignore','pipe','inherit']})
  await once(child.stdout,'data',{signal:AbortSignal.timeout(10000)})
  const origin='http://127.0.0.1:'+port
  // Simulate a local HTTPS reverse proxy that preserves the browser Host.
  const proxyGet=host=>new Promise((resolve,reject)=>{
    http.get(origin,{headers:{host}},r=>{r.resume();resolve(r)}).on('error',reject)
  })
  const proxied=await proxyGet('aim.test')
  assert.equal(proxied.statusCode,200)
  assert.match(proxied.headers['content-security-policy'],/wss:\/\/aim\.test/)
  assert.equal((await proxyGet('other.test')).statusCode,403)
  const socketFor=scheme=>new WS('ws://127.0.0.1:'+port,{origin:scheme+'://aim.test',headers:{Host:'aim.test'}})
  const secure=socketFor('https')
  await once(secure,'open',{signal:AbortSignal.timeout(3000)})
  secure.close()
  await once(socketFor('http'),'error',{signal:AbortSignal.timeout(3000)})
  async function post(route,body){
    const r=await fetch(origin+'/'+route,{method:'POST',body:JSON.stringify(body),headers:{origin,'X-Station':'1'}})
    assert.equal(r.status,200,await r.text())
  }
  const original=1545500000
  const settings={device:'rtl_tcp',selector:'127.0.0.1:'+radio.address().port,rate:2400000,gain:197,hz:original,bw:0,ppm:-3,agc:true}
  const legal=await (await fetch(origin+'/licenses')).text()
  assert.ok(legal.includes('NO WARRANTY')&&legal.includes('/ui-source.json')&&legal.includes('libcorrect'))
  const {files}=await (await fetch(origin+'/ui-source.json')).json()
  assert.equal(files['ui.tsx'],fs.readFileSync('ui.tsx','utf8'))
  assert.ok(!files['server.mjs']&&!files['station.json']&&!files['flight-provider.json'])
  const code=fs.readFileSync(dir+'/flight-admin.txt','utf8').trim()
  const provider={id:'fa',key:'sample-test-key',limit:10,automatic:false}
  const denied=await fetch(origin+'/flight-provider',{method:'POST',headers:{origin,'X-Station':'1'},body:JSON.stringify(provider)})
  assert.equal(denied.status,409)
  await post('flight-provider',{...provider,code})
  await post('auto-enrich?enabled=yes')
  assert.equal(JSON.parse(fs.readFileSync(dir+'/channel-observations.json')).autoEnrich,true)
  // Let the station work before either viewer connects.
  await new Promise(r=>setTimeout(r,1200))
  child.kill()
  await once(child,'exit')
  fs.writeFileSync(dir+'/flight.mjs',`export function flightLookup(){
    return async ()=>{throw Error('Unexpected lookup after restart')}
  }`)
  child=spawn(process.execPath,['server.mjs'],{cwd:dir,env,stdio:['ignore','pipe','inherit']})
  await once(child.stdout,'data',{signal:AbortSignal.timeout(10000)})
  await new Promise(r=>setTimeout(r,800))
  const viewers=await Promise.all([1,2].map(async()=>{
    const ws=new WS('ws://127.0.0.1:'+port,{origin})
    const view={ws}
    ws.on('message',(b,binary)=>{if(!binary)view.state=JSON.parse(b)})
    await once(ws,'message',{signal:AbortSignal.timeout(3000)})
    return view
  }))
  for(const {state} of viewers){
    assert.equal(state.enrichment.provider.id,'fa')
    assert.ok(!JSON.stringify(state).includes(provider.key))
    assert.ok(!JSON.stringify(state).includes(code))
    assert.equal(state.enrichment.enabled,true)
    assert.equal(state.enrichment.revision,1)
    const response=await fetch(origin+'/flights?profile='+state.profile,{method:'POST',headers:{origin,'X-Station':'1'}})
    const cache=await response.json()
    assert.equal(cache.results[state.air.aircraftList[0].key].data.aircraft.model,'Sample Jet')
  }
  await post('auto-enrich?enabled=no')
  console.log('Station enriched without a browser and served both viewers the same cached result after restart')
  const layout={order:['waterfall','packets'],lengths:[2],station:true,receiver:false}
  await post('layouts',{mode:'new',name:'Desk',layout,revision:0})
  for(let i=0;i<100&&viewers.some(v=>v.state.layoutRevision!==1);i++)await new Promise(r=>setTimeout(r,10))
  assert.ok(viewers.every(v=>v.state.layoutRevision===1))
  const remote=await fetch(origin+'/layouts',{method:'POST',body:JSON.stringify({mode:'list'}),headers:{origin,'X-Station':'1'}})
  const saved=await remote.json()
  assert.deepEqual(saved.list[0].layout.order,layout.order)
  assert.deepEqual(JSON.parse(fs.readFileSync(dir+'/saved-layouts.json')),saved)
  console.log('Both viewers received the saved layout revision and station storage matched')
  async function synced(hz,ids){
    const matches=()=>viewers.every(v=>v.state.hz===hz&&v.state.manual.map(t=>t.id).join(',')===ids)
    for(let i=0;i<100&&!matches();i++)await new Promise(r=>setTimeout(r,10))
    assert.ok(matches(),'Both viewers should see '+ids+' at '+hz)
  }
  const edit=(hz,freq)=>post('trackers',{profile:33278,hz,rate:settings.rate,action:'add',freq})
  let index=0,expectedProfile=33278
  for(const [route,hz,home] of [[startPath(settings),original,0],['retune?hz=1544000000',1544000000,original],['retune?hz=1542700000',1542700000,original],['return',original,0],['profile?id=25153',original,0],['retune?hz=1541550000',1541550000,original],['return',original,0],['profile?id=33278',original,0]]){
    await post(route)
    for(let i=0;i<100&&frequencies.length<=index;i++)await new Promise(r=>setTimeout(r,10))
    assert.equal(frequencies[index++],hz)
    const ws=new WS('ws://127.0.0.1:'+port,{origin})
    const [msg]=await once(ws,'message',{signal:AbortSignal.timeout(3000)})
    ws.close()
    const state=JSON.parse(msg)
    if(index===1){
      await Promise.all([edit(hz,hz-900000),edit(hz,hz-900000)])
      await synced(hz,'1')
    }else if(index===2){
      await synced(hz,'1')
      await edit(hz,hz-1100000)
      await synced(hz,'1,2')
    }else if(index===3){
      await synced(hz,'2')
      await edit(hz,hz-300000)
      await synced(hz,'2,3')
    }else await synced(hz,state.profile===25153?'':'1')
    assert.equal(state.homeHz,home)
    if(route.startsWith('profile?id='))expectedProfile=Number(route.split('=')[1])
    assert.equal(state.profile,expectedProfile)
    assert.equal(state.frequencies.length,state.profile===25153?6:17)
    for(const [k,v] of Object.entries({...settings,hz}))assert.equal(state[k],v)
  }
  await post('trackers',{profile:33278,hz:original,rate:settings.rate,action:'remove',id:1})
  await synced(original,'')
  await post('retune?hz=1542700000')
  await synced(1542700000,'2,3')
  await post('point?id=25153&confirmed=yes&auto=yes')
  const waitFor=async predicate=>{
    for(let i=0;i<180&&!predicate();i++)await new Promise(r=>setTimeout(r,50))
    assert.ok(predicate())
  }
  await waitFor(()=>viewers.every(v=>v.state.drive.moving))
  assert.equal(viewers[0].state.profile,33278)
  assert.equal(viewers[0].state.hz,1542700000)
  await waitFor(()=>viewers.every(v=>v.state.profile===25153&&v.state.hz===original&&v.state.active))
  await waitFor(()=>frequencies.at(-1)===original)
  console.log('Simulated drive arrival triggered profile switch and RTL_TCP tuning for both viewers')
  for(const v of viewers)v.ws.close()
  assert.equal(JSON.parse(fs.readFileSync(dir+'/tracker-registry.json'))[33278].m,3)
  console.log('Two viewers synchronized across overlapping windows, return, profile changes and removal')
  delete env.INMAR_RESUME
  async function restart(){
    child.kill()
    await once(child,'exit')
    child=spawn(process.execPath,['server.mjs'],{cwd:dir,env,stdio:['ignore','pipe','inherit']})
    await once(child.stdout,'data',{signal:AbortSignal.timeout(10000)})
    const ws=new WS('ws://127.0.0.1:'+port,{origin})
    const [msg]=await once(ws,'message',{signal:AbortSignal.timeout(3000)})
    ws.close()
    return JSON.parse(msg)
  }
  await post('retune?hz=1542700000')
  await waitFor(()=>frequencies.at(-1)===1542700000)
  const count=frequencies.length
  const resumed=await restart()
  await waitFor(()=>frequencies.length>count)
  assert.equal(frequencies.at(-1),1542700000)
  for(const [k,v] of Object.entries({...settings,hz:1542700000,homeHz:original,profile:25153,active:true}))assert.equal(resumed[k],v,k)
  await post('return')
  await waitFor(()=>frequencies.at(-1)===original)
  await post('release')
  const idle=await restart()
  assert.equal(idle.active,false)
  assert.equal(idle.hz,original)
  assert.equal(idle.homeHz,0)
  await post(startPath({...settings,gain:207}).replace('start?', 'receiver?'))
  const preset=await restart()
  assert.equal(preset.active,false)
  assert.equal(preset.receiverSources.rtl_tcp.gain,207)
  assert.equal(preset.gain,207)
  console.log('Receiver auto-resume, return, release and idle presets survived restarts')
  console.log('Multiple retunes, browser reconnect and original RTL_TCP band restoration passed')
}finally{
  if(child&&child.exitCode===null){child.kill();await once(child,'exit')}
  radio.close()
  fs.rmSync(dir,{recursive:true,force:true})
}
