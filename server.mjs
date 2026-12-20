import {receiverHealth} from './health.mjs'
import {receiverState} from './receiver-state.mjs'
import {randomBytes} from 'node:crypto'
import {paidFlights} from './paid-flights.mjs'
import {flightCache} from './flight-cache.mjs'
import {stationEnrichment} from './enrich-queue.mjs'
import {flightLookup} from './flight.mjs'
import {changeLayouts} from './shared-layouts.mjs'
import {automaticTests,candidates} from './auto-aero.mjs'
import {arrival} from './arrival.mjs'
import {fansDecoder} from './fans.mjs'
import {registry} from './trackers.mjs'
import {measure} from './analysis.mjs'
import {survey} from './discovery.mjs'
import {diagnostic} from './probe.mjs'
import {reconcile} from './network-table.mjs'
import {frequencyControl,measureOffset,rfPosition} from './offset.mjs'
import {traffic,contrast,covered} from './traffic.mjs'
import {listen,voiceStats,feedVoice,stopVoice,available} from './audio.mjs'
import {monitor} from './plan.mjs'
import {reconnect} from './reconnect.mjs'
import {decoder} from './decoder.mjs'
import http from 'node:http'
import fs from 'node:fs'
import {spawn,spawnSync} from 'node:child_process'
import {WebSocketServer} from 'ws'
import {browserAssets,licensePage} from './browser-assets.mjs'
import {drivers,dspEnv,acquire,bytesPerSecond} from './receivers.mjs'
import {tuning,defaults,fftSize,parseMskPpm} from './tuning.mjs'
import {point,stop,telemetry} from './drive.mjs'
import {profiles,defaultId,centerFor,frequencies} from './profiles.mjs'
import {privateIP,dataFile,readConfig,cfg,publicSite,updated,saveConfig,enabled,hasSite} from './station.mjs'
import {catalog} from './orbits.mjs'
import {terminalRegistry} from './terminals.mjs'
import {monitorStdc} from './stdc-monitor.mjs'
import {startStdc,stdcChannel} from './stdc.mjs'
import {startSafetyNet} from './safetynet.mjs'
const revision=spawnSync('git',['describe','--always','--dirty=+local','--abbrev=8','--exclude=*'],{encoding:'utf8',timeout:2000})
const version='v'+JSON.parse(fs.readFileSync('package.json')).version+(revision.status===0?' · '+revision.stdout.trim():'')
const orbits=catalog(cfg)
const {js,source:clientSource}=process.env.INMAR_PREBUILT_UI==='1'?
 {js:fs.readFileSync('build/ui.js'),source:fs.readFileSync('build/ui-source.json')}:await browserAssets()
const legal=licensePage()
const html=fs.readFileSync('index.html')
const port=8787
let stdc,priorStdc
const monitors=new Map()
let registryDb
try{registryDb=terminalRegistry(dataFile('terminal-registry.sqlite'))}
catch{console.warn('Terminal registry unavailable. Check the station data directory.')}
function stdcMonitor(){
 if(!monitors.has(settings.profile))monitors.set(settings.profile,monitorStdc(Date.now,registryDb))
 return monitors.get(settings.profile)
}
const safetyNet=startSafetyNet({
 // Docker's published input must be restricted to host loopback (see the optional Compose override).
 dockerPort:process.env.INMAR_CONTAINER==='1'&&process.env.INMAR_SAFETYNET_DOCKER==='1',
 port:process.env.INMAR_SAFETYNET_PORT,
 channel:process.env.INMAR_SAFETYNET_CHANNEL?.trim().slice(0,64)||'Inmarsat-C EGC'
})
let analysis,analysisKey
let scan=survey(),probe,probeKey,automatic
let aero,rx,drive={},busy=false,status='Idle'
const receiver=receiverState(drivers)
let settings=receiver.settings??{...defaults,profile:defaultId,hz:1545500000,gain:190}
const logKey=()=>settings.profile+'/'+settings.hz
const trafficByProfile=new Map()
const file=dataFile('channel-observations.json')
const observations=readConfig(file)
const tables=observations.tables??={}
const heard=()=>observations[settings.profile]??=[]
let pendingSave,saveError=''
function saveObservations(){
  clearTimeout(pendingSave)
  pendingSave=null
  try{saveConfig(observations,file);saveError=''}
  catch(e){saveError='Could not save observations: '+e.message}
}
function changed(){
  if(pendingSave)return
  pendingSave=setTimeout(saveObservations,3000)
}
let network
function route(){
  network=reconcile(observations,orbits.snapshot().all)
}
route()
if(Object.keys(tables).length)changed()
function makeLog(previous=logs.get(logKey())?.snapshot(false)){
  route()
  const log=monitor(settings.hz,previous,air,settings,heard(),changed,tables[settings.profile]??=[],route)
  logs.set(logKey(),log)
  aero={snapshot:()=>log.snapshot(false)}
  return log
}
const trackerFile=dataFile('tracker-registry.json')
const records=readConfig(trackerFile),banks=new Map()
let dirty=false,trackerError=''
function persist(){
  if(!dirty)return
  try{saveConfig(records,trackerFile);dirty=false;trackerError=''}
  catch(e){trackerError='Could not save trackers: '+e.message}
}
function bank(profile=settings.profile){
  if(!banks.has(profile))banks.set(profile,registry(records[profile]??={},()=>{
    if(!dirty)setImmediate(persist)
    dirty=true
  }))
  return banks.get(profile)
}
const flightStore=flightCache(dataFile('flight-cache.jsonl'))
const providerFile=dataFile('flight-provider.json')
const adminFile=dataFile('flight-admin.txt')
if(!fs.existsSync(adminFile))fs.writeFileSync(adminFile,randomBytes(18).toString('hex')+'\n',{mode:0o600,flag:'wx'})
const admin=fs.readFileSync(adminFile,'utf8').trim()
const paid=paidFlights(readConfig(providerFile),value=>saveConfig(value,providerFile),flightStore)
const free=flightLookup(fetch,Date.now,flightStore)
const enrichment=stationEnrichment(async(row,auto,detail)=>{
 const base=await free(row,auto)
 // Opening a detail view may fetch a free position, never a paid request.
 return detail?base:paid.lookup(base,row,auto)
},Date.now,flightStore)
const fans=fansDecoder()
function channelLog(previous,profile=settings.profile){
  return traffic(previous,bank(profile).grant,fans.decode)
}
let homeHz=receiver.homeHz,switching=false
let retryAt=0,air=channelLog(),session
const logs=new Map()
// A supervised container replacement can carry history over once. Never start RX here.
const resume=process.env.INMAR_RESUME||(process.env.INMAR_CONTAINER==='1'&&dataFile('.resume-once.json'))
const importing=resume&&fs.existsSync(resume)
if(importing){
  const saved=JSON.parse(fs.readFileSync(resume))
  if(!process.env.INMAR_RESUME)fs.unlinkSync(resume)
  settings={...defaults,profile:defaultId,...saved.settings,hz:saved.hz,gain:saved.gain}
  homeHz=saved.homeHz||0
  safetyNet.restore(saved.safetyNet?.rows)
  priorStdc=saved.safetyNet?.native
  stdcMonitor().restore(saved.safetyNet?.monitor)
  if(saved.analysis?.results&&!saved.analysis.running){
    analysisKey=logKey()
    analysis={snapshot:()=>saved.analysis,feed(){}}
  }
  if(saved.probe&&!saved.probe.running){
    probeKey=logKey()
    probe={snapshot:()=>saved.probe,feed(){}}
  }
  bank().seed(saved)
  air=channelLog(saved.air)
  if(!saved.air)for(const e of [...(saved.aero?.events??[])].reverse())air.assigned(e)
  makeLog(saved.aero??{})
}
const wss=new WebSocketServer({noServer:true,maxPayload:256})
function broadcast(data){
  for(const c of wss.clients)if(c.readyState===1&&(typeof data==='string'||c.bufferedAmount<100000))c.send(data)
}
const layoutFile=dataFile('saved-layouts.json')
let layouts={revision:0,list:[],...readConfig(layoutFile)}
async function sharedLayouts(req,res){
  const chunks=[]
  let bytes=0
  for await(const chunk of req){
    bytes+=chunk.length
    if(bytes>524288)throw Error('Layout request too large.')
    chunks.push(chunk)
  }
  const request=JSON.parse(Buffer.concat(chunks).toString())
  if(request.mode!=='list'){
    const next=changeLayouts(layouts,request)
    if(next!==layouts){
      try{saveConfig(next,layoutFile)}catch{throw Error('Station could not save layouts.')}
      layouts=next
      state()
    }
  }
  res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(layouts))
}
let rxStats,health,drift,adjustPpm
function state(){broadcast(JSON.stringify({version,rxStats,drift:rx?drift?.snapshot():undefined,health:rx?health?.snapshot():undefined,receiverSources:receiver.sources,receiverError:receiver.error,enrichment:{provider:paid.status(),enabled:observations.autoEnrich===true,...enrichment.status(settings.profile,air.history.list())},layoutRevision:layouts.revision,autoAero:{enabled:observations.autoAero!==false,...automatic?.snapshot()},handoff:handoff.snapshot(),libacars:fans.status(),fansStats:fans.snapshot(),voiceStats:voiceStats(),catalog:bank().catalog().filter(([id])=>!heard().some(r=>r.fromU===id)),manual:bank().visible(settings),analysis:analysisKey===logKey()?analysis?.snapshot():null,unknown:scan.snapshot(),probe:probeKey===logKey()?probe?.snapshot():null,network,heard:heard(),saveError:trackerError||saveError||flightStore.error,frequencies:bank().plan(frequencies(settings.profile,heard())),homeHz,switching,site:publicSite(cfg),orbit:orbits.snapshot(),air:air.snapshot(),available,drive,status,...settings,drivers,retryAt,aero:aero?.snapshot(),active:!!rx,busy}))}
const handoff=arrival()
let generation=0,command=0
function cancelTune(reason){
  command++
  handoff.cancel(reason)
}
async function applyProfile(profile){
  if(!profiles[profile])throw Error('No AERO plan for this satellite')
  const active=!!rx
  switching=true
  try{
    rx?.abort()
    await session
    const next={...settings,profile,hz:centerFor(profile,settings)}
    receiver.save(next,0,active)
    trafficByProfile.set(settings.profile,air)
    air=trafficByProfile.get(profile)??channelLog(undefined,profile)
    settings=next
    homeHz=0
  }finally{switching=false}
  if(active)session=start()
  else{scan=survey(bank().identify);bank().reset();makeLog();state()}
}
async function poll(){
  const at=generation,serial=command
  if(enabled(cfg)){
    try{
      const live=await telemetry()
      if(at===generation)drive=live
    }catch(e){if(at===generation)drive={error:e.message}}
  }
  const pending=handoff.snapshot().id
  if(pending&&at===generation&&serial===command&&!busy&&!switching){
    const id=handoff.check(drive,orbits.snapshot().all.find(t=>t.id===pending))
    if(id){
      try{
        if(settings.profile!==id||settings.hz!==centerFor(id,settings))await applyProfile(id)
        handoff.report('Arrived · '+profiles[id].name+' RX plan · '+(settings.hz/1e6).toFixed(4)+' MHz'+(rx?'':' · RX idle'))
      }catch(e){handoff.report('Automatic tuning failed: '+e.message)}
    }
  }
  state()
  setTimeout(poll,2000)
}
async function editTrackers(req){
  let body=''
  for await(const chunk of req){
    body+=chunk
    if(body.length>65536)throw Error('Tracker request too large')
  }
  const {action,profile,hz,rate,freq,id,rows}=JSON.parse(body)
  if(!Number.isSafeInteger(profile)||!profiles[profile])throw Error('Invalid tracker profile')
  if(action==='import'){
    if(!Array.isArray(rows)||rows.some(t=>!Number.isSafeInteger(t.id)||t.id<1||t.id>1000000||
        !Number.isFinite(t.freq)||t.freq<1400000000||t.freq>1700000000))throw Error('Invalid saved tracker')
    for(const t of rows)bank(profile).add(t.freq,t.id)
  }else{
    if(switching||profile!==settings.profile||hz!==settings.hz||rate!==settings.rate)throw Error('Tuning changed. Try again.')
    if(action==='remove')bank().remove(id)
    else if(action==='add'&&Number.isFinite(freq)&&Math.abs(freq-hz)<=rate/2)bank().add(freq)
    else throw Error('Invalid tracker change')
  }
  persist()
  state()
  if(trackerError)throw Error(trackerError)
}
async function saveStation(req){
  let body=''
  for await(const chunk of req){
    body+=chunk
    if(body.length>2048)throw Error('Settings too large')
  }
  if(busy)throw Error('Drive command pending')
  const next=updated(cfg,JSON.parse(body))
  if(drive.moving&&(!next.driveEnabled||next.drive!==cfg.drive))throw Error('Stop movement before disconnecting the drive')
  saveConfig(next)
  cancelTune('Station settings changed. Automatic tuning cancelled.')
  Object.assign(cfg,next)
  generation++
  drive={}
  orbits.refresh().then(()=>{route();state()})
  state()
}
async function start(){
  drift=frequencyControl(settings.hz,settings.mskPpm)
  health=receiverHealth(bytesPerSecond(settings),1000*(settings.rxBuffer||0)/settings.rate)
  rxStats=settings.rxBuffer?{timeouts:0,retries:0,stalls:0,dropped:0}:undefined
  bank().reset()
  scan=survey(bank().identify)
  const controller=rx=new AbortController()
  const log=makeLog()
  try{
    await reconnect(controller.signal,signal=>stream(signal,log,health),(message,deadline=0)=>{
      health.reset()
      if(deadline&&rxStats)rxStats.retries++
      status=message;retryAt=deadline;state()
    })
  }catch(e){status=e.message}
  finally{
    if(controller.signal.aborted)status='Idle'
    rx=null;retryAt=0;state()
  }
}
function learningBlock(){
  if(observations.autoAero===false)return 'Automatic testing off'
  if(switching||busy||handoff.snapshot().id||status!=='Receiving')return 'Waiting for stable reception'
  if(!enabled(cfg))return ''
  if(drive.moving||drive.error||!Number.isFinite(drive.az)||!Number.isFinite(drive.el))return 'Waiting for drive position'
  const target=orbits.snapshot().all.find(t=>t.id===settings.profile)
  if(!target?.visible||Math.abs((drive.az-target.az+540)%360-180)>2||Math.abs(drive.el-target.el)>2)
    return 'Check dish pointing and RX profile'
  return ''
}
async function stream(signal,log,meter){
  const controller=new AbortController()
  const release=()=>controller.abort()
  signal.addEventListener('abort',release,{once:true})
  const {hz,rate}=settings,frameBytes=fftSize(rate)*4
  const fft=spawn(process.platform==='win32'?'build/Release/spectrum.exe':'build/spectrum',[],{env:dspEnv(settings),stdio:['pipe','pipe','inherit']})
  let failure
  function fail(e){failure=e.message;controller.abort()}
  fft.on('error',fail)
  fft.stdin.on('error',fail)
  fft.on('exit',()=>{if(!controller.signal.aborted)fail(Error('FFT exited'))})
  let pending=Buffer.alloc(0),counter=0,iqTail=Buffer.alloc(0)
  const stride=bytesPerSecond(settings)/rate
  stdc=startStdc(settings,safetyNet,stdcMonitor())
  if(stdc&&priorStdc?.frequency===stdcChannel(settings).frequency){
    for(const key of ['frames','packets'])if(Number.isSafeInteger(priorStdc[key]))stdc.info[key]=priorStdc[key]
  }
  priorStdc=null
  const control=drift
  const decode=aero=decoder(hz,log,settings,control.offset)
  function configureTests(offset){
    const source=settings
    automatic=automaticTests({
      settings:source,offset,notify:state,
      blocked:()=>controller.signal.aborted||source!==settings?'Receiver changed':learningBlock(),
      busy:()=>probe?.snapshot().running||analysis?.snapshot().running?'Manual diagnostic active':'',
      current:()=>candidates(scan.snapshot(),source,offset,log.channels,air.tracks,bank().visible(source)),
      promote:(track,rate,count)=>{
        const channel=log.promote(track,rate,count)
        if(!channel)return
        scan.retire(track.id)
        bank().plan(frequencies(source.profile,heard()))
        persist()
        saveObservations()
        decode.schedule([channel])
        state()
        return channel
      }
    })
  }
  configureTests(control.offset)
  function resync(){
    automatic?.pause()
    if(probe?.snapshot().running)probe.stop('Frequency correction changed. Repeat test.')
    decode.resync(control.offset)
    configureTests(control.offset)
    state()
  }
  adjustPpm=value=>{if(control.setManual(value))resync()}
  fft.stdout.on('data',data=>{
    pending=Buffer.concat([pending,data])
    while(pending.length>=frameBytes){
      if(!controller.signal.aborted){
        if(status!=='Receiving'){status='Receiving';state()}
        if(++counter%6===0){
          const bins=new Float32Array(Uint8Array.from(pending.subarray(0,frameBytes)).buffer)
          if(control.update(measureOffset(bins,settings,log.channels)))resync()
          bank().measure(bins,settings)
          scan.measure(bins,settings,[...log.channels.map(c=>({...c,freq:rfPosition(c,control.offset)})),...air.tracks.map(t=>({freq:t.rx,rate:8400}))])
          automatic?.tick()
          for(const t of air.tracks){
            t.db=covered(hz,t.rx,settings)?contrast(bins,hz,t.rx,rate):null
          }
        }
        broadcast(pending.subarray(0,frameBytes))
      }
      pending=pending.subarray(frameBytes)
    }
  })
  let watchdogError
  const watchdog=setInterval(()=>{
    if(!controller.signal.aborted&&meter.tick()){
      watchdogError=Object.assign(Error('RX throughput '+meter.snapshot().percent+'% · watchdog restart'),{code:'ETIMEDOUT'})
      controller.abort()
    }
  },1000)
  try{
    await acquire(cfg,settings,b=>{
      meter.feed(b.length)
      if(fft.stdin.writableLength>bytesPerSecond(settings))throw Error('DSP overloaded')
      fft.stdin.write(b)
      stdc?.feed(b)
      // Diagnostic workers can start between TCP chunks, even mid-sample.
      const aligned=iqTail.length?Buffer.concat([iqTail,b]):b
      const end=aligned.length-aligned.length%stride
      if(end){
        const samples=aligned.subarray(0,end)
        decode.feed(samples)
        probe?.feed(samples);analysis?.feed(samples);automatic?.feed(samples)
      }
      iqTail=aligned.subarray(end)
      feedVoice(b)
    },controller.signal,rxStats)
    if(watchdogError)throw watchdogError
  }catch(e){
    if(watchdogError)throw watchdogError
    throw failure?Error(failure):e
  }finally{
    adjustPpm=null
    clearInterval(watchdog)
    signal.removeEventListener('abort',release)
    for(const t of air.tracks)t.db=null
    if(analysis?.snapshot().running)analysis.stop('Receiver interrupted')
    if(probe?.snapshot().running)probe.stop('Receiver interrupted')
    automatic?.pause();automatic=null
    stdc?.close();stdc=null
    stopVoice();controller.abort();fft.kill();aero?.close?.()
  }
}
const container=process.env.INMAR_CONTAINER==='1'
// A TLS proxy must preserve the original Host and Origin for both HTTP and WS.
const secureOrigin=process.env.INMAR_HTTPS_ORIGIN
const proxy=secureOrigin?new URL(secureOrigin):null
if(proxy&&(proxy.protocol!=='https:'||proxy.origin!==secureOrigin))
 throw Error('INMAR_HTTPS_ORIGIN must be an exact HTTPS origin without a trailing slash')
function serve(address,ready){
 const bind=container?process.env.INMAR_BIND_IP||'127.0.0.1':'127.0.0.1'
 const wildcard=bind==='0.0.0.0'
 const hosts=new Set([address+':'+port])
 if(container){
   hosts.add('localhost:'+port)
   const lan=process.env.INMAR_LAN_IP
   if(!wildcard&&bind!=='127.0.0.1')throw Error('INMAR_BIND_IP must be 127.0.0.1 or 0.0.0.0')
   if(wildcard){
     if(lan)throw Error('Remove compose.lan.yaml when using INMAR_BIND_IP=0.0.0.0')
     console.warn('Dashboard published on all IPv4 interfaces. Restrict access to trusted clients.')
   }
   if(lan){
     if(!privateIP(lan))throw Error('Expected a private IPv4 address in INMAR_LAN_IP')
     hosts.add(lan+':'+port)
   }
 }
 // Docker forwards the request to a container address. Check the browser's
 // literal LAN host and port, never arbitrary DNS names or forwarded headers.
 const allowedHost=host=>hosts.has(host)||(wildcard&&typeof host==='string'&&
   host.endsWith(':'+port)&&privateIP(host.slice(0,host.lastIndexOf(':'))))
 const originFor=host=>proxy&&host===proxy.host?secureOrigin:allowedHost(host)?'http://'+host:null
 const server=http.createServer(async(req,res)=>{
   const host=req.headers.host,origin=originFor(host)
   if(!origin){res.writeHead(403).end();return}
   if(req.method==='GET'&&['/stdc','/safetynet','/safetynet/stats'].includes(req.url)){
     const native={...stdcChannel(settings),...stdc?.info}
     const body=req.url==='/safetynet/stats'?{...native,count:safetyNet.count()}:{...safetyNet.snapshot(),native,...(req.url==='/stdc'&&{monitor:stdcMonitor().snapshot()})}
     res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
        .end(JSON.stringify(body))
     return
   }
   if(req.method==='GET'&&['/licenses','/ui-source.json'].includes(req.url)){
     const download=req.url==='/ui-source.json'
     res.setHeader('Content-Type',download?'application/json':'text/html; charset=utf-8')
     res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
     res.setHeader('X-Content-Type-Options','nosniff')
     if(download)res.setHeader('Content-Disposition','attachment; filename="inmartracker-ui-source.json"')
     res.end(download?clientSource:legal)
     return
   }
   if(req.method==='GET'&&['/','/ui.js'].includes(req.url)){
     res.setHeader('Content-Type',req.url==='/'?'text/html; charset=utf-8':'text/javascript')
     res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; connect-src 'self' "+origin.replace(/^http/,'ws'))
     res.end(req.url==='/'?html:js);return
   }
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-station']!=='1'){res.writeHead(403).end();return}
   try{
     const url=new URL(req.url,origin)
     if(switching&&['/profile','/start','/receiver','/release','/return','/retune'].includes(url.pathname))throw Error('Receiver is switching bands')
     switch(url.pathname){
       case '/terminals':{
         if(!registryDb)throw Error('Terminal registry unavailable. Check station storage.')
         const chunks=[]
         let bytes=0
         for await(const chunk of req){
          bytes+=chunk.length
          if(bytes>2*1024*1024)throw Error('Registry request too large.')
          chunks.push(chunk)
         }
         let input
         try{input=JSON.parse(Buffer.concat(chunks).toString())}catch{throw Error('Invalid registry request.')}
         if(!input||typeof input!=='object')throw Error('Invalid registry request.')
         let result
         try{result=registryDb.request(input)}catch(e){
          if(e.code)throw Error('Terminal storage error.')
          throw e
         }
         res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
         res.end(JSON.stringify(result))
         return
       }
       case '/flight-provider':{
         if(origin===secureOrigin||!['127.0.0.1:'+port,'localhost:'+port].includes(host))throw Error('Configure on the station at 127.0.0.1')
         let body=''
         for await(const chunk of req){
           body+=chunk
           if(body.length>4096)throw Error('Settings too large')
         }
         let input
         try{input=JSON.parse(body)}catch{throw Error('Invalid settings')}
         if(!admin||input?.code!==admin)throw Error('Invalid station setup code')
         paid.configure(input)
         state()
         break
       }
       case '/auto-enrich':{
         const value=url.searchParams.get('enabled')
         if(!['yes','no'].includes(value))throw Error('Invalid enrichment setting')
         observations.autoEnrich=value==='yes'
         saveObservations()
         state()
         if(saveError)throw Error(saveError)
         break
       }
       case '/flights':{
         if(Number(url.searchParams.get('profile'))!==settings.profile)throw Error('Satellite changed')
         const result=enrichment.changes(settings.profile,Number(url.searchParams.get('since'))||0)
         res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result))
         return
       }
       case '/flight':
       case '/aircraft':{
         if(Number(url.searchParams.get('profile'))!==settings.profile)throw Error('Satellite changed')
         const row=air.history.detail(url.searchParams.get('key'))
         if(!row)throw Error('Aircraft no longer in history')
         let result=row
         if(url.pathname==='/flight'){
           if(url.searchParams.has('auto'))throw Error('Reload the dashboard for station enrichment')
           try{result=await enrichment.check(settings.profile,row,false,url.searchParams.has('detail'))}finally{state()}
         }else if(observations.autoEnrich&&url.searchParams.has('priority')){
           enrichment.prioritize(settings.profile,row.key)
         }
         res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result))
         return
       }
       case '/layouts':return await sharedLayouts(req,res)
       case '/trackers':await editTrackers(req);break
       case '/analyze':{
         if(switching||status!=='Receiving'||!rx)throw Error('Start RX before analyzing')
         if(analysis?.snapshot().running)throw Error('Analysis already running')
         const previous=analysisKey===logKey()?analysis?.snapshot().results:[]
         automatic?.pause()
         analysis=measure(settings,url.searchParams.getAll('freq').map(Number),scan.snapshot(),state,previous)
         analysisKey=logKey()
         state()
         break
       }
       case '/msk-ppm':{
         if(switching||!adjustPpm||status!=='Receiving'||Number(url.searchParams.get('hz'))!==settings.hz||
            url.searchParams.get('device')!==settings.device)throw Error('Receiver changed. Refresh and try again.')
         const value=parseMskPpm(url.searchParams.get('value')??'')
         receiver.save({...settings,mskPpm:value},homeHz,true)
         settings.mskPpm=value
         adjustPpm(value)
         state()
         break
       }
       case '/auto-aero':{
         observations.autoAero=url.searchParams.get('enabled')==='yes'
         if(!observations.autoAero)automatic?.pause()
         saveObservations()
         state();break
       }
       case '/probe':{
         if(switching||status!=='Receiving'||!rx)throw Error('Start RX before testing signals')
         if(probe?.snapshot().running)throw Error('A channel test is already running')
         const values=url.searchParams.getAll('freq').map(Number)
         const tests=automatic
         const track=tests?.current().find(t=>t.id===url.searchParams.get('u')&&values.includes(t.freq))
         tests?.pause()
         probe=diagnostic(settings,values,aero.snapshot().offset||0,state,undefined,20000,(freq,rate,count)=>{
           if(track&&track.freq===freq&&tests===automatic)tests.match(track,rate,count)
         })
         probeKey=logKey()
         state()
         break
       }
       case '/cancel-probe':
         if(probe?.snapshot().running)probe.stop('Stopped')
         state();break
       case '/station':await saveStation(req);break
       case '/orbits':
         if(!hasSite(cfg))throw Error('Save a station location first')
         orbits.refresh(true).then(()=>{route();state()});state();break
       case '/receiver':
       case '/start':{
         if(rx)throw Error('Release RX before changing receiver settings')
         const next={...tuning(url.searchParams,drivers),profile:settings.profile}
         const run=url.pathname==='/start'
         const same=next.device===settings.device&&next.selector===settings.selector
         const home=!same||next.hz===homeHz?0:homeHz||(session&&next.hz!==settings.hz?settings.hz:0)
         receiver.save(next,home,run)
         cancelTune('');handoff.report('')
         settings=next
         homeHz=home
         if(run)session=start()
         else{scan=survey(bank().identify);bank().reset();makeLog();state()}
         break
       }
       case '/profile':{
         const profile=Number(url.searchParams.get('id'))
         if(!profiles[profile])throw Error('No AERO plan for this satellite')
         cancelTune('')
         handoff.report('')
         await applyProfile(profile)
         break
       }
       case '/return':
       case '/retune':{
         const hz=url.pathname==='/return'?homeHz:Number(url.searchParams.get('hz'))
         if(!Number.isSafeInteger(hz)||hz<1530000000||hz>1610000000)throw Error('Invalid return or target frequency')
         cancelTune('');handoff.report('')
         switching=true
         try{
           rx?.abort()
           await session
           const home=hz===homeHz?0:homeHz||(hz!==settings.hz?settings.hz:0)
           const next={...settings,hz}
           receiver.save(next,home,true)
           homeHz=home
           settings=next
         }finally{switching=false}
         session=start()
         break
       }
       case '/release':{
         cancelTune('');handoff.report('')
         rx?.abort()
         try{receiver.save(settings,homeHz,false)}finally{await session;state()}
         break
       }
       case '/point':
         if(busy)throw Error('Point pending')
         if(url.searchParams.get('confirmed')!=='yes')throw Error('Confirm the selected satellite before pointing')
         if(switching)throw Error('Receiver is switching bands')
         cancelTune('');handoff.report('')
         automatic?.pause()
         busy=true
         try{
           const serial=command
           state()
           const id=Number(url.searchParams.get('id'))
           if(!enabled(cfg)||!hasSite(cfg))throw Error('Drive disabled or location missing')
           const target=await point(()=>orbits.snapshot().all.find(row=>row.id===id))
           if(serial===command&&url.searchParams.get('auto')==='yes'&&profiles[id]){
             // Invalidate telemetry requests that began before setpoint acceptance.
             command++
             handoff.arm(target)
           }
         }finally{busy=false;state()}
         break
       case '/stop':cancelTune('');handoff.report('');state();await stop();break
       default:throw Error('Unknown control')
     }
     res.end('OK')
   }catch(e){res.writeHead(409).end(e.message)}
 })
 server.on('upgrade',(req,socket,head)=>{
   if(!req.headers.origin||req.headers.origin!==originFor(req.headers.host))return socket.destroy()
   if(req.url.startsWith('/voice?'))return listen(req,socket,head,settings.hz,air.tracks,status==='Receiving',settings)
   wss.handleUpgrade(req,socket,head,()=>state())
 })
 if(address!=='127.0.0.1')server.on('error',e=>console.warn('LAN unavailable:',e.message))
 server.listen(port,container?'0.0.0.0':address,()=>{for(const h of hosts)console.log(version,'http://'+h);ready?.()})
}
serve('127.0.0.1',()=>{
  if(!importing&&receiver.active)session=start()
  if(!container&&fs.existsSync('lan-ip.txt')){
    const ip=fs.readFileSync('lan-ip.txt','utf8').trim()
    if(privateIP(ip))serve(ip)
    else console.warn('Expected a private IPv4 address in lan-ip.txt')
  }
  orbits.refresh().then(()=>{route();state()})
  setInterval(()=>orbits.refresh().then(()=>{route();state()}),15*60000)
  setInterval(()=>{
    if(observations.autoEnrich===true&&!switching)void enrichment.step(settings.profile,air.history.list(),paid.eligible())
  },500)
  poll()})
