// SPDX-License-Identifier: GPL-3.0-only
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'

const read=path=>fs.readFileSync(path,'utf8')
export async function browserAssets(){
 const {build}=await import('esbuild')
 const result=await build({
  entryPoints:['ui.tsx'],bundle:true,write:false,metafile:true,
  define:{'process.env.NODE_ENV':'"production"'},
  banner:{js:'/*! InmarTracker · GPL-3.0-only · NO WARRANTY · /licenses · /ui-source.json\n'+read('licenses/React.txt')+'*/'}
 })
 // Only bundle inputs and listed public build files. Never walk the station
 // directory or expose a path supplied in an HTTP request.
 const inputs=Object.keys(result.metafile.inputs).filter(path=>!path.split('/').includes('node_modules'))
 const files=['index.html','package.json','package-lock.json','browser-assets.mjs','LICENSE','NOTICE',
  'THIRD_PARTY.md','licenses/React.txt','tools/import-profiles.py',...inputs]
 const source=Object.create(null)
 for(const name of files){
  if(inputs.includes(name)&&name!=='profiles.json'&&!/^[A-Za-z0-9_-]+\.(tsx|mjs)$/.test(name))
   throw Error('Review new dashboard input before publication: '+name)
  source[name]=read(name)
 }
 return {js:result.outputFiles[0].contents,source:JSON.stringify({
  instructions:'Restore the files object as UTF-8 paths in a new directory. Run npm ci then node browser-assets.mjs. The dashboard requires a compatible station server.',
  files:source
 })}
}

export function licensePage(){
 const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const texts=['NOTICE','LICENSE','THIRD_PARTY.md',...fs.readdirSync('licenses').filter(f=>/^[a-zA-Z0-9.-]+\.txt$/.test(f)).sort().map(f=>'licenses/'+f)]
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>InmarTracker licenses</title>'+
  '<style>body{color:#e1eef6;background:#080f17;font:16px system-ui;margin:2em auto;padding:0 1em;max-width:80ch}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.55 monospace}a{color:#54ebc8}</style>'+
  '<h1>InmarTracker licenses</h1><a href="/ui-source.json" download>Download dashboard source and build instructions</a>'+
  texts.map(file=>'<h2>'+escape(file)+'</h2><pre>'+escape(read(file))+'</pre>').join('')+'</html>'
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {js,source}=await browserAssets()
 fs.mkdirSync('build',{recursive:true})
 fs.writeFileSync('build/ui.js',js)
 fs.writeFileSync('build/ui-source.json',source)
}
