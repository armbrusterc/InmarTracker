import net from 'node:net'
import {once} from 'node:events'
export async function receive(host,hz,gain,onIQ,signal){
  const socket=net.connect({host,port:1234,signal})
  socket.setTimeout(4000,()=>socket.destroy(Object.assign(new Error('XTR timeout'),{code:'ETIMEDOUT'})))
  try {
    await once(socket,'connect')
    let pending=Buffer.alloc(0), stage=0
    for await(const chunk of socket){
      if(stage===2){onIQ(chunk);continue}
      pending=Buffer.concat([pending,chunk])
      if(!stage && pending.length>=12){
        if(pending.toString('ascii',0,4)!=='XTR1')throw Error('Expected XTR1')
        const request=Buffer.alloc(25)
        ;[2,1,8,3,4].forEach((cmd,i)=>{
          request[i*5]=cmd
          request.writeUInt32BE([2400000,hz,0,1,gain][i],i*5+1)
        })
        socket.write(request)
        pending=pending.subarray(12)
        stage=1
      }
      if(stage===1 && pending.length>=4){
        const ack=pending.toString('ascii',0,4)
        if(ack!=='OKAY')throw Error('XTR: '+ack)
        stage=2
        onIQ(pending.subarray(4))
      }
    }
    throw Object.assign(Error('XTR disconnected'),{code:'ECONNRESET'})
  } finally {socket.destroy()}
}

// rtl_tcp sends RTL0 plus two 32-bit tuner fields, then unsigned IQ.
// Unlike XTR1 there is no configuration acknowledgement.
export async function rtlTcp(s,onIQ,signal,timeout=5000){
  const [host,port='1234']=s.selector.split(':')
  const socket=net.connect({host,port:Number(port),signal})
  socket.setTimeout(timeout,()=>socket.destroy(Object.assign(Error('RTL_TCP timeout'),{code:'ETIMEDOUT'})))
  try{
    let header=Buffer.alloc(0)
    for await(let chunk of socket){
      if(header.length<12){
        const n=Math.min(12-header.length,chunk.length)
        header=Buffer.concat([header,chunk.subarray(0,n)])
        if(header.length<12)continue
        if(header.toString('latin1',0,4)!=='RTL0')throw Error('Expected RTL0 header. Check receiver type and port.')
        const commands=[[2,s.rate],[5,s.ppm],[1,s.hz],[8,0],[3,s.agc?0:1]]
        if(!s.agc)commands.push([4,s.gain])
        const bytes=Buffer.alloc(commands.length*5)
        commands.forEach(([id,value],i)=>{
          bytes[i*5]=id
          bytes.writeInt32BE(value,i*5+1)
        })
        socket.write(bytes)
        chunk=chunk.subarray(n)
      }
      if(chunk.length)onIQ(chunk)
    }
    throw Object.assign(Error('RTL_TCP disconnected'),{code:'ECONNRESET'})
  }finally{socket.destroy()}
}
