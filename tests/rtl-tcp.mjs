import assert from 'node:assert/strict'
import net from 'node:net'
import {once} from 'node:events'
import {rtlTcp} from '../radio.mjs'
import {reconnect} from '../reconnect.mjs'
import {tuning,startPath} from '../tuning.mjs'
import {dspEnv,bytesPerSecond,acquire} from '../receivers.mjs'

const base={device:'rtl_tcp',selector:'radio.local',hz:1545500000,rate:2400000,ppm:-7,gain:197,bw:0,agc:false}
const parse=s=>tuning(new URL(startPath(s),'http://localhost').searchParams,[])
assert.deepEqual(parse(base),base)
for(const patch of [{rate:3200001},{ppm:1.5},{selector:'host:65536'},{selector:'http://server'},{bw:123}])
  assert.throws(()=>parse({...base,...patch}))
assert.equal(dspEnv(base).INMAR_FLOAT,'0')
assert.equal(bytesPerSecond(base),4800000)

let attempts=0
const sockets=new Set(),commands=[]
const server=net.createServer(socket=>{
  sockets.add(socket)
  socket.on('close',()=>sockets.delete(socket))
  socket.on('error',()=>{})
  const n=++attempts
  if(n===1)return // force handshake timeout
  if(n===4)return socket.end('XTR100000000')
  socket.write('RTL')
  setTimeout(()=>socket.write(Buffer.concat([Buffer.from('0'),Buffer.alloc(8),Buffer.of(10,11)])),5)
  let bytes=Buffer.alloc(0)
  socket.on('data',data=>{
    bytes=Buffer.concat([bytes,data])
    if(bytes.length<30)return
    commands.push(Array.from({length:6},(_,i)=>[bytes[5*i],bytes.readInt32BE(5*i+1)]))
    if(n===2)socket.end()
    else socket.write(Buffer.of(12,13))
  })
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try{
  const s=parse({...base,selector:'127.0.0.1:'+server.address().port})
  const abort=new AbortController(),delays=[],iq=[]
  await reconnect(abort.signal,signal=>{
    const feed=b=>{iq.push(...b);if(iq.length>=6)abort.abort()}
    return attempts?acquire({},s,feed,signal):rtlTcp(s,feed,signal,100)
  },()=>{},async ms=>{delays.push(ms);assert(delays.length<=2)})
  assert.deepEqual(delays,[2000,4000])
  assert.deepEqual(iq,[10,11,10,11,12,13])
  const expected=[[2,s.rate],[5,-7],[1,s.hz],[8,0],[3,1],[4,197]]
  assert.deepEqual(commands,[expected,expected])
  await assert.rejects(acquire({},s,()=>{},new AbortController().signal),/Expected RTL0/)
}finally{
  for(const socket of sockets)socket.destroy()
  server.close()
}
console.log('RTL_TCP header, IQ, configuration, timeout, reconnect and release passed')
