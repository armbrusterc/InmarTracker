// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'

const normalize=s=>s.replace(/[ \t]+$/gm,'').replaceAll('\r','').trim()
const read=file=>normalize(fs.readFileSync(file,'utf8'))
const notice=name=>read('licenses/'+name+'.txt')
const pkg=JSON.parse(read('package.json'))
const lock=JSON.parse(read('package-lock.json'))
assert.equal(pkg.license,'GPL-3.0-only')
assert.equal(lock.packages[''].license,pkg.license)
assert.equal(createHash('sha256').update(read('LICENSE')).digest('hex'),'3743f7a4ab5132f7dbeb88e68097657ab8374e74b46b6402efbe80ccfb1b6488')
const expected={
 'react':['19.3.1','React','LICENSE'],
 'react-dom':['19.3.1','React','LICENSE'],
 'scheduler':['0.28.0','React','LICENSE'],
 'esbuild':['0.28.2','esbuild','LICENSE.md'],
 'satellite.js':['6.0.2','satellite.js','LICENSE.md'],
 'ws':['8.23.2','ws','LICENSE']
}
for(const [dir,item] of Object.entries(lock.packages)){
 if(!dir)continue
 const id=dir.replace(/^node_modules\//,'')
 assert.equal(item.license,'MIT','Review license for '+id)
 if(id.startsWith('@esbuild/')){
  assert.equal(item.version,expected.esbuild[0])
  assert.ok(item.optional&&lock.packages['node_modules/esbuild'].optionalDependencies[id]===item.version)
  continue
 }
 assert.ok(Object.hasOwn(expected,id),'Missing license review for '+id)
 const [version,name,file]=expected[id]
 assert.equal(item.version,version,'Review dependency change for '+id)
 assert.equal(read(dir+'/'+file),notice(name),id+' notice differs')
}
for(const id of Object.keys(expected))assert.ok(lock.packages['node_modules/'+id])
for(const name of ['JAERO','mbelib','libcorrect','libacars','libacars-included','libaeroambe','voice-patent-notice','SoapyPlutoSDR']){
 assert.ok(notice(name)&&read('THIRD_PARTY.md').includes('licenses/'+name+'.txt'))
}
const pins={SCOPE_REV:'ea3602e92ba35a061140456013d60d436a40bd33',PLUTO_REV:'0496575e64807ef5b41820bacd7bd3063ef2cd39'}
for(const [key,value] of Object.entries(pins)){
 assert.ok(read('Dockerfile').includes('ARG '+key+'='+value)&&read('THIRD_PARTY.md').includes(value))
 if(process.env[key])assert.equal(process.env[key],value,'Review native source change for '+key)
}
console.log('Project license, native pins and all locked npm notices verified')
const [scope,pluto]=process.argv.slice(2)
if(scope||pluto){
 const src=file=>read(path.join(scope,file))
 assert.ok(read('LICENSE').includes(src('LICENSE')))
 const lib=dir=>src('third_party/'+dir)
 assert.equal(lib('jaero_dsp/LICENSE'),notice('JAERO'))
 assert.equal(lib('jaero_dsp/libcorrect/LICENSE'),notice('libcorrect'))
 assert.equal(lib('libacars/LICENSE.md'),notice('libacars'))
 assert.ok(lib('libacars/README.md').includes(notice('libacars-included')))
 const mbe=lib('mbelib/mbelib.c').split('*/')[0].split('\n').slice(1).map(line=>line.replace(/^ \* ?/,'')).join('\n')
 assert.equal(normalize(mbe),notice('mbelib'))
 for(const file of ['LICENSE','debian/copyright'])assert.ok(notice('SoapyPlutoSDR').includes(read(path.join(pluto,file))))
 for(const row of Object.values(JSON.parse(read('profiles.json')))){
  const plan=JSON.parse(src('bandplans/satellite/'+row.file))
  assert.equal(plan.source,row.source)
  assert.equal(plan.license,row.sourceLicense)
  assert.equal(plan.source_credit,row.sourceCredit)
 }
 console.log('Pinned native license files, bundled terms and survey metadata verified')
}
