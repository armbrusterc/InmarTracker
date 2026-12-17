// Run once from the checkout with both servers stopped. Never put private
// values in a Dockerfile, command argument, build context or image layer.
import fs from 'node:fs'
import {spawnSync} from 'node:child_process'

const files=['terminal-registry.sqlite','station.json','receiver-settings.json','inmarsat-cache.json','channel-observations.json','tracker-registry.json','saved-layouts.json','flight-cache.jsonl']
const rows=files.filter(file=>fs.existsSync(file)).map(file=>{
 if(file.endsWith('.sqlite'))return [file,fs.readFileSync(file,'base64')]
 const text=fs.readFileSync(file,'utf8')
 if(!file.endsWith('.jsonl'))JSON.parse(text)
 return [file,text]
})
if(!rows.length)throw Error('No native station files found.')
const script=`
 const fs=require('node:fs')
 const rows=JSON.parse(fs.readFileSync(0,'utf8'))
 if(fs.readdirSync('/data').length)throw Error('Refusing to overwrite a nonempty station volume.')
 for(const [file,text] of rows){
   const encoding=file.endsWith('.sqlite')?'base64':'utf8'
   fs.writeFileSync('/data/'+file,Buffer.from(text,encoding),{flag:'wx',mode:0o600})
   if(fs.readFileSync('/data/'+file,encoding)!==text)throw Error('Copy failed: '+file)
   console.log('Verified '+file)
 }
`
const result=spawnSync('docker',['compose','run','--rm','--no-deps','-T','inmartracker','node','-e',script],
 {input:JSON.stringify(rows),stdio:['pipe','inherit','inherit']})
if(result.error)throw result.error
process.exitCode=result.status??1
