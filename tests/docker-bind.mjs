// Run inside a disposable station container via docker exec -i ... node --input-type=module
// with this file on stdin. No LAN, published ports, radio or drive required.
import assert from 'node:assert/strict'
import http from 'node:http'
import WS from 'ws'

const wildcard=process.env.INMAR_BIND_IP==='0.0.0.0'
const lan=process.env.INMAR_LAN_IP
function status(host,origin){
  return new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port:8787,path:origin?'/layouts':'/',
      method:origin?'POST':'GET',headers:{host,...(origin?{origin,'X-Station':'1'}:{})}},res=>{
      res.resume()
      resolve(res.statusCode)
    })
    req.on('error',reject)
    req.end(origin?'{"mode":"list"}':undefined)
  })
}
function connects(host,origin){
  return new Promise((resolve,reject)=>{
    const ws=new WS('ws://127.0.0.1:8787',{headers:{host},origin,handshakeTimeout:3000})
    ws.on('open',()=>{resolve(true);ws.close()})
    ws.on('error',err=>err.code==='ECONNRESET'?resolve(false):reject(err))
  })
}
for(const ip of ['127.0.0.1','localhost','10.1.2.3','192.168.1.50','172.31.255.1','172.32.0.1','0.0.0.0','example.org','10.1.2.3.example.org']){
  const host=ip+':8787'
  const ok=['localhost','127.0.0.1',lan].includes(ip)||wildcard&&['10.1.2.3','192.168.1.50','172.31.255.1'].includes(ip)
  assert.equal(await status(host),ok?200:403,host)
  assert.equal(await status(host,'http://'+host),ok?200:403,host)
  assert.equal(await connects(host,'http://'+host),ok,host)
}
assert.equal(await status('10.1.2.3:8788'),403)
const host=(lan||(wildcard?'10.1.2.3':'localhost'))+':8787'
assert.equal(await status(host,'http://example.org'),403)
assert.equal(await connects(host,'http://example.org'),false)
console.log('HTTP and WebSocket checks passed',lan||process.env.INMAR_BIND_IP||'default')
